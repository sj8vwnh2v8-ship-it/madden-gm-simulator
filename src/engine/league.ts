import { CONFIG, capForSeason } from '../config';
import { seedLeagueGems } from './breakout';
import { seedRivalries } from './rivalry';
import { seedCoaches } from './coaches';
import { TEAMS } from '../data/teams';
import { TEAM_ROSTER_CSV } from '../data/rosters';
import { Rng } from './rng';
import { pickBestSchemes } from './schemes';
import { createPlayer, depthSlotOvr } from './playerGen';
import { computeOvr } from './ratings';
import { ROSTER_TEMPLATE, ROSTER_MINIMUMS, STARTERS } from './positions';
import { buildContract, defaultTerms, practiceSquad, practiceSquadContract, releasePlayer, teamPayroll, teamPlayers } from './contracts';
import { applyReserve, estimatedContract, parseRosterCsv, playerFromRow } from './rosterCsv';
import { buildDraftClass } from './draft';
import { ensurePicks } from './picks';
import { defaultScouting } from './scouting';
import { autoDepth } from './depth';
import { buildPreseason, buildSchedule } from './schedule';
import { POSITIONS, type League, type Player, type Pos, type Settings, type Team } from './types';

export const DEFAULT_SETTINGS: Settings = {
  injuries: true,
  injuryRate: 1,
  salaryCap: true,
  simRandomness: 1,
  progressionSpeed: 1,
  tradeDifficulty: 'Normal',
  tradeDeadline: true,
  draftClassStrength: 0,
  gmCanBeFired: true,
  holdouts: true,
  wearAndTear: true,
};

export function newPlayerId(league: League): number {
  return league.nextPlayerId++;
}

function addGenerated(league: League, rng: Rng, team: Team, pos: Pos, slot: number, teamShift = 0): Player {
  const ovr = depthSlotOvr(rng, slot, STARTERS[pos], teamShift);
  const age = Math.round(Math.max(21, Math.min(34, rng.normal(slot < STARTERS[pos] ? 27 : 25, 2.8))));
  const p = createPlayer(rng, newPlayerId(league), { pos, ovr, age });
  p.teamId = team.id;
  p.contract = estimatedContract(rng, p, league.season);
  league.players[p.id] = p;
  return p;
}

/** Generated practice squad player: young, a step below the 53. */
export function addPracticeSquadPlayer(league: League, rng: Rng, team: Team, pos?: Pos): Player {
  const position = pos ?? rng.weighted([...POSITIONS], POSITIONS.map((p) => (p === 'LS' || p === 'K' || p === 'P' || p === 'FB' ? 0.2 : ROSTER_TEMPLATE[p])));
  const ovr = Math.round(Math.max(45, Math.min(68, rng.normal(57, 4))));
  const age = rng.int(22, 25);
  const p = createPlayer(rng, newPlayerId(league), { pos: position, ovr, age, yearsPro: Math.min(age - 22, rng.int(0, 2)) });
  p.teamId = team.id;
  p.ps = true;
  p.contract = practiceSquadContract(league.season);
  league.players[p.id] = p;
  return p;
}

/**
 * Real teams carry cap space over from the year before. When a seeded roster's
 * payroll is over (or right at) the cap, the team gets the carryover it needs plus a
 * small cushion, as if it had been declared from 2025.
 */
export function fitCap(league: League, rng: Rng, team: Team) {
  const cap = capForSeason(league.season);
  const pay = teamPayroll(league, team.id, league.season);
  const cushion = rng.int(2, 9) * 1000;
  if (pay + cushion > cap) team.rollover[league.season] = Math.round(pay + cushion - cap);
}

export function fillPracticeSquad(league: League, rng: Rng, team: Team): void {
  // Real data can list a few extra (international exemptions): release the weakest down to the limit.
  const ps = practiceSquad(league, team.id).sort((a, b) => b.ovr - Math.max(0, b.age - 24) - (a.ovr - Math.max(0, a.age - 24)));
  for (const p of ps.slice(CONFIG.roster.practiceSquad)) releasePlayer(league, p);
  for (let n = practiceSquad(league, team.id).length; n < CONFIG.roster.practiceSquad; n++) addPracticeSquadPlayer(league, rng, team);
}

