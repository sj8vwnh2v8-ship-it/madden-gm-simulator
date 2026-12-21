# Decisions

Where a rule was unclear, the more NFL-realistic option was chosen. Newest first within each phase.

## Phase 1.3 (laptop and Watch Game)

**Watch Game is a replay of a finished sim.** Pressing Watch plays the week exactly as Advance would, and the user's game also records a play feed that is then shown play by play. Watching never changes a result: the feed uses no randomness, and a test checks this. To keep saves small, the feed lives only in memory. The last watched game can be replayed from its box score until the app is closed.

**Field drawing.** The home team's end zone is on the left. Each play of the current drive is a horizontal line on its own row, from the snap spot to where the play ended. Green is a rush (scrambles included), blue a completed pass, dashed blue an incompletion (drawn to its target depth), red a loss (sack, tackle for loss, kneel) or a turnover, yellow a punt or kickoff, and dashed white a field goal try (grey if missed). The field clears when possession changes. A kickoff opens the receiving team's drive, and a punt ends the punting team's drive. The blue and yellow vertical lines mark the next snap's line of scrimmage and the line to gain.

**Laptop.** The same app runs on a laptop with no separate build. From 1024px wide the bottom tab bar becomes a left sidebar. Content widens to about 1100px, Home cards sit in two columns, and Watch Game puts the drive log beside the field. Keyboard: Escape goes back. In Watch Game, Space pauses and the right arrow steps one play. Chrome and Edge can install it as a desktop app from the address bar.

## Phase 1.2 (real rosters and data editing)

**Roster data source.** Rosters come from my knowledge of NFL rosters through the end of the 2025 season, including the 2025 trades I know of. 2026 free agency and the April 2026 draft are not in the files because I don't know them reliably. Ratings, contracts and draft slots are estimates. No practice squad players are named; those spots are generated. Gaps are listed per team in docs/ROSTER_NOTES.md. Aaron Rodgers is left off Pittsburgh (assumed retired).

**One CSV per team.** `src/data/rosters/XXX.csv`, columns `status,pos,name,age,exp,ovr,dev,draft,apy,len,signed,bonus`. `exp` is accrued seasons before 2026, `draft` is `year-round-pick` or `year-UDFA`, money in $M, `len` is the total contract length and `signed` its first season. A blank contract uses the rookie scale (drafted 2023 or later) or an estimated market deal. The in-game export uses the same format plus `team`, archetype, potential, jersey, college, `gen` (generated player), `detail` (exact year-by-year contract) and every attribute.

**Import matches by name.** Importing a roster file sets the listed teams' rosters exactly. Players already in the league are matched by name (same team first, then same position) and updated in place, so stats and history survive a correction. A changed `ovr` column wins over attribute columns: the position's key ratings move to match it. The exact `detail` contract is used only while apy/len/signed/bonus still match it, so editing those columns replaces the contract. Players left out become free agents with no dead money, since this is a data correction, not a release.

**Opening cap.** Real contracts put some teams over the 2026 cap. As in the NFL, teams carry unused room from 2025, so each team gets a 2025 carryover equal to whatever puts it a few million under the cap. From then on, normal rollover applies.

**Rating spread.** My per-player estimates were compressed toward the middle (team rating SD 2.1, range 8). I widened them by about 0.4 points per point a team's rating is above or below average (−1 to +2 OVR per player), then raised the sim's rating impact from 0.43 to 0.50. The 50-season calibration test passes: top-4 rated teams 12.1 wins, bottom-4 5.8, clearly better roster wins 72%.

