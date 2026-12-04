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

Implied value is one function of three figures from the snapshot:

```
growth    = clamp(change_7d, -80, 150)          (0 when unreported)
growth ×  = 1 + growth / 100 × 0.6 up, 0.8 down
maturity  = 0.5 + min(age_days, 1460) / 1460 × 0.5
implied   = round(tvl_usd × 0.30 × growth × maturity)
```

Age is the days since the protocol was first listed; an unlisted age counts
as 365 days. A falling TVL is marked harder than a rising one is rewarded.
No protocol name is special-cased. The dashboard recomputes every row
in the page and checks it against the board.

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

## License

MIT. See LICENSE.

---

<sub>Entered on [make.fun](https://make.fun/?ref=9xed67jh&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
