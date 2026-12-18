# MADDEN GM SIMULATOR

## What this is
A single-player NFL general manager game modeled on Madden NFL's Franchise mode, played in a phone browser. I control one of 32 NFL teams and rebuild it over unlimited seasons through trades, free agency, the draft, contracts and coaching. No 3D gameplay: games are simulated from ratings and shown as scores, box scores and play-by-play text.

## Tech stack
- Vite + React + TypeScript (strict mode)
- PWA via vite-plugin-pwa: installable to the iPhone home screen, works offline
- Saves in IndexedDB (idb-keyval): multiple save slots, plus export/import save as a JSON file
- Vitest for tests
- Deploy to GitHub Pages with GitHub Actions on every push to main (Vite base = '/madden-gm-simulator/')
- No backend, no accounts, no paid services

## Architecture
- src/engine/ = pure TypeScript game logic, no React. Every system (sim, schedule, cap, trades, free agency, draft, progression, CPU AI) lives here with unit tests.
- src/ui/ = React screens only, reading and writing state through one store.
- src/data/ = teams, roster data (one CSV per team in src/data/rosters/), real draft classes (src/data/draft/YEAR.csv), name lists, colleges.
- src/config.ts = every tuning number (cap growth, injury rate, trade difficulty, progression rates). Never hard-code these.
- All randomness goes through one seeded RNG saved in the game file.
- Keep save files small: store season stat lines per player, not every play.

## Phone-first UI
- Design for a ~390px-wide iPhone screen first. It must also be fully playable on a laptop: from 1024px wide, use a left sidebar instead of the bottom tab bar, wider content, hover states and keyboard shortcuts (Escape = back).
- Bottom tab bar: Home, Roster, Trades, League, More.
- Tap targets at least 44px, no hover-only actions.
- Big tables (rosters, free agents, draft board) are sortable and filterable with sticky headers, and scroll sideways inside the table only.
- Dark theme, team colors as accents, no NFL or Madden logos or images.
- Home has one big Advance button that moves to the next week or stage and first lists anything needing my attention.

## League rules
- 32 real NFL teams: AFC East (BUF, MIA, NE, NYJ), AFC North (BAL, CIN, CLE, PIT), AFC South (HOU, IND, JAX, TEN), AFC West (DEN, KC, LV, LAC), NFC East (DAL, NYG, PHI, WAS), NFC North (CHI, DET, GB, MIN), NFC South (ATL, CAR, NO, TB), NFC West (ARI, LAR, SF, SEA).
- 17 games over 18 weeks with one bye. Division rivals twice. Approximate the NFL rotation for the rest.
- Playoffs: 7 teams per conference, the 1 seed gets a bye. Wild Card, Divisional, Conference, Super Bowl.
- Year loop: Training camp > Preseason (3 games, then cut to 53) > Weeks 1-18 (trade deadline after Week 8) > Playoffs > Awards > Coach firings and hires > Retirements > Re-sign and tags > Free agency > Draft prep and combine > Draft (7 rounds) > Undrafted free agents > Offseason progression and aging > next season.

## Players
- Positions: QB HB FB WR TE LT LG C RG RT LE RE DT LOLB MLB ROLB CB FS SS K P LS.
- Attributes 0-99: physical (SPD ACC AGI COD STR JMP), general (AWR STA INJ TGH), passing (THP SAC MAC DAC RUN TUP PAC), ball carrier (CAR BCV TRK ELU SFA SPM JKM), receiving (CTH CIT SPC route running RLS), blocking (PBK RBK IBL), defense (TAK HTP PUR PRC BSH PMV FMV MCV ZCV PRS), kicking (KPW KAC RET).
- Overall = a position-weighted formula. Each position has 2-4 archetypes.
- Dev trait: Normal, Star, Superstar, X-Factor, which sets XP speed.
- Hidden potential (ceiling OVR). Shown on the player card and roster as a letter grade (A+ to F) with a confidence level (Low, Medium, High, Exact). Confidence is low for rookies and exact by about year 4. The roster has a Projected column (expected OVR next season).
- QB archetypes set running style: Scrambler and Improviser run (designed runs and scrambles, driven by SPD/ACC/AGI); Field General and Strong Arm stay in the pocket.
- Also: age, years pro, injury status, contract, morale, personality type.
- Roster: 53 active plus a 16-man practice squad, minimum 46 to play. The depth chart is auto-built and editable.

## Contracts and cap
- 2026 cap is $301.2M, growing yearly by a config rate (default 6%). Unused cap rolls over. You can't sign anyone while over the cap.
- Contract: 1-7 years, base salary per year, signing bonus prorated evenly over min(years, 5), guaranteed money, optional void years.
- Cut: remaining prorated bonus becomes dead money now. Trade: the new team takes remaining salary, and the old team keeps remaining bonus as dead money. Restructure: convert base salary to bonus.
- Rookie scale by draft slot, plus a 5th-year option for first-rounders.
- Free agency status: UFA after 4 accrued seasons, RFA after 3, ERFA under 3.
- Tags: exclusive franchise tag, non-exclusive (compensation is two 1sts), transition tag (right to match), RFA tenders (1st round, 2nd round, original round, right of first refusal).
- Show a cap sheet with this year and the next 4 years.

