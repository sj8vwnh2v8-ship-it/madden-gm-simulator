import { CONFIG, capForSeason } from '../config';
import type { Contract, ContractYear, League, Player, Pos, Team } from './types';

export function minSalary(yearsPro: number): number {
  const t = CONFIG.cap.minSalaryByYears;
  const idx = yearsPro >= 7 ? 5 : yearsPro >= 4 ? 4 : Math.min(yearsPro, 3);
  return t[idx];
}

/** Fair average salary per year ($K) for a player of this quality. */
export function marketApy(pos: Pos, ovr: number, age: number, yearsPro: number): number {
  const c = CONFIG.contracts;
  const floor = minSalary(yearsPro);
  const f = Math.max(0, Math.min(1, (ovr - c.valueFloorOvr) / (99 - c.valueFloorOvr)));
  let apy = floor + (c.topApy[pos] - floor) * Math.pow(f, c.valueCurvePower);
  if (age > c.ageDiscountStart) apy *= Math.max(0.4, 1 - (age - c.ageDiscountStart) * c.ageDiscountPerYear);
  return Math.max(floor, Math.round(apy / 5) * 5);
}

export interface ContractTerms {
  startSeason: number;
  years: number;
  apy: number;
  bonusPct: number; // share of total value paid as signing bonus
  gtdYears: number; // seasons of base salary fully guaranteed
}

/**
 * Builds a contract. Signing bonus is prorated evenly over min(years, 5).
 * Base salaries rise 5% a year so later years cost more, like real deals.
 */
export function buildContract(t: ContractTerms): Contract {
  const total = t.apy * t.years;
  const bonus = Math.round(total * t.bonusPct);
  const prorateYears = Math.min(t.years, CONFIG.cap.maxBonusProrationYears);
  const proration = Math.floor(bonus / prorateYears);
  const remainder = bonus - proration * prorateYears;
  const baseTotal = total - bonus;
  let weightSum = 0;
  for (let i = 0; i < t.years; i++) weightSum += Math.pow(1.05, i);
  const years: ContractYear[] = [];
  for (let i = 0; i < t.years; i++) {
    const base = Math.round((baseTotal * Math.pow(1.05, i)) / weightSum);
    years.push({
      season: t.startSeason + i,
      base,
      proration: i < prorateYears ? proration + (i === 0 ? remainder : 0) : 0,
      gtd: i < t.gtdYears ? base : 0,
    });
  }
  // Rounding leftovers go on the final year so the total is exact.
  const drift = baseTotal - years.reduce((s, y) => s + y.base, 0);
  const last = years[years.length - 1];
  last.base += drift;
  if (last.gtd) last.gtd = last.base;
  return { signedSeason: t.startSeason, years, signingBonus: bonus };
}

export function contractYear(c: Contract | null, season: number): ContractYear | undefined {
  return c?.years.find((y) => y.season === season);
}

export function capHit(p: Player, season: number): number {
  const y = contractYear(p.contract, season);
  return y ? y.base + y.proration : 0;
}

export function contractEndSeason(c: Contract): number {
  return c.years[c.years.length - 1].season;
}

export function yearsLeft(c: Contract, season: number): number {
  return c.years.filter((y) => y.season >= season).length;
}

/** Dead money created by cutting the player now: every remaining proration plus remaining guaranteed base. */
export function deadMoneyIfCut(p: Player, season: number): number {
  if (!p.contract) return 0;
  return p.contract.years.filter((y) => y.season >= season).reduce((s, y) => s + y.proration + y.gtd, 0);
}

/** Cap savings this season from cutting: the cap hit goes away, the dead money arrives. */
export function capSavingsIfCut(p: Player, season: number): number {
  return capHit(p, season) - deadMoneyIfCut(p, season);
}

/**
 * Restructure: converts this season's base salary above the minimum into signing bonus,
 * prorated over the remaining years (at most 5). Returns this season's cap savings.
 */
export function restructureContract(p: Player, season: number): number {
  const c = p.contract;
  if (!c) return 0;
  const rest = c.years.filter((y) => y.season >= season);
  const now = rest[0];
  if (!now || now.season !== season || rest.length < 2) return 0;
  const convert = Math.max(0, now.base - minSalary(p.yearsPro));
  if (convert < 1000) return 0;
  const spread = rest.slice(0, Math.min(rest.length, CONFIG.cap.maxBonusProrationYears));
  const per = Math.floor(convert / spread.length);
  now.base -= convert;
  now.gtd = Math.min(now.gtd, now.base);
  spread.forEach((y, i) => (y.proration += per + (i === 0 ? convert - per * spread.length : 0)));
  c.signingBonus += convert;
  c.restructured = season;
  return convert - (per + convert - per * spread.length);
}

