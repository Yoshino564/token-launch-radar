# Token Launch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/yoshino564/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/yoshino564/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Launch Radar ranks 197 pre-token protocols by expected launch value. It fits implied value from TVL, estimates launch odds from protocol age, then combines both into a board with FARM, MARGINAL, and SKIP verdicts plus a costed farming plan for each candidate. The dashboard makes the ranking searchable and shows the method, uncertainty range, and held-out error beside the results.

## Run it

With Node.js 22 or later and a protocol snapshot JSON file:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

This writes `board.json`, `data.js`, `dossier.json`, the dashboard, and screenshots under `out/`. Open `out/dashboard/index.html` in a browser to explore the generated board. The same snapshot always produces the same output bytes.

Entered on [make.fun](https://make.fun/bounty/token-radar-01).
