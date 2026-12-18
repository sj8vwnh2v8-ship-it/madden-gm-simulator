import { CONFIG } from '../config';
import { Rng } from './rng';
import { simulateGame, type WatchPlay } from './sim';
import { autoDepth, syncDepth } from './depth';
import { computeRecords, conferenceSeeds, divisionRanks, fmtRecord } from './standings';
import { buildPreseason, buildSchedule } from './schedule';
import { progressPlayer, retirementChance } from './progression';
import { buildContract, canAfford, capHit, restructureContract, capSavingsIfCut, contractEndSeason, deadMoneyIfCut, defaultTerms, marketApy, minSalary, practiceSquad, practiceSquadContract, releasePlayer, teamCapLimit, teamCapSpace, teamCapUsed, teamPlayers } from './contracts';
import { buildDraftClass, draftOrder, prospectValue, runDraft } from './draft';
import { createPlayer, rookieAge } from './playerGen';
import { addPracticeSquadPlayer, newPlayerId } from './league';
import { ROSTER_MINIMUMS, ROSTER_TEMPLATE } from './positions';
import { POSITIONS, type Conference, type Game, type League, type Player, type PlayoffRound, type Pos, type StatLine, type Team } from './types';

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
    if (!g.round) {
      for (const [pid, line] of Object.entries(box.players)) {
        const p = league.players[Number(pid)];
        if (!p) continue;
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
        addNews(league, `Injury: ${p.pos} ${p.first} ${p.last} (${p.injury!.desc}) is out ${p.injury!.weeks >= 18 ? 'for the season' : `${p.injury!.weeks} week(s)`}.`);
      }
    }
  }
  healInjuries(league);
}

/** True while preseason games remain to be played. */
export function preseasonGamesLeft(league: League): boolean {
  return league.phase === 'preseason' && (league.preGames ?? []).some((g) => !g.played);
}

function healInjuries(league: League) {
  for (const p of Object.values(league.players)) {
    if (!p.injury) continue;
    if (p.injury.fresh) {
      p.injury.fresh = false;
      continue;
    }
    p.injury.weeks--;
    if (p.injury.weeks <= 0) p.injury = null;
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
  if (league.phase === 'preseason' && roster.length > max)
    items.push(
      cutdownDue
        ? { level: 'block', text: `Roster has ${roster.length} players. Cut down to ${max} before Week 1.` }
        : { level: 'info', text: `Roster has ${roster.length} players. Use the preseason to evaluate depth, then cut to ${max} before Week 1.` },
    );
  if (roster.length < CONFIG.roster.minToPlay)
    items.push({ level: 'block', text: `Roster has only ${roster.length} players; at least ${CONFIG.roster.minToPlay} are needed to play.` });
  if (league.settings.salaryCap && teamCapSpace(league, team) < 0 && cutdownDue)
    items.push({ level: 'block', text: `Over the cap by $${(-teamCapSpace(league, team) / 1000).toFixed(1)}M. Release players to get under.` });
  else if (league.settings.salaryCap && teamCapSpace(league, team) < 0)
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
  if (league.phase === 'seasonEnd') {
    const expiring = roster.filter((p) => p.contract && contractEndSeason(p.contract) <= league.season);
    if (expiring.length) items.push({ level: 'info', text: `${expiring.length} contracts expire. Players ${CONFIG.resign.maxAge} and under rated ${CONFIG.resign.minOvr}+ re-sign automatically if they fit under the cap.` });
  }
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
      return `Advance to ${league.season + 1} Offseason`;
  }
}

export function canAdvance(league: League): boolean {
  return !attentionItems(league).some((i) => i.level === 'block');
}

export interface AdvanceOptions {
  /** Receives the play feed of the user's game this week (Watch Game). */
  onWatch?: (gameId: number, plays: WatchPlay[]) => void;
}

