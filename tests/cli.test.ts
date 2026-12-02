import { describe, expect, it } from "vitest";

import { parseDays, run } from "../src/cli.js";

describe("cli", () => {
  it("checks a preset", () => {
    expect(run(["check", "--preset", "0", "--equity", "106200", "--day-start", "107300", "--peak", "107300", "--days", "6"])).toMatch(/^ON-TRACK/);
    expect(JSON.parse(run(["check", "--preset", "0", "--equity", "89000", "--day-start", "92000", "--peak", "100000", "--days", "2", "--json"])).status).toBe("failed");
  });
  it("replays the example file", () => {
    expect(run(["replay", "--preset", "0", "examples/days.csv"])).toMatch(/^PASSED on day 5 \(2026-11-28\)/);
    expect(JSON.parse(run(["replay", "--rules", "examples/firm.json", "examples/days.csv", "--json"])).status).toBe("on-track");
  });
  it("parses csv in any column order", () => {
    expect(parseDays("close,open\n2,1\n")).toEqual([{ date: undefined, open: 1, close: 2, low: undefined, high: undefined }]);
    expect(() => parseDays("date,close\nx,1")).toThrow(/open/);
  });
  it("runs the calculators and validates flags", () => {
    expect(run(["size", "--account", "10000", "--risk", "1", "--entry", "100", "--stop", "95"])).toMatch(/^long 20 units/);
    expect(run(["funding", "--notional", "10000", "--hourly=-0.01", "--hours", "24", "--short"])).toMatch(/you pay \$24/);
    expect(() => run(["liq", "--entry", "100", "--notional", "1000", "--leverage", "60", "--max-lev", "50"])).toThrow(/above/);
    expect(() => run(["check", "--preset", "9"])).toThrow(/preset/);
    expect(() => run(["nope"])).toThrow(/unknown command/);
  });
});
