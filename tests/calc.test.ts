import { describe, expect, it } from "vitest";

import { fundingCost, liqPrice, maxDrawdown, pnl, positionSize } from "../src/index.js";

describe("calc", () => {
  it("liquidates where equity meets maintenance margin (Hyperliquid formula)", () => {
    const lq = liqPrice({ entry: 100, size: 1, side: 1, margin: 10, maxLev: 50 })!;
    expect(Math.abs(10 - (100 - lq) - lq * 0.01)).toBeLessThan(1e-9);
    expect(liqPrice({ entry: 100, size: 1, side: -1, margin: 10, maxLev: 50 })!).toBeGreaterThan(100);
    expect(liqPrice({ entry: 100, size: 1, side: 1, margin: 1000, maxLev: 50 })).toBeNull();
  });
  it("sizes from risk", () => {
    expect(positionSize({ account: 10_000, riskPct: 1, entry: 100, stop: 95 })).toEqual({ risk: 100, size: 20, notional: 2000, leverage: 0.2, side: 1 });
    expect(positionSize({ account: 10_000, riskPct: 1, entry: 100, stop: 105 }).side).toBe(-1);
  });
  it("computes pnl, roe and funding", () => {
    expect(pnl({ entry: 100, exit: 90, size: 2, side: -1, leverage: 5 })).toMatchObject({ usd: 20, margin: 40, roe: 0.5 });
    expect(fundingCost({ notional: 10_000, hourly: 0.0001, hours: 24, side: -1 })).toBe(-24);
    expect(maxDrawdown([0, 50, 20, 80, 10, 30])).toBe(70);
  });
});
