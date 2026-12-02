import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

import { fundingCost, liqPrice, pnl, positionSize, type Side } from "./calc.js";
import { check, PRESETS, replay, type Day, type Rules } from "./rules.js";

export const VERSION = "0.1.0";

const USAGE = `leverra-rules ${VERSION}: prop challenge rules and trading math, offline.

Usage:
  leverra-rules presets
  leverra-rules check   <rules> --equity N --day-start N --peak N --days N
  leverra-rules replay  <rules> <days.csv|days.json>
  leverra-rules liq     --entry N --notional N --leverage N --max-lev N [--short]
  leverra-rules size    --account N --risk PCT --entry N --stop N
  leverra-rules pnl     --entry N --exit N --notional N --leverage N [--short]
  leverra-rules funding --notional N --hourly PCT --hours N [--short]

<rules> is one of:
  --preset N                       a built-in preset (see "presets")
  --rules file.json                {"name","size","targetPct","dailyLossPct","maxDrawdownPct","trailing","minDays"}
  --size N --target PCT --daily PCT --dd PCT [--trailing] [--min-days N]

days.csv columns: date,open,close[,low,high] (header row required). days.json: [{date,open,close,low?,high?}].
Negative values need an equals sign: --hourly=-0.01. Add --json for machine-readable output.`;

const opts = {
  preset: { type: "string" }, rules: { type: "string" }, size: { type: "string" }, target: { type: "string" }, daily: { type: "string" },
  dd: { type: "string" }, trailing: { type: "boolean" }, "min-days": { type: "string" }, equity: { type: "string" }, "day-start": { type: "string" },
  peak: { type: "string" }, days: { type: "string" }, entry: { type: "string" }, exit: { type: "string" }, notional: { type: "string" },
  leverage: { type: "string" }, "max-lev": { type: "string" }, short: { type: "boolean" }, account: { type: "string" }, risk: { type: "string" },
  stop: { type: "string" }, hourly: { type: "string" }, hours: { type: "string" }, json: { type: "boolean" }, help: { type: "boolean", short: "h" },
  version: { type: "boolean", short: "v" },
} as const;

type Values = ReturnType<typeof parseArgs<{ options: typeof opts; allowPositionals: true }>>["values"];

function num(v: Values, k: keyof Values, min = 0): number {
  const raw = v[k];
  if (raw === undefined) throw new Error(`--${k} is required`);
  const x = Number(raw);
  if (!Number.isFinite(x) || x < min) throw new Error(`--${k} must be a number >= ${min}, got ${raw}`);
  return x;
}

function rulesFrom(v: Values): Rules {
  if (v.preset !== undefined) {
    const p = PRESETS[Number(v.preset)];
    if (!p) throw new Error(`--preset must be 0-${PRESETS.length - 1}`);
    return p;
  }
  if (v.rules) {
    const r = JSON.parse(readFileSync(v.rules, "utf8")) as Rules;
    for (const k of ["size", "targetPct", "dailyLossPct", "maxDrawdownPct", "minDays"] as const)
      if (!Number.isFinite(r[k]) || r[k] < 0) throw new Error(`${v.rules}: "${k}" must be a number >= 0`);
    return { ...r, name: r.name ?? v.rules, trailing: !!r.trailing };
  }
  return { name: "custom", size: num(v, "size", 1), targetPct: num(v, "target"), dailyLossPct: num(v, "daily"), maxDrawdownPct: num(v, "dd"), trailing: !!v.trailing, minDays: v["min-days"] ? num(v, "min-days") : 0 };
}

// Parses date,open,close[,low,high] with a header row; column order follows the header.
export function parseDays(text: string, file = "input"): Day[] {
  const t = text.trim();
  if (t.startsWith("[")) return JSON.parse(t) as Day[];
  const [head, ...lines] = t.split(/\r?\n/).filter((l) => l.trim());
  const cols = (head ?? "").split(",").map((c) => c.trim().toLowerCase());
  for (const c of ["open", "close"]) if (!cols.includes(c)) throw new Error(`${file}: header needs an "${c}" column`);
  return lines.map((l, i) => {
    const cells = l.split(",").map((c) => c.trim());
    const get = (c: string) => (cols.includes(c) && cells[cols.indexOf(c)] !== "" ? Number(cells[cols.indexOf(c)]) : undefined);
    const d: Day = { date: cols.includes("date") ? cells[cols.indexOf("date")] : undefined, open: get("open")!, close: get("close")!, low: get("low"), high: get("high") };
    if (!Number.isFinite(d.open) || !Number.isFinite(d.close)) throw new Error(`${file} line ${i + 2}: open and close must be numbers`);
    return d;
  });
}

