import { CONFIG, capForSeason } from '../config';
import { TEAMS } from '../data/teams';
import { QB_PROFILES, SEED_ROSTERS } from '../data/seedRosters';
import { Rng } from './rng';
import { createPlayer, depthSlotOvr } from './playerGen';
import { ROSTER_TEMPLATE, ROSTER_MINIMUMS, STARTERS } from './positions';
import { buildContract, defaultTerms, minSalary, teamPayroll } from './contracts';
import { autoDepth } from './depth';
import { buildPreseason, buildSchedule } from './schedule';
import { POSITIONS, type Attr, type DevTrait, type League, type Player, type Pos, type Settings, type Team } from './types';

export const DEFAULT_SETTINGS: Settings = {
  injuries: true,
  injuryRate: 1,
  salaryCap: true,
  simRandomness: 1,
  progressionSpeed: 1,
  tradeDifficulty: 'Normal',
};

const DEV_CODES: Record<string, DevTrait> = { S: 'Star', SS: 'Superstar', X: 'X-Factor' };

export interface SeedPlayer {
  pos: Pos;
  first: string;
  last: string;
  age: number;
  ovr: number;
  dev?: DevTrait;
  archetype?: string;
  physical?: Partial<Record<Attr, number>>;
}

export function parseSeedLine(line: string): SeedPlayer | null {
  const parts = line.split(',').map((s) => s.trim());
  if (parts.length < 4) return null;
  const [pos, full, age, ovr, dev] = parts;
  if (!(POSITIONS as readonly string[]).includes(pos)) return null;
  const sp = full.indexOf(' ');
  const prof = pos === 'QB' ? QB_PROFILES[full] : undefined;
  let physical: Partial<Record<Attr, number>> | undefined;
  if (prof) {
    const { archetype: _a, ...rest } = prof;
    void _a;
    physical = rest;
  }
  return {
    archetype: prof?.archetype,
    physical,
    pos: pos as Pos,
    first: sp > 0 ? full.slice(0, sp) : full,
    last: sp > 0 ? full.slice(sp + 1) : '',
    age: Number(age),
    ovr: Math.max(40, Math.min(99, Number(ovr))),
    dev: dev ? DEV_CODES[dev] : undefined,
  };
}

/** A contract already some way through its term, used for seeded and generated veterans. */
export function veteranContract(rng: Rng, p: Player, season: number) {
  const terms = defaultTerms(p, season);
  const total = p.yearsPro <= 3 ? 4 : Math.max(terms.years, rng.int(1, p.age <= 29 ? 5 : 2));
  const elapsed = rng.int(0, Math.min(total - 1, p.yearsPro));
  // Rookie-deal players are paid on the rookie scale, not market value.
  const apy = p.yearsPro <= 3 ? Math.min(terms.apy, p.ovr >= 80 ? 6_000 : 2_500) : terms.apy;
  return buildContract({ ...terms, apy: Math.max(apy, minSalary(p.yearsPro)), years: total, startSeason: season - elapsed });
}

export function newPlayerId(league: League): number {
  return league.nextPlayerId++;
}

function addGenerated(league: League, rng: Rng, team: Team, pos: Pos, slot: number, teamShift = 0): Player {
  const ovr = depthSlotOvr(rng, slot, STARTERS[pos], teamShift);
  const age = Math.round(Math.max(21, Math.min(34, rng.normal(slot < STARTERS[pos] ? 27 : 25, 2.8))));
  const p = createPlayer(rng, newPlayerId(league), { pos, ovr, age });
  p.teamId = team.id;
  p.contract = veteranContract(rng, p, league.season);
  league.players[p.id] = p;
  return p;
}

/**
 * Scales veteran contracts so each team starts near a realistic payroll:
 * between seedPayrollFloor and seedPayrollTarget of the cap.
 */
function fitPayroll(league: League, team: Team) {
  const cap = capForSeason(league.season);
  const limit = cap * CONFIG.cap.seedPayrollTarget;
  const floor = cap * CONFIG.cap.seedPayrollFloor;
  for (let i = 0; i < 10; i++) {
    const pay = teamPayroll(league, team.id, league.season);
    if (pay <= limit && pay >= floor) return;
    const factor = pay > limit ? Math.max(0.6, limit / pay - 0.01) : Math.min(1.6, ((floor + limit) / 2 / pay) * 1.04);
    for (const p of Object.values(league.players)) {
      if (p.teamId !== team.id || !p.contract) continue;
      const minSal = minSalary(p.yearsPro);
      for (const y of p.contract.years) {
        if (y.base > minSal * 1.5) y.base = Math.max(minSal, Math.round(y.base * factor));
        y.proration = Math.round(y.proration * factor);
        y.gtd = Math.min(y.gtd, y.base);
      }
      p.contract.signingBonus = Math.round(p.contract.signingBonus * factor);
    }
  }
}

export function fillRoster(league: League, rng: Rng, team: Team, teamShift = 0): void {
  const roster = Object.values(league.players).filter((p) => p.teamId === team.id);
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
  };

  for (const team of league.teams) {
    const lines = (SEED_ROSTERS[team.abbr] ?? '').split('\n');
    for (const line of lines) {
      const s = parseSeedLine(line);
      if (!s) continue;
      const p = createPlayer(rng, newPlayerId(league), { pos: s.pos, ovr: s.ovr, age: s.age, dev: s.dev, first: s.first, last: s.last, yearsPro: Math.max(0, s.age - 22), archetype: s.archetype, physical: s.physical });
      if (!s.dev) p.dev = p.ovr >= 90 ? 'Star' : p.dev === 'X-Factor' || p.dev === 'Superstar' ? 'Star' : p.dev;
      p.real = true;
      p.teamId = team.id;
      p.contract = veteranContract(rng, p, season);
      league.players[p.id] = p;
    }
  }
  // Teams with a stronger real core get better generated filler, and weaker ones worse.
  const cores = league.teams.map((t) => coreRating(league, t.id));
  const leagueCore = cores.reduce((a, b) => a + b, 0) / cores.length;
  for (const team of league.teams) {
    const c = CONFIG.seed;
    const shift = Math.max(-c.fillerMaxShift, Math.min(c.fillerMaxShift, (cores[team.id] - leagueCore) * c.fillerCoreFactor));
    fillRoster(league, rng, team, shift);
    fitPayroll(league, team);
    autoDepth(league, team);
  }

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
  const ovrs = Object.values(league.players).filter((p) => p.teamId === teamId).map((p) => p.ovr).sort((a, b) => b - a).slice(0, 15);
  while (ovrs.length < 15) ovrs.push(70);
  return ovrs.reduce((a, b) => a + b, 0) / ovrs.length;
}

/** Fresh contract at market value, used when filling rosters. */
export function marketContract(p: Player, season: number, years?: number) {
  return buildContract(defaultTerms(p, season, years));
}
