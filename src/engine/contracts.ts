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

/** Last real (non-void) season of the deal. */
export function contractEndSeason(c: Contract): number {
  for (let i = c.years.length - 1; i >= 0; i--) if (!c.years[i].void) return c.years[i].season;
  return c.years[0].season;
}

export function yearsLeft(c: Contract, season: number): number {
  return c.years.filter((y) => y.season >= season && !y.void).length;
}

/** Average yearly cost of the deal's real seasons ($K). */
export function contractApy(c: Contract): number {
  const real = c.years.filter((y) => !y.void);
  return real.length ? Math.round(real.reduce((s, y) => s + y.base + y.proration, 0) / real.length) : 0;
}

/** Total value of the real seasons ($K). */
export function contractTotal(c: Contract): number {
  return c.years.filter((y) => !y.void).reduce((s, y) => s + y.base + y.proration, 0);
}

export function contractGuaranteed(c: Contract): number {
  return c.signingBonus + c.years.reduce((s, y) => s + y.gtd, 0);
}

/** Proration still to be charged in seasons at or after `season` (what a cut or trade accelerates). */
export function remainingProration(c: Contract, season: number): number {
  return c.years.filter((y) => y.season >= season).reduce((s, y) => s + y.proration, 0);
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
export function restructureContract(p: Player, season: number, voidYears = 0): number {
  const c = p.contract;
  if (!c) return 0;
  const now = c.years.find((y) => y.season === season);
  if (!now || now.void) return 0;
  const convert = Math.max(0, now.base - minSalary(p.yearsPro));
  if (convert < 1000) return 0;
  // Void years extend the proration window past the real end of the deal.
  for (let i = 0; i < voidYears; i++) {
    const last = c.years[c.years.length - 1];
    c.years.push({ season: last.season + 1, base: 0, proration: 0, gtd: 0, void: true });
  }
  const rest = c.years.filter((y) => y.season >= season);
  if (rest.length < 2) return 0;
  const spread = rest.slice(0, Math.min(rest.length, CONFIG.cap.maxBonusProrationYears));
  const per = Math.floor(convert / spread.length);
  const first = per + (convert - per * spread.length);
  now.base -= convert;
  now.gtd = Math.min(now.gtd, now.base);
  spread.forEach((y, i) => (y.proration += i === 0 ? first : per));
  c.signingBonus += convert;
  c.restructured = season;
  return convert - first;
}

/** The 53-man (active) roster. Practice squad and injured reserve players are not included. */
export function teamPlayers(league: League, teamId: number): Player[] {
  const out: Player[] = [];
  for (const id in league.players) {
    const p = league.players[id];
    if (p.teamId === teamId && !p.retired && !p.ps && !p.ir) out.push(p);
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
  p.ir = null;
  p.holdout = undefined;
  p.demand = undefined;
  return dead;
}

/** Restructure preview: this season's savings, without changing the deal. */
export function restructureSavings(p: Player, season: number, voidYears = 0): number {
  if (!p.contract) return 0;
  const copy: Player = { ...p, contract: structuredClone(p.contract) };
  return restructureContract(copy, season, voidYears);
}

export function canRestructure(p: Player, season: number): boolean {
  const c = p.contract;
  if (!c || c.tag || c.tender || p.ps) return false;
  const now = contractYear(c, season);
  return !!now && !now.void && now.base - minSalary(p.yearsPro) >= 1000 && c.years.some((y) => y.season > season);
}

/**
 * Trade accounting: the old team keeps every remaining bonus proration as dead money now;
 * the new team takes the remaining base salaries (and their guarantees).
 */
export function transferContract(league: League, p: Player, toTeam: number) {
  if (p.teamId === null) return;
  const from = league.teams[p.teamId];
  if (p.contract) {
    const dead = remainingProration(p.contract, league.season);
    if (dead > 0) from.deadMoney[league.season] = (from.deadMoney[league.season] ?? 0) + dead;
    p.contract.years = p.contract.years.filter((y) => !y.void || y.season < league.season);
    for (const y of p.contract.years) if (y.season >= league.season) y.proration = 0;
    p.contract.signingBonus = 0;
  }
  for (const pos of Object.keys(from.depth) as Pos[]) from.depth[pos] = from.depth[pos]!.filter((id) => id !== p.id);
  p.teamId = toTeam;
  p.ps = false;
  // A fresh start: a trade ends a holdout or trade demand.
  if (p.demand || p.holdout) p.morale = Math.max(p.morale, 60);
  p.demand = undefined;
  p.holdout = undefined;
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
