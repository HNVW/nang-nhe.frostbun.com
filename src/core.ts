// Pure logic with no Worker or D1 dependency: dates in Vietnam time and the streak recurrence.
// `src/index.ts` uses these; `src/core.test.ts` pins them.

export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

/** The Vietnam calendar date (UTC+7) that an instant belongs to, as `YYYY-MM-DD`. */
export const vnDate = (input: number | string | Date): string =>
  new Date(new Date(input).getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);

/** Calendar date arithmetic on `YYYY-MM-DD`, independent of the process timezone. */
export const addDays = (date: string, n: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** The first instant of a Vietnam day, as a UTC ISO timestamp. */
export const dayStartUtc = (date: string): string => new Date(`${date}T00:00:00+07:00`).toISOString();

/** Monday of the week containing `date`. */
export const weekStart = (date: string): string => {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, -((dow + 6) % 7));
};

/** Small deterministic integer for picking a joke or reminder copy. */
export const hash32 = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** Minutes since midnight for `HH:MM`, or null when the string is not a valid time. */
export const parseHm = (value: unknown): number | null => {
  if (typeof value !== "string") return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * How many reminders a window and interval produce. The window end is exclusive, so 08:00–22:00 every 3h
 * is 5 (08, 11, 14, 17, 20) and every 2h is 7 (08…20).
 */
export const slotsPerDay = (start: string, end: string, intervalHours: number): number => {
  const s = parseHm(start);
  const e = parseHm(end);
  if (s === null || e === null || e <= s || intervalHours <= 0) return 0;
  return Math.ceil((e - s) / 60 / intervalHours);
};

export type StreakRow = {
  local_date: string;
  a_logged: number;
  b_logged: number;
  streak_value: number;
};

export type StreakInput = {
  users: [string, string];
  /** First day to settle. Callers start after the latest snapshot, or at the pair date. */
  from: string;
  /** Last day to settle, inclusive. */
  through: string;
  /** Streak as of the day before `from`. A pair starts at 0; a reset starts at 0 too. */
  seed?: number;
  /** Shared, non-deleted events, already scoped to the couple. */
  events: { user_id: string; logged_at: string }[];
  /** Snapshots already taken inside the range. A snapshot wins, which is how deletion after 23:59 is honoured. */
  snapshots: Map<string, StreakRow>;
};

/**
 * Walk days from `from` to `through`, filling every day that has no snapshot and keeping `value` as the
 * last day's streak. Days before `from` never contribute, so a streak reset starts a fresh count.
 */
export const computeStreak = (input: StreakInput): { rows: StreakRow[]; value: number } => {
  const logged = new Map<string, Set<string>>();
  for (const e of input.events) {
    const day = vnDate(e.logged_at);
    if (day < input.from || day > input.through) continue;
    let set = logged.get(day);
    if (!set) logged.set(day, (set = new Set()));
    set.add(e.user_id);
  }

  const rows: StreakRow[] = [];
  let value = input.seed ?? 0;
  for (let day = input.from; day <= input.through; day = addDays(day, 1)) {
    const snap = input.snapshots.get(day);
    if (snap) {
      value = snap.streak_value;
      continue;
    }
    const set = logged.get(day);
    const a = set?.has(input.users[0]) ? 1 : 0;
    const b = set?.has(input.users[1]) ? 1 : 0;
    value = a && b ? value + 1 : 0;
    rows.push({ local_date: day, a_logged: a, b_logged: b, streak_value: value });
  }
  return { rows, value };
};