/** The 53-man (active) roster. Practice squad players are not included. */
export function teamPlayers(league: League, teamId: number): Player[] {
  const out: Player[] = [];
  for (const id in league.players) {
    const p = league.players[id];
    if (p.teamId === teamId && !p.retired && !p.ps) out.push(p);
  }
  return out;
}

export function practiceSquad(league: League, teamId: number): Player[] {
  const out: Player[] = [];
  for (const id in league.players) {
    const p = league.players[id];
    if (p.teamId === teamId && !p.retired && p.ps) out.push(p);
  }
  return out;
}

/** Everyone under contract with the team: active roster plus practice squad. */
export function allTeamPlayers(league: League, teamId: number): Player[] {
  const out: Player[] = [];
  for (const id in league.players) {
    const p = league.players[id];
    if (p.teamId === teamId && !p.retired) out.push(p);
  }
  return out;
}

/** Rookie-scale APY ($K) for an overall draft pick. */
export function rookieScaleApy(pick: number): number {
  const r = CONFIG.rookieScale;
  if (pick <= 32) {
    const k = Math.log(r.firstPickApy / r.pick32Apy) / 31;
    return Math.round((r.firstPickApy * Math.exp(-k * (pick - 1))) / 5) * 5;
  }
  return Math.max(minSalary(0), Math.round((r.pick33Apy * Math.exp(-r.laterDecay * (pick - 33))) / 5) * 5);
}

/** A 4-year rookie deal signed in the draft year for the given overall pick. */
export function rookieContract(draftYear: number, pick: number): Contract {
  const r = CONFIG.rookieScale;
  return buildContract({
    startSeason: draftYear,
    years: r.years,
    apy: rookieScaleApy(pick),
    bonusPct: pick <= 32 ? r.firstRoundBonusPct : r.laterBonusPct,
    gtdYears: pick <= 32 ? r.years : pick <= 64 ? 1 : 0,
  });
}

/** One-season practice squad deal. */
export function practiceSquadContract(season: number): Contract {
  return buildContract({ startSeason: season, years: 1, apy: CONFIG.roster.psSalary, bonusPct: 0, gtdYears: 0 });
}

export function teamCapLimit(_league: League, team: Team, season: number): number {
  return capForSeason(season) + (team.rollover[season] ?? 0);
}

export function teamPayroll(league: League, teamId: number, season: number): number {
  return allTeamPlayers(league, teamId).reduce((s, p) => s + capHit(p, season), 0);
}

export function teamCapUsed(league: League, team: Team, season: number): number {
  return teamPayroll(league, team.id, season) + (team.deadMoney[season] ?? 0);
}

export function teamCapSpace(league: League, team: Team, season = league.season): number {
  return teamCapLimit(league, team, season) - teamCapUsed(league, team, season);
}

/** Releases a player: removes him from the roster and charges dead money to the current season. */
export function releasePlayer(league: League, p: Player): number {
  if (p.teamId === null) return 0;
  const team = league.teams[p.teamId];
  const dead = deadMoneyIfCut(p, league.season);
  if (dead > 0) team.deadMoney[league.season] = (team.deadMoney[league.season] ?? 0) + dead;
  for (const pos of Object.keys(team.depth) as Pos[]) {
    team.depth[pos] = team.depth[pos]!.filter((id) => id !== p.id);
  }
  p.teamId = null;
  p.contract = null;
  p.ps = false;
  return dead;
}

/** Signing is blocked when the cap is on and the first-year hit does not fit. */
export function canAfford(league: League, team: Team, contract: Contract): boolean {
  if (!league.settings.salaryCap) return true;
  const y = contract.years.find((y) => y.season === league.season) ?? contract.years[0];
  return teamCapSpace(league, team, y.season) >= y.base + y.proration;
}

/** Typical terms for a player of this age and quality. */
export function defaultTerms(p: Player, startSeason: number, years?: number): ContractTerms {
  const apy = marketApy(p.pos, p.ovr, p.age, p.yearsPro);
  const len = years ?? (p.age >= 32 ? 1 : p.age >= 30 ? 2 : p.ovr >= 80 ? 4 : p.ovr >= 70 ? 3 : 2);
  const star = apy > 10_000;
  return {
    startSeason,
    years: len,
    apy,
    bonusPct: star ? 0.3 : apy > 3_000 ? 0.15 : 0,
    gtdYears: star ? Math.min(2, len) : apy > 3_000 ? 1 : 0,
  };
}
