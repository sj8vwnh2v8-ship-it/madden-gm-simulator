# Roadmap

Each phase leaves the app playable and deployed. Check items off as they land.

## Phase 1: Playable core
- [x] Project setup: Vite + React + TypeScript (strict), PWA, Vitest
- [x] GitHub Actions workflow that tests, builds and deploys to GitHub Pages
- [x] Data: 32 teams with divisions and colors
- [x] Data: seeded real-player rosters (approximate, ~13-20 per team) and a player generator that fills to 53
- [x] Engine: seeded RNG saved in the game file
- [x] Engine: 17-game / 18-week schedule with one bye per team (NFL rotation formula)
- [x] Engine: play-by-play game sim with box scores and season stat lines
- [x] Engine: standings with NFL tiebreakers
- [x] Engine: 14-team playoffs (Wild Card, Divisional, Conference, Super Bowl)
- [x] Engine: depth chart auto-build (skips injured players)
- [x] Engine: basic contracts and cap (base salary, prorated bonus, dead money on cuts, rollover)
- [x] Engine: season rollover with simple aging, retirements and roster refill (auto re-sign and auto-rookie placeholders, see DECISIONS.md)
- [x] Screens: New Game, Home + Advance, Roster, Depth Chart, Player Card
- [x] Screens: Schedule/Results, Box Score, Standings, Stat Leaders
- [x] Screens: Cap Sheet, Settings, Save/Load with export and import
- [x] Tests: sim targets, cap math, schedule

## Phase 1.1: Play-test fixes
- [x] Team strength calibration: wider seed rating spread, team rating that predicts wins, sim sensitivity tuned
- [x] Test: 50 simulated seasons, top-4 rated teams average 11-13 wins, bottom-4 average 4-6, clearly better roster wins 65-75%
- [x] QB rushing: designed runs, scrambles, goal-line keepers and sneaks by archetype and SPD/ACC/AGI
- [x] Test: league-wide season averages and stat leaders (passing, rushing, receiving, sacks, INTs, tackles, kicking) vs NFL ranges
- [x] Hidden potential with letter grade and scouting confidence on roster and player card; Projected column
- [x] Progression driven by age, dev trait, potential and playing time (offseason)
- [x] Preseason: 3 games vs non-division opponents, starters play ~1 quarter, separate preseason stats, Sim whole preseason
- [x] Save format v2 with migration of older saves

## Phase 2: Rebuild loop
- [ ] Trades: one value function, value meter, trade block, Get Offers, counters, deadline
- [ ] CPU-to-CPU trades
- [ ] Re-sign phase, franchise/transition tags, RFA tenders
- [ ] Free agency: 12-hour Frenzy, weekly open market, motivations, interest meter
- [ ] Draft classes (~250 prospects) with hidden ratings and dev traits
- [ ] Scouting: 5 scouts, regions, grade ranges that narrow, combine
- [ ] 7-round draft with CPU need + BPA logic and draft-day trades; UDFA signing
- [ ] Rookie scale contracts and 5th-year option
- [ ] Restructures, void years, full 5-year cap sheet including future dead money
- [ ] Practice squad (16)
- [ ] In-season XP and weekly training, dev trait changes (offseason growth toward potential is done)
- [ ] CPU AI cap discipline: always under the cap, sensible contracts, position minimums
- [ ] Expand seed rosters to ~25 real players per team; CSV roster import

## Phase 3: Depth and drama
- [ ] Coaches: HC/OC/DC archetypes, levels, abilities; firings and hires; my approval rating
- [ ] Personality types: holdouts, trade demands, contract asks, FA choices
- [ ] Morale
- [ ] Awards (MVP, OPOY, DPOY, OROY, DROY, COY, All-Pro), league history and records
- [ ] News feed
- [ ] Archetypes driving progression; fantasy draft start option
- [ ] All remaining settings (draft class strength, trade deadline toggle, etc.)
