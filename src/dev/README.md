Calibration harnesses, excluded from `npm test`. Run one with:

    CALIBRATE=1 npx vitest run src/dev/calibrate.test.ts --silent=false

- `calibrate.test.ts`: league-wide per-game averages for one season (SEED=n to vary)
- `winrate.test.ts`: win rate vs. starter OVR gap (tunes `CONFIG.sim.ratingImpact`)
- `long.test.ts`: 8 seasons; save size, roster sizes, cap legality, rating drift