const SIDES: [Pos, Pos][] = [['LT', 'RT'], ['LG', 'RG'], ['LE', 'RE'], ['LOLB', 'ROLB'], ['FS', 'SS']];

/**
 * Roster data often lists a generic spot (DE, OLB, S) that lands every player on one side.
 * Moves players across a pair (LE/RE, LT/RT...) until both sides have their template count,
 * so the other side isn't filled with generated players. The best player stays put.
 */
function balanceSides(roster: Player[]) {
  // 3-4 teams list edge rushers as OLB: move the OLBs built most like ends to DE.
  const on = (...pos: Pos[]) => roster.filter((p) => pos.includes(p.pos));
  while (on('LE', 'RE').length < ROSTER_TEMPLATE.LE + ROSTER_TEMPLATE.RE && on('LOLB', 'ROLB').length > ROSTER_TEMPLATE.LOLB) {
    const p = on('LOLB', 'ROLB').sort((x, y) => computeOvr('LE', y.attrs) - y.ovr - (computeOvr('LE', x.attrs) - x.ovr))[0];
    p.pos = on('LE').length <= on('RE').length ? 'LE' : 'RE';
    p.ovr = computeOvr(p.pos, p.attrs);
  }
  for (const [a, b] of SIDES) {
    for (;;) {
      const on = (pos: Pos) => roster.filter((p) => p.pos === pos).sort((x, y) => y.ovr - x.ovr);
      const [as, bs] = [on(a), on(b)];
      const [short, long, to] = as.length < bs.length ? [as, bs, a] : [bs, as, b];
      if (short.length >= ROSTER_TEMPLATE[to] || long.length <= short.length + 1) break;
      const p = short.length === 0 ? long[1] : long[long.length - 1];
      p.pos = to;
      p.ovr = computeOvr(to, p.attrs);
    }
  }
}

export function fillRoster(league: League, rng: Rng, team: Team, teamShift = 0): void {
  const roster = teamPlayers(league, team.id);
  balanceSides(roster);
  const count = (pos: Pos) => roster.filter((p) => p.pos === pos).length;
  // Every position gets its minimum; the rest of the template only while the 53 has room
  // (a real roster that is already full keeps all its real players).
  for (const pos of POSITIONS) for (let slot = count(pos); slot < ROSTER_MINIMUMS[pos]; slot++) roster.push(addGenerated(league, rng, team, pos, slot, teamShift));
  for (const pos of POSITIONS) {
    for (let slot = count(pos); slot < ROSTER_TEMPLATE[pos] && roster.length < CONFIG.roster.maxActive; slot++) roster.push(addGenerated(league, rng, team, pos, slot, teamShift));
  }
  // Trim generated depth where seeds pushed the roster over 53.
  while (roster.length > CONFIG.roster.maxActive) {
    const counts: Record<string, number> = {};
    for (const p of roster) counts[p.pos] = (counts[p.pos] ?? 0) + 1;
    const cut = roster
      .filter((p) => !p.real && counts[p.pos] > ROSTER_MINIMUMS[p.pos])
      .sort((a, b) => a.ovr - b.ovr)[0];
    if (!cut) {
      // A full real roster that still needed a body (no punter in the data, say): the weakest
      // real player at the deepest position becomes a free agent, as a real team would cut him.
      const extra = roster
        .filter((p) => counts[p.pos] > ROSTER_TEMPLATE[p.pos])
        .sort((a, b) => counts[b.pos] - ROSTER_TEMPLATE[b.pos] - (counts[a.pos] - ROSTER_TEMPLATE[a.pos]) || a.ovr - b.ovr)[0];
      if (!extra) break;
      extra.teamId = null;
      extra.contract = null;
      roster.splice(roster.indexOf(extra), 1);
      continue;
    }
    delete league.players[cut.id];
    roster.splice(roster.indexOf(cut), 1);
  }
}