## Trades
- Up to 6 assets per side, at most 3 players. Picks for this year and the next 2. Trade block, Get Offers, counter offers, a deadline.
- One value function: OVR, position premium, per-position age curve, contract surplus value, dev trait, years of control. Picks use a draft value chart.
- Contending vs. rebuilding teams value things differently. The difficulty setting adds required surplus. Show me a value meter.

## Free agency
- Free Agent Frenzy: a 12-hour window advanced hour by hour, then a weekly open market.
- Players choose by offer value times motivations: Highest Offer, Super Bowl Chase, Historic Championships, Head Coach Record, Franchise QB, Mentor at Position, Top of Depth Chart, Scheme Fit, Big Market, Close to Home, Warm Weather, No Income Tax.
- Interest meter per player.

## Scouting and draft
- New class every year (~250 prospects) from templates, with hidden true ratings and dev traits.
- 5 scouts (one Tier 3 at +25%, one Tier 2 at +15%, three Tier 1 at +5%) assigned to National, West, Central, Northeast and Southeast.
- Timeline: regional scouting Week 3, national Week 8, focus 3 prospects Week 11, then the combine.
- Ratings appear as grades (Elite, Great, Good, Solid, Decent, Marginal, Poor), and the ranges narrow as scouting progress grows.
- CPU teams draft by need plus best available, and trade during the draft.

## Progression
- XP from games and weekly training. Offseason progression and aging use per-position curves (RBs decline earliest, QBs latest).
- Growth depends on age, dev trait, potential (the gap to the ceiling) and playing time (games started). See docs/DECISIONS.md.
- Dev trait moves with performance, at most one tier down per year.
- Retirement depends on age, overall and injuries.

## Coaches and personality
- Head coach plus OC and DC, each with an archetype (Offensive Guru, Defensive Genius, Development Wizard), a level, and a few abilities.
- I have an approval rating and can be fired. CPU teams fire and hire coaches.
- Every player has a personality type that drives holdouts, trade demands, contract asks and free agency choices.

## League life
News feed, standings, stat leaders, box scores, awards (MVP, OPOY, DPOY, OROY, DROY, Coach of the Year, All-Pro), league history and records.

## Settings
Trade difficulty, salary cap on/off, injuries on/off and rate, trade deadline on/off, draft class strength, progression speed, sim randomness, and starting with real rosters or a fantasy draft.

## CPU AI rules (Madden gets these wrong; we won't)
- CPU teams finish every offseason under the cap. They cut overpaid low performers and never restructure the same deal every year.
- CPU rosters keep minimum counts at every position.
- No long, heavily guaranteed deals for backups, and no 4+ year deals for players 32 or older.
- CPU teams trade with each other and with me, more often near the deadline and during the draft.

## Watch Game
- Before a game, I can choose Watch Game instead of a plain Advance. My game is shown play by play on a field: a line from the snap spot to where each play ended, green for rushes, blue for passes, red for negative plays and turnovers, yellow for punts and kickoffs, with the play text (e.g. "J.Allen 12 yd rush"). The field clears after each drive. There are controls to pause, step, skip a drive, skip to the final and change speed.
- Watching never changes the result. The play feed isn't saved.

## Sim targets
- Drive-by-drive sim from ratings. League averages: about 21-24 points per team per game, ~330 total yards, a realistic pass/run split, sacks, turnovers and injuries.
- A clearly better roster (team rating 4-8 points higher) should win about 65-75% of the time.
- A test sims the opening league for 50 seasons: the 4 best-rated teams must average 11-13 wins and the 4 worst 4-6. Upsets stay possible but uncommon.
- Season stat leaders and league averages must fall in NFL ranges (tested). QB rushing: an elite runner like Lamar Jackson ~700-1,000 yards, a dual threat like Josh Allen ~450-650 with goal-line TDs, pocket passers under 150.
- Preseason: 3 games per team vs non-division opponents before Week 1. They don't count in the standings; starters play about the first quarter, backups the rest; preseason stats are kept separately; the whole preseason can be simmed at once.
- Simming a full season must take only a few seconds on a phone.

## Roster data
- Full real 2026 rosters: every known player on each 53-man roster and practice squad, with positions, ages, years pro, approximate ratings, dev traits and contracts (salary, years, signing bonus). Generate players only for slots that aren't known, and list each team's generated slots in docs/ROSTER_NOTES.md (regenerate it with `CALIBRATE=1 npx vitest run src/dev/rosterNotes.test.ts`). Mark the data as approximate.
- One editable CSV per team in src/data/rosters/. Settings has roster CSV export and import (matches players by name and keeps their stats) and a player editor (name, position, age, ratings, dev trait, contract).
- The first draft class (2027) uses real college prospects with schools and estimated ratings and potential, filled out to about 250 with generated prospects. Later classes are generated. Settings has a draft class CSV import and export.

## How to work
- Build in phases. The app must stay playable and deployed after every phase.
- Run the tests and the build before every commit. Push to main so GitHub Pages redeploys.
- When a rule is unclear, choose the more NFL-realistic option and note it in docs/DECISIONS.md.
- Keep docs/ROADMAP.md as a checklist of what's done and what's next.
