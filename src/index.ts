export interface Env {
  DB: D1Database;
  DEV_EMAIL?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
}

import { buildPushPayload } from "@block65/webcrypto-web-push";
// Push copy lives in the same dictionary as the UI: a notification is UI, and the Worker composes it.
import { t } from "../public/i18n.js";
import {
  addDays,
  computeStreak,
  dayStartUtc,
  hash32,
  parseHm,
  slotsPerDay,
  vnDate,
  weekStart,
  type StreakRow,
} from "./core";

type Handler = (c: Ctx) => Promise<Response>;
type Ctx = { req: Request; env: Env; url: URL; email: string; p: string[]; ctx: ExecutionContext };

const json = (data: unknown, status = 200) => Response.json(data, { status });
const error = (message: string, status = 400) => json({ error: message }, status);

const normEmail = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");
const now = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();
const asString = (v: unknown) => (typeof v === "string" ? v : "");
const asInt = (v: unknown, min: number, max: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

const MAX_NAME = 30;
const MAX_NOTE = 200;
const INVITE_TTL_MS = 7 * 86_400_000;
const CONSENT_VERSION = "2026-12";
const EMOJIS = ["👍", "😂", "😱", "💩", "🔥", "❤️", "🙈", "🚀"];
const URINE_COLORS = ["clear", "pale", "light", "yellow", "dark", "amber", "brown"];
const STOOL_COLORS = ["brown", "dark-brown", "green", "yellow", "black", "red"];
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

// Reminder and joke lines are picked by hash; index + 1 is the dictionary key (`push.reminder1` …).
const REMINDER_COUNT = 5;
const JOKE_COUNT = 5;

const routes: { method: string; re: RegExp; fn: Handler }[] = [];
function on(method: string, path: string, fn: Handler) {
  routes.push({ method, re: new RegExp(`^${path.replace(/:\w+/g, "([^/]+)")}$`), fn });
}

// --- identity ----------------------------------------------------------------
// Cloudflare Access is the login: it injects the authenticated email on every request, and the app has
// no password store of its own. `DEV_EMAIL` substitutes that header for `wrangler dev` only.

function jwtClaims(req: Request): Record<string, unknown> {
  const jwt = req.headers.get("cf-access-jwt-assertion");
  if (!jwt) return {};
  try {
    const payload = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload + "=".repeat((4 - (payload.length % 4)) % 4)));
  } catch {
    return {};
  }
}

// The Access app token carries no display name; the full identity does. Fetched once, then stored.
async function identityName(req: Request): Promise<string> {
  const iss = jwtClaims(req).iss;
  const cookie = req.headers.get("cookie");
  const token = cookie && /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(cookie)?.[1];
  if (typeof iss !== "string" || !iss.startsWith("https://") || !token) return "";
  try {
    const res = await fetch(`${iss}/cdn-cgi/access/get-identity`, { headers: { cookie: `CF_Authorization=${token}` } });
    if (!res.ok) return "";
    const name = (await res.json() as { name?: unknown }).name;
    return cleanName(name);
  } catch {
    return "";
  }
}

// A name is shown next to a log, so it is one line of text: no markup, no control characters, bounded.
function cleanName(v: unknown): string {
  if (typeof v !== "string") return "";
  return v.replace(/\s+/g, " ").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_NAME);
}

type UserRow = {
  email: string;
  name: string;
  consent_at: string | null;
  consent_version: string | null;
  deleted_at: string | null;
  created_at: string;
};

async function ensureUser(env: Env, req: Request, email: string): Promise<UserRow> {
  const existing = await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first<UserRow>();
  if (existing) return existing;
  const gone = await env.DB.prepare("SELECT deleted_at FROM deleted_identities WHERE email = ?").bind(email)
    .first<{ deleted_at: string }>();
  if (gone) {
    // Recreate a tombstone-only row so every surface can say "deleted" instead of inventing a new account.
    await env.DB.prepare("INSERT INTO users (email, name, deleted_at, created_at) VALUES (?, ?, ?, ?)")
      .bind(email, email.split("@")[0].slice(0, MAX_NAME) || "Bạn", gone.deleted_at, now())
      .run();
    return (await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first<UserRow>())!;
  }
  // Without an Access display name, the local part is still better than a full address in the UI.
  const name = (await identityName(req)) || email.split("@")[0].slice(0, MAX_NAME) || "Bạn";
  await env.DB.prepare("INSERT OR IGNORE INTO users (email, name, created_at) VALUES (?, ?, ?)")
    .bind(email, name, now())
    .run();
  return (await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first<UserRow>())!;
}

const meOut = (u: UserRow) => ({
  email: u.email,
  name: u.name,
  consent: Boolean(u.consent_at) && u.consent_version === CONSENT_VERSION,
  consentVersion: u.consent_version,
  currentConsentVersion: CONSENT_VERSION,
  deleted: Boolean(u.deleted_at),
});

const requireConsent = (u: UserRow) => u.consent_at && u.consent_version === CONSENT_VERSION;

// --- couple ------------------------------------------------------------------

type CoupleRow = {
  id: string;
  status: "active" | "unpaired";
  paired_at: string;
  unpaired_at: string | null;
  reset_on: string | null;
};
type Member = { user_id: string; name: string; joined_at: string };

async function activeCouple(env: Env, email: string) {
  const couple = await env.DB.prepare(
    `SELECT c.* FROM couples c JOIN couple_members m ON m.couple_id = c.id
     WHERE m.user_id = ? AND m.active = 1 AND c.status = 'active'`,
  ).bind(email).first<CoupleRow>();
  if (!couple) return null;
  const { results } = await env.DB.prepare(
    `SELECT cm.user_id, u.name, cm.joined_at FROM couple_members cm JOIN users u ON u.email = cm.user_id
     WHERE cm.couple_id = ? AND cm.active = 1 ORDER BY cm.joined_at, cm.user_id`,
  ).bind(couple.id).all<Member>();
  const partner = results.find((m) => m.user_id !== email) ?? null;
  return { couple, members: results, partner };
}

const partnerName = (c: { partner: Member | null } | null) => c?.partner?.name ?? "";

// --- validation --------------------------------------------------------------

const sanitizeNote = (v: unknown): string | null => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string") return null;
  return v.replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, MAX_NOTE) || null;
};

const colorFor = (type: string, v: unknown): string | null | false => {
  if (v === null || v === undefined || v === "") return null;
  const list = type === "stool" ? STOOL_COLORS : URINE_COLORS;
  return typeof v === "string" && list.includes(v) ? v : false;
};

async function readBody(req: Request): Promise<Record<string, unknown>> {
  const b = await req.json().catch(() => null);
  return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
}

function logEvent(env: Env, userId: string | null, name: string, props?: Record<string, unknown>) {
  return env.DB.prepare("INSERT INTO analytics_events (user_id, name, props, created_at) VALUES (?, ?, ?, ?)")
    .bind(userId, name, props ? JSON.stringify(props) : null, now())
    .run()
    .catch(() => undefined);
}

// --- profile & consent -------------------------------------------------------

on("GET", "/api/me", async ({ req, env, email }) => {
  const user = await ensureUser(env, req, email);
  return json({ ...meOut(user), paired: Boolean(await activeCouple(env, email)) });
});

on("PATCH", "/api/me", async ({ req, env, email }) => {
  const user = await ensureUser(env, req, email);
  if (user.deleted_at) return error("account deleted", 403);
  const body = await readBody(req);
  const name = cleanName(body.name);
  if (name.length < 2 || name.length > MAX_NAME) return error("name required (2-30 chars)");
  await env.DB.prepare("UPDATE users SET name = ? WHERE email = ?").bind(name, email).run();
  return json(meOut({ ...user, name }));
});

