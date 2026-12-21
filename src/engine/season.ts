import { CONFIG } from '../config';
import { weeklyStorylines } from './storylines';
import { weeklyBreakouts } from './breakout';
import { recordRivalryGame } from './rivalry';
import { postNews } from './news';
import { giveAwards } from './awards';
import { updateRecords } from './records';
import { weeklyHonors } from './weekly';
import { rankSchemes, teamScheme } from './schemes';
import { setOwnerGoals } from './goals';
import { recordHeadToHead } from './teamStats';
import { weeklyMorale } from './morale';
import { coachDevMult, fillVacancies, openJobs, seasonEndCoaching, setExpectations } from './coaches';
import { Rng } from './rng';
import { simulateGame, type WatchPlay } from './sim';
import { syncDepth } from './depth';
import { computeRecords, conferenceSeeds, fmtRecord } from './standings';
import { contractEndSeason, releasePlayer, teamCapSpace, teamPlayers } from './contracts';
import { draftDone, makePick, simDraft, userAutoChoice, userOnClock } from './draft';
import { answerSheet, frenzyOver } from './freeAgency';
import { weeklyXp } from './progression';
import { cpuCutdown, cutToMax, getUnderCap, keepScore, refillRoster } from './roster';
import { activateBlocker, addGameWear, canPlaceOnIr, cpuManageIr, healWeek, injuredReserve, injuryText, recoverWear } from './injury';
import { scoutingWeek } from './scouting';
import { weeklyTrades } from './trade';
import {
  advanceFreeAgency,
  autoResignUser,
  beginLeagueYear,
  endDraftStage,
  endResignStage,
  expiringPlayers,
  finishOffseason,
  OFFSEASON_STAGES,
  offseasonStage,
  optionEligible,
  startDraftStage,
} from './offseason';
import { ROSTER_MINIMUMS } from './positions';
import { POSITIONS, type Conference, type Game, type League, type PlayoffRound, type StatLine } from './types';

export { cutToMax, canMoveToPracticeSquad, moveToPracticeSquad, promoteFromPracticeSquad } from './roster';

export const REGULAR_WEEKS = 18;
export const PRESEASON_WEEKS = 3;
const ROUNDS: PlayoffRound[] = ['Wild Card', 'Divisional', 'Conference', 'Super Bowl'];

export function withRng<T>(league: League, fn: (rng: Rng) => T): T {
  const rng = new Rng(league.rng);
  const out = fn(rng);
  league.rng = rng.state;
  return out;
}

export function addNews(league: League, text: string) {
  league.news.unshift({ season: league.season, week: league.week, text });
  league.newsCount = (league.newsCount ?? league.news.length - 1) + 1;
  if (league.news.length > 200) league.news.length = 200;
}

function mergeStats(target: StatLine, line: StatLine) {
  for (const [k, v] of Object.entries(line) as [keyof StatLine, number][]) {
    if (k.endsWith('lng')) target[k] = Math.max(target[k] ?? 0, v);
    else target[k] = (target[k] ?? 0) + v;
  }
}