/** Moves to the next week or stage. */
export function advance(league: League, opts: AdvanceOptions = {}): void {
  withRng(league, (rng) => {
    switch (league.phase) {
      case 'preseason':
        if (preseasonGamesLeft(league)) {
          playWeek(league, rng, league.week, true, opts);
          league.week++;
          break;
        }
        cpuCutdown(league);
        league.phase = 'regular';
        league.week = 1;
        addNews(league, `The ${league.season} regular season is underway.`);
        break;
      case 'regular':
        playWeek(league, rng, league.week, false, opts);
        league.week++;
        if (league.week > REGULAR_WEEKS) startPlayoffs(league);
        break;
      case 'playoffs':
        playWeek(league, rng, league.week, false, opts);
        nextPlayoffRound(league);
        break;
      case 'seasonEnd':
        rollover(league, rng);
        break;
    }
  });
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

// ---------------------------------------------------------------------------
// Roster maintenance
// ---------------------------------------------------------------------------

/** How much a team would miss a player: quality, adjusted for what he costs. */
function keepScore(league: League, p: Player): number {
  const fair = marketApy(p.pos, p.ovr, p.age, p.yearsPro);
  const hit = p.contract?.years.find((y) => y.season === league.season);
  const cost = hit ? hit.base + hit.proration : 0;
  return p.ovr + (fair - cost) / 1500 - Math.max(0, p.age - 30) * 0.5;
}

/** Cuts the least valuable players down to the roster maximum, keeping position minimums. */
export function cutToMax(league: League, team: Team) {
  const max = CONFIG.roster.maxActive;
  let roster = teamPlayers(league, team.id);
  while (roster.length > max) {
    const counts = countByPos(roster);
    const cand = roster.filter((p) => counts[p.pos] > ROSTER_MINIMUMS[p.pos]).sort((a, b) => keepScore(league, a) - keepScore(league, b))[0];
    if (!cand) break;
    // Young cuts go to the practice squad when there is room; the rest are released.
    if (canMoveToPracticeSquad(league, cand)) moveToPracticeSquad(league, cand);
    else releasePlayer(league, cand);
    roster = teamPlayers(league, team.id);
  }
  syncDepth(league, team);
}

export function canMoveToPracticeSquad(league: League, p: Player): boolean {
  return p.teamId !== null && !p.ps && p.yearsPro <= CONFIG.roster.psMaxYearsPro && practiceSquad(league, p.teamId).length < CONFIG.roster.practiceSquad;
}

/** Moves a player from the 53 to the practice squad. His contract becomes a practice squad deal; any bonus left is dead money. */
export function moveToPracticeSquad(league: League, p: Player) {
  if (p.teamId === null) return;
  const team = league.teams[p.teamId];
  const dead = deadMoneyIfCut(p, league.season);
  if (dead > 0) team.deadMoney[league.season] = (team.deadMoney[league.season] ?? 0) + dead;
  for (const pos of Object.keys(team.depth) as Pos[]) team.depth[pos] = team.depth[pos]!.filter((id) => id !== p.id);
  p.ps = true;
  p.contract = practiceSquadContract(league.season);
}

/** Promotes a practice squad player to the 53 on a one-year minimum deal. */
export function promoteFromPracticeSquad(league: League, p: Player) {
  if (p.teamId === null || !p.ps) return;
  p.ps = false;
  p.contract = buildContract({ startSeason: league.season, years: 1, apy: minSalary(p.yearsPro), bonusPct: 0, gtdYears: 0 });
  syncDepth(league, league.teams[p.teamId]);
}

function countByPos(roster: Player[]): Record<Pos, number> {
  const c = Object.fromEntries(POSITIONS.map((p) => [p, 0])) as Record<Pos, number>;
  for (const p of roster) c[p.pos]++;
  return c;
}

function cpuCutdown(league: League) {
  for (const team of league.teams) if (team.id !== league.userTeamId) cutToMax(league, team);
}

/** CPU teams get under the cap by releasing players whose cut saves the most relative to their value. */
function cpuGetUnderCap(league: League, team: Team) {
  if (!league.settings.salaryCap || team.id === league.userTeamId) return;
  // First restructure a few big deals of core players (never the same deal in back-to-back years),
  // then release the players whose cuts save the most relative to their value.
  const c = CONFIG.cpuCap;
  const restructurable = teamPlayers(league, team.id)
    .filter((p) => p.ovr >= c.restructureMinOvr && p.age <= c.restructureMaxAge && p.contract && (p.contract.restructured ?? -9) < league.season - 1)
    .sort((a, b) => capHit(b, league.season) - capHit(a, league.season));
  for (const p of restructurable.slice(0, c.maxRestructures)) {
    if (teamCapSpace(league, team) >= 0) break;
    restructureContract(p, league.season);
  }
  for (let i = 0; i < 30 && teamCapSpace(league, team) < 0; i++) {
    const roster = teamPlayers(league, team.id);
    const counts = countByPos(roster);
    const cand = roster
      .filter((p) => capSavingsIfCut(p, league.season) > 0 && counts[p.pos] > ROSTER_MINIMUMS[p.pos])
      .sort((a, b) => keepScore(league, a) - capSavingsIfCut(a, league.season) / 2000 - (keepScore(league, b) - capSavingsIfCut(b, league.season) / 2000))[0];
    if (!cand) break;
    releasePlayer(league, cand);
  }
}

function makeRookie(league: League, rng: Rng, pos: Pos, team: Team | null): Player {
  const ovr = Math.round(Math.max(45, Math.min(80, rng.normal(CONFIG.rookies.ovrMean, CONFIG.rookies.ovrSd))));
  const p = createPlayer(rng, newPlayerId(league), { pos, ovr, age: rookieAge(rng), yearsPro: 0 });
  const apy = Math.max(minSalary(0), Math.round((ovr >= 70 ? 2_500 + (ovr - 70) * 600 : minSalary(0)) / 5) * 5);
  p.contract = buildContract({ startSeason: league.season, years: 4, apy, bonusPct: ovr >= 66 ? 0.25 : 0.05, gtdYears: ovr >= 70 ? 2 : 0 });
  p.teamId = team ? team.id : null;
  league.players[p.id] = p;
  return p;
}

/** Positions where this team most needs a body (furthest below template). */
function neediestPositions(league: League, team: Team): Pos[] {
  const counts = countByPos(teamPlayers(league, team.id));
  return [...POSITIONS].sort((a, b) => counts[a] / ROSTER_TEMPLATE[a] - counts[b] / ROSTER_TEMPLATE[b]);
}

function refillRoster(league: League, rng: Rng, team: Team, freeAgents: Player[]) {
  // Fill position minimums, then up to the template, from free agents or generated players.
  for (let guard = 0; guard < 60; guard++) {
    const roster = teamPlayers(league, team.id);
    const counts = countByPos(roster);
    const need = POSITIONS.find((p) => counts[p] < ROSTER_MINIMUMS[p]) ?? (roster.length < CONFIG.roster.maxActive ? neediestPositions(league, team)[0] : undefined);
    if (!need) break;
    const fa = freeAgents.filter((p) => p.pos === need && p.teamId === null).sort((a, b) => b.ovr - a.ovr)[0];
    if (fa) {
      const c = buildContract({ ...defaultTerms(fa, league.season, 1), bonusPct: 0, gtdYears: 0 });
      if (canAfford(league, team, c) || team.id !== league.userTeamId) {
        fa.teamId = team.id;
        fa.contract = c;
        fa.ps = false;
        continue;
      }
    }
    makeRookie(league, rng, need, team);
  }
  // Practice squad: undrafted rookies and young free agents first, then generated players.
  for (let guard = 0; guard < 40 && practiceSquad(league, team.id).length < CONFIG.roster.practiceSquad; guard++) {
    const fa = freeAgents.find((p) => p.teamId === null && p.yearsPro <= CONFIG.roster.psMaxYearsPro && p.age <= 26);
    if (fa) {
      fa.teamId = team.id;
      fa.ps = true;
      fa.contract = practiceSquadContract(league.season);
    } else addPracticeSquadPlayer(league, rng, team);
  }
}

// ---------------------------------------------------------------------------
// Season rollover
// ---------------------------------------------------------------------------

function rollover(league: League, rng: Rng) {
  const old = league.season;
  league.prevDivRank = divisionRanks(league);
  // Unused cap carries into next season.
  for (const team of league.teams) {
    const unused = teamCapLimit(league, team, old) - teamCapUsed(league, team, old);
    team.rollover[old + 1] = league.settings.salaryCap ? Math.max(0, Math.round(unused)) : 0;
    for (const s of Object.keys(team.deadMoney)) if (Number(s) < old) delete team.deadMoney[Number(s)];
  }

  league.season = old + 1;
  league.week = 0;
  const season = league.season;
  const user = league.userTeamId;

  // Aging, progression and retirements
  for (const p of Object.values(league.players)) {
    if (p.retired) continue;
    const delta = progressPlayer(p, rng, league.settings.progressionSpeed * CONFIG.progression.speed, old);
    p.age++;
    p.yearsPro++;
    if (p.teamId === user && Math.abs(delta) >= 4) addNews(league, `${p.pos} ${p.first} ${p.last} ${delta > 0 ? 'improved' : 'declined'} to ${p.ovr} OVR (${delta > 0 ? '+' : ''}${delta}).`);
    if (rng.chance(retirementChance(p))) {
      if (p.teamId !== null) {
        if (p.teamId === user || p.ovr >= 85) addNews(league, `${league.teams[p.teamId].abbr} ${p.pos} ${p.first} ${p.last} retires at ${p.age}.`);
        releasePlayer(league, p);
      }
      p.retired = true;
    }
    p.injury = null;
    if (p.preStats) for (const k of Object.keys(p.preStats)) if (Number(k) < season) delete p.preStats[Number(k)];
  }

  // Expiring contracts: re-sign or let walk (Phase 1 placeholder for the re-sign stage).
  const freeAgents: Player[] = [];
  for (const p of Object.values(league.players)) {
    if (p.retired) continue;
    if (p.teamId === null) {
      freeAgents.push(p);
      continue;
    }
    if (!p.contract || contractEndSeason(p.contract) >= season) continue;
    const team = league.teams[p.teamId];
    if (p.ps) {
      // Practice squad deals run one season; teams keep most of their still-eligible players.
      if (p.yearsPro <= CONFIG.roster.psMaxYearsPro && rng.chance(0.6)) p.contract = practiceSquadContract(season);
      else {
        p.teamId = null;
        p.contract = null;
        p.ps = false;
        freeAgents.push(p);
      }
      continue;
    }
    const keep = (p.ovr >= CONFIG.resign.minOvr && p.age <= CONFIG.resign.maxAge) || (p.ovr >= 80 && p.age <= 34);
    const c = buildContract(defaultTerms(p, season));
    if (keep && canAfford(league, team, c)) {
      p.contract = c;
      if (p.teamId === user) addNews(league, `Re-signed ${p.pos} ${p.first} ${p.last}: ${c.years.length} yrs, $${(c.years.reduce((s, y) => s + y.base + y.proration, 0) / 1000).toFixed(1)}M.`);
    } else {
      if (p.teamId === user) addNews(league, `${p.pos} ${p.first} ${p.last} left in free agency.`);
      p.teamId = null;
      p.contract = null;
      freeAgents.push(p);
    }
  }

  // The draft: seven rounds in reverse order of finish. Undrafted prospects join the free agent pool.
  const picks = runDraft(league, rng, draftOrder(league, rng));
  const first = picks[0] && league.players[picks[0].playerId];
  if (first) addNews(league, `${league.teams[picks[0].teamId].abbr} take ${first.pos} ${first.first} ${first.last} (${first.college}) first overall in the ${league.draftYear} draft.`);
  const mine = picks.filter((pk) => pk.teamId === user).map((pk) => `R${pk.round} #${pk.pick} ${league.players[pk.playerId].pos} ${league.players[pk.playerId].last}`);
  if (mine.length) addNews(league, `Your draft class (auto-picked): ${mine.join(', ')}.`);
  const undrafted = league.draftClass.sort((a, b) => prospectValue(b) - prospectValue(a)).slice(0, 120);
  for (const p of undrafted) {
    league.players[p.id] = p;
    freeAgents.push(p);
  }
  freeAgents.sort((a, b) => b.ovr - a.ovr);
  league.draftYear += 1;
  league.draftClass = buildDraftClass(league, rng, league.draftYear);

  for (const team of league.teams) cpuGetUnderCap(league, team);
  for (const team of rng.shuffle([...league.teams])) refillRoster(league, rng, team, freeAgents);
  for (const team of league.teams) {
    if (team.id !== user) {
      cutToMax(league, team);
      cpuGetUnderCap(league, team);
    }
    // Cap cuts can leave holes: fill them with minimum-salary players.
    if (team.id !== user) refillRoster(league, rng, team, freeAgents);
    team.depthAuto = team.id !== user ? true : team.depthAuto;
    syncDepth(league, team);
  }

  // Prune: forget unsigned free agents and retired players who never mattered, to keep saves small.
  const pool = Object.values(league.players).filter((p) => p.teamId === null && !p.retired).sort((a, b) => b.ovr - a.ovr);
  for (const p of pool.slice(150)) delete league.players[p.id];
  for (const p of Object.values(league.players)) {
    if (!p.retired) continue;
    const gp = Object.values(p.stats).reduce((s, l) => s + (l.gp ?? 0), 0);
    if (!p.real && gp < 48) delete league.players[p.id];
  }

  // New schedule
  league.games = buildSchedule(season, league.prevDivRank, rng, league.nextGameId);
  league.nextGameId += league.games.length;
  league.preGames = buildPreseason(season, rng, league.nextGameId, PRESEASON_WEEKS);
  league.nextGameId += league.preGames.length;
  league.boxScores = {};
  league.playoffSeeds = null;
  league.phase = 'preseason';
  league.week = 1;
  for (const team of league.teams) if (team.depthAuto) autoDepth(league, team);
  addNews(league, `Welcome to the ${season} season. Rookies have reported to camp.`);
}
