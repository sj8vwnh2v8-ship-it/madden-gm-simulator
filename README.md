# GM Simulator

A single-player pro football general manager game for the phone browser, inspired by franchise modes. Pick one of 32 teams and run it over unlimited seasons. Games are simulated from ratings and shown as scores, box scores and play-by-play.

- Live: https://sj8vwnh2v8-ship-it.github.io/madden-gm-simulator/ (once GitHub Pages is enabled)
- Spec: [CLAUDE.md](CLAUDE.md) · Plan: [docs/ROADMAP.md](docs/ROADMAP.md) · Rule calls: [docs/DECISIONS.md](docs/DECISIONS.md)

## Develop

    npm install
    npm run dev      # http://localhost:5173/madden-gm-simulator/
    npm test         # engine unit tests (sim targets, cap math, schedule, standings, season loop)
    npm run build    # type-check and production build into dist/

Pushes to `main` run the tests, build and deploy to GitHub Pages (`.github/workflows/deploy.yml`).

Roster data is approximate and unofficial. Not affiliated with the NFL, the NFLPA or EA Sports.