/** Plays every unplayed game in the given week (regular season, playoffs or preseason). */
function playWeek(league: League, rng: Rng, week: number, preseason = false, opts: AdvanceOptions = {}) {
  for (const team of league.teams) syncDepth(league, team);
  const pool = preseason ? (league.preGames ?? []) : league.games;
  const games = pool.filter((g) => g.week === week && !g.played);
  for (const g of games) {
    const userGame = g.home === league.userTeamId || g.away === league.userTeamId;
    const watch = userGame && !!opts.onWatch;
    const { box, injured, plays } = simulateGame(league, g, rng, { keepPbp: userGame, playoff: !!g.round, preseason, watch });
    if (watch && plays) opts.onWatch!(g.id, plays);
    league.boxScores[g.id] = box;
    if (!preseason) recordHeadToHead(league, g), recordRivalryGame(league, g);
    if (!g.round) {
      for (const [pid, line] of Object.entries(box.players)) {
        const p = league.players[Number(pid)];
        if (!p) continue;
        if (!preseason) {
          const teamId = box.awayIds.includes(p.id) ? g.away : g.home;
          const list = ((p.statTeams ??= {})[league.season] ??= []);
          if (list.at(-1) !== teamId) list.push(teamId);
        }
        // Preseason stats are kept apart and never count toward season totals or starts.
        if (preseason) mergeStats(((p.preStats ??= {})[league.season] ??= {}), line);
        else mergeStats((p.stats[league.season] ??= {}), line);
      }
    }
    if (userGame) {
      const home = league.teams[g.home];
      const away = league.teams[g.away];
      const userHome = g.home === league.userTeamId;
      const won = userHome ? g.hs! > g.as! : g.as! > g.hs!;
      const tie = g.hs === g.as;
      const label = preseason ? `Preseason Week ${g.week}: ` : g.round ? `${g.round}: ` : `Week ${g.week}: `;
      addNews(league, `${label}${away.abbr} ${g.as} @ ${home.abbr} ${g.hs}${g.ot ? ' (OT)' : ''}. ${tie ? 'Tie game.' : won ? 'Win!' : 'Loss.'}`);
      for (const p of injured.filter((p) => p.teamId === league.userTeamId)) {
        addNews(league, `Injury: ${p.pos} ${p.first} ${p.last} (${p.injury!.desc}). ${injuryText(p.injury!)}.`);
      }
    }
  }
  // Wear and tear from regular-season and playoff games.
  const playedTeams = new Set<number>();
  for (const g of games) playedTeams.add(g.home).add(g.away);
  if (!preseason && league.settings.wearAndTear !== false) {
    for (const g of games) {
      for (const [pid, line] of Object.entries(league.boxScores[g.id]?.players ?? {})) {
        const p = league.players[Number(pid)];
        if (!p || !line.gp) continue;
        // A heavy D-line rotation keeps linemen fresher (Coaches > Game management).
        const dl = p.teamId !== null && ['LE', 'RE', 'DT'].includes(p.pos) ? CONFIG.strategy.dl[league.teams[p.teamId].strategy?.dl ?? 'Normal'][1] : 1;
        addGameWear(p, !!line.gs, dl);
      }
    }
  }
  healInjuries(league, preseason ? undefined : playedTeams);
  if (league.phase === 'preseason' || league.phase === 'regular') weeklyMorale(league, rng);
  if (!preseason && (league.phase === 'regular' || league.phase === 'playoffs')) cpuManageIr(league, (p) => keepScore(league, p), (p) => releasePlayer(league, p));
  if (!preseason && league.phase === 'regular' && games.length) weeklyHonors(league, games, week), weeklyStorylines(league, games, week);
  if (!preseason && league.phase === 'regular') {
    // Weekly XP from games and training.
    const lines: Record<number, StatLine> = {};
    for (const g of games) Object.assign(lines, league.boxScores[g.id]?.players ?? {});
    for (const team of league.teams) {
      const focus = team.id === league.userTeamId ? league.training : 'Balanced';
      const up = weeklyXp(teamPlayers(league, team.id), lines, focus, rng, (p) => coachDevMult(league, p));
      if (team.id === league.userTeamId && up.length)
        addNews(league, `Training: ${up.slice(0, 4).map((p) => `${p.pos} ${p.last} (${p.ovr})`).join(', ')}${up.length > 4 ? ` and ${up.length - 4} more` : ''} improved.`);
    }
    weeklyBreakouts(league, rng, week);
  }
}

/** True while preseason games remain to be played. */
export function preseasonGamesLeft(league: League): boolean {
  return league.phase === 'preseason' && (league.preGames ?? []).some((g) => !g.played);
}

/** One week of healing and rest. `played` holds the teams that played this week (the rest had a bye). */
function healInjuries(league: League, played?: Set<number>) {
  const rest = league.training === 'Rest';
  const c = CONFIG.injury;
  for (const p of Object.values(league.players)) {
    if (p.teamId === null) continue;
    const user = p.teamId === league.userTeamId;
    if (p.wear) recoverWear(p, c.wearRecovery + (played && !played.has(p.teamId) ? c.byeRecovery : 0) + (rest && user ? c.restRecovery : 0));
    if (!p.injury) continue;
    // A Rest week speeds recovery from short injuries for the user's team (every other week, one extra week).
    const extra = rest && user && p.injury.weeks <= CONFIG.xp.restHealMaxWeeks && league.week % 2 === 0 && !p.injury.fresh ? 1 : 0;
    healWeek(p, extra);
  }
}

