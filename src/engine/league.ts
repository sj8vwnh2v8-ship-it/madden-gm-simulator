import { CONFIG, capForSeason } from '../config';
import { TEAMS } from '../data/teams';
import { TEAM_ROSTER_CSV } from '../data/rosters';
import { Rng } from './rng';
import { createPlayer, depthSlotOvr } from './playerGen';
import { ROSTER_TEMPLATE, ROSTER_MINIMUMS, STARTERS } from './positions';
import { buildContract, defaultTerms, practiceSquad, practiceSquadContract, teamPayroll, teamPlayers } from './contracts';
import { estimatedContract, parseRosterCsv, playerFromRow } from './rosterCsv';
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
function fitCap(league: League, rng: Rng, team: Team) {
  const cap = capForSeason(league.season);
  const pay = teamPayroll(league, team.id, league.season);
  const cushion = rng.int(2, 9) * 1000;
  if (pay + cushion > cap) team.rollover[league.season] = Math.round(pay + cushion - cap);
}

export function fillPracticeSquad(league: League, rng: Rng, team: Team): void {
  for (let n = practiceSquad(league, team.id).length; n < CONFIG.roster.practiceSquad; n++) addPracticeSquadPlayer(league, rng, team);
}

export function fillRoster(league: League, rng: Rng, team: Team, teamShift = 0): void {
  const roster = teamPlayers(league, team.id);
  for (const pos of POSITIONS) {
    const have = roster.filter((p) => p.pos === pos).length;
    for (let slot = have; slot < ROSTER_TEMPLATE[pos]; slot++) roster.push(addGenerated(league, rng, team, pos, slot, teamShift));
  }
  // Trim generated depth where seeds pushed a position over its template.
  while (roster.length > CONFIG.roster.maxActive) {
    const counts: Record<string, number> = {};
    for (const p of roster) counts[p.pos] = (counts[p.pos] ?? 0) + 1;
    const cut = roster
      .filter((p) => !p.real && counts[p.pos] > ROSTER_MINIMUMS[p.pos] && counts[p.pos] > ROSTER_TEMPLATE[p.pos] - 1)
      .sort((a, b) => a.ovr - b.ovr)[0];
    if (!cut) break;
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
  };

  for (const team of league.teams) {
    const { rows } = parseRosterCsv(TEAM_ROSTER_CSV[team.abbr] ?? '', team.abbr);
    for (const row of rows) {
      const p = playerFromRow(rng, newPlayerId(league), row, season);
      p.teamId = team.id;
      league.players[p.id] = p;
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
