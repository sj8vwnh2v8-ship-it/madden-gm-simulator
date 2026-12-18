# Decisions

Where a rule was unclear, the more NFL-realistic option was chosen. Newest first within each phase.

## Phase 1

**Money units.** All money is stored as integer thousands of dollars ($K) to avoid float drift. $301.2M = 301200.

**Seed rosters.** About 13-20 real players per team (not 25), with estimated ages and overalls, written from general knowledge of rosters going into 2026. 2026 rookies are mostly not included; recent moves may be missing or wrong. Everything is flagged approximate in code and in the UI. Expanding to ~25 per team plus a CSV import is on the Phase 2 list.

**Seed contracts.** Real players get generated contracts sized from a market-value curve (position max APY x overall curve, age discount), already partway through their term. Each team's payroll is then scaled to land between 86% and 95% of the 2026 cap, so cap space starts at roughly $20-40M per team, as in a real league year.

**Schedule.** Uses the NFL formula: 6 division games, a rotating same-conference division (3-year cycle), a rotating other-conference division (4-year cycle), 2 same-place games, and a 17th game against a same-place team from another inter-conference division. AFC hosts the 17th game in even years. Weeks are assigned with Kempe-chain edge colouring so no team plays twice in a week, then byes are consolidated into weeks 5-14 with at most 6 teams off per week. Week 18 has no byes and is the full week with the most division games (not always all division games).

**Overtime.** 2025 rules: 10-minute regular-season period where both teams get a possession, then sudden death; regular-season games can end tied. Playoff overtime repeats 15-minute periods until someone scores after both teams have had the ball.

**Kickoffs.** 2025 dynamic kickoff: touchback to the 35 on about 55% of kicks.

**Tiebreakers.** Division: head-to-head, division record, common games, conference record, strength of victory, strength of schedule, net points, then a deterministic coin toss. Wild card: only the top team from each division in a tie is compared at a time; head-to-head applies only to a sweep; then conference record, common games (minimum 4), SOV, SOS, net points, coin toss. When a step separates out the top team, the rest restart from step one (NFL procedure). The NFL's "combined ranking" steps are replaced by net points.

**Sim calibration.** One knob, `CONFIG.sim.ratingImpact` (0.34), scales every rating-difference effect. Tuned so a ~6-point edge in average starter OVR wins about 72% of games. League averages land near 22 points, 340 yards, 64% completions, 2.5 sacks and 1.25 turnovers per team per game. A full season sims in about half a second on desktop.

**Injuries.** About 4-5 per game across both teams, with durations from 1 week to season-ending. Quarterbacks are mostly hurt on sacks, at a rate of roughly 2% per team-game. Injured players heal during the offseason.

**Cuts.** Cutting a player puts all of his remaining signing-bonus proration, plus any remaining guaranteed base salary, on this season's cap as dead money. There is no June 1 split yet (Phase 2). Non-guaranteed base salary already paid during the season is not charged.

**Cap rollover.** All unused cap carries into the next season automatically. The real NFL requires a team to declare it; here it is always declared.

**Expiring contracts (Phase 1 placeholder).** Until the Phase 2 re-sign stage exists, players with expiring deals re-sign automatically at market value if they are 32 or younger and 66+ OVR (or 80+ OVR and 34 or younger) and the team can fit them under the cap. The rest become free agents. This also applies to your team, and each case is reported in the news.

**Draft placeholder (Phase 1).** Until the draft exists, each team receives 7 generated rookies on 4-year deals, biased toward its thinnest positions. Rosters are then filled to position minimums from the free-agent pool or with generated players. CPU teams cut down to 53 and get under the cap. You cut down yourself (or tap Auto-cut). The season cannot start while you have more than 53 players or are over the cap.

**Progression.** Each position has a peak age (HB 26, QB 31, K/P 34). Young players improve, players around their peak hold steady, and older players decline with extra loss of speed. Dev trait adds growth. The top-22 average OVR drifts from about 80.5 to about 83.5 over eight seasons and then levels off.

**Save size.** Box scores are kept only for the current season. Full play-by-play is kept only for your team's games. Unsigned free agents beyond the best 150 are deleted each offseason, and so are retired generated players with fewer than 48 career games. A save is about 1.2 MB after one season and grows about 80 KB per season.

**Stats.** Season stat lines cover the regular season only. Playoff stats appear in box scores but are not added to season totals yet.

**Depth chart.** Auto mode (the default) rebuilds it every week from healthy players by overall. Reordering a position switches you to manual. In manual mode injured players are still skipped on game day, and new players are added at the bottom.