// ---------------------------------------------------------------------------
// Attention items and the Advance button
// ---------------------------------------------------------------------------

export interface Attention {
  level: 'block' | 'warn' | 'info';
  text: string;
}

export function positionShortfalls(league: League, teamId: number): string[] {
  const roster = teamPlayers(league, teamId);
  const out: string[] = [];
  for (const pos of POSITIONS) {
    const n = roster.filter((p) => p.pos === pos).length;
    if (n < ROSTER_MINIMUMS[pos]) out.push(`${pos} (${n}/${ROSTER_MINIMUMS[pos]})`);
  }
  return out;
}

export function attentionItems(league: League): Attention[] {
  const team = league.teams[league.userTeamId];
  const roster = teamPlayers(league, team.id);
  const items: Attention[] = [];
  const max = CONFIG.roster.maxActive;
  const cutdownDue = league.phase === 'preseason' && !preseasonGamesLeft(league);
  const auto = league.auto;
  if (league.phase === 'preseason' && roster.length > max)
    items.push(
      cutdownDue && auto?.cutdown
        ? { level: 'info', text: `Roster has ${roster.length} players. Your staff will cut to ${max} when you advance (Auto-manage).` }
        : cutdownDue
        ? { level: 'block', text: `Roster has ${roster.length} players. Cut down to ${max} before Week 1.` }
        : { level: 'info', text: `Roster has ${roster.length} players. Use the preseason to evaluate depth, then cut to ${max} before Week 1.` },
    );
  if (league.phase === 'preseason') {
    // Scheme check before the season: is there a clearly better fit for this roster?
    const cur = teamScheme(team);
    for (const side of ['off', 'def'] as const) {
      const ranks = rankSchemes(league, team, side);
      const mine = ranks.find((r) => r.scheme === cur[side])!;
      if (ranks[0].rel - mine.rel >= CONFIG.schemes.warnGap)
        items.push({ level: 'info', text: `Your ${side === 'off' ? 'offense' : 'defense'} fits ${ranks[0].scheme} better than ${cur[side]}. Change it on the Coaches screen.` });
    }
  }
  if (roster.length < CONFIG.roster.minToPlay)
    items.push(
      auto?.fill && offseasonStage(league) === 0
        ? { level: 'info', text: `Roster has only ${roster.length} players. Your staff will sign free agents when you advance (Auto-manage).` }
        : offseasonStage(league) > 0
        ? { level: 'warn', text: `Roster has ${roster.length} players. You'll need at least ${CONFIG.roster.minToPlay} for the preseason: sign free agents, draft, or use Auto-fill.` }
        : { level: 'block', text: `Roster has only ${roster.length} players; at least ${CONFIG.roster.minToPlay} are needed to play.` },
    );
  if (league.settings.salaryCap && teamCapSpace(league, team) < 0 && cutdownDue)
    items.push({ level: 'block', text: `Over the cap by $${(-teamCapSpace(league, team) / 1000).toFixed(1)}M. Release players to get under.` });
  else if (league.settings.salaryCap && teamCapSpace(league, team) < 0 && league.phase !== 'resign')
    items.push({ level: 'warn', text: `Over the cap by $${(-teamCapSpace(league, team) / 1000).toFixed(1)}M.` });
  const short = positionShortfalls(league, team.id);
  if (short.length) items.push({ level: 'warn', text: `Thin at: ${short.join(', ')}. Backups from other positions will fill in.` });
  if (!team.depthAuto) {
    const injuredStarters = POSITIONS.flatMap((pos) => (team.depth[pos] ?? []).slice(0, 1)).map((id) => league.players[id]).filter((p) => p?.injury);
    for (const p of injuredStarters) items.push({ level: 'warn', text: `Depth chart starter ${p.pos} ${p.first} ${p.last} is injured (${p.injury!.desc}). A backup will play.` });
  }
  if (league.phase === 'regular') {
    const g = league.games.find((g) => g.week === league.week && (g.home === team.id || g.away === team.id));
    if (!g) items.push({ level: 'info', text: `Bye week.` });
  }
  if (league.phase === 'preseason' && preseasonGamesLeft(league))
    items.push({ level: 'info', text: `Preseason: starters play about the first quarter, backups and rookies the rest. Results don't count.` });
  const holdouts = roster.filter((p) => p.holdout);
  if (holdouts.length) items.push({ level: 'warn', text: `Holding out for a new deal: ${holdouts.map((p) => `${p.pos} ${p.last}`).join(', ')}. Extend him from his player card, or wait for him to report.` });
  const demands = roster.filter((p) => p.demand);
  if (demands.length) items.push({ level: 'info', text: `Requested a trade: ${demands.map((p) => `${p.pos} ${p.last} (morale ${p.morale})`).join(', ')}. Trade him, extend him, or win to win him back.` });
  if (league.fantasy) items.push({ level: 'block', text: 'Finish the fantasy draft first (Draft Room).' });
  if (league.fired) items.push({ level: 'block', text: `You were fired (approval ${league.approval}). Pick one of your job offers on the Coaches screen.` });
  if (league.phase === 'seasonEnd') {
    const open = openJobs(league, team.id);
    if (open.length) items.push({ level: 'info', text: `Open coaching job${open.length > 1 ? 's' : ''}: ${open.join(', ')}. Hire on the Coaches screen, or the best available will be hired for you.` });
    const expiring = roster.filter((p) => p.contract && contractEndSeason(p.contract) <= league.season);
    if (expiring.length) items.push({ level: 'info', text: `${expiring.length} contracts expire. You'll decide on them in the Re-Sign Players stage.` });
  }
  if (league.phase === 'regular' || league.phase === 'preseason' || league.phase === 'playoffs') {
    const irCands = roster.filter((p) => canPlaceOnIr(league, p));
    if (irCands.length) items.push({ level: 'info', text: `Can go on injured reserve (frees a 53-man spot): ${irCands.map((p) => `${p.pos} ${p.last} (${injuryText(p.injury!)})`).join(', ')}.` });
    const back = injuredReserve(league, team.id).filter((p) => !p.injury && !activateBlocker(league, p));
    if (back.length) items.push({ level: 'info', text: `Ready to return from IR: ${back.map((p) => `${p.pos} ${p.last}`).join(', ')}.` });
  }
  if (league.phase === 'regular' && league.week >= 9 && league.week <= 11 && !league.scouting.focusDone && league.scouting.focus.length < 3)
    items.push({ level: 'info', text: `Pick up to 3 focus prospects before Week 11 (Scouting).` });
  if (league.phase === 'resign') {
    const exp = expiringPlayers(league, team.id);
    if (exp.length) items.push({ level: 'warn', text: `${exp.length} expiring contract${exp.length > 1 ? 's' : ''}: re-sign, tag or tender them, or they become free agents.` });
    const opts = roster.filter((p) => optionEligible(league, p));
    if (opts.length) items.push({ level: 'info', text: `5th-year option decision${opts.length > 1 ? 's' : ''}: ${opts.map((p) => `${p.pos} ${p.last}`).join(', ')} (declined if you don't decide).` });
    if (auto?.resign) items.push({ level: 'info', text: 'Auto-manage is on: your staff makes the re-sign, tag and option calls you leave open when you advance.' });
    else if (league.settings.salaryCap && teamCapSpace(league, team) < 0)
      items.push({ level: 'block', text: `Over the ${league.season} cap by $${(-teamCapSpace(league, team) / 1000).toFixed(1)}M. Release, restructure or trade players before free agency.` });
  }
  if (league.phase === 'freeAgency' && league.fa) {
    for (const o of league.fa.sheets) {
      const p = league.players[o.playerId];
      items.push({ level: 'block', text: `${league.teams[o.teamId].abbr} signed your ${p.pos} ${p.first} ${p.last} to an offer sheet. Match or decline it (Free Agency).` });
    }
    const mine = league.fa.offers.filter((o) => o.teamId === team.id).length;
    items.push({
      level: 'info',
      text: league.fa.day === 1 ? `Free Agent Frenzy: hour ${league.fa.hour} of 12. You have ${mine} offer${mine === 1 ? '' : 's'} out.` : `Open market, Day ${league.fa.day} of 3. You have ${mine} offer${mine === 1 ? '' : 's'} out.`,
    });
  }
  if (league.phase === 'draft' && userOnClock(league)) items.push({ level: 'info', text: `You're on the clock! Pick in the Draft Room, or Advance to auto-pick from your board.` });
  if (league.phase === 'udfa') items.push({ level: 'info', text: `Sign undrafted rookies from Free Agents. Rosters can hold ${CONFIG.offseason.maxRoster} until the cut to 53.` });
  if (league.offers.length) items.push({ level: 'info', text: `${league.offers.length} trade offer${league.offers.length > 1 ? 's' : ''} waiting in the Trade Center.` });
  return items;
}

