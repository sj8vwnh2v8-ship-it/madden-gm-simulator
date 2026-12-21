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

## Phase 1.2: Real rosters and data editing
- [x] Full 2026 roster data: one editable CSV per team in `src/data/rosters/` (42-48 real players each, ages, experience, dev traits, draft slots, contracts); gaps generated and listed in docs/ROSTER_NOTES.md
- [x] Practice squad (16 per team): cutdown moves young cuts there, promote / move to PS on the player card, PS filter on the roster
- [x] Rookie scale contracts by draft slot
- [x] Real 2027 draft class (`src/data/draft/2027.csv`) filled to 256 with generated prospects; later classes generated
- [x] Automatic 7-round draft at rollover (CPU need + best available; the user's picks are auto-picked for now); undrafted prospects join free agency
- [x] Draft Class screen (big board, projected round, potential grade)
- [x] Settings: roster CSV export (all teams or mine) and import (matches existing players by name, keeps stats; exact contracts round-trip)
- [x] Settings: draft class CSV import and export
- [x] Player editor (name, position, archetype, age, years pro, jersey, dev, every rating, potential, team, PS, contract)
- [x] CPU cap management: restructures (never the same deal two years running) before cuts, and refill after cap cuts
- [x] Save format v3 with migration
- [x] (Fixed in Phase 2 by real re-sign, free agency and trade AI) Over many seasons team ratings converged (rating spread shrinks after ~5 seasons). The placeholder re-sign logic is the main cause; the Phase 2 re-sign, free agency and trade AI should fix it.

## Phase 1.3: Laptop and Watch Game
- [x] Laptop layout: left sidebar instead of the bottom tab bar from 1024px, wider content, two-column Home, hover states, Escape to go back
- [x] Watch Game: replay your game play by play on a field (rush green, pass blue, loss/turnover red, punt/kick yellow), cleared after each drive; pause, step, next drive, skip to final, 1x/2x/4x; replay from the box score

## Phase 2: Rebuild loop
- [x] Trade Center: one value function (OVR, position premium, age curve, contract surplus, dev trait, years of control; picks on a draft value chart), contend/rebuild modes, difficulty surplus, value meter
- [x] Trade block, Get Offers, CPU counter offers, "What would it take?", incoming CPU offers, trade history, deadline after Week 8 (toggle in Settings)
- [x] CPU-to-CPU trades (more near the deadline and during the draft)
- [x] Offseason stages, labeled on Home: Re-Sign Players > Free Agency Day 1 (Frenzy) > Day 2 > Day 3 > Draft Prep and Combine > NFL Draft > Undrafted Rookies > Training Camp
- [x] Sim ahead menu: Week 6, trade deadline, Week 12, Playoffs, Offseason, and each offseason stage
- [x] Re-sign stage: asks, players who want to test the market, exclusive/non-exclusive franchise and transition tags, RFA/ERFA tenders, 5th-year options, extensions, Auto re-sign
- [x] Stars move: ring chasers leave losing teams, personalities that want the market, teams that won't pay (cap, aging, RBs, younger starter, rebuilding)
- [x] Free agency: 12-hour Frenzy hour by hour, then Days 2 and 3 with falling asks; 12 motivations, interest meter, offer sheets (match or take compensation)
- [x] Scouting: 5 scouts (tiers 3/2/1/1/1) in National, West, Central, Northeast, Southeast; Week 3 regional, Week 8 national, Week 11 focus, combine; grade ranges that narrow
- [x] Live 7-round draft (Draft Room): staff pick, sim to my pick, trade-down offers, CPU draft-day trades, rookie contracts; undrafted rookies stage
- [x] User restructures with void years; 5-year cap sheet with future dead money
- [x] In-season XP and weekly training focus; dev trait changes (one tier down at most per year)
- [x] CPU cap discipline: under the cap after every offseason, no 4+ year deals at 32+, position minimums (10-season auto-sim test)
- [x] nflverse roster CSV import (e.g. roster_2026.csv); "Next Year's Draft Class" import for any year
- [x] PWA update banner ("Update available — tap to reload"), saves first

## Phase 3: Depth and drama
- [x] Coaches: HC/OC/DC archetypes, levels, abilities; firings and hires; my approval rating (Coaches screen, Black Monday, job offers when fired)
- [x] Personality types: holdouts, trade demands, contract asks, FA choices
- [x] Morale (weekly drift, on-field effect below 30)
- [x] Contract negotiation screen with Patience and Interest meters
- [x] Injuries with recovery ranges, injured reserve (real IR lists on the rosters), wear and tear
- [x] Awards (MVP, OPOY, DPOY, OROY, DROY, COY, All-Pro), league history and records (single season, career, team, vs. NFL records)
- [x] News feed with filters
- [x] Rosters rebuilt from the 2026 nflverse file; updated to the current (Week 15) rosters with in-season trades, signings and full practice squads
- [x] Madden NFL 27 ratings (latest update, Week 1 fallback) for every matched player (overall, all attributes, archetype, dev trait, jersey, college)
- [x] Fantasy draft start option; roster CSV import at new game
- [x] Remaining settings: GM can be fired, holdouts, wear and tear
- [x] Instant answers: re-signs, extensions and free agent offers say yes, "thinking about it" or no right away
- [x] Playoff bracket card on Home when my team is out; team needs in the Draft Room; Power Rankings (League tab)
- [x] CPU teams keep their young stars (options, tags, re-sign news); tagged players listed apart from free agents
- [x] Gentler aging (no speed double-dip), smaller growth headroom; trade value never negative

## Phase 4: Realism and polish
- [x] Team needs on the Scouting screen (focus prospects) and in the Draft Room
- [x] Archetypes drive progression (a Power Back gains TRK/STR/BCV, a Speed Rusher SPD/FMV/ACC) and change as attributes move (an aging Deep Threat becomes a Possession/Physical receiver)
- [x] Players of the Week (AFC/NFC offense and defense) and career/season milestones in the news; Season Recap screen after the Super Bowl (Home, League History)
- [x] Team stats with league ranks (League > Leaders > Team stats) and head-to-head series since 2026 (next game card, team pages)
- [x] Cap impact on the trade screen: both teams' cap space this season and next, dead money left behind, salary each player carries
- [x] Mock draft (round 1 before the draft, next 32 picks during it) and pick grades with class grades for every team
- [x] Player card: team for each season and career totals
- [x] Season result banner on Home: missed the playoffs, knocked out in which round, or Super Bowl champions
- [x] 20-season balance check (talent drift and spread), with drift limits in the 10-season test

## Phase 5: GM career and team building
- [x] Coaching schemes (offense: West Coast, Air Raid, Power Run, Spread Option, Balanced; defense: 4-3 Attack, 3-4 Two-Gap, Cover 2 Zone, Man Blitz, Balanced) with 1-2 recommended from my starters, fit grades, game-day effects and Fit marks on roster, free agency, scouting and the draft board
- [x] Owner goals each season (results, roster and management goals by team situation), live progress on Home and Coaches, scored into approval
- [x] Trade tools: player comparison, find a starter, trade-for-need suggestions
- [x] Contract realism: comparable deals, agents and counter offers, in-season talk freezes, hometown and loyalty discounts
- [x] Game day: weather, home field (loud stadiums, neutral Super Bowl), game plans with a suggested plan, injury report
- [x] Franchise history pages (record, titles, season by season, franchise leaders and single-season bests, Hall of Famers) and a Hall of Fame with a yearly vote

## Phase 6: League life and depth
- [x] Real rivalries researched from the last 50 years (Chiefs-Bills, Patriots-Colts, Cowboys-49ers and more, plus every division feud) with how they started and their key moments; new rivalries born from big playoff games; heat cools over time; rivalry games swing more; Rivalries screen and a rivalry note on game day
- [x] Breakout players: hidden gems nobody scouted (late-rounders and young players), once-in-a-lifetime jumps, players who outplay their rating; generational prospects in some draft classes
- [x] Draft depth: prospect interviews (personality), medical flags at the combine, a trade-up calculator in the Draft Room
- [x] Weekly storylines: streaks, perfect and winless teams, rivalry results, coaches on the hot seat, an impatient owner, contract-year stars, traded stars reacting, benched starters complaining; Headlines card on Home and a Stories news filter
- [x] Quality of life: Inbox (to-dos with shortcuts and unread messages), Auto-manage toggles (depth chart, IR, re-signings, roster fill, cut to 53), automatic save backups before every Advance with Restore, Help screen, keyboard shortcuts (Esc, ?, I)

## Play feedback
- [x] Team needs on the Free Agents screen (Need column, My needs filter)
- [x] Fewer injuries (NFL-level frequency; opening reserve lists trimmed)
- [x] Free Agents > Signed tab: every signing this league year (new team, old team, years, $/yr, total, guaranteed, when), filterable by team and position
- [x] Draft Room > Interviewed tab: prospects I interviewed with board rank, potential, personality, interview notes, medical flag and where they were drafted
- [x] Game management: real coach 4th-down, two-point and RB-rotation tendencies from play-by-play; my overrides plus D-line rotation and tempo; 4th-down stats

## Next ideas
- [ ] Rating inflation watch: many stars reach 99 after 8-10 simulated seasons (team ratings stay balanced, but the top end bunches up)
