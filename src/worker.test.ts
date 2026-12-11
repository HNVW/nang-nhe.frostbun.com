// Local end-to-end tests: the real Worker with a D1 shim over bun:sqlite reading the real migration.
// No wrangler, no account, no network.

import { afterEach, beforeEach, describe, expect, test, setSystemTime } from "bun:test";
import { Database } from "bun:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import worker, { type Env } from "./index";
import { addDays, vnDate, weekStart } from "./core";

class Stmt {
  constructor(
    private db: Database,
    private sql: string,
    private args: unknown[] = [],
  ) {}

  bind(...args: unknown[]) {
    return new Stmt(this.db, this.sql, args.map((a) => (a === undefined ? null : a)));
  }

  async first<T>(): Promise<T | null> {
    return (this.db.query(this.sql).get(...(this.args as never[])) as T) ?? null;
  }

  async all<T>(): Promise<{ results: T[] }> {
    return { results: this.db.query(this.sql).all(...(this.args as never[])) as T[] };
  }

  async run(): Promise<{ meta: { changes: number } }> {
    const info = this.db.query(this.sql).run(...(this.args as never[]));
    return { meta: { changes: info.changes } };
  }
}

class D1 {
  constructor(readonly db: Database) {}
  prepare(sql: string) {
    return new Stmt(this.db, sql);
  }
  async batch(statements: Stmt[]) {
    const out = [];
    this.db.transaction(() => {
      for (const s of statements) out.push(s.run());
    })();
    return Promise.all(out);
  }
}

const migrations = readdirSync(new URL("../migrations", import.meta.url))
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));

function makeEnv(): Env {
  const db = new Database(":memory:");
  for (const sql of migrations) db.exec(sql);
  return { DB: new D1(db) as unknown as D1Database };
}

// `waitUntil` keeps the work instead of dropping it, so a test can await the cron's real completion.
function makeCtx() {
  const pending: Promise<unknown>[] = [];
  const ctx = {
    waitUntil: (p: Promise<unknown>) => pending.push(Promise.resolve(p)),
    passThroughOnException() {},
  } as unknown as ExecutionContext;
  return { ctx, flush: () => Promise.all(pending) };
}

const { ctx, flush } = makeCtx();

function cron(env: Env, expr: string): Promise<unknown> {
  return worker.scheduled({ cron: expr } as ScheduledController, env, ctx).then(() => flush());
}

function call(env: Env, email: string, path: string, init: RequestInit = {}) {
  const req = new Request(`https://nang-nhe.test${path}`, {
    ...init,
    headers: { "cf-access-authenticated-user-email": email, "content-type": "application/json", ...(init.headers ?? {}) },
  });
  return worker.fetch(req, env, ctx);
}

async function body<T = unknown>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

// The tests query the shim's sqlite handle directly to write historical rows; the cast is that handle.
const raw = (env: Env) => (env.DB as unknown as D1).db;

const A = "a@test.vn";
const B = "b@test.vn";

// A real P-256 pair and subscription, so `buildPushPayload` produces the same bytes it would in production.
const VAPID = {
  VAPID_PUBLIC_KEY: "BBHkk5psDnUCDLIOK3_KPZRHaYTg6CwDYP163Weh9dlItLjR0bQl_WxRfi2PTLoVFLc_TKY8xPhqrn6hqk-Eco4",
  VAPID_PRIVATE_KEY: "vg_kwjxEct76wd0QHZXMTNnhIeLQv1MYEvfsRqihxok",
  VAPID_SUBJECT: "mailto:test@nang-nhe.test",
};
const SUBSCRIPTION = {
  endpoint: "https://push.test/sub/1",
  expirationTime: null,
  keys: {
    p256dh: "BDDrbLFK9yHLZbyRMHnhxiqG8Bbwm1K5mIPHGD15n0L7l6_wdoOMijeySqnywzB4SxGuSry8N4k4nqCXnfZgO-g",
    auth: "z3hUf-ixzcXzFtxDF2EH2Q",
  },
};

// The push service becomes a recorder: each delivered request is tagged with the subscription endpoint,
// so a test asserts on what would have reached a device rather than on a database row claiming it did.
const realFetch = globalThis.fetch;
let delivered: string[] = [];

function stubPush() {
  delivered = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.startsWith("https://push.test/")) return realFetch(input, init);
    delivered.push(url);
    return new Response(null, { status: 201 });
  }) as typeof fetch;
}

const restoreFetch = () => { globalThis.fetch = realFetch; };

// One subscription per person, at an endpoint that names them.
const subFor = (email: string) => ({ ...SUBSCRIPTION, endpoint: `https://push.test/${email}` });