const usd = (x: number | null) => (x === null ? "none" : `$${x.toLocaleString("en-US", { maximumFractionDigits: 2 })}`);
const side = (v: Values): Side => (v.short ? -1 : 1);

export function run(argv: string[]): string {
  const { values: v, positionals } = parseArgs({ args: argv, options: opts, allowPositionals: true });
  const [cmd, file] = positionals;
  if (v.version) return VERSION;
  if (v.help || !cmd) return USAGE;
  const out = (data: object, text: string) => (v.json ? JSON.stringify(data, null, 2) : text);

  switch (cmd) {
    case "presets":
      return out(PRESETS, PRESETS.map((p, i) => `${i}  ${p.name}: $${p.size.toLocaleString("en-US")}, target ${p.targetPct}%, daily ${p.dailyLossPct}%, drawdown ${p.maxDrawdownPct}% ${p.trailing ? "trailing" : "static"}, min ${p.minDays} days`).join("\n"));
    case "check": {
      const r = rulesFrom(v);
      const res = check(r, { equity: num(v, "equity"), dayStart: num(v, "day-start"), peak: num(v, "peak"), days: num(v, "days") });
      return out(res, `${res.status.toUpperCase()}: ${res.reason}\n  to target       ${usd(res.toTarget)}\n  left today      ${usd(res.leftToday)}\n  above floor     ${usd(res.aboveFloor)} (floor ${usd(res.floor)})`);
    }
    case "replay": {
      if (!file) throw new Error("replay needs a days file");
      const res = replay(rulesFrom(v), parseDays(readFileSync(file, "utf8"), file));
      return out(res, `${res.status.toUpperCase()} on day ${res.day}${res.date ? ` (${res.date})` : ""}: ${res.reason}\n  to target       ${usd(res.toTarget)}\n  above floor     ${usd(res.aboveFloor)} (floor ${usd(res.floor)})`);
    }
    case "liq": {
      const entry = num(v, "entry", Number.MIN_VALUE), notional = num(v, "notional", Number.MIN_VALUE), lev = num(v, "leverage", 1), maxLev = num(v, "max-lev", 1);
      if (lev > maxLev) throw new Error(`--leverage ${lev} is above --max-lev ${maxLev}`);
      const px = liqPrice({ entry, size: notional / entry, side: side(v), margin: notional / lev, maxLev });
      return out({ liquidationPrice: px, margin: notional / lev, distance: px === null ? null : px / entry - 1 }, `liquidation ${usd(px)}  margin ${usd(notional / lev)}${px === null ? "" : `  distance ${((px / entry - 1) * 100).toFixed(2)}%`}`);
    }
    case "size": {
      const entry = num(v, "entry", Number.MIN_VALUE), stop = num(v, "stop", Number.MIN_VALUE);
      if (entry === stop) throw new Error("--entry and --stop must differ");
      const res = positionSize({ account: num(v, "account", Number.MIN_VALUE), riskPct: num(v, "risk", Number.MIN_VALUE), entry, stop });
      return out(res, `${res.side === 1 ? "long" : "short"} ${+res.size.toPrecision(6)} units, notional ${usd(res.notional)}, risk ${usd(res.risk)}, leverage ${res.leverage.toFixed(2)}x`);
    }
    case "pnl": {
      const entry = num(v, "entry", Number.MIN_VALUE);
      const res = pnl({ entry, exit: num(v, "exit", Number.MIN_VALUE), size: num(v, "notional", Number.MIN_VALUE) / entry, side: side(v), leverage: num(v, "leverage", Number.MIN_VALUE) });
      return out(res, `pnl ${usd(res.usd)}  roe ${(res.roe * 100).toFixed(2)}%  margin ${usd(res.margin)}  move ${(res.move * 100).toFixed(2)}%`);
    }
    case "funding": {
      const hours = num(v, "hours", Number.MIN_VALUE);
      const c = fundingCost({ notional: num(v, "notional", Number.MIN_VALUE), hourly: Number(v.hourly ?? NaN) / 100, hours, side: side(v) });
      if (!Number.isFinite(c)) throw new Error("--hourly must be a number (percent per hour, may be negative)");
      return out({ cost: c, perDay: (c / hours) * 24 }, `${c >= 0 ? "you pay" : "you receive"} ${usd(Math.abs(c))} over ${hours}h (${usd(Math.abs((c / hours) * 24))} per day)`);
    }
    default:
      throw new Error(`unknown command "${cmd}"\n\n${USAGE}`);
  }
}

