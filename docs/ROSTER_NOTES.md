# Roster notes

Generated from `src/data/rosters/*.csv` by `CALIBRATE=1 npx vitest run src/dev/rosterNotes.test.ts`.

The team files list the real players I know of on each roster, with approximate ratings, ages, experience and contracts.
They reflect rosters as of the end of the 2025 season, plus the 2025 trades I know of. **Not included:**
- 2026 free agency moves and the 2026 draft class (rookies drafted in April 2026).
- Practice squad players: no team file names any, so all 16 practice squad spots per team are generated.
- Retirements announced after the 2025 season (e.g. players who may have retired are still listed unless noted in the file).

Every slot not covered by a real player is filled with a **generated player** (made-up name, ratings set for the depth slot
and shifted by the strength of the team's real core). Generated names change with every new game, so this file lists the
positions they fill. Edit a team file, or export/import rosters in Settings, to replace them.

League total: 1430 real players and 778 generated (including 512 generated practice squad players).

| Team | Real on 53 | Generated on 53 | Generated positions (53-man roster) | Generated PS |
|---|---|---|---|---|
| ARI | 45 | 8 | HB, FB, WR, C, RG, LOLB, ROLB, FS | 16 |
| ATL | 43 | 10 | QB, HB, FB, WR, LT, RG, LOLB ×2, ROLB, FS | 16 |
| BAL | 48 | 5 | HB, LG, RG, LOLB, ROLB | 16 |
| BUF | 46 | 7 | QB, HB, LG, RT, LOLB, ROLB, SS | 16 |
| CAR | 43 | 10 | QB, HB, FB, WR, LG, RT, LOLB, MLB, ROLB, CB | 16 |
| CHI | 46 | 7 | HB, FB, WR, RG, RT, LOLB, ROLB | 16 |
| CIN | 44 | 9 | FB, WR, LT, C, RG, LOLB ×2, ROLB, FS | 16 |
| CLE | 45 | 8 | HB, FB, WR, LG, RT, LOLB, ROLB, FS | 16 |
| DAL | 46 | 7 | QB, HB, WR, LG, RG, LOLB, ROLB | 16 |
| DEN | 44 | 9 | FB, WR ×2, LG, RT, RE, LOLB, ROLB, FS | 16 |
| DET | 43 | 10 | HB, FB, WR, LG, C, RT, DT, LOLB, ROLB, FS | 16 |
| GB | 46 | 7 | HB, FB, LG, RT, LOLB, ROLB, FS | 16 |
| HOU | 46 | 7 | FB, WR, C, RG, LOLB, ROLB, FS | 16 |
| IND | 44 | 9 | HB, FB, WR, LG, RT, LOLB, ROLB ×2, SS | 16 |
| JAX | 44 | 9 | QB, HB, FB, RG, RT, LE, LOLB, ROLB, CB | 16 |
| KC | 45 | 8 | QB, HB, FB, LG, RT, LOLB, ROLB, FS | 16 |
| LAC | 45 | 8 | HB, FB, LG, C, RT, LOLB, MLB, ROLB | 16 |
| LAR | 45 | 8 | HB, FB, WR, C, RG, LOLB, MLB, FS | 16 |
| LV | 45 | 8 | HB, FB, WR, LG, C, LOLB, ROLB, SS | 16 |
| MIA | 45 | 8 | HB, WR, LG, RT, LE, RE, LOLB, ROLB | 16 |
| MIN | 44 | 9 | HB, WR, RG, RT, DT, LOLB, MLB, ROLB, SS | 16 |
| NE | 45 | 8 | QB, HB, TE, RG, RT, RE, LOLB, ROLB | 16 |
| NO | 42 | 11 | HB, FB, WR, LT, C, RG, LOLB, MLB, ROLB, CB, SS | 16 |
| NYG | 44 | 9 | HB, FB, WR, LG, C, RE, LOLB, ROLB, FS | 16 |
| NYJ | 46 | 7 | HB, LT, RG, LE, LOLB, ROLB, FS | 16 |
| PHI | 45 | 8 | HB, WR, LT, RG, LOLB, ROLB, CB, FS | 16 |
| PIT | 42 | 11 | HB, FB, WR, LT, LG, C, RT, LE, RE ×2, LOLB | 16 |
| SEA | 46 | 7 | HB, LG, RT, LE, RE ×2, FS | 16 |
| SF | 45 | 8 | HB, WR, LG, RT, LOLB, MLB, ROLB, SS | 16 |
| TB | 44 | 9 | HB, FB, C, RG, RT, RE ×2, LOLB, FS | 16 |
| TEN | 45 | 8 | QB, HB, FB, RG, RT, DT, LOLB, ROLB | 16 |
| WAS | 44 | 9 | HB, FB, WR, RG, RT, LOLB ×2, ROLB, FS | 16 |

## Known gaps and approximations

- Ratings are my estimates in the spirit of Madden-style overalls, not official numbers.
- Contracts: salary per year, length, first season and signing bonus are approximate. Rows without a contract use the rookie scale (if drafted in the last 4 years) or an estimated market deal.
- Draft slot numbers are approximate and only used for rookie-scale salaries.
- A few late-2025 depth players may be missing or on the wrong team; these show up as generated backups at that position.