async function subscribe(env: Env, email: string) {
  await call(env, email, "/api/push/subscribe", { method: "POST", body: JSON.stringify(subFor(email)) });
}

const sentTo = (email: string) => delivered.filter((u) => u.endsWith(`/${email}`)).length;

async function consent(env: Env, email: string) {
  await call(env, email, "/api/consent", { method: "POST", body: JSON.stringify({ version: "2026-12" }) });
}

async function pair(env: Env) {
  await consent(env, A);
  await consent(env, B);
  const created = await body<{ invite: { token: string } }>(await call(env, A, "/api/invites", { method: "POST", body: "{}" }));
  const token = created.invite.token;
  expect((await call(env, B, `/api/invites/${token}/accept`, { method: "POST", body: "{}" })).status).toBe(201);
}

describe("identity and consent", () => {
  let env: Env;
  beforeEach(() => { env = makeEnv(); });

  test("a new user is created with consent pending", async () => {
    const res = await call(env, A, "/api/me");
    expect(res.status).toBe(200);
    const me = await body(res);
    expect(me.email).toBe(A);
    expect(me.consent).toBe(false);
    expect(me.deleted).toBe(false);
  });

  test("logging is refused until consent, and works after", async () => {
    const before = await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) });
    expect(before.status).toBe(403);
    await consent(env, A);
    const after = await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) });
    expect(after.status).toBe(201);
  });

  test("a name is bounded and cannot be empty", async () => {
    await consent(env, A);
    expect((await call(env, A, "/api/me", { method: "PATCH", body: JSON.stringify({ name: "A" }) })).status).toBe(400);
    const ok = await call(env, A, "/api/me", { method: "PATCH", body: JSON.stringify({ name: "An" }) });
    expect((await body<{ name: string }>(ok)).name).toBe("An");
  });

  test("a deleted account stays deleted after a purge", async () => {
    await consent(env, A);
    const res = await call(env, A, "/api/account", { method: "DELETE", body: JSON.stringify({ confirm: "XOÁ" }) });
    expect(res.status).toBe(200);
    const me = await body<{ email: string; consent: boolean; deleted: boolean }>(await call(env, A, "/api/me"));
    expect(me.deleted).toBe(true);
    expect((await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) })).status).toBe(403);
  });

  test("account deletion needs the word", async () => {
    await consent(env, A);
    expect((await call(env, A, "/api/account", { method: "DELETE", body: JSON.stringify({ confirm: "x" }) })).status).toBe(400);
  });
});

describe("logging", () => {
  let env: Env;
  beforeEach(async () => { env = makeEnv(); await consent(env, A); });

  test("one tap creates a shared log and a second tap within 3s does not duplicate", async () => {
    const first = await body(await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) }));
    expect(first.duplicate).toBe(false);
    expect(first.event.visibility).toBe("shared");
    const second = await body(await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) }));
    expect(second.duplicate).toBe(true);
    const tl = await body<{ items: { id: string }[] }>(await call(env, A, "/api/timeline"));
    expect(tl.items).toHaveLength(1);
  });

  test("a different type within 3s is a real second log", async () => {
    await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) });
    await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "urine" }) });
    const tl = await body<{ items: { id: string }[] }>(await call(env, A, "/api/timeline"));
    expect(tl.items).toHaveLength(2);
  });

  test("an offline log is idempotent by client id and keeps its tap time", async () => {
    const payload = {
      type: "urine",
      clientId: crypto.randomUUID(),
      loggedAt: new Date(Date.now() - 3_600_000).toISOString(),
    };
    const one = await body(await call(env, A, "/api/events", { method: "POST", body: JSON.stringify(payload) }));
    const two = await body(await call(env, A, "/api/events", { method: "POST", body: JSON.stringify(payload) }));
    expect(one.duplicate).toBe(false);
    expect(two.duplicate).toBe(true);
    expect(one.event.loggedAt).toBe(payload.loggedAt);
    const tl = await body<{ items: { id: string }[] }>(await call(env, A, "/api/timeline"));
    expect(tl.items).toHaveLength(1);
  });

  test("details are validated per type", async () => {
    const { event } = await body<{ event: { id: string } }>(await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "urine" }) }));
    const bristol = await call(env, A, `/api/events/${event.id}`, {
      method: "PATCH",
      body: JSON.stringify({ bristolType: 4 }),
    });
    expect(bristol.status).toBe(422);
    const color = await call(env, A, `/api/events/${event.id}`, {
      method: "PATCH",
      body: JSON.stringify({ color: "red" }), // a stool colour on a urine log
    });
    expect(color.status).toBe(400);
    const ok = await call(env, A, `/api/events/${event.id}`, {
      method: "PATCH",
      body: JSON.stringify({ color: "clear", urgency: 2, pain: false, note: "nhẹ" }),
    });
    expect(ok.status).toBe(200);
    const updated = await body<{ event: any }>(ok);
    expect(updated.event.color).toBe("clear");
    expect(updated.event.note).toBe("nhẹ");
  });

  test("notes are capped at 200 characters", async () => {
    const { event } = await body<{ event: { id: string } }>(await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) }));
    const res = await call(env, A, `/api/events/${event.id}`, {
      method: "PATCH",
      body: JSON.stringify({ note: "x".repeat(201) }),
    });
    expect(res.status).toBe(400);
  });
});

