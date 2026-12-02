// Trading math used by the Leverra terminal. Pure functions; side 1 = long, -1 = short.
export type Side = 1 | -1;

// Hyperliquid's liquidation formula (docs: "Liquidations"): maintenance margin is half the initial margin at max leverage.
// margin = collateral backing the position (isolated margin, or account value for cross). null = no liquidation price.
export function liqPrice(o: { entry: number; size: number; side: Side; margin: number; maxLev: number }): number | null {
	const l = 1 / (2 * o.maxLev);
	const avail = o.margin - o.size * o.entry * l;
	const px = o.entry - (o.side * avail) / o.size / (1 - l * o.side);
	return Number.isFinite(px) && px > 0 ? px : null;
}

// Size a trade so hitting the stop loses riskPct of the account.
export function positionSize(o: { account: number; riskPct: number; entry: number; stop: number }) {
	const risk = (o.account * o.riskPct) / 100;
	const size = risk / Math.abs(o.entry - o.stop);
	const notional = size * o.entry;
	return { risk, size, notional, leverage: notional / o.account, side: (o.stop < o.entry ? 1 : -1) as Side };
}

export function pnl(o: { entry: number; exit: number; size: number; side: Side; leverage: number }) {
	const usd = o.side * (o.exit - o.entry) * o.size;
	const margin = (o.entry * o.size) / o.leverage;
	return { usd, margin, roe: usd / margin, move: o.exit / o.entry - 1 };
}

// Positive = you pay. Positive funding means longs pay shorts.
export const fundingCost = (o: { notional: number; hourly: number; hours: number; side: Side }) => o.side * o.notional * o.hourly * o.hours;

// Largest peak-to-trough drop in a series (USD when fed cumulative PnL).
export function maxDrawdown(xs: number[]) {
	let peak = -Infinity, dd = 0;
	for (const x of xs) (peak = Math.max(peak, x)), (dd = Math.max(dd, peak - x));
	return dd;
}
