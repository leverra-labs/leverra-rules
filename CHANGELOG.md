# Changelog

## v0.1.0 · 2026-12-02

- First release. `check(rules, state)`: verdict (passed / failed / on-track), reason, and the dollars left to target, left today and above the drawdown floor. Static or trailing drawdown (the trailing floor stops at the starting balance), daily loss from the day's starting equity, minimum trading days.
- `replay(rules, days)`: walks daily equity (open, close, optional low/high) and stops at the first pass or breach; the intraday low is checked before the close.
- Trading math: `liqPrice` (Hyperliquid's isolated-margin formula, maintenance = half the initial margin at max leverage), `positionSize`, `pnl`, `fundingCost`, `maxDrawdown`.
- CLI `leverra-rules`: `presets`, `check`, `replay` (CSV or JSON), `liq`, `size`, `pnl`, `funding`, `--json`.
- Same code as the rule checker and calculators in the Leverra app (dapp.leverra.app).