export function advanceLabel(league: League): string {
  switch (league.phase) {
    case 'preseason':
      return preseasonGamesLeft(league) ? `Play Preseason Week ${league.week}` : `Start ${league.season} Regular Season`;
    case 'regular':
      return `Play Week ${league.week}`;
    case 'playoffs':
      return `Play ${ROUNDS[league.week - 19]}`;
    case 'seasonEnd':
      return `Start ${league.season + 1} Offseason: Re-Sign Players`;
    case 'resign':
      return 'Advance to Free Agency (Frenzy)';
    case 'freeAgency':
      if (league.fa?.day === 1) return frenzyOver(league) ? 'Advance to Free Agency Day 2' : 'Finish the Frenzy, go to Day 2';
      return league.fa?.day === 2 ? 'Advance to Free Agency Day 3' : 'Advance to Draft Prep and Combine';
    case 'draftPrep':
      return `Start the ${league.draftYear} Draft`;
    case 'draft':
      if (draftDone(league)) return 'Advance to Undrafted Rookies';
      return userOnClock(league) ? 'Auto-Pick for Me' : 'Sim to My Next Pick';
    case 'udfa':
      return `Open ${league.season} Training Camp`;
  }
}

/** "Offseason Stage 2 of 7: Free Agency: Day 1 (Frenzy)" (empty outside the offseason). */
export function stageLabel(league: League): string {
  const n = offseasonStage(league);
  if (league.phase === 'seasonEnd') return 'Season Over: Awards and Coaching Changes';
  return n ? `Offseason Stage ${n} of ${OFFSEASON_STAGES.length}: ${OFFSEASON_STAGES[n - 1].name}` : '';
}

