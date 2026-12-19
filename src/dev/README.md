Calibration harnesses, excluded from `npm test`. Run one with:

    CALIBRATE=1 npx vitest run src/dev/calibrate.test.ts --silent=false

- `calibrate.test.ts`: league-wide per-game averages for one season (SEED=n to vary)
- `winrate.test.ts`: win rate vs. starter OVR gap (tunes `CONFIG.sim.ratingImpact`)
- `long.test.ts`: 8 seasons; save size, roster sizes, cap legality, rating drift
- `repeat.test.ts`: the opening league replayed N times; average wins per team vs team rating, win rate by rating gap
- `spread.test.ts`: N consecutive seasons; team rating spread, starter/QB OVR drift, wins of top-4/bottom-4 rated teams
- `norms.test.ts`: stat leaders (#1/#5/#10), per-game averages and named QBs' rushing lines over N seasons
- `rosterNotes.test.ts`: writes docs/ROSTER_NOTES.md (real players and generated slots per team)

Data scripts (run from the repo root):

- `rebuildRosters.test.ts`: rebuilds src/data/rosters/*.csv from an nflverse roster file (ROSTER_FILE=path)
- `applyEaRatings.py`: applies EA Madden ratings JSON to the roster CSVs (`python3 -I src/dev/applyEaRatings.py file.json`)
