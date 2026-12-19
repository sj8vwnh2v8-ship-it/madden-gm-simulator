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

League total: 2530 real players and 21 generated (including 512 generated practice squad players).

| Team | Real on 53 | Reserve lists | Generated on 53 | Generated positions (53-man roster) | Generated PS |
|---|---|---|---|---|---|
| ARI | 52 | 15 | 1 | LOLB | 0 | 1 real player(s) released to make room for a missing position
| ATL | 53 | 12 | 0 | - | 1 |
| BAL | 53 | 11 | 0 | - | 0 | 1 real player(s) released to make room for a missing position
| BUF | 53 | 5 | 0 | - | 0 | 1 real player(s) released to make room for a missing position
| CAR | 53 | 10 | 0 | - | 0 | 2 real player(s) released to make room for a missing position
| CHI | 52 | 16 | 1 | FB | 0 |
| CIN | 52 | 5 | 1 | LOLB | 1 | 1 real player(s) released to make room for a missing position
| CLE | 53 | 10 | 0 | - | 0 | 2 real player(s) released to make room for a missing position
| DAL | 52 | 8 | 1 | HB | 0 | 1 real player(s) released to make room for a missing position
| DEN | 53 | 8 | 0 | - | 0 | 1 real player(s) released to make room for a missing position
| DET | 53 | 17 | 0 | - | 0 | 3 real player(s) released to make room for a missing position
| GB | 53 | 11 | 0 | - | 0 | 1 real player(s) released to make room for a missing position
| HOU | 53 | 15 | 0 | - | 0 | 4 real player(s) released to make room for a missing position
| IND | 51 | 9 | 2 | LOLB, ROLB | 0 | 3 real player(s) released to make room for a missing position
| JAX | 51 | 12 | 2 | RT, CB | 0 | 3 real player(s) released to make room for a missing position
| KC | 53 | 13 | 0 | - | 0 |
| LAC | 53 | 11 | 0 | - | 2 | 2 real player(s) released to make room for a missing position
| LAR | 53 | 16 | 0 | - | 0 | 2 real player(s) released to make room for a missing position
| LV | 53 | 6 | 0 | - | 0 | 1 real player(s) released to make room for a missing position
| MIA | 49 | 15 | 4 | QB, HB, WR, RG | 0 |
| MIN | 53 | 9 | 0 | - | 0 | 2 real player(s) released to make room for a missing position
| NE | 53 | 8 | 0 | - | 0 | 2 real player(s) released to make room for a missing position
| NO | 53 | 9 | 0 | - | 0 | 2 real player(s) released to make room for a missing position
| NYG | 53 | 14 | 0 | - | 0 | 3 real player(s) released to make room for a missing position
| NYJ | 51 | 10 | 2 | QB, LOLB | 0 | 1 real player(s) released to make room for a missing position
| PHI | 52 | 8 | 1 | LOLB | 0 | 2 real player(s) released to make room for a missing position
| PIT | 53 | 11 | 0 | - | 0 | 1 real player(s) released to make room for a missing position
| SEA | 53 | 11 | 0 | - | 0 | 2 real player(s) released to make room for a missing position
| SF | 51 | 16 | 2 | LOLB, ROLB | 0 | 3 real player(s) released to make room for a missing position
| TB | 53 | 2 | 0 | - | 0 | 1 real player(s) released to make room for a missing position
| TEN | 53 | 10 | 0 | - | 0 | 1 real player(s) released to make room for a missing position
| WAS | 53 | 10 | 0 | - | 0 | 1 real player(s) released to make room for a missing position

## Known gaps and approximations

- Ratings: about 60 star and rookie overalls match the published Madden NFL 27 launch ratings (docs/ratings/madden27-confirmed.txt, applied with `python3 src/dev/applyRatings.py docs/ratings/madden27-confirmed.txt`). The rest are estimates in the same spirit; rookies are estimated from draft slot on the Madden 27 rookie scale.
- Contracts: salary per year, length, first season and signing bonus are approximate. Rows without a contract use the rookie scale (if drafted in the last 4 years) or an estimated market deal.
- Draft slot numbers are approximate and only used for rookie-scale salaries.
- The file lists 3-4 edge rushers as OLB and generic DE/T/G/S spots; the game moves them to LE/RE, LT/RT, LG/RG and FS/SS to fill both sides.
- A position the file leaves empty (a team with no long snapper, say) gets a generated player, and the weakest real player at the deepest position is released to keep 53.
