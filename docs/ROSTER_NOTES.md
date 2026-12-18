# Roster notes

Generated from `src/data/rosters/*.csv` by `CALIBRATE=1 npx vitest run src/dev/rosterNotes.test.ts`.

The team files follow the nflverse 2026 Week 1 roster file: every player on each 53-man roster plus each team's reserve lists
(injured reserve, PUP, NFI, suspended), with team, position, age and experience from that file. Ratings, dev traits and contracts
are approximate: players already in the earlier data kept theirs, the rest (mostly 2026 rookies and depth signings) are estimated
from draft slot and experience. Rebuild from a newer file with
`ROSTER_FILE=path CALIBRATE=1 npx vitest run src/dev/rebuildRosters.test.ts`. **Not included:**
- Practice squads: the file has none, so all 16 practice squad spots per team are generated.
- Reserve-list players start on IR with an estimated return date (the file doesn't say how long they are out).

Every slot not covered by a real player is filled with a **generated player** (made-up name, ratings set for the depth slot
and shifted by the strength of the team's real core). Generated names change with every new game, so this file lists the
positions they fill. Edit a team file, or export/import rosters in Settings, to replace them.

League total: 1910 real players and 521 generated (including 512 generated practice squad players).

| Team | Real on 53 | Reserve lists | Generated on 53 | Generated positions (53-man roster) | Generated PS |
|---|---|---|---|---|---|
| ARI | 53 | 9 | 0 | - | 16 |
| ATL | 51 | 9 | 2 | LOLB, ROLB | 16 | 2 real player(s) released to make room for a missing position
| BAL | 53 | 5 | 0 | - | 16 |
| BUF | 53 | 5 | 0 | - | 16 |
| CAR | 53 | 7 | 0 | - | 16 |
| CHI | 53 | 11 | 0 | - | 16 |
| CIN | 52 | 2 | 1 | LOLB | 16 | 1 real player(s) released to make room for a missing position
| CLE | 53 | 7 | 0 | - | 16 |
| DAL | 53 | 5 | 0 | - | 16 |
| DEN | 52 | 6 | 1 | LS | 16 | 1 real player(s) released to make room for a missing position
| DET | 53 | 7 | 0 | - | 16 |
| GB | 53 | 7 | 0 | - | 16 |
| HOU | 53 | 10 | 0 | - | 16 |
| IND | 53 | 6 | 0 | - | 16 |
| JAX | 53 | 6 | 0 | - | 16 |
| KC | 53 | 6 | 0 | - | 16 |
| LAC | 52 | 4 | 1 | P | 16 | 1 real player(s) released to make room for a missing position
| LAR | 52 | 7 | 1 | HB | 16 |
| LV | 53 | 8 | 0 | - | 16 |
| MIA | 53 | 7 | 0 | - | 16 |
| MIN | 53 | 6 | 0 | - | 16 |
| NE | 53 | 7 | 0 | - | 16 |
| NO | 53 | 15 | 0 | - | 16 |
| NYG | 53 | 8 | 0 | - | 16 |
| NYJ | 53 | 7 | 0 | - | 16 |
| PHI | 53 | 5 | 0 | - | 16 |
| PIT | 53 | 6 | 0 | - | 16 |
| SEA | 53 | 7 | 0 | - | 16 |
| SF | 51 | 11 | 2 | P, LS | 16 | 2 real player(s) released to make room for a missing position
| TB | 53 | 3 | 0 | - | 16 |
| TEN | 53 | 8 | 0 | - | 16 |
| WAS | 52 | 6 | 1 | CB | 16 | 1 real player(s) released to make room for a missing position

## Known gaps and approximations

- Ratings: about 60 star and rookie overalls match the published Madden NFL 27 launch ratings (docs/ratings/madden27-confirmed.txt, applied with `python3 src/dev/applyRatings.py docs/ratings/madden27-confirmed.txt`). The rest are estimates in the same spirit; rookies are estimated from draft slot on the Madden 27 rookie scale.
- Contracts: salary per year, length, first season and signing bonus are approximate. Rows without a contract use the rookie scale (if drafted in the last 4 years) or an estimated market deal.
- Draft slot numbers are approximate and only used for rookie-scale salaries.
- The file lists 3-4 edge rushers as OLB and generic DE/T/G/S spots; the game moves them to LE/RE, LT/RT, LG/RG and FS/SS to fill both sides.
- A position the file leaves empty (a team with no long snapper, say) gets a generated player, and the weakest real player at the deepest position is released to keep 53.
