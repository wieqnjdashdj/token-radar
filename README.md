# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/wieqnjdashdj/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/wieqnjdashdj/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads a sealed snapshot of the protocol universe,
ranks every pre-token protocol by what its launch would be worth, and hands
in a dashboard a reader can use to pick the next protocol to farm.

## What it does

`main.ts` (Node 22, standard library only) reads `snapshot.json`, scores
every protocol that records no token and is not a wrapped, staked or bridged
product of one that trades, and writes:

- `board.json` — the ranked board: all 40 watchlist protocols plus every
  further protocol that passes the same rule, above the floor or below it.
  Ranks 1..N, implied values non-increasing, seven farm steps per row.
- `data.js` — the same board as `window.RADAR`, for the dashboard.
- `dashboard/` — a static page with no network: the board, a detail view
  for each protocol, search and filters, and the live-token protocols set
  aside with their market caps.
- `screenshots/` — the board, a detail view, and a filtered view.
- `dossier.json` — built with `vendor/makefun-board.ts`.

## The model

Implied value is a power law fitted to the snapshot itself, not hand-set:

```
implied = round(1058.456 × tvl_usd ^ 0.5223)
```

The 128 protocols that already trade carry a real market cap, and the model
regresses log(market cap) on log(TVL): a = 6.9646, b = 0.5223. A protocol's
market cap grows with roughly the square root of its TVL, so a giant is
worth less per dollar of TVL than a small one. The dashboard recomputes
every row in the page and checks it against the board.

Token odds are a logistic on age and TVL, fitted on the same snapshot:
P(has token) = σ(−3.782 + 0.512·log(age_days) − 0.052·log(TVL)). Odds are
1 − P(has token), and expected value = implied × odds, shown beside every
row. The odds are calibrated by age band — the predicted share of peers with
a token against the share the snapshot actually records.

### Held-out validation (blind miss, as a multiple of the real market cap)

| model | in-sample | held-out A→B | held-out B→A | walk-forward |
| --- | --- | --- | --- | --- |
| power law (TVL only) | x3.37 | x3.47 | x3.56 | x2.91 |
| full model (TVL + growth + age + category) | x3.30 | x4.13 | x5.71 | x5.44 |
| hand-set starter (TVL × 0.30 × growth × maturity) | x5.16 | — | — | — |

Growth, age and category were fitted and dropped: they help in-sample but
make the held-out miss worse on both halves and on walk-forward. A 7-day
spike is mostly noise that mean-reverts, age adds nothing once TVL is in,
and 128 live protocols cannot support eight category dummies without
overfitting. The rule for keeping a term is that it must improve the miss
on both held-out halves and on walk-forward — the power law is the only
model that does.

### Farm economics

Each farm plan carries its gas in dollars and its active minutes. Gas and
time are costed at $25 an hour, capital at 5% a year while it sits in the
farm; the expected reward assumes one farmer receives 0.1 basis points
(0.001%) of the implied value — a deliberately small share, so the
net-per-hour verdict is conservative. Age is the days since the protocol
was first listed; an unlisted age counts as 365 days. No protocol name is
special-cased. The detail view plots each protocol on the size curve
beside its category peers.

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

## License

MIT. See LICENSE.

---

<sub>Entered on [make.fun](https://make.fun/?ref=9xed67jh&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
