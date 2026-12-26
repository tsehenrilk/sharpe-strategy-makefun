# Sharpe-climb strategy entry (make.fun)



Volatility-scaled multi-horizon momentum strategy for the make.fun
Sharpe-ratio climb desk round (Thursday 24 December 2026 round, $250 USDC
over 50 places, deadline 2026-12-31 20:00 HKT).

## What this is

- `DESK.json` — desk entry naming the `sharpe-climb` campaign.
- `strategy/index.js` — the strategy change: plain JavaScript, deterministic
  (no `Date`, no `Math.random`, no I/O), exports `createStrategy()` returning
  `{ onBar(hour) }` with target weights in (-1, 1).
- `docs/changes/vol-scaled-momentum.md` — change note for the pull request.
- `backtest.mjs` — local sanity backtest on synthetic regime-switching paths.

## Strategy summary

1. Signal: 24h / 72h / 168h log-return momentum, each divided by realised
   volatility over the horizon (z-score), blended 0.25 / 0.40 / 0.35.
2. Trend filter: signals fighting the 168h trend are faded to 35%.
3. Cross-sectional demeaning plus a long bias; deadband ignores weak signals.
4. Inverse-volatility sizing, per-asset cap 0.45, gross normalised to ~0.9.
5. Rebalance at most every 48 bars with a capped step, to keep fee and
   slippage drag low on hourly bars — the main Sharpe killer net of costs.

## Universe note

The desk feeds its own eight hourly symbols modelled on Solana pools.
The same code is universe-agnostic: for US-stock use, run it on a US-listed
universe with all Chinese concept stocks (ADRs / VIE structures) excluded
before any signal is computed, per Henrilk's standing rule.

## Local backtest

```
node backtest.mjs
```

32 synthetic paths x 4,320 hourly bars, 10 bps cost per unit turnover,
no lookahead (each bar's return is earned by the previous bar's weights):

- This strategy: mean Sharpe 1.26, mean total return +24.2%,
  avg hourly turnover 0.013, avg gross 0.89, positive Sharpe on 30/32 paths.
- Equal-weight long baseline: mean Sharpe 1.95, mean total return +38.1%.

Honest caveat: this synthetic generator is not the desk's hidden generator,
and the baseline is strong here because the generator has positive convexity.
The local test only proves the strategy is sane, deterministic and
cost-aware; whether it beats the desk's current head by the required margin
can only be judged by the desk's own 256-path paired test.

## Status

Prepared locally only. Not submitted, repo not published. Submission needs
Henrilk's confirmation, a make.fun account, and a Solana wallet to claim
any USDC prize. GitHub account: tsehenrilk (linking is optional per the
official brief; credit counts without it).

[![make.fun · desk-sharpe-climb-20261224](https://make.fun/badge/desk-sharpe-climb-20261224.svg)](https://make.fun/bounty/desk-sharpe-climb-20261224?utm_source=github&utm_medium=readme&utm_campaign=desk-sharpe-climb-20261224) [![rank](https://make.fun/badge/desk-sharpe-climb-20261224/tsehenrilk/sharpe-strategy-makefun/rank.svg)](https://make.fun/bounty/desk-sharpe-climb-20261224/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=desk-sharpe-climb-20261224) [![reward](https://make.fun/badge/desk-sharpe-climb-20261224/tsehenrilk/sharpe-strategy-makefun/reward.svg)](https://make.fun/bounty/desk-sharpe-climb-20261224?utm_source=github&utm_medium=readme&utm_campaign=desk-sharpe-climb-20261224)

Bounty: https://make.fun/bounty/desk-sharpe-climb-20261224
