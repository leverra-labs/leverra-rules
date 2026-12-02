// Prop challenge rule checker, the same code the Leverra app runs. Pure: rules + account state in, verdict + room left out.
export type Rules = {
  name: string;
  size: number; // starting balance, USD
  targetPct: number; // profit target, % of size
  dailyLossPct: number; // max loss in one day, % of size, measured from the day's starting equity
  maxDrawdownPct: number; // % of size
  trailing: boolean; // drawdown floor trails the equity high (stops trailing once it reaches the starting balance)
  minDays: number;
};

export type State = {
  equity: number; // now
  dayStart: number; // equity at the start of today
  peak: number; // highest equity so far
  days: number; // trading days done
};

export type Verdict = {
  status: "passed" | "failed" | "on-track";
  reason: string;
  toTarget: number; // USD still needed
  leftToday: number; // USD you can still lose today
  aboveFloor: number; // USD above the drawdown floor
  floor: number;
};

export function check(r: Rules, s: State): Verdict {
  const target = r.size * (1 + r.targetPct / 100);
  const dailyFloor = s.dayStart - (r.size * r.dailyLossPct) / 100;
  const dd = (r.size * r.maxDrawdownPct) / 100;
  const floor = r.trailing ? Math.min(Math.max(s.peak, r.size) - dd, r.size) : r.size - dd;
  const v = {
    toTarget: Math.max(0, target - s.equity),
    leftToday: Math.max(0, s.equity - dailyFloor),
    aboveFloor: Math.max(0, s.equity - floor),
    floor,
  };
  if (s.equity <= dailyFloor) return { ...v, status: "failed", reason: "Daily loss limit hit." };
  if (s.equity <= floor) return { ...v, status: "failed", reason: "Max drawdown hit." };
  if (s.equity >= target && s.days >= r.minDays) return { ...v, status: "passed", reason: "Target reached with enough trading days." };
  if (s.equity >= target) return { ...v, status: "on-track", reason: `Target reached. Trade ${r.minDays - s.days} more day(s) to pass.` };
  return { ...v, status: "on-track", reason: "Inside every limit." };
}

export const PRESETS: Rules[] = [
  { name: "2-step eval · phase 1", size: 100_000, targetPct: 8, dailyLossPct: 5, maxDrawdownPct: 10, trailing: false, minDays: 4 },
  { name: "1-step eval", size: 50_000, targetPct: 10, dailyLossPct: 3, maxDrawdownPct: 6, trailing: true, minDays: 3 },
];

// One trading day of account equity. low/high are optional intraday extremes; without them only open and close are checked.
export type Day = { date?: string; open: number; close: number; low?: number; high?: number };

export type ReplayResult = Verdict & { day: number; date?: string; days: number };

// Walk a challenge day by day and stop at the first pass or breach. The worst point of each day (low, else close) is checked before the close.
export function replay(r: Rules, days: Day[]): ReplayResult {
  if (!days.length) throw new Error("replay needs at least one day");
  let peak = r.size;
  let last: ReplayResult | null = null;
  for (const [i, d] of days.entries()) {
    for (const x of [d.open, d.close, d.low, d.high]) if (x !== undefined && !(Number.isFinite(x) && x >= 0)) throw new Error(`day ${i + 1}: equity must be a number >= 0`);
    peak = Math.max(peak, d.open);
    const n = i + 1;
    if (d.low !== undefined) {
      const worst = check(r, { equity: d.low, dayStart: d.open, peak, days: n });
      if (worst.status === "failed") return { ...worst, day: n, date: d.date, days: n };
    }
    peak = Math.max(peak, d.high ?? d.close, d.close);
    const v = check(r, { equity: d.close, dayStart: d.open, peak, days: n });
    last = { ...v, day: n, date: d.date, days: n };
    if (v.status !== "on-track") return last;
  }
  return last!;
}