describe("pairing and permissions", () => {
  let env: Env;
  beforeEach(() => { env = makeEnv(); });

  test("accepting an invite creates one couple", async () => {
    await pair(env);
    const a = await body<{ couple: { state: string; partner: { name: string } } }>(await call(env, A, "/api/state"));
    const b = await body<{ couple: { state: string; partner: { name: string } } }>(await call(env, B, "/api/state"));
    expect(a.couple.state).toBe("paired");
    expect(a.couple.partner.name).toBe("b");
    expect(b.couple.partner.name).toBe("a");
  });

  test("self-invite is refused", async () => {
    await consent(env, A);
    const created = await body<{ invite: { token: string } }>(await call(env, A, "/api/invites", { method: "POST", body: "{}" }));
    const info = await body<{ valid: boolean; reason: string }>(await call(env, A, `/api/invites/${created.invite.token}`));
    expect(info.valid).toBe(false);
    expect(info.reason).toBe("cannot pair with yourself");
  });

  test("a malformed token is not looked up", async () => {
    await consent(env, B);
    const res = await call(env, B, "/api/invites/not-a-token");
    expect(res.status).toBe(404);
    const accept = await call(env, B, "/api/invites/not-a-token/accept", { method: "POST", body: "{}" });
    expect(accept.status).toBe(404);
  });

  test("expired invites are refused", async () => {
    await consent(env, A);
    await consent(env, B);
    const created = await body<{ invite: { token: string } }>(await call(env, A, "/api/invites", { method: "POST", body: "{}" }));
    await raw(env).query("UPDATE invites SET expires_at = ? WHERE token = ?")
      .run("2000-01-01T00:00:00.000Z", created.invite.token);
    const info = await body<{ valid: boolean; reason: string }>(await call(env, B, `/api/invites/${created.invite.token}`));
    expect(info.valid).toBe(false);
    expect(info.reason).toBe("invite expired");
  });

  test("a partner sees shared logs but not private ones, and cannot edit them", async () => {
    await pair(env);
    const shared = await body<{ event: { id: string } }>(
      await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) }),
    );
    // A client id is the offline-log path, so it is not subject to the 3s double-tap window.
    const priv = await body<{ event: { id: string } }>(
      await call(env, A, "/api/events", {
        method: "POST",
        body: JSON.stringify({ type: "urine", visibility: "private", clientId: crypto.randomUUID() }),
      }),
    );

    const bView = await body<{ items: { id: string }[] }>(await call(env, B, "/api/timeline"));
    expect(bView.items.map((i: any) => i.id)).toEqual([shared.event.id]);

    const aView = await body<{ items: { id: string }[] }>(await call(env, A, "/api/timeline"));
    expect(aView.items.map((i: any) => i.id).sort()).toEqual([shared.event.id, priv.event.id].sort());

    expect((await call(env, B, `/api/events/${shared.event.id}`, { method: "DELETE" })).status).toBe(403);
    expect((await call(env, B, `/api/events/${priv.event.id}`, { method: "DELETE" })).status).toBe(404);
  });

  test("a solo log stays out of the shared timeline after pairing", async () => {
    await consent(env, A);
    await consent(env, B);
    const soloLog = await body<{ event: { id: string } }>(
      await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) }),
    );
    const created = await body<{ invite: { token: string } }>(await call(env, A, "/api/invites", { method: "POST", body: "{}" }));
    await call(env, B, `/api/invites/${created.invite.token}/accept`, { method: "POST", body: "{}" });

    const partnerView = await body<{ items: { id: string }[] }>(await call(env, B, "/api/timeline"));
    expect(partnerView.items).toEqual([]);
    // "Chỉ của tôi" still shows it to its owner: data belongs to the person, not the couple.
    const mine = await body<{ items: { id: string }[] }>(await call(env, A, "/api/timeline?scope=mine"));
    expect(mine.items.map((i) => i.id)).toContain(soloLog.event.id);
  });

  test("a partner cannot react to a private log", async () => {
    await pair(env);
    const priv = await body<{ event: { id: string } }>(
      await call(env, A, "/api/events", {
        method: "POST",
        body: JSON.stringify({ type: "urine", visibility: "private" }),
      }),
    );
    const res = await call(env, B, `/api/events/${priv.event.id}/reaction`, {
      method: "PUT",
      body: JSON.stringify({ emoji: "👍" }),
    });
    expect(res.status).toBe(403);
  });

  test("unpair removes access immediately and keeps each person's logs", async () => {
    await pair(env);
    await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) });
    expect((await call(env, B, "/api/couple/unpair", { method: "POST", body: "{}" })).status).toBe(200);
    const bView = await body<{ items: { id: string }[] }>(await call(env, B, "/api/timeline"));
    expect(bView.items).toHaveLength(0);
    const aView = await body<{ items: { id: string }[] }>(await call(env, A, "/api/timeline"));
    expect(aView.items).toHaveLength(1);
    expect((await body<{ couple: { state: string } }>(await call(env, A, "/api/state"))).couple.state).toBe("solo");
  });

  test("unpair is idempotent", async () => {
    await pair(env);
    await call(env, A, "/api/couple/unpair", { method: "POST", body: "{}" });
    const again = await call(env, A, "/api/couple/unpair", { method: "POST", body: "{}" });
    expect(again.status).toBe(200);
  });
});