on("POST", "/api/consent", async ({ req, env, email }) => {
  const user = await ensureUser(env, req, email);
  if (user.deleted_at) return error("account deleted", 403);
  const version = asString((await readBody(req)).version) || CONSENT_VERSION;
  // Consent to a different (older) version is not consent to this one.
  if (version !== CONSENT_VERSION) return error("consent version mismatch");
  await env.DB.prepare("UPDATE users SET consent_at = ?, consent_version = ? WHERE email = ?")
    .bind(now(), CONSENT_VERSION, email)
    .run();
  await logEvent(env, email, "consent_given", { version });
  return json(meOut({ ...user, consent_at: now(), consent_version: CONSENT_VERSION }));
});

// --- state -------------------------------------------------------------------

type SettingsRow = {
  user_id: string;
  remind_enabled: number;
  react_enabled: number;
  log_enabled: number;
  window_start: string;
  window_end: string;
  interval_hours: number;
  max_per_day: number;
  recap_compare: number;
};

async function getSettings(env: Env, email: string): Promise<SettingsRow> {
  await env.DB.prepare("INSERT OR IGNORE INTO settings (user_id) VALUES (?)").bind(email).run();
  return (await env.DB.prepare("SELECT * FROM settings WHERE user_id = ?").bind(email).first<SettingsRow>())!;
}

const settingsOut = (s: SettingsRow) => ({
  remindEnabled: Boolean(s.remind_enabled),
  reactEnabled: Boolean(s.react_enabled),
  logEnabled: Boolean(s.log_enabled),
  windowStart: s.window_start,
  windowEnd: s.window_end,
  intervalHours: s.interval_hours,
  maxPerDay: s.max_per_day,
  recapCompare: Boolean(s.recap_compare),
});

async function pendingInvite(env: Env, email: string) {
  const row = await env.DB.prepare(
    "SELECT * FROM invites WHERE from_user_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1",
  ).bind(email).first<{ id: string; token: string; expires_at: string; created_at: string }>();
  if (!row) return null;
  if (row.expires_at <= now()) {
    await env.DB.prepare("UPDATE invites SET status = 'expired' WHERE id = ?").bind(row.id).run();
    return null;
  }
  return row;
}

on("GET", "/api/state", async ({ req, env, email }) => {
  const user = await ensureUser(env, req, email);
  const settings = await getSettings(env, email);
  const couple = user.deleted_at ? null : await activeCouple(env, email);
  const invite = user.deleted_at || couple ? null : await pendingInvite(env, email);
  return json({
    me: meOut(user),
    settings: settingsOut(settings),
    couple: couple
      ? {
          state: "paired" as const,
          partner: { name: partnerName(couple) },
          pairedAt: couple.couple.paired_at,
        }
      : invite
        ? {
            state: "invited" as const,
            partner: null,
            invite: { token: invite.token, expiresAt: invite.expires_at, link: `/i/${invite.token}` },
          }
        : { state: "solo" as const, partner: null },
  });
});

// --- timeline ----------------------------------------------------------------

type EventRow = {
  id: string;
  user_id: string;
  couple_id: string | null;
  type: "stool" | "urine";
  logged_at: string;
  bristol_type: number | null;
  color: string | null;
  urgency: number | null;
  pain: number | null;
  note: string | null;
  visibility: "shared" | "private";
};

const eventOut = (e: EventRow, ownerName: string, mine: boolean, reactions: { emoji: string; mine: boolean }[]) => ({
  id: e.id,
  type: e.type,
  loggedAt: e.logged_at,
  bristolType: e.bristol_type,
  color: e.color,
  urgency: e.urgency,
  pain: e.pain === null ? null : Boolean(e.pain),
  note: e.note,
  visibility: e.visibility,
  ownerName,
  mine,
  reactions,
});

async function reactionsFor(env: Env, ids: string[], me: string) {
  const map = new Map<string, { emoji: string; mine: boolean }[]>();
  if (!ids.length) return map;
  const { results } = await env.DB.prepare(
    `SELECT event_id, emoji, user_id FROM reactions WHERE event_id IN (${ids.map(() => "?").join(",")})`,
  ).bind(...ids).all<{ event_id: string; emoji: string; user_id: string }>();
  for (const r of results) {
    const list = map.get(r.event_id) ?? [];
    list.push({ emoji: r.emoji, mine: r.user_id === me });
    map.set(r.event_id, list);
  }
  return map;
}

on("GET", "/api/timeline", async ({ env, email, url }) => {
  const scope = url.searchParams.get("scope") === "mine" ? "mine" : "all";
  const before = url.searchParams.get("before");
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 20));
  const couple = await activeCouple(env, email);

  let where: string;
  const args: unknown[] = [];
  if (scope === "mine") {
    where = "e.user_id = ? AND e.deleted_at IS NULL";
    args.push(email);
  } else if (couple) {
    where = "e.couple_id = ? AND e.deleted_at IS NULL AND (e.visibility = 'shared' OR e.user_id = ?)";
    args.push(couple.couple.id, email);
  } else {
    where = "e.user_id = ? AND e.deleted_at IS NULL";
    args.push(email);
  }
  if (before) {
    where += " AND e.logged_at < ?";
    args.push(before);
  }
  const { results } = await env.DB.prepare(
    `SELECT e.*, u.name AS owner_name FROM events e JOIN users u ON u.email = e.user_id
     WHERE ${where} ORDER BY e.logged_at DESC, e.id DESC LIMIT ?`,
  ).bind(...args, limit).all<EventRow & { owner_name: string }>();

  const reactions = await reactionsFor(env, results.map((r) => r.id), email);
  const items = results.map((e) => eventOut(e, e.owner_name, e.user_id === email, reactions.get(e.id) ?? []));
  return json({ items, nextCursor: results.length === limit ? results[results.length - 1].logged_at : null });
});

// --- events ------------------------------------------------------------------

const eventById = (env: Env, id: string) =>
  env.DB.prepare("SELECT * FROM events WHERE id = ? AND deleted_at IS NULL").bind(id).first<EventRow>();

// Can this caller see the event at all? Owner, or a shared event inside the active couple.
async function canSee(env: Env, email: string, event: EventRow) {
  if (event.user_id === email) return true;
  if (event.visibility !== "shared") return false;
  const couple = await activeCouple(env, email);
  return Boolean(couple && event.couple_id === couple.couple.id);
}

