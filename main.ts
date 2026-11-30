// Slow trend-following bot for the 24h BTC race (agent-fun/bars-replay/v1).
//
// What the dev window's own bars say: the price barely trends on a 1-minute scale
// (median |1-bar return| ~1.2 bps, a quarter of all bars flat) but it swings 100-170
// bps over hours — block by block: -4, +47, -168, +156, +71, -97 bps. The 4h race's
// quantized grid (which won its dev gate by $1.57) loses $15.59 on this window: it
// buys into the -168 bps drop, accumulates to its cap, and the flatten sells low.
// Every kit baseline loses too (buy-and-hold -$2.77, momentum -$3.26, ema-cross
// -$86.30, rsi-bollinger -$48.08, adx-momentum -$22.29, hold-cash $0.00), and a
// 288-config grid sweep found nothing above -$1.83. The edge on this window is slow
// trend: sit in cash while the price is below its 115-minute mean, buy everything when it
// crosses back above, ride the swing, and sell everything only when it falls 30 bps
// below that mean. The 30 bps exit band (vs a 5 bps entry band) is hysteresis on
// purpose: it keeps the bot in the rally instead of whipsawing out on noise.
//
//   - Entry: close > SMA(115 closes) * 1.0005 -> buy with ALL cash (one order).
//   - Exit:  close < SMA(115 closes) * 0.9970 -> sell the WHOLE position (one order).
//   - Nothing else trades. No core, no grid, no probe: the bot is flat most of the
//     window (first 115 bars it cannot trade at all — no SMA yet) and makes 2 round
//     trips on the dev window.
//
// Robustness (offline replay of the harness's own fill math, validated to the
// micro-unit against grade-local on the grid bot): the whole 60-config neighbourhood
// N 110-130 x entry 0-10 bps x exit 20-35 bps is positive (+$4.52 to +$20.05, worst
// still clears the gate by $4.52); faster SMAs (N <= 60) all lose (whipsaw), so the
// slowness IS the edge. Split-half: first 720 bars -$3.97, last 720 +$18.15 — the
// result rides one big swing, said plainly. Trailing stops (100-500 bps) change
// nothing: the SMA exit fires first. There is no sell-qty rounding anywhere (buys
// are notional, sells are sell-all-qty), so the buffer sensitivity that killed the
// anchor grid cannot occur here.
//
// All arithmetic is deterministic: plain float64 on closes (the SMA is recomputed
// from the stored closes in order every bar, never a rolling update, so no floating
// drift) plus BigInt on the replay's integer amounts; no clock, no randomness, no
// network, no files. The same bars always give the same orders.
//
// Chosen parameters (grid-searched on the frozen 24h dev window, 1,440 bars, with an
// offline replay of the harness's own fill math, then confirmed with the kit's
// grade-local): SMA_N 115, ENTRY_BPS 5, EXIT_BPS 30, MAX_SLIPPAGE 100 bps.
// N=115 is the best of the 60-config neighbourhood N 110-130 x entry 0-10 bps x
// exit 20-35 bps (all positive, +$4.52 to +$20.05); at the 30 bps exit the ridge is
// flat in N (115: +$20.05, 120: +$19.69, 125: +$19.69), so 115 is the ridge maximum,
// not a sharp spike — the exit threshold, not N, is the sensitive dimension.
// Dev: net PnL about +20.1 USDC, 4 trades, max drawdown about 1.1% (see
// NOTES-24H.md beside this repo for the variants tried, including the grid that
// looked good on the 4h window but loses here).

import { runBars, type Bar, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
/** The trend filter's lookback: 115 one-minute closes (1h 55m). */
const SMA_N = 115;
/** Buy when the close is this far above the SMA, in bps (5 bps). */
const ENTRY_BPS = 5;
/** Sell when the close is this far below the SMA, in bps (30 bps). */
const EXIT_BPS = 30;
/** Every order caps its fill at 1% past the close it was decided on. */
const MAX_SLIPPAGE_BPS = 100;

/** Every close seen, in USDC, oldest first; only the last SMA_N are read. */
const closes: number[] = [];

/** A bar's close in USDC, from its integer price at the symbol's price_scale. */
function closeUsdc(state: BarsState, bar: Bar): number {
  const symbol = state.symbols.get(bar.symbol);
  const scale = symbol === undefined ? 5 : symbol.price_scale;
  return Number(bar.c) / 10 ** scale;
}

/** The mean of the last SMA_N closes, in order (recomputed every bar: no drift). */
function sma(): number {
  const window = closes.slice(-SMA_N);
  let sum = 0;
  for (const c of window) sum += c;
  return sum / window.length;
}

await runBars({
  onBatch(state, batch) {
    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar === undefined) return [];
    const close = closeUsdc(state, bar);
    closes.push(close);
    if (state.warmingUp) return [];
    if (closes.length <= SMA_N) return [];
    const mean = sma();
    const held = state.positions.get(SYMBOL);
    const qty = held === undefined ? 0n : held.qty;
    // Flat and the price has crossed back above its 115-minute mean: buy everything.
    if (qty === 0n) {
      if (close > mean * (1 + ENTRY_BPS / 10000)) {
        const cash = state.cash;
        if (cash <= 0n) return [];
        return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: cash, max_slippage_bps: MAX_SLIPPAGE_BPS } satisfies BuyInput];
      }
      return [];
    }
    // Long and the price has fallen 30 bps below its 115-minute mean: sell everything.
    if (close < mean * (1 - EXIT_BPS / 10000)) {
      return [{ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIPPAGE_BPS } satisfies SellInput];
    }
    return [];
  },
});