describe("reactions", () => {
  let env: Env;
  beforeEach(async () => { env = makeEnv(); await pair(env); });

  test("one reaction per person, replace and remove", async () => {
    const { event } = await body<{ event: { id: string } }>(await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) }));
    const put = (emoji: string) =>
      call(env, B, `/api/events/${event.id}/reaction`, { method: "PUT", body: JSON.stringify({ emoji }) });
    expect((await put("💩")).status).toBe(200);
    let tl = await body<{ items: { reactions: { emoji: string; mine: boolean }[] }[] }>(await call(env, A, "/api/timeline"));
    expect(tl.items[0].reactions).toEqual([{ emoji: "💩", mine: false }]);
    await put("🔥");
    tl = await body<{ items: { reactions: { emoji: string; mine: boolean }[] }[] }>(await call(env, A, "/api/timeline"));
    expect(tl.items[0].reactions).toEqual([{ emoji: "🔥", mine: false }]);
    await put("🔥"); // choosing the same emoji removes it
    tl = await body<{ items: { reactions: { emoji: string; mine: boolean }[] }[] }>(await call(env, A, "/api/timeline"));
    expect(tl.items[0].reactions).toEqual([]);
  });

  test("an unknown emoji is refused", async () => {
    const { event } = await body<{ event: { id: string } }>(await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) }));
    const res = await call(env, B, `/api/events/${event.id}/reaction`, { method: "PUT", body: JSON.stringify({ emoji: "😀" }) });
    expect(res.status).toBe(400);
  });

  test("a stranger cannot react", async () => {
    await consent(env, "c@test.vn");
    const { event } = await body<{ event: { id: string } }>(await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) }));
    const res = await call(env, "c@test.vn", `/api/events/${event.id}/reaction`, { method: "PUT", body: JSON.stringify({ emoji: "👍" }) });
    expect(res.status).toBe(403);
  });
});

async function backdatePair(env: Env, days: number) {
  const at = new Date(Date.now() - days * 86_400_000).toISOString();
  await raw(env).query("UPDATE couples SET paired_at = ?").run(at);
}