export function isOffseason(league: League): boolean {
  return offseasonStage(league) > 0;
}

/** Season whose stats are current (last season's during the offseason stages). */
export function statSeason(league: League): number {
  return isOffseason(league) ? league.season - 1 : league.season;
}

export function canAdvance(league: League): boolean {
  return !attentionItems(league).some((i) => i.level === 'block');
}

export interface AdvanceOptions {
  /** Receives the play feed of the user's game this week (Watch Game). */
  onWatch?: (gameId: number, plays: WatchPlay[]) => void;
}

/** Moves to the next week or stage. */
/** The staff jobs I turned on in Settings > Auto-manage, done just before each Advance. */
export function autoManageUser(league: League, rng: Rng) {
  const a = league.auto;
  if (!a) return;
  const team = league.teams[league.userTeamId];
  const inSeason = league.phase === 'preseason' || league.phase === 'regular' || league.phase === 'playoffs';
  if (a.resign && league.phase === 'resign') {
    autoResignUser(league);
    if (league.settings.salaryCap) getUnderCap(league, team);
  }
  if (a.ir && inSeason) cpuManageIr(league, (p) => keepScore(league, p), (p) => releasePlayer(league, p), team);
  if (a.cutdown && league.phase === 'preseason' && !preseasonGamesLeft(league)) cutToMax(league, team);
  if (a.fill && (inSeason || league.phase === 'udfa')) {
    const roster = teamPlayers(league, team.id);
    const short = roster.length < CONFIG.roster.minToPlay || (roster.length < CONFIG.roster.maxActive && positionShortfalls(league, team.id).length > 0);
    if (league.phase === 'udfa' || short) autoFillUser(league, rng);
  }
}

