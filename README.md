# Fantasy Football Playoffs

Custom playoff bracket with live, player-level scoring for ESPN league `1118906136` (Dads and Degenerates).

## Bracket

| Round | Week | Matchups |
|---|---|---|
| Wild Card | 14 | 6 vs 7, 5 vs 8 |
| Quarterfinal | 15 | 4 vs W(6/7), 3 vs W(5/8) |
| Semifinal | 16 | 1 vs W(4/6/7), 2 vs W(3/5/8) |
| Championship | 17 | Semifinal winners |

Seeds 1 and 2 get a double bye, 3 and 4 a single bye. Ties go to the higher seed.
Each team's score is computed from its ESPN starting lineup for that week, so it doesn't matter who ESPN itself pairs them with.

## Config (env vars, see `fly.toml`)

- `LEAGUE_ID`, `SEASON`
- `PLAYOFF_START_WEEK`: first playoff week (defaults to the week after ESPN's regular season)
- `SEEDS`: comma-separated ESPN team ids for seeds 1-8 (otherwise ESPN's live standings are used)
- `ESPN_S2`, `SWID`: only needed if the league is private (set with `fly secrets set`)

## Run

```
npm start          # http://localhost:8080
npm run demo       # sample data, or add ?demo=1 to any URL
fly deploy         # deploy to Fly.io
```

No dependencies: Node 20+ only.