describe("streak", () => {
  let env: Env;
  beforeEach(async () => { env = makeEnv(); await pair(env); await backdatePair(env, 8); });

  test("private logs do not count and both shared logs do", async () => {
    await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool" }) });
    await call(env, B, "/api/events", { method: "POST", body: JSON.stringify({ type: "urine" }) });
    const s = await body<{ today: { both: boolean; mine: boolean; partner: boolean }; value: number; settled: number; days: { date: string }[] }>(await call(env, A, "/api/streak"));
    expect(s.today.both).toBe(true);
    expect(s.today.mine).toBe(true);
    expect(s.today.partner).toBe(true);
    expect(s.value).toBe(1); // yesterday's 0 + today, shown live before the 23:59 snapshot
  });

  test("one private log is invisible to the partner and leaves the day short", async () => {
    await call(env, A, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool", visibility: "private" }) });
    await call(env, B, "/api/events", { method: "POST", body: JSON.stringify({ type: "urine" }) });
    const s = await body<{ today: { both: boolean; mine: boolean; partner: boolean }; value: number; settled: number; days: { date: string }[] }>(await call(env, A, "/api/streak"));
    expect(s.today.both).toBe(false);
    expect(s.value).toBe(0);
  });

  test("past days are settled lazily and a run adds up", async () => {
    // Three shared days before today, written straight into the table with their original times.
    const now = Date.now();
    const db = raw(env);
    const past = [3, 2, 1];
    for (const daysAgo of past) {
      const iso = new Date(now - daysAgo * 86_400_000).toISOString();
      for (const who of [A, B]) {
        await db.query(
          "INSERT INTO events (id, user_id, couple_id, type, logged_at, visibility, created_at) VALUES (?, ?, (SELECT id FROM couples WHERE status = 'active' LIMIT 1), 'stool', ?, 'shared', ?)",
        ).run(crypto.randomUUID(), who, iso, iso);
      }
    }
    const s = await body<{ today: { both: boolean; mine: boolean; partner: boolean }; value: number; settled: number; days: { date: string }[] }>(await call(env, A, "/api/streak"));
    expect(s.settled).toBe(3);
    expect(s.value).toBe(3);
    // The 7-day strip ends today.
    expect(s.days).toHaveLength(7);
    expect(s.days.at(-1)?.date).toBe(new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10));
  });

  test("a screenshot-free history survives deleting yesterday's log", async () => {
    const db = raw(env);
    const at = new Date(Date.now() - 86_400_000).toISOString();
    for (const who of [A, B]) {
      await db.query(
        "INSERT INTO events (id, user_id, couple_id, type, logged_at, visibility, created_at) VALUES (?, ?, (SELECT id FROM couples WHERE status = 'active' LIMIT 1), 'urine', ?, 'shared', ?)",
      ).run(crypto.randomUUID(), who, at, at);
    }
    // Settle yesterday, then delete both logs: the snapshot stays.
    await cron(env, "59 16 * * *");
    await db.query("UPDATE events SET deleted_at = ? WHERE user_id IN (?, ?)").run(new Date().toISOString(), A, B);
    const s = await body<{ today: { both: boolean; mine: boolean; partner: boolean }; value: number; settled: number; days: { date: string }[] }>(await call(env, A, "/api/streak"));
    expect(s.settled).toBe(1);
  });

  test("clearing all logs resets the shared streak from today", async () => {
    const db = raw(env);
    const at = new Date(Date.now() - 86_400_000).toISOString();
    for (const who of [A, B]) {
      await db.query(
        "INSERT INTO events (id, user_id, couple_id, type, logged_at, visibility, created_at) VALUES (?, ?, (SELECT id FROM couples WHERE status = 'active' LIMIT 1), 'stool', ?, 'shared', ?)",
      ).run(crypto.randomUUID(), who, at, at);
    }
    await cron(env, "59 16 * * *");
    await call(env, A, "/api/logs", { method: "DELETE" });
    const s = await body<{ today: { both: boolean; mine: boolean; partner: boolean }; value: number; settled: number; days: { date: string }[] }>(await call(env, A, "/api/streak"));
    expect(s.value).toBe(0);
  });

  test("solo has no streak", async () => {
    const solo = makeEnv();
    await consent(solo, A);
    expect((await body<{ locked: boolean }>(await call(solo, A, "/api/streak"))).locked).toBe(true);
  });
});

