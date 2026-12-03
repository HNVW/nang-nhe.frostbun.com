import { describe, expect, test } from "bun:test";
import { addDays, computeStreak, hash32, parseHm, slotsPerDay, vnDate, weekStart } from "./core";

describe("Vietnam calendar dates", () => {
  test("a late UTC instant rolls into the next Vietnam day", () => {
    expect(vnDate("2026-12-03T16:59:00.000Z")).toBe("2026-12-03");
    expect(vnDate("2026-12-03T17:00:00.000Z")).toBe("2026-12-04");
    expect(vnDate("2026-12-03T00:30:00.000Z")).toBe("2026-12-03");
  });

  test("day arithmetic crosses months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  });

  test("weeks start on Monday", () => {
    expect(weekStart("2026-12-03")).toBe("2026-11-30"); // Thursday
    expect(weekStart("2026-11-30")).toBe("2026-11-30"); // Monday itself
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // Sunday belongs to the week that started Monday
  });
});

describe("reminder windows", () => {
  test("the default window yields the documented slots", () => {
    expect(slotsPerDay("08:00", "22:00", 3)).toBe(5); // 08, 11, 14, 17, 20
    expect(slotsPerDay("08:00", "22:00", 2)).toBe(7);
    expect(slotsPerDay("08:00", "22:00", 4)).toBe(4);
  });

  test("an empty or inverted window yields none", () => {
    expect(slotsPerDay("22:00", "08:00", 3)).toBe(0);
    expect(slotsPerDay("08:00", "08:00", 3)).toBe(0);
    expect(parseHm("24:00")).toBeNull();
    expect(parseHm("8:00")).toBeNull();
    expect(parseHm("08:00")).toBe(480);
  });
});

describe("streak", () => {
  const users: [string, string] = ["a@x", "b@x"];
  const at = (day: string, hour = 10) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00+07:00`).toISOString();

  test("increments only when both logged, resets otherwise", () => {
    const events = [
      { user_id: "a@x", logged_at: at("2026-12-01") },
      { user_id: "b@x", logged_at: at("2026-12-01") },
      { user_id: "a@x", logged_at: at("2026-12-02") },
      { user_id: "b@x", logged_at: at("2026-12-03") },
      { user_id: "a@x", logged_at: at("2026-12-04") },
      // 23:30 UTC-7 next day: 2026-12-05 06:30 VN, which is the 5th.
      { user_id: "b@x", logged_at: "2026-12-04T23:30:00.000Z" },
    ];
    const { rows, value } = computeStreak({
      users,
      from: "2026-12-01",
      through: "2026-12-05",
      events,
      snapshots: new Map(),
    });
    expect(rows.map((r) => r.streak_value)).toEqual([1, 0, 0, 0, 0]);
    expect(value).toBe(0);
  });

  test("a settled snapshot beats a later deletion", () => {
    const snapshots = new Map([
      ["2026-12-01", { local_date: "2026-12-01", a_logged: 1, b_logged: 1, streak_value: 4 }],
    ]);
    const { rows, value } = computeStreak({
      users,
      from: "2026-12-02",
      through: "2026-12-03",
      seed: 4,
      events: [], // both logs were deleted today; history must not move
      snapshots,
    });
    expect(rows.map((r) => r.streak_value)).toEqual([0, 0]);
    expect(value).toBe(0);
  });

  test("a pair starts at zero and a reset floor does not inherit an old streak", () => {
    const events = [
      { user_id: "a@x", logged_at: at("2026-12-01") },
      { user_id: "b@x", logged_at: at("2026-12-01") },
      { user_id: "a@x", logged_at: at("2026-12-03") },
      { user_id: "b@x", logged_at: at("2026-12-03") },
    ];
    // Reset on the 3rd: the 1st cannot seed the count.
    const { rows, value } = computeStreak({
      users,
      from: "2026-12-03",
      through: "2026-12-03",
      seed: 0,
      events,
      snapshots: new Map(),
    });
    expect(rows).toHaveLength(1);
    expect(value).toBe(1);
  });

  test("only shared, non-deleted events reach this function, so private days do not count", () => {
    const events = [
      { user_id: "a@x", logged_at: at("2026-12-01") },
      { user_id: "b@x", logged_at: at("2026-12-02") },
    ];
    const { value } = computeStreak({
      users,
      from: "2026-12-01",
      through: "2026-12-02",
      events,
      snapshots: new Map(),
    });
    expect(value).toBe(0);
  });

  test("existing snapshots in the range win over events", () => {
    const snapshots = new Map([
      ["2026-12-01", { local_date: "2026-12-01", a_logged: 1, b_logged: 0, streak_value: 0 }],
    ]);
    const { rows, value } = computeStreak({
      users,
      from: "2026-12-01",
      through: "2026-12-02",
      events: [
        { user_id: "a@x", logged_at: at("2026-12-01") },
        { user_id: "b@x", logged_at: at("2026-12-01") },
        { user_id: "a@x", logged_at: at("2026-12-02") },
        { user_id: "b@x", logged_at: at("2026-12-02") },
      ],
      snapshots,
    });
    // Dec 1 stays settled at 0; Dec 2 counts from that 0.
    expect(rows).toEqual([{ local_date: "2026-12-02", a_logged: 1, b_logged: 1, streak_value: 1 }]);
    expect(value).toBe(1);
  });
});

describe("seeding", () => {
  test("the same couple-week always picks the same joke", () => {
    expect(hash32("couple-1:2026-11-30")).toBe(hash32("couple-1:2026-11-30"));
    expect(hash32("couple-1:2026-11-30")).not.toBe(hash32("couple-1:2026-12-07"));
  });
});
