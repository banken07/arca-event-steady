# Arca Event Steady

Live prediction-market bot for the make.fun bounty
[predicted-predictions-week-01](https://make.fun/bounty/predicted-predictions-week-01)
on [predicted.gg](https://predicted.gg) (paper trading, Witnessed Ghost League).

## Strategy

MPPM (gamma = 10) punishes variance, so this book avoids coin flips entirely:

- **Diversified near-certain favorites**: binary Polymarket contracts priced
  ≥ 0.95 resolving inside (or just after) the race window, bought at the live
  ask with limit orders. Prices are re-read from the Polymarket gamma API
  before every order; anything that has drifted below 0.95 is skipped.
- **Tiny size**: ≤ 26% of equity deployed in total, ≤ 2% per contract,
  ≤ 4% per correlated theme (BTC-dip, Cuba, and Iran clusters are capped as
  one bet, not three).
- **Anti-churn**: 45-minute ticks, one deployment pass, no rebalancing churn.
  Fees and spread are the enemy at these prices.
- **Risk exits**: a favorite that collapses 6 points from average cost is
  sold (thesis break); post-window contracts that converge to ≥ 0.9985 are
  locked in; everything flattens 90 minutes before race close.
- **Profit lock / drawdown stop**: at +0.15% no new buys (hold favorites to
  resolution); at −0.35% no new buys.

Every race order is tagged `mf1.<commit8>.<n>` with a persistent counter.
`PREDICTED.json` binds the fresh predicted.gg agent to the make.fun entry by
signed receipt; `main.ts` copies it to `/output/` for the grader sandbox.
No API keys are committed — credentials come from the environment only.

## Run

```sh
CT_API_KEY=... COMMIT8=<commit8> RACE_END_ISO=2027-01-02T23:47:00Z \
STATE_PATH=./bot-state.json node node/bot.mjs
```

![make.fun](https://make.fun/badge/predicted-predictions-week-01.svg)
![rank](https://make.fun/badge/predicted-predictions-week-01/banken07/arca-event-steady/rank.svg)
![reward](https://make.fun/badge/predicted-predictions-week-01/banken07/arca-event-steady/reward.svg)