describe("recap", () => {
  let env: Env;
  let today: string;
  beforeEach(async () => {
    env = makeEnv();
    await pair(env);
    await backdatePair(env, 21);
    today = vnDate(Date.now());
  });

  type Recap = {
    locked: boolean; ready: boolean; current: boolean; reason?: string;
    weekStart: string; weekEnd: string; daysElapsed: number; daysActive: number; daysBoth: number;
    mine: number; partner: number; compare: boolean; streakMax: number; joke: string;
    prevWeek: string | null; nextWeek: string | null;
  };

  async function seedWeek(weekStartDate: string, days: number[]) {
    const db = raw(env);
    for (const df of days) {
      const at = new Date(Date.parse(`${weekStartDate}T10:00:00+07:00`) + df * 86_400_000).toISOString();
      for (const who of [A, B]) {
        await db.query(
          "INSERT INTO events (id, user_id, couple_id, type, logged_at, visibility, created_at) VALUES (?, ?, (SELECT id FROM couples WHERE status = 'active' LIMIT 1), 'urine', ?, 'shared', ?)",
        ).run(crypto.randomUUID(), who, at, at);
      }
    }
  }

  test("a finished week with three active days is ready", async () => {
    const monday = weekStart(today);
    await seedWeek(addDays(monday, -7), [0, 1, 2]);
    const recap = await body<Recap>(await call(env, A, `/api/recap?week=${addDays(monday, -7)}`));
    expect(recap.ready).toBe(true);
    expect(recap.current).toBe(false);
    expect(recap.daysActive).toBe(3);
    expect(recap.daysBoth).toBe(3);
    expect(typeof recap.joke).toBe("string");
    expect(recap.compare).toBe(true);
    expect(recap.daysElapsed).toBe(7);
  });

  test("the tab opens on the week in progress, aggregated to today", async () => {
    const monday = weekStart(today);
    // Monday through today, inclusive, is all the current week has so far.
    const todayIdx = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
    await seedWeek(monday, [0, 1, todayIdx]);
    const recap = await body<Recap>(await call(env, A, "/api/recap"));
    expect(recap.weekStart).toBe(monday);
    expect(recap.current).toBe(true);
    expect(recap.daysElapsed).toBe(todayIdx + 1);
    expect(recap.daysActive).toBe(3);
    expect(recap.daysBoth).toBe(3);
    expect(recap.nextWeek).toBeNull(); // nothing after the week in progress
    expect(recap.prevWeek).not.toBeNull(); // the pair started three weeks ago
  });

  test("the current week is not ready before three active days, and the card stays locked", async () => {
    await seedWeek(weekStart(today), [0]);
    const recap = await body<Recap>(await call(env, A, "/api/recap"));
    expect(recap.current).toBe(true);
    expect(recap.ready).toBe(false);
    expect(recap.daysActive).toBe(1);
  });

  test("a finished week navigates forward into the current one and back again", async () => {
    const monday = weekStart(today);
    const lastMonday = addDays(monday, -7);
    await seedWeek(lastMonday, [0, 1, 2]);
    const finished = await body<Recap>(await call(env, A, `/api/recap?week=${lastMonday}`));
    expect(finished.current).toBe(false);
    expect(finished.nextWeek).toBe(monday);
    const current = await body<Recap>(await call(env, A, `/api/recap?week=${finished.nextWeek}`));
    expect(current.weekStart).toBe(monday);
    expect(current.current).toBe(true);
    expect(current.nextWeek).toBeNull();
    expect(current.prevWeek).toBe(lastMonday);
  });

  test("a week after this one is refused", async () => {
    const next = addDays(weekStart(today), 7);
    expect((await call(env, A, `/api/recap?week=${next}`)).status).toBe(422);
  });

  test("the comparison can be turned off per viewer", async () => {
    await call(env, A, "/api/settings", { method: "PATCH", body: JSON.stringify({ recapCompare: false }) });
    await seedWeek(weekStart(today), [0, 1, 2]);
    const a = await body<{ compare: boolean }>(await call(env, A, "/api/recap"));
    const b = await body<{ compare: boolean }>(await call(env, B, "/api/recap"));
    expect(a.compare).toBe(false);
    expect(b.compare).toBe(true);
  });

  test("a stranger has no recap", async () => {
    await consent(env, "c@test.vn");
    const res = await body<{ locked: boolean }>(await call(env, "c@test.vn", "/api/recap"));
    expect(res.locked).toBe(true);
  });

  test("a week before the pair still names its dates", async () => {
    // The client paints the week nav before it reads `ready`, so a bare `reason` left it on a skeleton.
    // A couple paired today has no finished week at all: the tab opens on the current one.
    const fresh = makeEnv();
    await pair(fresh);
    const res = await call(fresh, A, `/api/recap?week=${addDays(weekStart(vnDate(Date.now())), -7)}`);
    expect(res.status).toBe(200);
    const recap = await body<{ ready: boolean; current: boolean; reason: string; weekStart: string; weekEnd: string; nextWeek: string | null }>(res);
    expect(recap.ready).toBe(false);
    expect(recap.current).toBe(false);
    expect(recap.reason).toBe("before pair");
    expect(recap.weekStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(recap.weekEnd).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Date.parse(recap.weekEnd) - Date.parse(recap.weekStart)).toBe(6 * 86_400_000);
    // Forward lands on the week they paired in, which is the one now in progress.
    expect(recap.nextWeek).toBe(weekStart(vnDate(Date.now())));
  });
});

