# leverra-rules

Prop challenge rules and perps trading math in plain TypeScript. Feed it a firm's rules and an account, and it tells you whether the account passed, failed or is still on track. It also tells you how many dollars of room each rule leaves.

This is the same code the rule checker and calculators run in the [Leverra terminal](https://dapp.leverra.app). It has no dependencies, makes no network calls and runs anywhere Node 20+ runs, including the browser.

[Leverra](https://leverra.app) is a permissionless on-chain prop firm for perps. Capital comes from open partner pools, never from Leverra. Leverra provides the terminal, the rules and the settlement.

## Install

```sh
npm install github:leverra-labs/leverra-rules#v0.1.0
# or try the CLI without installing
npx github:leverra-labs/leverra-rules#v0.1.0 presets
```

## Library

```ts
import { check, replay, liqPrice, PRESETS } from "leverra-rules";

const rules = { name: "2-step · phase 1", size: 100_000, targetPct: 8, dailyLossPct: 5, maxDrawdownPct: 10, trailing: false, minDays: 4 };

check(rules, { equity: 106_200, dayStart: 107_300, peak: 107_300, days: 6 });
// { status: "on-track", reason: "Inside every limit.", toTarget: 1800, leftToday: 3900, aboveFloor: 16200, floor: 90000 }

replay(rules, [
  { date: "2026-11-24", open: 100_000, close: 101_200, low: 99_600 },
  { date: "2026-11-25", open: 101_200, close: 103_100 },
  // ...
]);
// stops at the first day the account passes or breaks a rule
```

| Function | What it returns |
|---|---|
| `check(rules, state)` | `status`, `reason`, `toTarget`, `leftToday`, `aboveFloor`, `floor` |
| `replay(rules, days)` | the same, plus the `day` (and `date`) it stopped on |
| `liqPrice({ entry, size, side, margin, maxLev })` | isolated liquidation price, or `null` when there is none |
| `positionSize({ account, riskPct, entry, stop })` | `size`, `notional`, `risk`, `leverage`, `side` |
| `pnl({ entry, exit, size, side, leverage })` | `usd`, `margin`, `roe`, `move` |
| `fundingCost({ notional, hourly, hours, side })` | positive = you pay |
| `maxDrawdown(series)` | largest peak-to-trough drop |

## The rules, exactly

- **Profit target:** equity must reach `size × (1 + targetPct)`. It only counts once `minDays` trading days are done.
- **Daily loss:** equity may not fall more than `size × dailyLossPct` below the equity the day started with.
- **Max drawdown, static:** the floor is `size × (1 − maxDrawdownPct)` and never moves.
- **Max drawdown, trailing:** the floor follows the highest equity seen. It stops rising once it reaches the starting balance.
- When both loss rules break at once, daily loss is reported first.
- `replay` checks each day's `low` (if given) before its `close`, so a day that dips through a limit and then closes green still fails. A trailing floor uses the day's `high`.

Real firms differ in the fine print. For example, some measure daily loss from balance rather than equity, and some reset at a fixed hour. Read your firm's terms and set the numbers to match.

## CLI

```text
$ leverra-rules check --preset 0 --equity 106200 --day-start 107300 --peak 107300 --days 6
ON-TRACK: Inside every limit.
  to target       $1,800
  left today      $3,900
  above floor     $16,200 (floor $90,000)

$ leverra-rules replay --preset 0 examples/days.csv
PASSED on day 5 (2026-11-28): Target reached with enough trading days.
  to target       $0
  above floor     $18,300 (floor $90,000)

$ leverra-rules liq --entry 60000 --notional 10000 --leverage 10 --max-lev 40
liquidation $54,683.54  margin $1,000  distance -8.86%

$ leverra-rules size --account 25000 --risk 1 --entry 60000 --stop 58800
long 0.208333 units, notional $12,500, risk $250, leverage 0.50x
```

Rules can come from `--preset N`, from `--rules firm.json` (see [`examples/firm.json`](examples/firm.json)), or from flags: `--size --target --daily --dd [--trailing] [--min-days]`. Days come from a CSV (`date,open,close[,low,high]`) or a JSON array. Add `--json` to any command for machine-readable output. Run `leverra-rules --help` for everything.

## Status

| | |
|---|---|
| Rule checker, replay, calculators | Live: used by dapp.leverra.app |
| On-chain rule registry and settlement for partner pools | In progress |

## Development

```sh
pnpm install
pnpm test        # vitest
pnpm typecheck
pnpm build       # dist/ + type declarations
```

Apache-2.0. Security reports: see [SECURITY.md](SECURITY.md).