export function advance(league: League, opts: AdvanceOptions = {}): void {
  withRng(league, (rng) => {
    autoManageUser(league, rng);
    switch (league.phase) {
      case 'preseason':
        if (preseasonGamesLeft(league)) {
          playWeek(league, rng, league.week, true, opts);
          league.week++;
          break;
        }
        // Long-term injured go to IR first, so the cutdown doesn't release them.
        cpuManageIr(league, (p) => keepScore(league, p), (p) => releasePlayer(league, p));
        cpuCutdown(league);
        weeklyTrades(league, rng);
        setExpectations(league);
        setOwnerGoals(league, rng);
        league.phase = 'regular';
        league.week = 1;
        addNews(league, `The ${league.season} regular season is underway.`);
        break;
      case 'regular':
        playWeek(league, rng, league.week, false, opts);
        scoutingWeek(league, league.week);
        league.week++;
        if (league.week > REGULAR_WEEKS) startPlayoffs(league);
        else weeklyTrades(league, rng);
        break;
      case 'playoffs':
        playWeek(league, rng, league.week, false, opts);
        nextPlayoffRound(league);
        if ((league.phase as string) === 'seasonEnd') afterSuperBowl(league, rng);
        break;
      case 'seasonEnd':
        fillVacancies(league, rng);
        beginLeagueYear(league, rng);
        break;
      case 'resign':
        endResignStage(league, rng);
        break;
      case 'freeAgency':
        advanceFreeAgency(league, rng);
        break;
      case 'draftPrep':
        startDraftStage(league);
        simDraft(league, rng);
        break;
      case 'draft':
        if (draftDone(league)) endDraftStage(league, rng);
        else if (userOnClock(league)) {
          const p = userAutoChoice(league);
          if (p) makePick(league, p.id);
          simDraft(league, rng);
        } else simDraft(league, rng);
        break;
      case 'udfa':
        finishOffseason(league, rng);
        break;
    }
  });
}

function simPreseasonAndCut(league: League) {
  simPreseason(league);
  if (league.phase === 'preseason') {
    cutToMax(league, league.teams[league.userTeamId]);
    advance(league);
  }
}

/** Sims regular-season weeks until `week` is next to play (Sim to Week 6 / Week 12). */
export function simToWeek(league: League, week: number) {
  simPreseasonAndCut(league);
  while (league.phase === 'regular' && league.week < week) advance(league);
}

export interface SimOption {
  key: string;
  label: string;
  run: (league: League) => void;
}

/** The Sim menu next to Advance: the jumps that make sense from the current point. */
export function simOptions(league: League): SimOption[] {
  const out: SimOption[] = [];
  const ph = league.phase;
  const inSeason = ph === 'preseason' || ph === 'regular';
  const wk = ph === 'preseason' ? 0 : league.week;
  if (ph === 'preseason' && preseasonGamesLeft(league)) out.push({ key: 'pre', label: 'Sim whole preseason', run: simPreseason });
  if (inSeason && wk < 6) out.push({ key: 'w6', label: 'Sim to Week 6', run: (l) => simToWeek(l, 6) });
  if (inSeason && wk < 9 && league.settings.tradeDeadline !== false) out.push({ key: 'dl', label: `Sim to trade deadline (Week ${CONFIG.trade.deadlineWeek})`, run: (l) => simToWeek(l, CONFIG.trade.deadlineWeek) });
  if (inSeason && wk < 12) out.push({ key: 'w12', label: 'Sim to Week 12', run: (l) => simToWeek(l, 12) });
  if (inSeason) out.push({ key: 'po', label: 'Sim to Playoffs', run: simToEndOfRegularSeason });
  if (ph === 'playoffs' || inSeason || ph === 'seasonEnd')
    out.push({
      key: 'off',
      label: 'Sim to Offseason',
      run: (l) => {
        simToSeasonEnd(l);
        if (l.phase === 'seasonEnd') advance(l);
      },
    });
  if (isOffseason(league)) {
    const stage = offseasonStage(league);
    const to = (n: number, label: string) => {
      if (stage < n) out.push({ key: `s${n}`, label, run: (l) => simOffseasonUntil(l, (x) => offseasonStage(x) >= n) });
    };
    to(2, 'Sim to Free Agency');
    to(5, 'Sim to Draft Prep and Combine');
    to(6, 'Sim to the Draft');
    to(7, 'Sim to Undrafted Rookies');
    out.push({ key: 'camp', label: 'Sim to Training Camp (next season)', run: simOffseason });
  }
  return out;
}

/** Sims through the playoffs to the end of the season. */
export function simToSeasonEnd(league: League) {
  simToEndOfRegularSeason(league);
  while (league.phase === 'playoffs') advance(league);
}

/**
 * Runs every offseason stage with the user's decisions made automatically (re-signings the
 * way a CPU team would, offer sheets matched for good players, auto draft picks). Stops at
 * training camp (preseason).
 */