**Practice squad.** 16 players, each with at most 3 accrued seasons (the NFL's veteran exceptions are skipped). They are off the 53, don't play and cost a flat $280K (simplified from the NFL's weekly pay). At cutdown, young cuts go to the practice squad when there is room. Moving a player there replaces his contract, and any remaining bonus becomes dead money. Promoting a player gives him a 1-year minimum deal. Practice squad deals run one season; CPU teams keep about 60% of still-eligible players.

**Rookie scale.** Pick 1 averages $12.2M a year and pick 32 $3.6M, sliding down from there; all deals are 4 years. First-rounders get a 65% signing bonus and fully guaranteed deals; later picks get 25%. The 5th-year option comes later.

**Draft classes.** The 2027 class starts with 36 real college players I know of (the 2024 high school recruiting class, eligible for the 2027 draft). Schools are their last known schools. Their ratings and potential are my estimates. The rest of the class is generated, and the real prospects replace the best generated ones, so a class has the same strength whether or not it has real names. Later classes are fully generated. A CSV draft class import (name, pos, college, age, ovr, pot, dev) replaces the upcoming class and is filled out the same way.

**The draft (placeholder).** Until the interactive draft and scouting arrive in Phase 2, the draft runs automatically at season rollover. Order: non-playoff teams by record, then playoff teams by round of exit, Super Bowl champion last. Ties are broken by coin flip, without strength of schedule. Each team takes the best value plus a bonus at positions of need plus a little noise. The user's picks are made the same way and listed in the news. The best 120 undrafted prospects join free agency, and CPU teams fill practice squads from them.

**CPU restructures.** A CPU team over the cap first restructures up to 3 of its biggest contracts for core players (OVR 78+, age 31 or younger). It converts base salary above the minimum into bonus prorated over the remaining years, up to 5. The same deal is never restructured two years running. Only then does it cut players. After cap cuts it refills the roster to 53 with minimum-salary players.

## Phase 1.1 (play-test fixes)

**Team rating.** A team's rating is a weighted average of its starting lineup's OVR: QB x3, each DE x1.1, WR and CB x1, OL and DT x0.9, S x0.9, HB, TE and LB x0.8, K x0.3, P x0.2. The weights reflect how much each spot moves results in the sim, so the rating predicts wins. The quarterback matters most.

**Rating spread.** In Phase 1, generated depth players were all drawn around the same level, which flattened teams. Real players are now seeded first. Each team's generated filler is then shifted by 2.6 OVR per point its real core (top 15) sits above or below the league average, capped at +/-12. Strong organisations have better depth and thin ones have worse. Opening team ratings range from about 71 to 85 (SD ~3.5).

**Win sensitivity.** `CONFIG.sim.ratingImpact` went from 0.34 to 0.43, and the run game now responds more to the ball carrier's rating. "Clearly better" is defined as a team rating 4-8 points higher; such a team wins about 70% of the time. Across 50 simulated seasons of the opening league, the 4 best-rated teams average about 12 wins and the 4 worst about 5.5. Every team still has good and bad years.

**What the calibration test measures.** The 50-season test replays the opening league 50 times with different random streams. This isolates "does roster strength drive results" from roster turnover. Over consecutive seasons the spread of team ratings narrows from SD ~3.5 to about 2-2.5 after 6-8 years, because the Phase 1 draft placeholder hands out rookies at random. That gives NFL-like parity. Per season, the top-4 rated teams still average about 11 wins and the bottom 4 about 6 (dev harness `src/dev/spread.test.ts`). The real draft, free agency and CPU AI in Phase 2 will shape long-run spread.

**QB rushing.** Each QB has a mobility score: the average of SPD, ACC and AGI, mapped from 72 (0) to 96 (1). The archetype sets how often that mobility is used:
- Designed runs. Share of team run calls = archetype rate x mobility^1.5. Scrambler 0.14, Improviser 0.23, Field General 0.02, Strong Arm 0.03. Designed runs gain a little extra (option reads).
- Scrambles. Chance per dropback = 1.8% + archetype rate x mobility. Scrambler 8.5%, Improviser 15%, FG 2.5%, SA 3%. Gains scale with SPD, and fast QBs can break long runs.
- Goal line. Inside the 3, a run call is a QB keeper with chance 4% + archetype rate x power (TRK/BCV). Improvisers (Allen, Hurts types) get the most.
- QB sneaks. On 3rd/4th and 1.
Real QBs have hand-set archetype and speed profiles in the seed data. Typical seasons: Jackson-type 700-1,000 yards, Allen and Hurts types 450-750 with 7-12 TDs, pocket passers under 100 (kneel-downs included).

**NFL norms test.** `src/engine/norms.test.ts` simulates three seasons. It checks league per-game averages (points, attempts, yards, completion %, sacks, interceptions, field goals) and the season leader and 10th-place values for passing yards/TD/INT, rushing yards/TD, receptions/yards/TD, sacks, interceptions, tackles and field goals. Ranges come from roughly the last ten NFL seasons.

**Potential.** Every player has a hidden ceiling (`pot`), set when the player is created:
- Headroom above current OVR shrinks with age: mean +13 at 22 or younger, +11 at 23, +7 at 24, +5 at 25, +3.5 at 26, +2 at 27, +1 at 28, none after.
- Random spread is added, plus a dev-trait bonus: Star +3, Superstar +6, X-Factor +8.
- While a player is young, his ceiling is revised a little each offseason (SD 1.5). This creates booms and busts.
- After his prime, the ceiling is simply his current OVR.

**Scouting confidence.** The card shows the scouts' estimate: true potential + a fixed per-player error x a band.
- The band is +/-8 OVR as a rookie, then 6, 4 and 2 in years 2-4. Labels: Low (band 6+), Medium (3-5), High (1-2).
- It is Exact from year 4, or at 28 or older.
- Each player's error is fixed, so an over-scouted rookie stays over-rated until the band closes.
- Grades: A+ 92+, A 88+, A- 85+, B+ 82+, B 79+, B- 76+, C+ 73+, C 70+, C- 67+, D+ 64+, D 61+, D- 58+, F below.

**How growth is calculated (each offseason).** Each position has a peak age: HB 25; WR, LB and CB 27; TE, DL and S 28; OL 29; QB 30; K/P 33.
- Before the peak age: change = (potential - OVR) x age rate x dev multiplier x playing-time multiplier.
  - Age rate is the share of the remaining gap closed: 36% at 22 or younger, 32% at 23, 28% at 24, 25% at 25, 22% at 26, 18% after.
  - Dev multiplier: Normal 0.8, Star 1.0, Superstar 1.15, X-Factor 1.3.
  - Playing time runs from 0.75 (no starts) to 1.2 (12+ starts).
- Peak age and the year after: change = gap x 12% x dev multiplier (a small top-up).
- Decline: change = -(1.0 + 1.3 x years past peak+1) + dev relief. Relief is Star 0.3, Superstar 0.6, X-Factor 0.8. Declining players also lose extra SPD/ACC/AGI.
- Random noise (SD ~1.7) is added. The change is spread over the attributes that feed the position's OVR.

Example: a 22-year-old Normal WR at 65 OVR with an 85 ceiling who started all season gains about (20 x 0.36 x 0.8 x 1.2) = +7 and lands near 72. A 21-year-old bench player with the same profile gains about +4. The Projected column shows this expected change, using the scouted potential and last season's starts, without noise.

Rookies now come in at a mean of 60 OVR (SD 8). Over 12 simulated seasons, league-average starter OVR stays flat (about 74), so ratings neither inflate nor deflate.

**Preseason.**
- Three preseason weeks before Week 1. Each team plays 3 different non-division opponents, with 1 or 2 home games.
- Starters (except K/P/LS) play the first quarter, then the depth chart is rebuilt without them. Starters only come back in if a position has nobody else healthy.
- Preseason games have no overtime and can end tied, as in the NFL since 2021.
- They never count in standings, tiebreakers, season stats or games started; stats go to a separate preseason line per player.
- Injuries in preseason are real and carry into the season.
- The cut to 53 and the cap check are required only when starting the regular season, after the preseason games. Before that, an over-limit roster is just a reminder.
- "Sim whole preseason" plays all remaining preseason weeks and stops before Week 1 so you can make cuts.

**Save format v2.** Adds potential, scouting error, preseason games and preseason stats. Older saves are migrated on load: potential is generated from age, OVR and dev trait, and there are no preseason games for the season in progress.

## Phase 1

**Money units.** All money is stored as integer thousands of dollars ($K) to avoid float drift. $301.2M = 301200.

**Seed rosters.** About 13-20 real players per team (not 25), with estimated ages and overalls, written from general knowledge of rosters going into 2026. 2026 rookies are mostly not included; recent moves may be missing or wrong. Everything is flagged approximate in code and in the UI. Expanding to ~25 per team plus a CSV import is on the Phase 2 list.

**Seed contracts.** Real players get generated contracts sized from a market-value curve (position max APY x overall curve, age discount), already partway through their term. Each team's payroll is then scaled to land between 86% and 95% of the 2026 cap, so cap space starts at roughly $20-40M per team, as in a real league year.

**Schedule.** Uses the NFL formula: 6 division games, a rotating same-conference division (3-year cycle), a rotating other-conference division (4-year cycle), 2 same-place games, and a 17th game against a same-place team from another inter-conference division. AFC hosts the 17th game in even years. Weeks are assigned with Kempe-chain edge colouring so no team plays twice in a week, then byes are consolidated into weeks 5-14 with at most 6 teams off per week. Week 18 has no byes and is the full week with the most division games (not always all division games).

**Overtime.** 2025 rules: 10-minute regular-season period where both teams get a possession, then sudden death; regular-season games can end tied. Playoff overtime repeats 15-minute periods until someone scores after both teams have had the ball.

**Kickoffs.** 2025 dynamic kickoff: touchback to the 35 on about 55% of kicks.

**Tiebreakers.** Division: head-to-head, division record, common games, conference record, strength of victory, strength of schedule, net points, then a deterministic coin toss. Wild card: only the top team from each division in a tie is compared at a time; head-to-head applies only to a sweep; then conference record, common games (minimum 4), SOV, SOS, net points, coin toss. When a step separates out the top team, the rest restart from step one (NFL procedure). The NFL's "combined ranking" steps are replaced by net points.

**Sim calibration.** (Superseded in Phase 1.1: now 0.43 with team-rating calibration.) One knob, `CONFIG.sim.ratingImpact` (0.34), scales every rating-difference effect. Tuned so a ~6-point edge in average starter OVR wins about 72% of games. League averages land near 22 points, 340 yards, 64% completions, 2.5 sacks and 1.25 turnovers per team per game. A full season sims in about half a second on desktop.

**Injuries.** About 4-5 per game across both teams, with durations from 1 week to season-ending. Quarterbacks are mostly hurt on sacks, at a rate of roughly 2% per team-game. Injured players heal during the offseason.

**Cuts.** Cutting a player puts all of his remaining signing-bonus proration, plus any remaining guaranteed base salary, on this season's cap as dead money. There is no June 1 split yet (Phase 2). Non-guaranteed base salary already paid during the season is not charged.

**Cap rollover.** All unused cap carries into the next season automatically. The real NFL requires a team to declare it; here it is always declared.

**Expiring contracts (Phase 1 placeholder).** Until the Phase 2 re-sign stage exists, players with expiring deals re-sign automatically at market value if they are 32 or younger and 66+ OVR (or 80+ OVR and 34 or younger) and the team can fit them under the cap. The rest become free agents. This also applies to your team, and each case is reported in the news.

**Draft placeholder (Phase 1).** Until the draft exists, each team receives 7 generated rookies on 4-year deals, biased toward its thinnest positions. Rosters are then filled to position minimums from the free-agent pool or with generated players. CPU teams cut down to 53 and get under the cap. You cut down yourself (or tap Auto-cut). The season cannot start while you have more than 53 players or are over the cap.

**Progression.** (Superseded in Phase 1.1 by potential-based growth.) Each position has a peak age (HB 26, QB 31, K/P 34). Young players improve, players around their peak hold steady, and older players decline with extra loss of speed. Dev trait adds growth. The top-22 average OVR drifts from about 80.5 to about 83.5 over eight seasons and then levels off.

**Save size.** Box scores are kept only for the current season. Full play-by-play is kept only for your team's games. Unsigned free agents beyond the best 150 are deleted each offseason, and so are retired generated players with fewer than 48 career games. A save is about 1.2 MB after one season and grows about 80 KB per season.

**Stats.** Season stat lines cover the regular season only. Playoff stats appear in box scores but are not added to season totals yet.

**Depth chart.** Auto mode (the default) rebuilds it every week from healthy players by overall. Reordering a position switches you to manual. In manual mode injured players are still skipped on game day, and new players are added at the bottom.

## Phase 2

**Offseason order (Madden-style).** The order follows recent Madden Franchise mode and the NFL calendar: Re-Sign Players (tags, tenders, 5th-year options, extensions) > Free Agency Day 1 (the 12-hour Frenzy, advanced hour by hour) > Free Agency Day 2 > Free Agency Day 3 > Draft Prep and Combine > NFL Draft > Undrafted Rookies > Training Camp (progression and aging happen here) > Preseason. EA's public notes don't spell out every stage, so where it was unclear the NFL calendar decided (tags before free agency, the draft after it). Home shows "Offseason Stage N of 7".

**Free agency days.** Day 1 stars decide fast: each hour a player signs with a chance that grows with OVR, so most of the best players are gone by the end of the Frenzy, a few good ones remain on Day 2 and the odd star lasts to Day 3. Asks fall 10% per day. After Day 3, unsigned veterans 72+ take one-year "prove it" deals with CPU teams that have room and a spot.

**Why stars leave.** Each expiring player rolls (fixed per league, player and season, so a reload doesn't change it) against a chance set by personality (Mercenary and Diva want the market, Team Players rarely do). Good veterans on losing teams add a ring-chase chance (Competitors most). CPU teams also let players go when a younger starter is ready, when rebuilding (29+), when an RB 26+ asks over $8M, or when a 30+ player asks over $15M, and when the cap won't fit them. In free agency, veterans 78+ lean toward contenders. Result: about 3-6 players rated 88+ reach free agency each year, and some 80+ players change teams in every offseason.

**Tags.** One tag per team per year. Exclusive = average of the top 5 at the position; non-exclusive = 95% of that (offer sheets allowed, two 1sts if not matched); transition = top-10 average (right to match). Each is at least 120% of last year's salary. RFA tenders: 1st, 2nd, original round, right of first refusal; ERFA tender at the minimum.

**Trades.** Values are on the draft-chart scale (1st overall = 1000). The difficulty setting adds a required surplus. CPU teams never give up their starting QB (75+) in counters or offers. The trade window closes after Week 8 until the new league year (Settings can turn the deadline off).

**Scouting.** Progress per prospect (0-100%) narrows the displayed rating range from about ±14 to ±1. The combine makes physical ratings exact. Your board ranks by your scouts' view; the Draft Class screen shows the league consensus.

**Motivations.** Head Coach Record uses the team's last three seasons' win share until coaches arrive (Phase 3). Scheme Fit is a fixed per-team/archetype value until schemes exist.

**Roster imports.** nflverse roster files are detected by their columns. Status ACT goes to the 53, practice squad statuses to the practice squad, and reserve lists (RES, PUP, NFI, SUS) fill open 53-man spots only. Other statuses are skipped. Ratings are estimated from position, experience and draft slot unless an OVR column is present. Imported contracts may run up to 12 years (real long deals); new contracts are 1-7 years.

**Roster minimum.** The 46-player minimum blocks only games (preseason and season). In the offseason it is a warning, with an Auto-fill button.

**Training focus.** Rest gives no practice XP but every other week speeds recovery for short (8 weeks or less) injuries on your team.

**App updates.** The PWA no longer reloads itself. When a new version is deployed, a banner says "Update available — tap to reload". Tapping waits for any sim to finish, saves the game (and stops if the save fails), then reloads. Saves live in IndexedDB, which updates never touch, and older save formats are migrated on load. The app checks for updates every 30 minutes and when it returns to the foreground, and asks the browser for persistent storage.

## Injured reserve and roster data (Phase 3)
- Players on a reserve list (IR, PUP, NFI, suspended) stay on their team and its cap but off the 53, as in the NFL. Roster files mark them with status IR / PUP / NFI / SUS; nflverse `RES` rows become IR. The data doesn't say how long they are out, so each gets an estimated return (IR 4-17 weeks, PUP 4-8, NFI 4-10, suspension 2-6).
- IR minimum stay: 4 games (the current NFL rule), counted from Week 1 for players placed before the season. Any player out 4+ weeks can go on IR; there is no limit on returns.
- CPU teams move long-term injured to IR (before the cutdown, and weekly) and sign a minimum-salary replacement; healthy players come back when they've served their time, releasing the lowest-value player if the 53 is full.
- The bundled rosters were rebuilt from the nflverse 2026 Week 1 roster file. 3-4 edge rushers listed as OLB move to DE, and generic sides (T, G, DE, S) are split across both sides, since the game uses 4-3 sided positions. If a position is empty in the data (no long snapper), a generated player fills it and the weakest real player at the deepest position is released.
- Injuries show a recovery range ("Out 2-4 wks") that narrows as the player heals; the true length is hidden inside it.
- Wear and tear: every game played adds wear by position (backs most, specialists least), recovered weekly and faster on the bye or with Rest training. Wear lowers speed/acceleration/agility slightly and raises injury risk. Cleared every offseason. Toggle in Settings.

## Coaches and owner approval (Phase 3)
- Every team has a head coach, OC and DC. Head coaches are the real 2026 coaches after the January 2026 hiring cycle; archetypes, levels (1-10), abilities and ages are estimates. Coordinators are generated.
- Archetypes: Offensive Guru (offense units), Defensive Genius (defense units), Development Wizard (faster growth). Coordinators boost their own side; the head coach adds half of his archetype's boost. Abilities add a fixed bonus to specific sim units (Air Raid, Ground Game, Trench Master, Pass Rush Guru, Ball Hawk, Run Stuffer) or have a non-game effect (QB Whisperer, Youth Movement, Iron Man, Players' Coach, Talent Evaluator). A great staff is worth about 1-3 points on each unit: it matters, but the roster matters more.
- Coaches level up after good seasons (or top-8 units) and can drop after bad ones; they learn abilities at level milestones and retire around 64-70.
- Black Monday happens right after the Super Bowl. CPU teams fire head coaches after losing seasons (2+ years in the job) and coordinators of bottom-6 units. Every open job is filled when the new league year starts; the user can fire and hire in the Season Over stage.
- You are the GM. The owner expects wins from the roster's rating rank (13 for the best roster down to 4 for the worst). Approval moves 3.5 points per win above or below that, plus playoff and title bonuses, minus a penalty for ending over the cap, and drifts back toward 50. Below 22 after your first two seasons you're fired and get offers from three of the worst teams. Firing can be turned off in Settings.
- Ratings: the stars' overalls match the published Madden NFL 27 launch ratings where those were available. The sim's rating impact went from 0.50 to 0.57 so the best rosters still average 11+ wins with coaches in the mix.

## Morale, holdouts, trade demands, negotiation (Phase 3)
- Morale drifts weekly toward a target set by the team's record, starting vs. benched (a 75+ veteran stuck behind someone is unhappy), being well underpaid, a Players' Coach, and personality (Team Players and Leaders run happier; Divas and Competitors swing more). Below 30 a player loses a little focus on the field.
- Trade demands: before the deadline, a 72+ player under 32 morale may ask out (Divas and Mercenaries most often). He takes it back once morale recovers to 45, or the demand ends with a trade or an extension.
- Holdouts: at training camp, an 80+ veteran (3+ years) whose cap hit is under 65% of his market value may hold out (Mercenaries and Divas most often). He misses games until he reports (about 40% a week, a bit more once the season starts) or gets an extension. CPU teams often settle.
- Extensions are allowed in the last two years of a deal, or any time for a holdout or trade demand. The new years start when the current deal ends.
- Negotiation: each player has Patience (by personality, plus or minus morale). An offer he turns down costs 14 + 90 × the shortfall (0.10 short costs 23); under 75% of his number is insulting and costs double. At zero he breaks off talks for the season: an expiring player goes to free agency unless tagged. The Interest meter shows how close the offer on screen is (97+ and he signs).

## Awards, records, fantasy draft (Phase 3)
- Awards are given after the Super Bowl from season production plus team success (MVP leans on QBs and wins, like real voting). Rookie awards only count first-year players. Coach of the Year goes to the head coach whose team beat its preseason expectation by the most. All-Pro is a 24-man first team.
- Records track single-season, career and team marks from the game's own history, shown next to the real NFL record for reference; a news item is posted when a league record falls.
- Fantasy draft: every rostered player goes into one pool and all 32 teams pick 53 rounds in snake order (random order). Players keep their contracts, so the CPU weighs overall, age and cap hit; teams that end over the cap release their worst values. Practice squads are refilled with generated players afterward.
- A roster CSV can be supplied when starting a new franchise. It replaces the bundled roster for each team it lists; teams then fill minimums and get under the cap the same way as after a Settings import.

## Madden NFL 27 ratings
- Player ratings come from EA's Madden NFL 27 ratings pages (Week 1 update, 1,891 players), matching the Week 1 roster file. 1,791 of 1,918 roster players matched by team and name (a few by name alone when unique); the rest keep estimated ratings. The roster file stays in charge of team, position, age and status.
- Imported per player: overall, every attribute, archetype, jersey and college. Elusiveness has no EA equivalent and is derived from juke, spin and agility. The overall is kept exactly as EA has it (attributes are shifted to match the game's own formula).
- Dev trait from EA abilities: an X-Factor ability means X-Factor, a Superstar ability means Superstar; a player we had marked X/SS without abilities drops to Star.
- QB archetypes from src/data/qbProfiles.ts take priority over EA's label, because the archetype sets running style in the sim.
- Re-run with `python3 -I src/dev/applyEaRatings.py ratings.json` (see the script header for how to collect the JSON). A later ratings update can be applied the same way.
- Sim retuned for real attributes: Improviser QB run rates lowered (Josh Allen ~580-670 rushing yards, Lamar ~800-900), completion and yards-after-catch effects trimmed so offenses average ~340 yards and 21-23 points. Fresh draft picks get more protection at cutdown (a 7th-rounder +4 OVR, a 1st +10) so most picks make a 53 or a practice squad, as in the NFL.

## Current rosters (December 2026)
- Rosters follow the latest nflverse weekly roster file (2026 Week 15): in-season trades (Marvin Harrison Jr. to Houston, Quenton Nelson to Seattle...), signings, releases, full practice squads and reserve lists. A new franchise starts the 2026 schedule from Week 1 with these current rosters.
- Game-day inactives (nflverse status INA) are on the 53. Players on the exempt list or cut are left off.
- Practice squads above 16 in the data (international exemptions) are trimmed at league creation by releasing the weakest.
- Ratings come from EA's latest Madden 27 update (Week 14); players missing from it (mostly the injured) keep their Week 1 ratings. Nicknames are matched within a team (Cam / Cameron Heyward, Mike / Michael Danna).
- To refresh: download roster_weekly_2026.csv from the nflverse-data releases, keep the latest week, run `ROSTER_FILE=week.csv CALIBRATE=1 npx vitest run src/dev/rebuildRosters.test.ts`, then `python3 -I src/dev/applyEaRatings.py` with the Week 1 and the latest EA ratings JSON.
- Draft picks get a little more cutdown protection now that practice squads are full of real players (a 7th-rounder +6 OVR, a 1st +12).

## Answers, free agency stars, aging and trade value (December 2026)
- Re-signs, extensions and free agent offers get an answer right away. A free agent says yes if the offer beats what he wants and every rival offer, no if it is far below (under 90% of his ask), otherwise he thinks about it until the next hour/day. Stars (85+) usually wait for the market unless the offer is clearly the best.
- CPU teams keep young stars like real teams do: 5th-year options for 84+ first-rounders, the franchise tag for 88+ players 28 and under (they make cap room first), and they don't let 90+ players under 32 walk. Tagged players can still be signed to offer sheets but are listed apart from true free agents.
- CPU teams don't chase an 80+ free agent at a position where their weakest starter is already 78+.
- Position need (Draft Room and CPU logic) = (75 − starter OVR)/10 plus 0.25 per missing backup, capped at 2.
- Aging: the drop is spread over attributes so the overall lands where the curve says (speed used to fall twice, once on its own and again inside the overall). RBs peak at 26 and decline less steeply. Young players' growth headroom above their potential is smaller, so the league doesn't get stronger every year.
- Trade value: a big contract lowers a player's value but never below 35% of his talent value. Every rostered player has some positive value; good players on bad deals still draw interest.
- Power rankings blend roster strength (starting lineup OVR) with results (record, point differential per game, last 4 games). Results weigh gp/(gp+4) of the score: half after 4 games, ~80% by the end of the season.

## Phase 4
- Archetypes: a growing player's archetype attributes improve 1.6x as fast as the rest (0.75x) and decline 40% slower. Archetype attributes outside the overall formula (a Scrambler's ACC) grow too. Speed-based styles are lost when the attribute drops below a line (Deep Threat SPD 86, Elusive Back 84, Scrambler QB 76, Speed Rusher 74, ...); the player becomes his best other archetype. Imported players listed with an archetype from another position (EDGE players with LB styles) get their best fit at the first offseason.
- Players of the Week: the best production score in each conference on offense and defense, with a 10% bonus for a win. Milestones: career totals count only games played in this league (stats before 2026 aren't in the game), so the news says "since 2026". Season milestones are reported league-wide only for big marks (5,000 pass yards, 2,000 rush yards, 20 sacks...); lower marks (1,000 yards, 10 sacks) only for my team.
- Head-to-head counts regular season and playoff games since 2026.
- Pick grades compare the draft chart value of where the consensus board had the player (when the draft started) with the slot's value; filling a Medium or higher need adds a little. A class grade is the GPA of its picks.
- Mock drafts are deterministic (consensus value plus need, no noise), so they don't use or change the random seed.
- Player card teams: recorded from each game's box score from now on; seasons from older saves show the current team for this season and a dash before that.
- Long-run balance (20 seasons, seed 7): the average team rating rises from 79.6 to about 83 in years 3-6 as the real rosters' young stars develop, then settles around 78; the spread stays 2.0-2.6. The 10-season test fails if the average drifts more than 4.5 points or the spread leaves 1.4-3.5.

## Personalities and holdouts
- EA's ratings site and maddenratings.com publish ratings, archetypes, abilities and bio details, but no personality, so personalities are assigned, weighted like a real locker room: Team Player 30%, Steady 25%, Competitor 20%, Leader 12% (twice as likely for players 29+), Mercenary 9%, Diva 4%. They can be set in the player editor or a `personality` column in the roster CSV.
- Nobody holds out when a new league starts: the real rosters are already in camp.
- Holdouts need an 85+ player paid well under market, with at most two years left on a deal he didn't just sign. Team Players never hold out; Mercenaries (22%) and Divas (25%) are the usual holdouts. That is a few a year, like the NFL.
- Saves from before this change drop holdouts that break these rules. Changing a holding-out player to a calmer personality in the editor ends the holdout.

## Coaching schemes (Phase 5)
- Each scheme wants certain archetypes at key positions (the QB counts triple). Fit is judged against the league average for that scheme, because broad schemes (4-3 Attack takes two archetypes at most spots) fit every roster a bit; without that, 30 of 32 teams picked 4-3.
- Game effect: the scheme's two emphasized units get up to +2 at a perfect fit and lose up to 1.2 when the starters don't fit. Balanced gives a small fixed edge everywhere. Offensive schemes tilt the pass rate (Air Raid +4%, Power Run -5%) and QB designed runs (Spread Option x1.15, Power Run x0.85). League scoring is unchanged (calibration within noise).
- Recommended: the best relative fit, plus the runner-up when it is within 0.12. CPU teams install their best fit at league creation and every offseason; my scheme only changes when I change it. A preseason reminder appears when another scheme fits clearly better.

## Owner goals (Phase 5)
- Three goals set at Week 1 from the owner's expected wins: a results goal (13+ expected: conference title game or a playoff win; 9.5+: division or a playoff win; 7.5+: make the playoffs; below: expected wins + 1), a roster goal (an 80+ starting QB when the team lacks one, otherwise young starters) and a management goal (cap room, or a top-10/16 scoring offense or defense).
- Main goals are worth +8 approval (miss -5); others +5/-3 or +3/-3. They add to the existing wins-vs-expectations and playoff terms.

## Trade tools (Phase 5)
- Find a Starter lists other teams' players (not practice squad) rated above my current starter at a position; positions are ordered by my need.
- "Build trade" builds a package the partner would accept, paid with depth, surplus and picks. It never offers a player whose loss would open a need of 0.6 or more at his position (config trade.keepNeedAbove). When I'm buying, the package pays the full difficulty surplus, with no cap on overpaying.
- Compare puts two players side by side: ratings, projection, potential, contract, trade value, scheme fit and season stats.

## Contract realism (Phase 5)
- Every player has an agent (assigned from his id, so it needs no save field): Standard 55%, Hardball 25% (twice as likely for Mercenaries and Divas), Friendly 20%. Hardball asks +5% and has 15 less patience; Friendly asks -3% and has 10 more.
- When an offer falls short but isn't insulting, the agent counters at the player's preferred length, keeping your bonus and guarantees, priced at his number (Hardball +3%, Friendly -3%). The counter is always one he signs.
- Discounts: -3% for re-signing with a team in his college's region (except Mercenaries), and -3% for Team Players, Leaders and Steady players after 4+ straight seasons with the team. These add to the existing 5% loyal-personality discount.
- Extension window: like real players who shut down talks in Week 1, some refuse to discuss an extension once the regular season starts (Team Player 5% up to Diva 70%), unless they are holding out or demanding a deal. Talks reopen after the season. Expiring re-signs aren't affected.
- Comparable deals: the 4 veteran contracts at the position closest in overall, and where your offer would rank. Rookie deals (flagged, or signed in the draft year) and tags are left out.

## Game day (Phase 5)
- Weather is fixed per game from the home stadium's region, the week (colder from Week 6, warm cities stay above 52°F) and the league seed, so it is known before kickoff and never uses the sim's RNG. Domes and retractable roofs (ATL, DET, MIN, NO, LV, LAR, LAC, IND, HOU, DAL, ARI) and the neutral-site Super Bowl are indoors. About 12% rain, 10% wind, snow in a third of games at 34°F or colder.
- Weather effects hit both teams: rain and snow cause more fumbles, wind and snow shorten field goal range and accuracy, and bad weather means a little less passing.
- Home field: +0.8 to every unit, +0.4 more at the loudest stadiums (SEA, KC, NO, MIN, BUF, PHI, GB, BAL, DEN). The Super Bowl gets no home edge (before, its "home" team got one by mistake).
- Game plans: each one trades one strength for another (Run Heavy, Pass Heavy, Ball Control; Blitz, Stop the Run, Coverage). Every team gets a suggested plan that attacks its best matchup; CPU teams always use it, and so does mine on Auto. The pass-rate tilts are small (+5%/-7%) to keep season stat leaders in NFL ranges.
- Fixed a sim bug: an in-game injury rebuilt the lineup without the scheme bonus. All unit bonuses (scheme, home field, weather, plan) now survive lineup changes.
- Injury report on the next game: players out or on IR with recovery ranges, and worn-down players as Questionable.

## Hall of Fame and franchise history (Phase 5)
- NFL rule: a player is on the ballot after 5 full seasons out of the game. Up to 5 are voted in each offseason (the NFL's modern-era class is 4-8), when the new league year begins.
- The case: legacy points for every season he plays 6+ games near the top of his position (rank per starting slot: best = 10, top 2 = 6, top 4 = 3, top 7 = 1), plus awards (MVP 14, OPOY/DPOY 9, All-Pro 5, ROY 2), Super Bowl rings (3) and career stats. A case needs 85 points.
- Ranks are used instead of raw overall because ratings drift upward over long simulations; a rank keeps the Hall just as selective in year 30 as in year 3.
- Real players get credit for their careers before 2026: (years pro - 1) x (2026 OVR - 80) x 0.7, at most 90. Kickers and punters earn half; long snappers don't make it.
- Franchise history counts a player's season for the team he finished it with. A Hall of Famer belongs to the team he played the most seasons with (since 2026).
- Old saves (v8): players who had already retired get the last season they played as their retirement year.

## Rivalries (Phase 6)
- Researched from NFL rivalry histories (NFL.com, Wikipedia's NFL rivalries pages, CBS Sports, ESPN, Fox Sports). src/data/rivalries.ts holds 21 division feuds and 26 non-division rivalries from the last 50 years with how they started and their big games (Chiefs–Bills, Patriots–Colts, Cowboys–49ers, Patriots–Broncos, Chiefs–Bengals, Eagles–49ers...). Stories are summaries; mark them approximate.
- Every division pair is a rivalry forever. Real rivalries start with heat by intensity; "classic" ones (Patriots–Colts) start cooler but are never forgotten; "current" ones (Chiefs–Bills) cool off unless the teams keep meeting in big games.
- Heat in this league: playoff meetings (+1.5 Wild Card up to +4 Super Bowl) and close or overtime games (+0.3). Heat above the floor cools 20% a year. Two conference title games between new teams create "A rivalry is born".
- Effects: rivalry games are less predictable (game-day form swings up to 36% more for a fierce rivalry), the owner adds up to ±3 approval for the season record against heated rivals, and rivalry games get a 🔥 on the schedule and a story card before kickoff.

## Breakout players (Phase 6)
- Three kinds, like the real league:
  - Hidden gems (Tom Brady, a 6th-round pick): 3% of prospects (4.5% outside the top 100) and about 2% of young players at the start carry 8-14 extra ceiling points (1 in 10 of them 18-24). Nobody sees it: scouting grades, the draft board, CPU teams and trade value all use the public ceiling.
  - Production breakouts (Jaxon Smith-Njigba): a starter in the top 10% at his position in production while rated outside the top third has a 12% better chance each year.
  - Generational prospects: in about 1 class in 8, a top-5 prospect is an X-Factor with a 97-99 ceiling. Everyone can see it.
- A breakout is a one-time jump: 5-9 OVR (a gem jumps 70% of its hidden ceiling right away), a higher ceiling and a better dev trait (two tiers for the once-in-a-lifetime gems). It can happen in Weeks 6-15 or in the offseason, for players 27 or younger with 6 or fewer seasons, rated 60+ unless a gem.
- In a 10-season sim: about 10 breakouts a season; they don't add to the number of 95+ players.

## Draft depth (Phase 6)
- Medical red flags: 7% of prospects have a college medical history (ACL, shoulder, concussions, back...). It lowers their injury rating; team doctors find it at the combine, and from then on every team (and your board) knocks them down 1.5 or 4 draft-value points.
- Interviews: 6 formal interviews per class (NFL teams get a limited number of combine interviews). A prospect's personality is unknown until you interview him; the interview also adds scouting progress. Hidden gems stay hidden: no interview reveals them.
- Trade-up calculator in the Draft Room: the cheapest set of your picks (this draft and the next two) the other team accepts, by the draft value chart and the difficulty setting. Trade-down offers already arrive automatically when you're on the clock.

## Storylines (Phase 6)
- After every regular-season week the league posts up to 4 headlines (kind "story", filter "Stories" in News, and a Headlines card on Home). Stories about my team sort first.
- Types: rivalry results (fierce rivalries league-wide, any heated rivalry I play in), win streaks (5, 7, 10, 13), "still perfect" from 6-0, losing streaks (5, 8, 11) and winless teams, CPU coaches on the hot seat (Weeks 9-16, 2.5+ wins behind the owner's pace), my owner growing impatient (approval under 40), contract-year stars (top 8% producers at their position in the last year of a deal, Week 9), traded stars reacting by personality, and my benched starters.
- A benching means a healthy, non-holdout 78+ player who started the previous game, didn't start this one, and isn't in the lineup for next week (so missing a game hurt doesn't count). Morale drops by personality (Team Player 0 up to Diva 12), once per player per season.
- Each story is told once per season (flags in league.stories). All numbers are in config.stories.

## Quality of life (Phase 6)
- Auto-manage (Settings) is off by default except the depth chart, which already was auto. When on, the jobs run at the start of each Advance: IR uses the same logic as CPU teams; re-signings use the CPU re-sign logic (then get under the cap); roster fill only signs when below position minimums or the 46 needed to play (and always in the undrafted rookie stage); cut to 53 keeps the highest-value players. Blocking to-dos that the staff will handle become info items.
- Backups: the last 3 snapshots per save slot, taken before every Advance, Sim ahead and Watch Game, stored in IndexedDB next to the save. Restoring rewinds the same slot. Deleting a save deletes its backups.
- Inbox unread count: league.newsCount counts every news item posted; opening the Inbox stores it as read. "My" messages are items tagged with my team or untagged items naming it.

## Injury frequency (tuned after play feedback)
- Injuries felt too frequent. Measured: 2.1 time-loss injuries per team per game and about 11 players out each week (190 player-games lost per team-season), roughly double the NFL's ~90-110.
- Causes: the per-play injury chance, a long tail of multi-week injuries, and the opening rosters. The reserve lists come from a December (Week 15) snapshot, so about 11 players per team started training camp hurt again.
- Now: injury chance per play 0.016 (was 0.022); the injury table (config.injury.types) leans toward 1-2 week injuries, with ACL/Achilles tears about 1 per team-season; half of the data reserve-list players (config.seed.openingReserveShare, plus every suspension) are still out at the first camp, about 5-6 per team at Week 1 like a real opening reserve list.
- Result: about 1.6 injuries per team-game (27 a season), about 6 players out per team each week including IR (~104 player-games lost), about 1 season-ending injury per team. Sim calibration (favorites win 74%, top-4 teams 11.7 wins) is unchanged. The Settings injury rate slider still scales all of it.

## Game management and real coach tendencies
- Every 2026 head coach has measured tendencies (src/data/coachTendencies.ts), computed from nflverse play-by-play (2025 regular season plus 2026 through Week 15):
  - 4th-down aggressiveness: tries / what an average coach would do in the same distance and field-position buckets (win probability 5-95%), shrunk toward 1.0 for short samples. Dan Campbell (DET) 1.24 leads; Ben Johnson (CHI) 1.11; Jim Harbaugh (LAC), DeMeco Ryans (HOU) and Mike Macdonald (SEA) about 0.74.
  - Two-point rate (tries / all tries after TDs, league 8.8%) and RB rotation (lead back's share of RB carries per game, league 0.69: KC and NYJ ride one back, SF and NO split it).
  - Generated coaches roll tendencies (offensive minds lean aggressive). Real coaches are matched by name, so old saves get them too.
- 4th-down decisions use the league's real go-for-it table (distance x field position) scaled on the odds by the team's aggressiveness. Desperation (behind with under 2:30, or two scores down late) always goes; a late lead or a lead of 7+ kicks more. Defenses get a short-yardage boost on 4th-down snaps (bigger inside the 10) so conversions land near the NFL's 55%.
- Knock-on tuning to keep stat norms: field-goal range +2 yards (modern long-range kickers), slightly tougher red zone (run -0.9 yds, completion -8.5%). Result: ~22-25 4th-down tries per team-season (NFL 27.6), 54-57% converted, 1.6 FGA per team-game at 85%, 21-22 points per team-game, two-point tries 9% (NFL 8.8%).
- I can override each tendency on the Coaches screen (Game Management): 4th down (5 levels), two-point tries, RB rotation, plus D-line rotation (Heavy: DL wear 70%, -0.8 rush/run defense; Light: 130% wear, +0.6) and tempo (seconds between snaps x0.86 / x1.12). CPU teams use Normal D-line rotation and tempo.
- Box scores show 4th-down conversions; League > Team stats adds 4th att, 4th % and 4th aggr (tries vs an average coach in the same spots).
