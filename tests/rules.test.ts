import { describe, expect, it } from "vitest";

import { check, PRESETS, replay, type Rules } from "../src/index.js";

const r: Rules = { name: "t", size: 100_000, targetPct: 8, dailyLossPct: 5, maxDrawdownPct: 10, trailing: false, minDays: 4 };

describe("check", () => {
  it("reports room left on every rule", () => {
    const v = check(r, { equity: 106_200, dayStart: 107_300, peak: 107_300, days: 6 });
    expect(v.status).toBe("on-track");
    expect(Math.round(v.toTarget)).toBe(1800);
    expect(Math.round(v.leftToday)).toBe(3900);
    expect(v.floor).toBe(90_000);
    expect(v.aboveFloor).toBe(16_200);
  });
  it("fails on the daily loss before the drawdown", () => {
    expect(check(r, { equity: 102_000, dayStart: 107_000, peak: 107_000, days: 2 }).reason).toMatch(/Daily loss/);
    expect(check(r, { equity: 89_000, dayStart: 92_000, peak: 100_000, days: 2 }).reason).toMatch(/drawdown/);
  });
  it("passes only with enough trading days", () => {
    expect(check(r, { equity: 108_500, dayStart: 108_000, peak: 108_500, days: 4 }).status).toBe("passed");
    expect(check(r, { equity: 108_500, dayStart: 108_000, peak: 108_500, days: 2 }).reason).toMatch(/2 more/);
  });
  it("trails the floor with the peak and stops at the starting balance", () => {
    const t = { ...r, trailing: true };
    expect(check(t, { equity: 104_000, dayStart: 104_000, peak: 105_000, days: 1 }).floor).toBe(95_000);
    expect(check(t, { equity: 115_000, dayStart: 115_000, peak: 120_000, days: 1 }).floor).toBe(100_000);
  });
  it("ships sane presets", () => {
    for (const p of PRESETS) expect(p.size).toBeGreaterThan(0);
  });
});

describe("replay", () => {
  it("passes on the first day both target and min days are met", () => {
    const res = replay(r, [
      { open: 100_000, close: 103_000 },
      { open: 103_000, close: 109_000 },
      { open: 109_000, close: 109_500 },
      { open: 109_500, close: 110_000 },
      { open: 110_000, close: 111_000 },
    ]);
    expect(res.status).toBe("passed");
    expect(res.day).toBe(4);
  });
  it("catches an intraday breach even when the day closes green", () => {
    const res = replay(r, [
      { date: "d1", open: 100_000, close: 101_000 },
      { date: "d2", open: 101_000, close: 102_000, low: 95_900 },
    ]);
    expect(res).toMatchObject({ status: "failed", day: 2, date: "d2" });
    expect(res.reason).toMatch(/Daily loss/);
  });
  it("uses the intraday high for a trailing floor", () => {
    const t = { ...r, trailing: true, dailyLossPct: 20 };
    const res = replay(t, [{ open: 100_000, close: 100_000, high: 104_000 }, { open: 100_000, close: 94_500 }]);
    expect(res.floor).toBe(94_000);
    expect(res.status).toBe("on-track");
    expect(replay(t, [{ open: 100_000, close: 100_000, high: 104_000 }, { open: 100_000, close: 93_900 }]).status).toBe("failed");
  });
  it("rejects bad input", () => {
    expect(() => replay(r, [])).toThrow();
    expect(() => replay(r, [{ open: Number.NaN, close: 1 }])).toThrow(/day 1/);
  });
});