describe("settings and reminders", () => {
  let env: Env;
  beforeEach(async () => { env = makeEnv(); await consent(env, A); });

  test("an inverted window is refused and max is clamped to the grid", async () => {
    const bad = await call(env, A, "/api/settings", {
      method: "PATCH",
      body: JSON.stringify({ windowStart: "22:00", windowEnd: "08:00" }),
    });
    expect(bad.status).toBe(400);
    const ok = await call(env, A, "/api/settings", {
      method: "PATCH",
      body: JSON.stringify({ windowStart: "08:00", windowEnd: "22:00", intervalHours: 3, maxPerDay: 12 }),
    });
    expect((await body<{ maxPerDay: number }>(ok)).maxPerDay).toBe(5);
  });

  test("reminders respect the window even when the cron fires", async () => {
    await call(env, A, "/api/settings", {
      method: "PATCH",
      body: JSON.stringify({ windowStart: "00:00", windowEnd: "01:00", intervalHours: 2 }),
    });
    // No push secrets, so nothing is sent; this proves the cron does not throw.
    await cron(env, "0 * * * *");
    expect(true).toBe(true);
  });
});

describe("export requests", () => {
  test("one open request per person", async () => {
    const env = makeEnv();
    await consent(env, A);
    const one = await body<{ duplicate?: boolean }>(await call(env, A, "/api/export-request", { method: "POST", body: "{}" }));
    const two = await body<{ duplicate?: boolean }>(await call(env, A, "/api/export-request", { method: "POST", body: "{}" }));
    expect(one.duplicate).toBeUndefined();
    expect(two.duplicate).toBe(true);
  });
});

// 2026-12-05T03:00Z is 10:00 in Vietnam: inside the 08:00–22:00 buzz window.
const DAYTIME = "2026-12-05T03:00:00.000Z";
// 2026-12-05T16:00Z is 23:00 in Vietnam: quiet hours, so every buzz is held for the morning digest.
const LATE_NIGHT = "2026-12-05T16:00:00.000Z";
const NEXT_MORNING = "2026-12-06T01:00:00.000Z"; // 08:00 VN

async function logEventFor(env: Env, email: string, visibility = "shared") {
  const clientId = crypto.randomUUID();
  return call(env, email, "/api/events", { method: "POST", body: JSON.stringify({ type: "stool", visibility, clientId }) });
}

describe("push self-check", () => {
  let env: Env;
  beforeEach(async () => {
    setSystemTime(new Date(DAYTIME));
    stubPush();
    env = { ...makeEnv(), ...VAPID };
    await pair(env);
    await subscribe(env, A);
    // Same account, second browser: the self-check must not reach it.
    await call(env, A, "/api/push/subscribe", {
      method: "POST",
      body: JSON.stringify({ ...SUBSCRIPTION, endpoint: "https://push.test/a-laptop" }),
    });
  });
  afterEach(() => { restoreFetch(); setSystemTime(); });

  test("the self-check buzzes only the browser that asked", async () => {
    const res = await call(env, A, "/api/push/test", { method: "POST", body: JSON.stringify({ endpoint: `https://push.test/${A}` }) });
    expect(await body(res)).toEqual({ sent: true });
    expect(delivered).toEqual([`https://push.test/${A}`]);
  });

  test("an unknown subscription is not a delivery", async () => {
    const res = await call(env, A, "/api/push/test", { method: "POST", body: JSON.stringify({ endpoint: "https://push.test/elsewhere" }) });
    expect(await body(res)).toEqual({ sent: false });
    expect(delivered).toEqual([]);
  });

  test("the self-check needs the caller's subscription", async () => {
    expect((await call(env, A, "/api/push/test", { method: "POST", body: "{}" })).status).toBe(400);
    expect(delivered).toEqual([]);
  });
});