export function simOffseason(league: League) {
  simOffseasonUntil(league, () => false);
}

/** Sims offseason stages (auto-deciding for the user) until `stop` is true or training camp opens. */
export function simOffseasonUntil(league: League, stop: (l: League) => boolean) {
  if (league.phase === 'seasonEnd') advance(league);
  for (let guard = 0; guard < 600 && isOffseason(league) && !stop(league); guard++) {
    if (league.phase === 'resign') {
      autoResignUser(league);
      if (league.settings.salaryCap) getUnderCap(league, league.teams[league.userTeamId]);
    }
    if (league.phase === 'freeAgency' && league.fa) for (const o of [...league.fa.sheets]) answerSheet(league, o, league.players[o.playerId].ovr >= 74);
    if (league.phase === 'udfa') withRng(league, (rng) => autoFillUser(league, rng));
    advance(league);
  }
}

/** Fills the user's roster to the template and minimums from free agents (Auto-fill). */
export function autoFillUser(league: League, rng: Rng) {
  const team = league.teams[league.userTeamId];
  const pool = Object.values(league.players).filter((p) => p.teamId === null && !p.retired).sort((a, b) => b.ovr - a.ovr);
  refillRoster(league, rng, team, pool);
  if (league.settings.salaryCap) getUnderCap(league, team);
}

/** Plays every remaining preseason game. Stops before Week 1 so cuts can be made. */
export function simPreseason(league: League) {
  while (preseasonGamesLeft(league)) advance(league);
}

export function simToEndOfRegularSeason(league: League) {
  simPreseason(league);
  if (league.phase === 'preseason') {
    // Teams over the limit are trimmed automatically when simming through.
    cutToMax(league, league.teams[league.userTeamId]);
    advance(league);
  }
  while (league.phase === 'regular') advance(league);
}

// ---------------------------------------------------------------------------
// Playoffs
// ---------------------------------------------------------------------------

function newGame(league: League, home: number, away: number, week: number, round: PlayoffRound): Game {
  return { id: league.nextGameId++, season: league.season, week, home, away, played: false, round, neutral: round === 'Super Bowl' };
}

/** After the Super Bowl: coach records and levels, the owner's verdict, Black Monday. */
function afterSuperBowl(league: League, rng: Rng) {
  giveAwards(league);
  updateRecords(league);
  const a = seasonEndCoaching(league, rng);
  postNews(league, {
    season: league.season,
    week: league.week,
    kind: 'coach',
    team: league.userTeamId,
    text: `Owner approval: ${a.before} → ${a.after}. ${a.reasons.join('; ')}.`,
  });
}

function startPlayoffs(league: League) {
  const recs = computeRecords(league);
  league.playoffSeeds = { AFC: conferenceSeeds(league, 'AFC', recs), NFC: conferenceSeeds(league, 'NFC', recs) };
  league.phase = 'playoffs';
  league.week = 19;
  for (const conf of ['AFC', 'NFC'] as Conference[]) {
    const s = league.playoffSeeds[conf];
    for (const [a, b] of [[1, 6], [2, 5], [3, 4]]) league.games.push(newGame(league, s[a], s[b], 19, 'Wild Card'));
  }
  const user = league.userTeamId;
  const conf = league.teams[user].conf;
  const seed = league.playoffSeeds[conf].indexOf(user);
  const r = recs.get(user)!;
  addNews(league, seed < 7 ? `Clinched the ${conf} #${seed + 1} seed at ${fmtRecord(r)}.` : `Season over at ${fmtRecord(r)}. Missed the playoffs.`);
}

/** How each playoff team's run ended. */
function playoffResults(league: League, champ: number): Record<number, string> {
  const out: Record<number, string> = {};
  for (const g of league.games.filter((g) => g.round && g.played)) {
    const loser = winnerOf(g) === g.home ? g.away : g.home;
    out[loser] = `Lost ${g.round}`;
  }
  out[champ] = 'Won Super Bowl';
  return out;
}

function winnerOf(g: Game): number {
  return g.hs! > g.as! ? g.home : g.away;
}