export function createLeague(seed: number, userTeamId: number, name = 'My Franchise', settings: Settings = DEFAULT_SETTINGS): League {
  const rng = Rng.fromSeed(seed);
  const season = CONFIG.startSeason;
  const league: League = {
    version: CONFIG.saveVersion,
    name,
    seed,
    rng: rng.state,
    season,
    phase: 'preseason',
    week: 1,
    userTeamId,
    teams: TEAMS.map((t, id) => ({
      id,
      abbr: t.abbr,
      city: t.city,
      name: t.name,
      conf: t.conf,
      div: t.div,
      colors: t.colors,
      depth: {},
      depthAuto: true,
      deadMoney: {},
      rollover: {},
    })),
    players: {},
    nextPlayerId: 1,
    nextGameId: 1,
    games: [],
    preGames: [],
    boxScores: {},
    playoffSeeds: null,
    history: [],
    news: [],
    settings: { ...settings },
    prevDivRank: {},
    draftClass: [],
    draftYear: season + 1,
    picks: [],
    nextPickId: 1,
    draftOrder: null,
    draft: null,
    fa: null,
    scouting: defaultScouting(season + 1),
    trades: [],
    offers: [],
    nextOfferId: 1,
    tradeBlock: [],
    training: 'Balanced',
    tagged: {},
    coaches: {},
    nextCoachId: 1,
    approval: CONFIG.coaches.approval.start,
    hiredSeason: season,
    fired: null,
    records: { single: {}, career: {}, team: {} },
    negotiations: {},
    fantasy: null,
  };

  for (const team of league.teams) {
    const { rows } = parseRosterCsv(TEAM_ROSTER_CSV[team.abbr] ?? '', team.abbr);
    for (const row of rows) {
      const p = playerFromRow(rng, newPlayerId(league), row, season);
      p.teamId = team.id;
      league.players[p.id] = p;
      // The reserve lists come from a December snapshot; by training camp most of those players
      // are healthy again. Suspensions carry over, and a share stay on IR/PUP for the long rehabs.
      if (row.reserve && (/^SUS$/i.test(row.reserve) || rng.chance(CONFIG.seed.openingReserveShare))) applyReserve(rng, p, row.reserve, season);
    }
  }
  // Positions the data files leave short are filled with generated players. Teams with a
  // stronger real core get better generated filler, and weaker ones worse.
  const cores = league.teams.map((t) => coreRating(league, t.id));
  const leagueCore = cores.reduce((a, b) => a + b, 0) / cores.length;
  for (const team of league.teams) {
    const c = CONFIG.seed;
    const shift = Math.max(-c.fillerMaxShift, Math.min(c.fillerMaxShift, (cores[team.id] - leagueCore) * c.fillerCoreFactor));
    fillRoster(league, rng, team, shift);
    fillPracticeSquad(league, rng, team);
    fitCap(league, rng, team);
    autoDepth(league, team);
  }
  seedCoaches(league, rng);
  for (const team of league.teams) pickBestSchemes(league, team);
  league.newsCount = league.news.length;
  league.inboxRead = league.news.length;
  seedRivalries(league);
  seedLeagueGems(league, rng);
  league.draftClass = buildDraftClass(league, rng, league.draftYear);
  ensurePicks(league);

  league.games = buildSchedule(season, {}, rng, league.nextGameId);
  league.nextGameId += league.games.length;
  league.preGames = buildPreseason(season, rng, league.nextGameId);
  league.nextGameId += league.preGames.length;
  league.rng = rng.state;
  league.news.push({ season, week: 0, text: `Welcome to the ${league.teams[userTeamId].city} ${league.teams[userTeamId].name}. Training camp is open.` });
  return league;
}

/** Average OVR of a team's best seeded players (its real core): top 15, missing slots count as 70. */
function coreRating(league: League, teamId: number): number {
  const ovrs = teamPlayers(league, teamId).map((p) => p.ovr).sort((a, b) => b - a).slice(0, 15);
  while (ovrs.length < 15) ovrs.push(70);
  return ovrs.reduce((a, b) => a + b, 0) / ovrs.length;
}

/** Fresh contract at market value, used when filling rosters. */
export function marketContract(p: Player, season: number, years?: number) {
  return buildContract(defaultTerms(p, season, years));
}

/** After a roster file replaces the bundled data at a new game: fill gaps, practice squad, cap carryover, depth chart. */
export function fillRosterAfterImport(league: League, rng: Rng, team: Team) {
  fillRoster(league, rng, team);
  fillPracticeSquad(league, rng, team);
  team.rollover = {};
  fitCap(league, rng, team);
  autoDepth(league, team);
}