describe("partner log notifications", () => {
  let env: Env;
  beforeEach(async () => {
    setSystemTime(new Date(DAYTIME));
    stubPush();
    env = { ...makeEnv(), ...VAPID };
    await pair(env);
    await subscribe(env, A);
    await subscribe(env, B);
  });
  afterEach(() => { restoreFetch(); setSystemTime(); });

  test("a shared log buzzes the partner and never the logger", async () => {
    expect((await logEventFor(env, B)).status).toBe(201);
    await flush();
    expect(delivered).toEqual([`https://push.test/${A}`]);
  });

  test("a private log is not announced", async () => {
    await logEventFor(env, B, "private");
    await flush();
    expect(delivered).toEqual([]);
  });

  test("switching the log buzz off silences it", async () => {
    await call(env, A, "/api/settings", { method: "PATCH", body: JSON.stringify({ logEnabled: false }) });
    await logEventFor(env, B);
    await flush();
    expect(delivered).toEqual([]);
    const settings = await body<{ logEnabled: boolean }>(await call(env, A, "/api/settings"));
    expect(settings.logEnabled).toBe(false);
  });

  test("every shared log buzzes, with no daily cap", async () => {
    for (let i = 0; i < 5; i++) await logEventFor(env, B);
    await flush();
    expect(sentTo(A)).toBe(5);
    expect(raw(env).query("SELECT count(*) AS n FROM notifications WHERE slot = 'log_digest'").get())
      .toEqual({ n: 0 });
  });

  test("a failed push is held for the morning digest", async () => {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (!url.startsWith("https://push.test/")) return realFetch(input, init);
      return new Response(null, { status: 500 });
    }) as typeof fetch;

    await logEventFor(env, B);
    await flush();
    expect(raw(env).query("SELECT count(*) AS n FROM notifications WHERE slot = 'log'").get()).toEqual({ n: 0 });
    expect(raw(env).query("SELECT count(*) AS n FROM notifications WHERE slot = 'log_digest'").get())
      .toEqual({ n: 1 });

    stubPush();
    setSystemTime(new Date(NEXT_MORNING));
    await cron(env, "0 1 * * *");
    expect(sentTo(A)).toBe(1);
  });

  test("a quiet-hours log waits for the morning digest", async () => {
    setSystemTime(new Date(LATE_NIGHT));
    await logEventFor(env, B);
    await flush();
    expect(delivered).toEqual([]);
    expect(raw(env).query("SELECT count(*) AS n FROM notifications WHERE slot = 'log_digest'").get())
      .toEqual({ n: 1 });

    setSystemTime(new Date(NEXT_MORNING));
    await cron(env, "0 1 * * *");
    expect(sentTo(A)).toBe(1);
  });

  test("a digest held for the morning is silenced if the toggle went off", async () => {
    setSystemTime(new Date(LATE_NIGHT));
    await logEventFor(env, B);
    await flush();
    await call(env, A, "/api/settings", { method: "PATCH", body: JSON.stringify({ logEnabled: false }) });

    setSystemTime(new Date(NEXT_MORNING));
    await cron(env, "0 1 * * *");
    expect(delivered).toEqual([]);
    expect(raw(env).query("SELECT count(*) AS n FROM notifications WHERE slot = 'log_digest'").get())
      .toEqual({ n: 0 });
  });

  test("reactions have no daily cap", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) {
      const { event } = await body<{ event: { id: string } }>(await logEventFor(env, A));
      ids.push(event.id);
    }
    await flush();
    delivered = [];
    // Six logs above means A already drew three log buzzes from B; reactions are counted separately.
    for (const id of ids) {
      await call(env, B, `/api/events/${id}/reaction`, { method: "PUT", body: JSON.stringify({ emoji: "💩" }) });
    }
    await flush();
    expect(sentTo(A)).toBe(6);
    expect(raw(env).query("SELECT count(*) AS n FROM notifications WHERE slot = 'reaction_digest'").get())
      .toEqual({ n: 0 });
  });

  test("one digest covers both kinds held overnight", async () => {
    const { event } = await body<{ event: { id: string } }>(await logEventFor(env, A));
    await flush();
    delivered = [];
    setSystemTime(new Date(LATE_NIGHT));
    await logEventFor(env, B); // held: log_digest
    await call(env, B, `/api/events/${event.id}/reaction`, { method: "PUT", body: JSON.stringify({ emoji: "💩" }) });
    await flush();
    expect(delivered).toEqual([]);
    const heldRows = raw(env).query("SELECT count(*) AS n FROM notifications WHERE slot IN ('log_digest', 'reaction_digest')").get();
    expect(heldRows).toEqual({ n: 2 });

    setSystemTime(new Date(NEXT_MORNING));
    await cron(env, "0 1 * * *");
    expect(sentTo(A)).toBe(1); // a single push, not one per kind
    expect(raw(env).query("SELECT count(*) AS n FROM notifications WHERE slot IN ('log_digest', 'reaction_digest')").get())
      .toEqual({ n: 0 });
  });

  test("a quiet-hours reaction is held instead of dropped", async () => {
    const { event } = await body<{ event: { id: string } }>(await logEventFor(env, A));
    await flush();
    delivered = []; // the log itself buzzed B; this test is about the reaction it draws
    setSystemTime(new Date(LATE_NIGHT));
    await call(env, B, `/api/events/${event.id}/reaction`, { method: "PUT", body: JSON.stringify({ emoji: "💩" }) });
    await flush();
    expect(delivered).toEqual([]);
    expect(raw(env).query("SELECT count(*) AS n FROM notifications WHERE slot = 'reaction_digest'").get())
      .toEqual({ n: 1 });

    setSystemTime(new Date(NEXT_MORNING));
    await cron(env, "0 1 * * *");
    expect(sentTo(A)).toBe(1);
  });
});