function nextPlayoffRound(league: League) {
  const week = league.week;
  const played = league.games.filter((g) => g.week === week);
  const seeds = league.playoffSeeds!;
  const seedOf = (id: number) => seeds[league.teams[id].conf].indexOf(id);
  if (week === 22) {
    const sb = played[0];
    const champ = winnerOf(sb);
    const runner = champ === sb.home ? sb.away : sb.home;
    league.phase = 'seasonEnd';
    league.week = 23;
    const recs = computeRecords(league);
    league.history.push({
      season: league.season,
      champion: champ,
      runnerUp: runner,
      records: Object.fromEntries([...recs.values()].map((r) => [r.teamId, [r.w, r.l, r.t]])),
      userTeamId: league.userTeamId,
      playoffs: playoffResults(league, champ),
    });
    const t = league.teams[champ];
    addNews(league, `${t.city} ${t.name} win Super Bowl ${superBowlNumeral(league.season)}!`);
    return;
  }
  const nextWeek = week + 1;
  const round = ROUNDS[nextWeek - 19];
  if (round === 'Super Bowl') {
    const afc = played.find((g) => league.teams[g.home].conf === 'AFC')!;
    const nfc = played.find((g) => league.teams[g.home].conf === 'NFC')!;
    const [h, a] = league.season % 2 === 0 ? [winnerOf(nfc), winnerOf(afc)] : [winnerOf(afc), winnerOf(nfc)];
    league.games.push(newGame(league, h, a, nextWeek, round));
  } else {
    for (const conf of ['AFC', 'NFC'] as Conference[]) {
      const alive = played.filter((g) => league.teams[g.home].conf === conf).map(winnerOf);
      if (round === 'Divisional') alive.push(seeds[conf][0]);
      alive.sort((a, b) => seedOf(a) - seedOf(b));
      if (round === 'Divisional') {
        league.games.push(newGame(league, alive[0], alive[3], nextWeek, round));
        league.games.push(newGame(league, alive[1], alive[2], nextWeek, round));
      } else {
        league.games.push(newGame(league, alive[0], alive[1], nextWeek, round));
      }
    }
  }
  league.week = nextWeek;
  const user = league.userTeamId;
  if (played.some((g) => (g.home === user || g.away === user) && winnerOf(g) !== user)) addNews(league, `Eliminated in the ${ROUNDS[week - 19]} round.`);
}

export function superBowlNumeral(season: number): string {
  // The 2026 season's Super Bowl is LXI (played Feb 2027).
  let n = season - 1965;
  const map: [number, string][] = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, s] of map)
    while (n >= v) {
      out += s;
      n -= v;
    }
  return out;
}


export type SeasonResult = { kind: 'missed' } | { kind: 'out'; round: PlayoffRound; score?: string } | { kind: 'champ'; score?: string };

/** How the user's season ended, once it has (null while the team is still playing). */
export function userSeasonResult(league: League): SeasonResult | null {
  if (league.phase === 'resign') {
    // Start of the offseason: the season's games are gone, the history entry has the result.
    const h = league.history.at(-1);
    if (!h || h.userTeamId !== league.userTeamId) return null;
    const ended = h.playoffs?.[league.userTeamId];
    if (!ended) return { kind: 'missed' };
    if (ended === 'Won Super Bowl') return { kind: 'champ' };
    return { kind: 'out', round: ended.replace(/^Lost /, '') as PlayoffRound };
  }
  if (league.phase !== 'playoffs' && league.phase !== 'seasonEnd') return null;
  const user = league.userTeamId;
  const conf = league.teams[user].conf;
  if (!league.playoffSeeds || league.playoffSeeds[conf].indexOf(user) >= 7 || league.playoffSeeds[conf].indexOf(user) < 0) return { kind: 'missed' };
  const mine = league.games.filter((g) => g.round && g.played && (g.home === user || g.away === user)).sort((a, b) => a.week - b.week);
  const last = mine.at(-1);
  if (!last) return null;
  const won = (last.home === user ? last.hs! - last.as! : last.as! - last.hs!) > 0;
  const opp = league.teams[last.home === user ? last.away : last.home].abbr;
  const score = `${Math.max(last.hs!, last.as!)}-${Math.min(last.hs!, last.as!)} ${won ? 'over' : 'to'} ${opp}`;
  if (!won) return { kind: 'out', round: last.round!, score };
  if (last.round === 'Super Bowl') return { kind: 'champ', score };
  return null;
}
