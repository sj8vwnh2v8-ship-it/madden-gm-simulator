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

export function teamPlayers(league: League, teamId: number): Player[] {
  const out: Player[] = [];
  for (const id in league.players) {
    const p = league.players[id];
    if (p.teamId === teamId && !p.retired) out.push(p);
  }
  return out;
}

export function teamCapLimit(_league: League, team: Team, season: number): number {
  return capForSeason(season) + (team.rollover[season] ?? 0);
}

export function teamPayroll(league: League, teamId: number, season: number): number {
  return teamPlayers(league, teamId).reduce((s, p) => s + capHit(p, season), 0);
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
