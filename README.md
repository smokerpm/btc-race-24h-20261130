# SMA-115 Trend Follower — BTC Race 24h

[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/smokerpm/btc-race-24h-20261130/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/smokerpm/btc-race-24h-20261130/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

A slow trend-following bot that trades Coinbase Wrapped BTC (cbBTC) on
1-minute on-chain bars with $1,000 of paper money, for the make.fun bounty
[Race a BTC trading bot live for 24 hours](https://make.fun/bounty/btc-race-24h-20261130-0200)
($100, 50 places).

## Strategy

The dev window's price barely trends minute to minute (median |1-bar return|
~1.2 bps, a quarter of all bars flat) but swings 100–170 bps over hours.
A grid that won the 4-hour race's dev gate loses $15.59 here, and every kit
baseline loses too. The edge on this window is slow trend: sit in cash while
the price is below its 115-minute mean, buy everything when it crosses back
above, ride the swing, and sell everything only when it falls 30 bps below
that mean.

- **Entry:** close > SMA(115 closes) × 1.0005 → buy with all cash (one order).
- **Exit:** close < SMA(115 closes) × 0.9970 → sell the whole position.
- Nothing else trades. No grid, no probe: the bot is flat most of the window
  (the first 115 bars it cannot trade at all — no SMA yet) and makes 2 round
  trips on the dev window.
- The 30 bps exit band (vs a 5 bps entry band) is hysteresis on purpose: it
  keeps the bot in the rally instead of whipsawing out on noise.

## Measured performance (dev window, 1,440 bars)

- Net PnL **+$20.05**, 4 trades, max drawdown **1.13%**, fees $1.61
  (at 2× fees: +$18.42). Dev gate: PASS.
- Deterministic: two grade-local runs produce byte-identical result and
  action log (same result_sha256 and action_log_sha256).
- Robustness: the whole 60-config neighbourhood (SMA 110–130 × entry 0–10
  bps × exit 20–35 bps) is positive (+$4.52 to +$20.05); this bot is the
  neighbourhood's best, and at the 30 bps exit the ridge is flat in N
  (115: +$20.05, 120: +$19.69, 125: +$19.69). Faster SMAs
  (N ≤ 60) all lose, so the slowness is the edge.
- Honest limit: the result rides one big swing — split-half is −$3.97 on
  the first 720 bars and +$18.15 on the last 720. A flat or falling race
  window would likely give ~$0 to −$4 and few or no trades.

## Files

- `main.ts` — the bot (Node 22, no dependencies beyond the vendored SDK)
- `vendor/makefun-bars.ts` — the kit's bars-replay SDK, byte-identical to
  the kit (not authored here)
- `LICENSE` — MIT

Licensed MIT.