on("POST", "/api/events", async ({ req, env, email, ctx }) => {
  const user = await ensureUser(env, req, email);
  if (user.deleted_at) return error("account deleted", 403);
  if (!requireConsent(user)) return error("consent required", 403);

  const body = await readBody(req);
  const type = body.type === "stool" || body.type === "urine" ? body.type : "";
  if (!type) return error("invalid type");
  const visibility = body.visibility === "private" ? "private" : "shared";
  const clientId = typeof body.clientId === "string" && /^[0-9a-f-]{8,64}$/i.test(body.clientId) ? body.clientId : null;

  if (clientId) {
    const existing = await env.DB.prepare("SELECT * FROM events WHERE user_id = ? AND client_id = ?")
      .bind(email, clientId)
      .first<EventRow>();
    if (existing) return json({ event: eventOut(existing, user.name, true, []), duplicate: true });
  }

  // BR-11: a second tap on the same type within 3 seconds is the same action, not a second log.
  // A queued offline log carries its own timestamp, so its retry is not mistaken for a double tap.
  const recent = await env.DB.prepare(
    "SELECT * FROM events WHERE user_id = ? AND type = ? AND deleted_at IS NULL AND logged_at > ? ORDER BY logged_at DESC LIMIT 1",
  ).bind(email, type, new Date(Date.now() - 3000).toISOString()).first<EventRow>();
  if (recent && !clientId) {
    return json({ event: eventOut(recent, user.name, true, []), duplicate: true });
  }

  const couple = await activeCouple(env, email);
  const id = uuid();
  // The server clock is the clock (Q17). The one exception is an offline log, which carries its tap time
  // because syncing later must not move it: clamped to the last 7 days and 5 minutes into the future.
  const requested = clientId && typeof body.loggedAt === "string" ? Date.parse(body.loggedAt) : NaN;
  const loggedAt =
    Number.isFinite(requested) && requested <= Date.now() + 5 * 60_000 && requested >= Date.now() - 7 * 86_400_000
      ? new Date(requested).toISOString()
      : now();
  await env.DB.prepare(
    `INSERT INTO events (id, client_id, user_id, couple_id, type, logged_at, visibility, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, clientId, email, couple?.couple.id ?? null, type, loggedAt, visibility, loggedAt)
    .run();
  await logEvent(env, email, "log_created", { type, has_detail: false, visibility });
  const partner = couple?.members.find((m) => m.user_id !== email);
  if (partner && visibility === "shared") {
    ctx.waitUntil(
      notifyPartner(env, partner.user_id, "log", t("push.log", { name: user.name }), id).catch(() => undefined),
    );
  }
  return json(
    {
      event: eventOut(
        { id, user_id: email, couple_id: couple?.couple.id ?? null, type, logged_at: loggedAt, bristol_type: null, color: null, urgency: null, pain: null, note: null, visibility },
        user.name,
        true,
        [],
      ),
      duplicate: false,
    },
    201,
  );
});

on("PATCH", "/api/events/:id", async ({ req, env, email, p }) => {
  const user = await ensureUser(env, req, email);
  if (user.deleted_at) return error("account deleted", 403);
  if (!requireConsent(user)) return error("consent required", 403);
  const event = await eventById(env, p[0]);
  if (!event) return error("not found", 404);
  if (event.user_id !== email) return error("forbidden", 403);

  const body = await readBody(req);
  let bristol = event.bristol_type;
  let color = event.color;
  let urgency = event.urgency;
  let pain = event.pain;
  let note = event.note;
  let visibility = event.visibility;

  if ("bristolType" in body) {
    if (body.bristolType === null || body.bristolType === "") bristol = null;
    else {
      bristol = asInt(body.bristolType, 1, 7);
      if (bristol === null) return error("invalid bristol");
      if (event.type !== "stool") return error("bristol only for stool", 422);
    }
  }
  if ("color" in body) {
    const c = colorFor(event.type, body.color);
    if (c === false) return error("invalid color");
    color = c;
  }
  if ("urgency" in body) {
    if (body.urgency === null || body.urgency === "") urgency = null;
    else {
      urgency = asInt(body.urgency, 1, 3);
      if (urgency === null) return error("invalid urgency");
    }
  }
  if ("pain" in body) {
    if (body.pain === null) pain = null;
    else if (typeof body.pain === "boolean") pain = Number(body.pain);
    else return error("invalid pain");
  }
  if ("note" in body) {
    if (typeof body.note === "string" && body.note.length > MAX_NOTE) return error("note too long");
    note = sanitizeNote(body.note);
  }
  if ("visibility" in body) visibility = body.visibility === "private" ? "private" : "shared";

  await env.DB.prepare(
    "UPDATE events SET bristol_type = ?, color = ?, urgency = ?, pain = ?, note = ?, visibility = ? WHERE id = ?",
  )
    .bind(bristol, color, urgency, pain, note, visibility, event.id)
    .run();
  await logEvent(env, email, "log_edited", { field_count: Object.keys(body).length });
  const updated = (await eventById(env, event.id))!;
  const reactions = await reactionsFor(env, [event.id], email);
  return json({ event: eventOut(updated, user.name, true, reactions.get(event.id) ?? []) });
});

on("DELETE", "/api/events/:id", async ({ env, email, p }) => {
  const event = await eventById(env, p[0]);
  if (!event) return error("not found", 404);
  // A private log of someone else's does not exist for this caller: 404, not 403.
  if (event.user_id !== email) return error(event.visibility === "private" ? "not found" : "forbidden", event.visibility === "private" ? 404 : 403);
  const deletedAt = now();
  await env.DB.batch([
    env.DB.prepare("UPDATE events SET deleted_at = ? WHERE id = ?").bind(deletedAt, event.id),
    env.DB.prepare("DELETE FROM reactions WHERE event_id = ?").bind(event.id),
  ]);
  await logEvent(env, email, "log_deleted", {});
  return json({ ok: true });
});

on("DELETE", "/api/logs", async ({ env, email }) => {
  const couple = await activeCouple(env, email);
  const deletedAt = now();
  await env.DB.batch([
    env.DB.prepare("UPDATE events SET deleted_at = ? WHERE user_id = ? AND deleted_at IS NULL").bind(deletedAt, email),
    env.DB.prepare("DELETE FROM reactions WHERE event_id IN (SELECT id FROM events WHERE user_id = ?)").bind(email),
  ]);
  // US-8.2: clearing all logs resets the shared streak. Snapshots stay for the record; counting restarts today.
  if (couple) {
    await env.DB.prepare("UPDATE couples SET reset_on = ? WHERE id = ?").bind(vnDate(now()), couple.couple.id).run();
  }
  await logEvent(env, email, "data_cleared", {});
  return json({ ok: true });
});

// --- reactions ---------------------------------------------------------------

on("PUT", "/api/events/:id/reaction", async ({ req, env, email, p, ctx }) => {
  const user = await ensureUser(env, req, email);
  if (user.deleted_at) return error("account deleted", 403);
  if (!requireConsent(user)) return error("consent required", 403);
  const event = await eventById(env, p[0]);
  if (!event) return error("not found", 404);
  if (!(await canSee(env, email, event))) return error("forbidden", 403);

  const emoji = asString((await readBody(req)).emoji);
  if (!EMOJIS.includes(emoji)) return error("invalid emoji");

  // E4: more than 10 reactions a minute is spam; drop it silently.
  const recent = await env.DB.prepare(
    "SELECT count(*) AS n FROM reactions WHERE user_id = ? AND created_at > ?",
  ).bind(email, new Date(Date.now() - 60_000).toISOString()).first<{ n: number }>();
  if ((recent?.n ?? 0) > 10) return json({ reaction: null, throttled: true });

  const existing = await env.DB.prepare("SELECT * FROM reactions WHERE event_id = ? AND user_id = ?")
    .bind(event.id, email)
    .first<{ id: string; emoji: string }>();

  // Choosing the emoji already on the log takes it off; any other choice replaces it (one per person).
  if (existing?.emoji === emoji) {
    await env.DB.prepare("DELETE FROM reactions WHERE id = ?").bind(existing.id).run();
    return json({ reaction: null });
  }
  // The reaction push fires for a new or changed emoji, never for removal and never to yourself.
  if (existing) {
    await env.DB.prepare("UPDATE reactions SET emoji = ?, created_at = ? WHERE id = ?").bind(emoji, now(), existing.id).run();
  } else {
    await env.DB.prepare("INSERT INTO reactions (id, event_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(uuid(), event.id, email, emoji, now())
      .run();
    await logEvent(env, email, "reaction_added", { emoji });
    if (event.user_id !== email) {
      ctx.waitUntil(
        notifyPartner(env, event.user_id, "reaction", t("push.reaction", { name: user.name, emoji }), event.id)
          .catch(() => undefined),
      );
    }
  }
  return json({ reaction: { emoji, mine: true } });
});

on("DELETE", "/api/events/:id/reaction", async ({ env, email, p }) => {
  await env.DB.prepare("DELETE FROM reactions WHERE event_id = ? AND user_id = ?").bind(p[0], email).run();
  return json({ reaction: null });
});

// --- invites & pairing -------------------------------------------------------

on("POST", "/api/invites", async ({ req, env, email }) => {
  const user = await ensureUser(env, req, email);
  if (user.deleted_at) return error("account deleted", 403);
  if (!requireConsent(user)) return error("consent required", 403);
  if (await activeCouple(env, email)) return error("already paired", 409);

  const resend = Boolean((await readBody(req)).resend);
  const current = await pendingInvite(env, email);
  if (current && !resend) {
    return json({ invite: { token: current.token, expiresAt: current.expires_at, link: `/i/${current.token}` } });
  }
  const at = now();
  const token = uuid().replace(/-/g, "") + uuid().replace(/-/g, "");
  const id = uuid();
  const expires = new Date(Date.now() + INVITE_TTL_MS).toISOString();
  const statements = [
    env.DB.prepare("UPDATE invites SET status = 'cancelled' WHERE from_user_id = ? AND status = 'pending'").bind(email),
    env.DB.prepare("INSERT INTO invites (id, from_user_id, token, status, created_at, expires_at) VALUES (?, ?, ?, 'pending', ?, ?)")
      .bind(id, email, token, at, expires),
  ];
  await env.DB.batch(statements);
  await logEvent(env, email, "invite_created", {});
  return json({ invite: { token, expiresAt: expires, link: `/i/${token}` } }, 201);
});

on("DELETE", "/api/invites", async ({ env, email }) => {
  const current = await pendingInvite(env, email);
  if (!current) return json({ ok: true });
  await env.DB.prepare("UPDATE invites SET status = 'cancelled' WHERE id = ?").bind(current.id).run();
  return json({ ok: true });
});

// Metadata for the accept screen. A link that will not work says why before anyone taps.
// An inviter who deleted their account or paired with someone else cannot accept anyone.
async function inviterAvailable(env: Env, inviter: string): Promise<boolean> {
  const row = await env.DB.prepare("SELECT deleted_at FROM users WHERE email = ?").bind(inviter)
    .first<{ deleted_at: string | null }>();
  if (!row || row.deleted_at) return false;
  return !(await activeCouple(env, inviter));
}

on("GET", "/api/invites/:token", async ({ env, email, p }) => {
  if (!/^[0-9a-f]{32,128}$/i.test(p[0])) return error("invite invalid", 404);
  const invite = await env.DB.prepare("SELECT * FROM invites WHERE token = ?").bind(p[0]).first<{
    id: string;
    from_user_id: string;
    status: string;
    expires_at: string;
    accepted_by_user_id: string | null;
  }>();
  if (!invite) return error("invite invalid", 404);
  const inviter = await env.DB.prepare("SELECT name FROM users WHERE email = ?").bind(invite.from_user_id)
    .first<{ name: string }>();
  const out = {
    valid: false as boolean,
    reason: "" as string,
    inviter: { name: inviter?.name ?? "Người ấy" },
    mine: invite.from_user_id === email,
    expiresAt: invite.expires_at,
  };
  if (invite.status === "accepted") return json({ ...out, reason: invite.accepted_by_user_id === email ? "already joined" : "invite used" });
  if (invite.status !== "pending") return json({ ...out, reason: "invite invalid" });
  if (invite.expires_at <= now()) {
    await env.DB.prepare("UPDATE invites SET status = 'expired' WHERE id = ?").bind(invite.id).run();
    return json({ ...out, reason: "invite expired" });
  }
  if (out.mine) return json({ ...out, reason: "cannot pair with yourself" });
  if (await activeCouple(env, email)) return json({ ...out, reason: "you are already paired" });
  if (!(await inviterAvailable(env, invite.from_user_id))) return json({ ...out, reason: "inviter unavailable" });
  return json({ ...out, valid: true });
});

on("POST", "/api/invites/:token/accept", async ({ req, env, email, p }) => {
  if (!/^[0-9a-f]{32,128}$/i.test(p[0])) return error("invite invalid", 404);
  const user = await ensureUser(env, req, email);
  if (user.deleted_at) return error("account deleted", 403);
  if (!requireConsent(user)) return error("consent required", 403);
  const invite = await env.DB.prepare("SELECT * FROM invites WHERE token = ?").bind(p[0]).first<{
    id: string;
    from_user_id: string;
    status: string;
    expires_at: string;
    accepted_by_user_id: string | null;
  }>();
  if (!invite) return error("invite invalid", 404);
  // Retrying the same accept (lost response, double tap) lands on the couple it already made.
  if (invite.status === "accepted" && invite.accepted_by_user_id === email) {
    const couple = await activeCouple(env, email);
    return json({ ok: true, already: true, partner: { name: partnerName(couple) } });
  }
  if (invite.status === "accepted") return error("invite used", 409);
  if (invite.status !== "pending") return error("invite invalid", 409);
  if (invite.expires_at <= now()) {
    await env.DB.prepare("UPDATE invites SET status = 'expired' WHERE id = ?").bind(invite.id).run();
    return error("invite expired", 409);
  }
  if (invite.from_user_id === email) return error("cannot pair with yourself", 409);
  if (await activeCouple(env, email)) return error("you are already paired", 409);
  if (!(await inviterAvailable(env, invite.from_user_id))) return error("inviter paired", 409);

  const id = uuid();
  const at = now();
  try {
    // One transaction: a couple with two members, or nothing at all.
    await env.DB.batch([
      env.DB.prepare("INSERT INTO couples (id, status, paired_at) VALUES (?, 'active', ?)").bind(id, at),
      env.DB.prepare("INSERT INTO couple_members (couple_id, user_id, joined_at, active) VALUES (?, ?, ?, 1)").bind(id, invite.from_user_id, at),
      env.DB.prepare("INSERT INTO couple_members (couple_id, user_id, joined_at, active) VALUES (?, ?, ?, 1)").bind(id, email, at),
      env.DB.prepare("UPDATE invites SET status = 'accepted', accepted_by_user_id = ? WHERE id = ?").bind(email, invite.id),
      // E2: both directions had invited each other; the other pending invite is now moot.
      env.DB.prepare(
        "UPDATE invites SET status = 'cancelled' WHERE status = 'pending' AND id != ? AND from_user_id IN (?, ?)",
      ).bind(invite.id, invite.from_user_id, email),
    ]);
  } catch {
    // A partial unique index refuses a second active couple; report the state, not a server error.
    return error("already paired", 409);
  }
  await logEvent(env, email, "invite_accepted", {
    hours_since_invite: Math.max(0, Math.round((Date.now() - Date.parse(invite.expires_at) + INVITE_TTL_MS) / 3_600_000)),
  });
  await logEvent(env, invite.from_user_id, "invite_accepted", {});
  const inviter = await env.DB.prepare("SELECT name FROM users WHERE email = ?").bind(invite.from_user_id)
    .first<{ name: string }>();
  return json({ ok: true, partner: { name: inviter?.name ?? "" } }, 201);
});

on("POST", "/api/couple/unpair", async ({ env, email }) => {
  const active = await activeCouple(env, email);
  if (!active) return json({ ok: true, already: true });
  const { couple, members } = active;
  const other = members.find((m) => m.user_id !== email)?.user_id;
  const statements = [
    env.DB.prepare("UPDATE couples SET status = 'unpaired', unpaired_at = ? WHERE id = ?").bind(now(), couple.id),
    env.DB.prepare("UPDATE couple_members SET active = 0 WHERE couple_id = ?").bind(couple.id),
  ];
  if (other) {
    // BR-06: the reactions the two left on each other's logs go with the couple.
    statements.push(
      env.DB.prepare(
        `DELETE FROM reactions WHERE (user_id = ? AND event_id IN (SELECT id FROM events WHERE user_id = ?))
           OR (user_id = ? AND event_id IN (SELECT id FROM events WHERE user_id = ?))`,
      ).bind(email, other, other, email),
    );
  }
  await env.DB.batch(statements);
  await logEvent(env, email, "unpair", {
    days_paired: Math.max(0, Math.floor((Date.now() - Date.parse(couple.paired_at)) / 86_400_000)),
  });
  return json({ ok: true });
});

// --- streak ------------------------------------------------------------------

type Snapshot = StreakRow;

/**
 * Fill every missing snapshot from the later of (pair date, reset) through `through` (inclusive) and return
 * the streak as of that day. Existing snapshots win over events, which is what makes deletion after 23:59
 * leave history alone. Upserts are OR IGNORE, so a re-run or a concurrent request cannot double-count.
 */
async function settleCouple(env: Env, couple: CoupleRow, members: Member[], through: string): Promise<number> {
  const pairDay = vnDate(couple.paired_at);
  const floor = couple.reset_on && couple.reset_on > pairDay ? couple.reset_on : pairDay;
  if (through < floor) return 0;

  const { results: snaps } = await env.DB.prepare(
    "SELECT * FROM streak_snapshots WHERE couple_id = ? AND local_date >= ? AND local_date <= ?",
  ).bind(couple.id, floor, through).all<Snapshot>();
  const snapshots = new Map(snaps.map((s) => [s.local_date, s]));

  let from = "";
  for (let day = floor; day <= through; day = addDays(day, 1)) {
    if (!snapshots.has(day)) {
      from = day;
      break;
    }
  }
  if (!from) return snapshots.get(through)?.streak_value ?? 0;

  // The streak entering the gap is the latest settled day before it.
  const before = snaps.filter((s) => s.local_date < from).sort((a, b) => a.local_date.localeCompare(b.local_date));
  const seed = before.length ? before[before.length - 1].streak_value : 0;

  const users: [string, string] = [members[0]?.user_id ?? "", members[1]?.user_id ?? ""];
  const { results: events } = await env.DB.prepare(
    `SELECT user_id, logged_at FROM events
     WHERE couple_id = ? AND visibility = 'shared' AND deleted_at IS NULL
       AND logged_at >= ? AND logged_at < ?`,
  )
    .bind(couple.id, dayStartUtc(from), dayStartUtc(addDays(through, 1)))
    .all<{ user_id: string; logged_at: string }>();

  const { rows, value } = computeStreak({ users, from, through, seed, events, snapshots });
  if (rows.length) {
    await env.DB.batch(
      rows.map((r) =>
        env.DB.prepare(
          "INSERT OR IGNORE INTO streak_snapshots (couple_id, local_date, a_logged, b_logged, streak_value) VALUES (?, ?, ?, ?, ?)",
        ).bind(couple.id, r.local_date, r.a_logged, r.b_logged, r.streak_value),
      ),
    );
  }
  return value;
}

async function streakView(env: Env, email: string) {
  const active = await activeCouple(env, email);
  if (!active) return { locked: true as const };
  const { couple, members } = active;
  const today = vnDate(now());
  const yesterday = addDays(today, -1);
  const yesterdayValue = await settleCouple(env, couple, members, yesterday);

  const pairDay = vnDate(couple.paired_at);
  const floorDate = couple.reset_on && couple.reset_on > pairDay ? couple.reset_on : pairDay;
  const rangeStart = floorDate > addDays(today, -6) ? floorDate : addDays(today, -6);
  const { results: snaps } = await env.DB.prepare(
    "SELECT * FROM streak_snapshots WHERE couple_id = ? AND local_date >= ? AND local_date <= ? ORDER BY local_date",
  ).bind(couple.id, rangeStart, yesterday).all<Snapshot>();
  const byDay = new Map(snaps.map((s) => [s.local_date, s]));

  const { results: todayRows } = await env.DB.prepare(
    `SELECT DISTINCT user_id FROM events WHERE couple_id = ? AND visibility = 'shared' AND deleted_at IS NULL
       AND logged_at >= ? AND logged_at < ?`,
  ).bind(couple.id, dayStartUtc(today), dayStartUtc(addDays(today, 1))).all<{ user_id: string }>();
  const loggedToday = new Set(todayRows.map((r) => r.user_id));
  const partner = active.partner?.user_id ?? "";
  const meToday = loggedToday.has(email);
  const partnerToday = partner ? loggedToday.has(partner) : false;
  const bothToday = meToday && partnerToday;
  // Clearing all logs resets the shared streak from today: yesterday's number is history, not the counter.
  const resetNow = couple.reset_on && couple.reset_on >= today;
  const display = (resetNow ? 0 : yesterdayValue) + (bothToday ? 1 : 0);
  const everHadStreak = await env.DB.prepare(
    "SELECT 1 AS x FROM streak_snapshots WHERE couple_id = ? AND streak_value > 0 LIMIT 1",
  ).bind(couple.id).first<{ x: number }>();

  // Seven dots ending today: settled days plus today's live state.
  const days: { date: string; both: boolean; mine: boolean; partner: boolean; before: boolean }[] = [];
  for (let i = 6; i >= 0; i--) {
    const date = addDays(today, -i);
    if (date < floorDate) {
      // Before the pair (or a reset) the day exists in the strip but cannot count: shown dashed.
      days.push({ date, both: false, mine: false, partner: false, before: true });
    } else if (date === today) {
      days.push({ date, both: bothToday, mine: meToday, partner: partnerToday, before: false });
    } else {
      const s = byDay.get(date);
      const a = s?.a_logged === 1;
      const b = s?.b_logged === 1;
      // The snapshot stores a/b by joined order; translate to "me"/"partner" for this viewer.
      const meSlot = members[0]?.user_id === email ? a : b;
      const partnerSlot = members[0]?.user_id === email ? b : a;
      days.push({ date, both: Boolean(a && b), mine: meSlot, partner: partnerSlot, before: false });
    }
  }

  return {
    locked: false as const,
    value: display,
    settled: yesterdayValue,
    today: { mine: meToday, partner: partnerToday, both: bothToday },
    days,
    partnerName: active.partner?.name ?? "",
    startDate: pairDay,
    everHadStreak: Boolean(everHadStreak),
  };
}

on("GET", "/api/streak", async ({ env, email }) => json(await streakView(env, email)));

// --- recap -------------------------------------------------------------------

on("GET", "/api/recap", async ({ env, email, url }) => {
  const active = await activeCouple(env, email);
  if (!active) return json({ locked: true });
  const { couple, members, partner } = active;
  const today = vnDate(now());
  const thisWeek = weekStart(today);
  const asked = url.searchParams.get("week");
  // The tab opens on the week in progress and aggregates it to today; finished weeks stay reachable.
  const week = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? weekStart(asked) : thisWeek;
  if (week > thisWeek) return error("week not finished", 422);
  const finished = week < thisWeek;
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  const daysElapsed = finished ? 7 : ((dow + 6) % 7) + 1;
  const pairWeek = weekStart(vnDate(couple.paired_at));
  // The client paints the week nav before it branches on `ready`, so every response carries the week it
  // describes, not just the ones with figures.
  if (week < pairWeek) {
    return json({
      locked: false,
      ready: false,
      current: !finished,
      weekStart: week,
      weekEnd: addDays(week, 6),
      daysElapsed,
      daysActive: 0,
      daysBoth: 0,
      mine: 0,
      partner: 0,
      streakMax: 0,
      reason: "before pair",
      prevWeek: null,
      nextWeek: finished ? addDays(week, 7) : null,
    });
  }

  // Settle through the week's last day so a finished week's streak figures are the recorded ones, not a
  // re-count. The current week is not settled: it is read live, to today.
  const lastDay = addDays(week, 6);
  if (finished) await settleCouple(env, couple, members, lastDay);

  const start = dayStartUtc(week);
  const end = dayStartUtc(addDays(week, 7));
  const { results: events } = await env.DB.prepare(
    `SELECT user_id, logged_at FROM events WHERE couple_id = ? AND visibility = 'shared' AND deleted_at IS NULL
       AND logged_at >= ? AND logged_at < ?`,
  ).bind(couple.id, start, end).all<{ user_id: string; logged_at: string }>();

  const perDay = new Map<string, Set<string>>();
  const counts = new Map<string, number>();
  for (const e of events) {
    const day = vnDate(e.logged_at);
    let set = perDay.get(day);
    if (!set) perDay.set(day, (set = new Set()));
    set.add(e.user_id);
    counts.set(e.user_id, (counts.get(e.user_id) ?? 0) + 1);
  }
  const daysActive = perDay.size;
  const daysBoth = [...perDay.values()].filter((s) => s.size >= 2).length;
  // Best run of both-logged days inside this week, read from the same events the two counts use, so the
  // number cannot disagree with the bars when a snapshot is late.
  let best = 0;
  let run = 0;
  for (let i = 0; i < 7; i++) {
    run = perDay.get(addDays(week, i))?.size === 2 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const settings = await getSettings(env, email);
  const partnerId = partner?.user_id ?? "";
  const mine = counts.get(email) ?? 0;
  const partnerCount = counts.get(partnerId) ?? 0;

  await logEvent(env, email, "recap_viewed", { week });
  return json({
    locked: false,
    // Three active days is what the card needs; the current week shows its running totals below that,
    // a finished week shows the not-enough-data state instead.
    ready: daysActive >= 3,
    current: !finished,
    weekStart: week,
    weekEnd: addDays(week, 6),
    daysElapsed,
    daysActive,
    daysBoth,
    mine,
    partner: partnerCount,
    compare: Boolean(settings.recap_compare),
    streakMax: best,
    joke: t(`push.joke${(hash32(couple.id + week) % JOKE_COUNT) + 1}`),
    prevWeek: week > pairWeek ? addDays(week, -7) : null,
    nextWeek: finished && addDays(week, 7) <= thisWeek ? addDays(week, 7) : null,
  });
});

// --- settings ----------------------------------------------------------------

on("GET", "/api/settings", async ({ env, email }) => json(settingsOut(await getSettings(env, email))));

on("PATCH", "/api/settings", async ({ req, env, email }) => {
  const current = await getSettings(env, email);
  const body = await readBody(req);
  let windowStart = current.window_start;
  let windowEnd = current.window_end;
  let interval = current.interval_hours;
  let maxPerDay = current.max_per_day;
  const remind = "remindEnabled" in body ? Boolean(body.remindEnabled) : Boolean(current.remind_enabled);
  const react = "reactEnabled" in body ? Boolean(body.reactEnabled) : Boolean(current.react_enabled);
  const log = "logEnabled" in body ? Boolean(body.logEnabled) : Boolean(current.log_enabled);
  const compare = "recapCompare" in body ? Boolean(body.recapCompare) : Boolean(current.recap_compare);

  if ("windowStart" in body) {
    const m = parseHm(body.windowStart);
    if (m === null) return error("invalid time");
    windowStart = body.windowStart as string;
  }
  if ("windowEnd" in body) {
    const m = parseHm(body.windowEnd);
    if (m === null) return error("invalid time");
    windowEnd = body.windowEnd as string;
  }
  if ((parseHm(windowStart) ?? 0) >= (parseHm(windowEnd) ?? 0)) return error("invalid window");
  if ("intervalHours" in body) {
    const n = asInt(body.intervalHours, 2, 4);
    if (n === null) return error("invalid interval");
    interval = n;
  }
  const ceiling = slotsPerDay(windowStart, windowEnd, interval);
  if ("maxPerDay" in body) {
    const n = asInt(body.maxPerDay, 1, 24);
    if (n === null) return error("invalid max");
    maxPerDay = n;
  }
  // E2: a window and interval that only allow four slots cannot promise five pushes a day.
  if (ceiling > 0) maxPerDay = Math.min(maxPerDay, ceiling);

  await env.DB.prepare(
    `UPDATE settings SET remind_enabled = ?, react_enabled = ?, log_enabled = ?, window_start = ?, window_end = ?,
       interval_hours = ?, max_per_day = ?, recap_compare = ? WHERE user_id = ?`,
  )
    .bind(Number(remind), Number(react), Number(log), windowStart, windowEnd, interval, maxPerDay, Number(compare), email)
    .run();
  return json(settingsOut(await getSettings(env, email)));
});

// --- push --------------------------------------------------------------------
// Web Push (VAPID). Everything is silent when the secrets are absent: the key endpoint answers with an empty
// string and the client hides the toggle.

on("GET", "/api/push/key", async ({ env }) => json({ publicKey: env.VAPID_PUBLIC_KEY ?? "" }));

on("POST", "/api/push/subscribe", async ({ req, env, email }) => {
  const b = await readBody(req);
  const endpoint = typeof b.endpoint === "string" ? b.endpoint : "";
  const keys = (b.keys ?? {}) as Record<string, unknown>;
  const p256dh = typeof keys.p256dh === "string" ? keys.p256dh : "";
  const auth = typeof keys.auth === "string" ? keys.auth : "";
  const local = env.DEV_EMAIL && /^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(endpoint);
  if ((!endpoint.startsWith("https://") && !local) || !p256dh || !auth) return error("invalid subscription");
  await env.DB.prepare(
    `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at`,
  )
    .bind(endpoint, email, p256dh, auth, now())
    .run();
  return json({ ok: true }, 201);
});

on("DELETE", "/api/push/subscribe", async ({ req, env, email }) => {
  const endpoint = asString((await readBody(req)).endpoint);
  if (!endpoint) return error("endpoint required");
  const { meta } = await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?")
    .bind(endpoint, email)
    .run();
  return json({ deleted: meta.changes });
});

// A one-shot self-check of this browser: the body names the caller's own subscription, so the other devices
// signed in to the same account stay quiet.
on("POST", "/api/push/test", async ({ req, env, email }) => {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) return error("push not configured", 409);
  const endpoint = asString((await readBody(req)).endpoint);
  if (!endpoint) return error("endpoint required");
  const sent = await sendPush(env, [email], t("push.title"), t("push.testBody"), "/", endpoint);
  return json({ sent: sent > 0 });
});

// One subscription is one browser: `browser` narrows the send to the caller's own device, for the self-check.
async function sendPush(env: Env, to: string[], title: string, body: string, url: string, browser?: string): Promise<number> {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT || !to.length) return 0;
  const { results } = await env.DB.prepare(
    `SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id IN (${to.map(() => "?").join(",")})${browser ? " AND endpoint = ?" : ""}`,
  )
    .bind(...to, ...(browser ? [browser] : []))
    .all<{ endpoint: string; p256dh: string; auth: string }>();
  const vapid = { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
  let sent = 0;
  await Promise.all(
    results.map(async (r) => {
      const sub = { endpoint: r.endpoint, expirationTime: null, keys: { p256dh: r.p256dh, auth: r.auth } };
      // The library rejects non-https; loopback is allowed only for local testing.
      const endpoint = env.DEV_EMAIL ? sub.endpoint.replace(/^http:\/\//, "https://") : sub.endpoint;
      const payload = await buildPushPayload(
        { data: JSON.stringify({ title, body, url }), options: { ttl: 3600 } },
        { ...sub, endpoint },
        vapid,
      ).catch((e) => {
        console.log("push payload failed", String(e));
        return null;
      });
      if (!payload) return;
      const res = await fetch(r.endpoint, payload).catch((e) => {
        console.log("push failed", r.endpoint.slice(0, 40), String(e));
        return null;
      });
      if (res?.ok) sent++;
      if (res && (res.status === 404 || res.status === 410)) {
        await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(r.endpoint).run();
      }
    }),
  );
  return sent;
}

const vnMinutesNow = (at = Date.now()) => {
  const d = new Date(at + VN_OFFSET_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

// No daily cap on either kind: every buzz is delivered. Only quiet hours hold one back, as a digest row.
async function notifyPartner(env: Env, owner: string, kind: "reaction" | "log", body: string, eventId: string) {
  const settings = await getSettings(env, owner);
  if (!(kind === "reaction" ? settings.react_enabled : settings.log_enabled)) return;

  const at = now();
  const minutes = vnMinutesNow();
  if (minutes < 8 * 60 || minutes >= 22 * 60) {
    await env.DB.prepare("INSERT INTO notifications (id, user_id, slot, sent_at) VALUES (?, ?, ?, ?)")
      .bind(uuid(), owner, `${kind}_digest`, at)
      .run();
    return;
  }

  const id = uuid();
  await env.DB.prepare("INSERT INTO notifications (id, user_id, slot, sent_at) VALUES (?, ?, ?, ?)")
    .bind(id, owner, kind, at)
    .run();
  const sent = await sendPush(env, [owner], t("push.title"), body, `/?event=${eventId}`);
  if (!sent) {
    // Undelivered: drop the record and hold it for the digest rather than pretending it was sent.
    await env.DB.prepare("DELETE FROM notifications WHERE id = ?").bind(id).run();
    await env.DB.prepare("INSERT INTO notifications (id, user_id, slot, sent_at) VALUES (?, ?, ?, ?)")
      .bind(uuid(), owner, `${kind}_digest`, at)
      .run();
    return;
  }
  await logEvent(env, owner, "notification_sent", { slot: kind });
}

// --- analytics (client-side names are an allowlist) --------------------------

const CLIENT_EVENTS = new Set(["app_open", "recap_shared", "notification_clicked"]);

on("POST", "/api/analytics", async ({ req, env, email }) => {
  const body = await readBody(req);
  const name = asString(body.name);
  if (!CLIENT_EVENTS.has(name)) return error("unknown event", 422);
  const props = body.props && typeof body.props === "object" ? JSON.stringify(body.props).slice(0, 500) : null;
  await env.DB.prepare("INSERT INTO analytics_events (user_id, name, props, created_at) VALUES (?, ?, ?, ?)")
    .bind(email, name, props, now())
    .run();
  return json({ ok: true }, 201);
});

// --- account -----------------------------------------------------------------

on("POST", "/api/export-request", async ({ req, env, email }) => {
  const user = await ensureUser(env, req, email);
  if (user.deleted_at) return error("account deleted", 403);
  const open = await env.DB.prepare("SELECT id FROM data_requests WHERE user_id = ? AND done_at IS NULL")
    .bind(email)
    .first<{ id: string }>();
  if (open) return json({ ok: true, duplicate: true });
  await env.DB.prepare("INSERT INTO data_requests (id, user_id, created_at) VALUES (?, ?, ?)")
    .bind(uuid(), email, now())
    .run();
  await logEvent(env, email, "export_requested", {});
  return json({ ok: true }, 201);
});

on("DELETE", "/api/account", async ({ req, env, email }) => {
  const body = await readBody(req);
  if (asString(body.confirm) !== "XOÁ") return error("confirmation required");
  const active = await activeCouple(env, email);
  const at = now();
  const statements = [
    env.DB.prepare("UPDATE users SET deleted_at = ? WHERE email = ?").bind(at, email),
    env.DB.prepare("INSERT OR REPLACE INTO deleted_identities (email, deleted_at) VALUES (?, ?)").bind(email, at),
    env.DB.prepare("DELETE FROM push_subscriptions WHERE user_id = ?").bind(email),
  ];
  if (active) {
    const other = active.members.find((m) => m.user_id !== email)?.user_id;
    statements.push(
      env.DB.prepare("UPDATE couples SET status = 'unpaired', unpaired_at = ? WHERE id = ?").bind(at, active.couple.id),
      env.DB.prepare("UPDATE couple_members SET active = 0 WHERE couple_id = ?").bind(active.couple.id),
    );
    if (other) {
      statements.push(
        env.DB.prepare(
          `DELETE FROM reactions WHERE (user_id = ? AND event_id IN (SELECT id FROM events WHERE user_id = ?))
             OR (user_id = ? AND event_id IN (SELECT id FROM events WHERE user_id = ?))`,
        ).bind(email, other, other, email),
      );
    }
  }
  await env.DB.batch(statements);
  await logEvent(env, email, "account_deleted", {});
  return json({ ok: true });
});

// --- cron --------------------------------------------------------------------

const sendDigests = async (env: Env) => {
  // Only quiet hours and failed deliveries leave held rows, and they stay until they land, so a push
  // failure costs a delay rather than a lost buzz.
  const { results: held } = await env.DB.prepare(
    "SELECT user_id, slot, count(*) AS n FROM notifications WHERE slot IN ('reaction_digest', 'log_digest') GROUP BY user_id, slot",
  ).all<{ user_id: string; slot: string; n: number }>();

  const perUser = new Map<string, { reactions: number; logs: number }>();
  for (const row of held) {
    let counts = perUser.get(row.user_id);
    if (!counts) perUser.set(row.user_id, (counts = { reactions: 0, logs: 0 }));
    if (row.slot === "reaction_digest") counts.reactions = row.n;
    else counts.logs = row.n;
  }

  for (const [userId, counts] of perUser) {
    // A toggle flipped off after the buzz was held must still silence it. Both off means no push at all.
    const settings = await getSettings(env, userId);
    const reactions = settings.react_enabled ? counts.reactions : 0;
    const logs = settings.log_enabled ? counts.logs : 0;
    const body = !reactions
      ? logs && t("push.logDigest", { n: logs })
      : !logs
        ? t("push.reactionDigest", { n: reactions })
        : t("push.digestBoth", { reactions, logs });

    if (body && (await sendPush(env, [userId], t("push.title"), body, "/"))) {
      await logEvent(env, userId, "notification_sent", { slot: "digest" });
    } else if (body) {
      continue; // undelivered: keep both rows for the next cron to retry
    }
    await env.DB.prepare("DELETE FROM notifications WHERE user_id = ? AND slot IN ('reaction_digest', 'log_digest')")
      .bind(userId)
      .run();
  }
};

const sendReminders = async (env: Env) => {
  const today = vnDate(now());
  const minutes = vnMinutesNow();
  const slotHour = Math.floor(minutes / 60);
  const hourStart = new Date(Date.parse(`${today}T${String(slotHour).padStart(2, "0")}:00:00+07:00`)).toISOString();
  // The window is a `HH:MM` pair, so the hour's own `HH:MM` decides who is inside it before any of their rows
  // leave D1. Both ends are zero-padded by the settings writer, which is what makes a text comparison an order.
  const hhmm = `${String(slotHour).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  const { results } = await env.DB.prepare(
    `SELECT s.user_id, s.window_start, s.window_end, s.interval_hours, s.max_per_day
     FROM settings s JOIN users u ON u.email = s.user_id
     WHERE s.remind_enabled = 1 AND u.deleted_at IS NULL
       AND ? >= s.window_start AND ? < s.window_end`,
  )
    .bind(hhmm, hhmm)
    .all<{
      user_id: string;
      window_start: string;
      window_end: string;
      interval_hours: number;
      max_per_day: number;
    }>();
  for (const s of results) {
    try {
      // A window the settings writer let through is canonical `HH:MM`; anything else is skipped here, not in SQL.
      const start = parseHm(s.window_start);
      const end = parseHm(s.window_end);
      if (start === null || end === null) continue;
      // The hour must sit on this user's own grid: 08:00–22:00 every 3h is 08, 11, 14, 17, 20.
      if ((slotHour * 60 - start) % (s.interval_hours * 60) !== 0) continue;
      // One reminder per grid hour even if the cron fires twice.
      const thisHour = await env.DB.prepare(
        "SELECT 1 AS x FROM notifications WHERE user_id = ? AND slot = 'reminder' AND sent_at >= ?",
      ).bind(s.user_id, hourStart).first();
      if (thisHour) continue;

      const { n } = (await env.DB.prepare(
        "SELECT count(*) AS n FROM notifications WHERE user_id = ? AND slot = 'reminder' AND sent_at >= ?",
      ).bind(s.user_id, dayStartUtc(today)).first<{ n: number }>()) ?? { n: 0 };
      if (n >= s.max_per_day) continue;

      const last = await env.DB.prepare(
        "SELECT logged_at FROM events WHERE user_id = ? AND deleted_at IS NULL ORDER BY logged_at DESC LIMIT 1",
      ).bind(s.user_id).first<{ logged_at: string }>();
      if (last && Date.now() - Date.parse(last.logged_at) < s.interval_hours * 3_600_000) continue;

      const body = t(`push.reminder${(hash32(s.user_id + today + slotHour) % REMINDER_COUNT) + 1}`);
      const sent = await sendPush(env, [s.user_id], t("push.title"), body, "/");
      if (sent) {
        await env.DB.prepare("INSERT INTO notifications (id, user_id, slot, sent_at) VALUES (?, ?, 'reminder', ?)")
          .bind(uuid(), s.user_id, now())
          .run();
        await logEvent(env, s.user_id, "notification_sent", { slot: "reminder" });
      }
    } catch (e) {
      console.log("reminder failed", s.user_id.slice(0, 3), String(e));
    }
  }
};

const settleAll = async (env: Env) => {
  const today = vnDate(now());
  const yesterday = addDays(today, -1);
  const { results } = await env.DB.prepare(
    "SELECT * FROM couples WHERE status = 'active'",
  ).all<CoupleRow>();
  for (const couple of results) {
    try {
      const { results: members } = await env.DB.prepare(
        `SELECT cm.user_id, u.name, cm.joined_at FROM couple_members cm JOIN users u ON u.email = cm.user_id
         WHERE cm.couple_id = ? AND cm.active = 1 ORDER BY cm.joined_at, cm.user_id`,
      ).bind(couple.id).all<Member>();
      if (members.length !== 2) continue;
      await settleCouple(env, couple, members, yesterday);
      const snap = await env.DB.prepare(
        "SELECT a_logged, b_logged, streak_value FROM streak_snapshots WHERE couple_id = ? AND local_date = ?",
      ).bind(couple.id, yesterday).first<{ a_logged: number; b_logged: number; streak_value: number }>();
      if (snap) {
        await logEvent(env, null, "streak_snapshot", {
          streak_value: snap.streak_value,
          a_logged: Boolean(snap.a_logged),
          b_logged: Boolean(snap.b_logged),
        });
      }
    } catch (e) {
      console.log("settle failed", couple.id.slice(0, 8), String(e));
    }
  }
};

// D2: soft deletes become real deletes after 30 days, including the events of an account that was deleted.
const purge = async (env: Env) => {
  const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString();
  await env.DB.prepare("DELETE FROM reactions WHERE event_id IN (SELECT id FROM events WHERE deleted_at IS NOT NULL AND deleted_at < ?)")
    .bind(cutoff)
    .run();
  await env.DB.prepare("DELETE FROM events WHERE deleted_at IS NOT NULL AND deleted_at < ?").bind(cutoff).run();
  await env.DB.prepare("DELETE FROM notifications WHERE sent_at < ?").bind(cutoff).run();
  // Analytics keeps the same window as every other row: it is the one table nothing else prunes.
  await env.DB.prepare("DELETE FROM analytics_events WHERE created_at < ?").bind(cutoff).run();
  const { results: gone } = await env.DB.prepare("SELECT email FROM users WHERE deleted_at IS NOT NULL AND deleted_at < ?")
    .bind(cutoff)
    .all<{ email: string }>();
  for (const user of gone) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM reactions WHERE user_id = ? OR event_id IN (SELECT id FROM events WHERE user_id = ?)")
        .bind(user.email, user.email),
      env.DB.prepare("DELETE FROM events WHERE user_id = ?").bind(user.email),
      env.DB.prepare("DELETE FROM couple_members WHERE user_id = ?").bind(user.email),
      env.DB.prepare("DELETE FROM invites WHERE from_user_id = ? OR accepted_by_user_id = ?").bind(user.email, user.email),
      env.DB.prepare("DELETE FROM settings WHERE user_id = ?").bind(user.email),
      env.DB.prepare("DELETE FROM notifications WHERE user_id = ?").bind(user.email),
      env.DB.prepare("DELETE FROM push_subscriptions WHERE user_id = ?").bind(user.email),
      env.DB.prepare("DELETE FROM analytics_events WHERE user_id = ?").bind(user.email),
      env.DB.prepare("DELETE FROM users WHERE email = ?").bind(user.email),
    ]);
  }
};

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const email = normEmail(req.headers.get("cf-access-authenticated-user-email")) || (env.DEV_EMAIL ? normEmail(env.DEV_EMAIL) : "");
    if (!email) return error("unauthenticated", 401);
    // A deleted identity stays out even after its row is purged; only /api/me may report the state.
    if (url.pathname !== "/api/me") {
      // The tombstone outlives the row it came from, so both are asked in one statement: one round trip, two
      // rows, and a missing row is as final as a deleted one.
      const gate = await env.DB.prepare(
        `SELECT (SELECT deleted_at FROM deleted_identities WHERE email = ?) AS tombstone,
                (SELECT deleted_at FROM users WHERE email = ?) AS account`,
      )
        .bind(email, email)
        .first<{ tombstone: string | null; account: string | null }>();
      if (gate?.tombstone || gate?.account) return error("account deleted", 403);
    }
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = url.pathname.match(r.re);
      if (m) return r.fn({ req, env, url, email, p: m.slice(1), ctx });
    }
    return error("not found", 404);
  },

  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    // Cron runs in UTC; every comment below states the Vietnam time it stands for.
    switch (event.cron) {
      case "59 16 * * *": // 23:59 VN: settle the day, then purge anything past its 30-day window
        ctx.waitUntil(settleAll(env).then(() => purge(env)));
        break;
      case "0 1 * * *": // 08:00 VN: one digest for the buzzes yesterday's cap and quiet hours held back
        ctx.waitUntil(sendDigests(env));
        break;
      case "0 * * * *": // every hour on the hour: each user's own window and interval decide the slots
        ctx.waitUntil(sendReminders(env));
        break;
      default:
        // An unknown cron still settles: it is the one operation that must not be skipped.
        ctx.waitUntil(settleAll(env));
    }
  },
};
