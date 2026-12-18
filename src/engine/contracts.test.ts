import { describe, expect, it } from 'vitest';
import { buildContract, capHit, capSavingsIfCut, deadMoneyIfCut, releasePlayer, teamCapSpace, teamCapUsed, teamCapLimit, marketApy, minSalary } from './contracts';
import { createLeague } from './league';
import { capForSeason } from '../config';
import type { Player } from './types';

describe('contract structure', () => {
  const c = buildContract({ startSeason: 2026, years: 4, apy: 20_000, bonusPct: 0.25, gtdYears: 2 });

  it('keeps total value equal to years x APY', () => {
    const total = c.years.reduce((s, y) => s + y.base + y.proration, 0);
    expect(total).toBe(80_000);
  });

  it('prorates the signing bonus evenly over the contract years', () => {
    expect(c.signingBonus).toBe(20_000);
    expect(c.years.map((y) => y.proration)).toEqual([5_000, 5_000, 5_000, 5_000]);
  });

  it('caps bonus proration at 5 years', () => {
    const long = buildContract({ startSeason: 2026, years: 7, apy: 10_000, bonusPct: 0.5, gtdYears: 0 });
    expect(long.signingBonus).toBe(35_000);
    expect(long.years.slice(0, 5).every((y) => y.proration === 7_000)).toBe(true);
    expect(long.years.slice(5).every((y) => y.proration === 0)).toBe(true);
  });

  it('guarantees base salary only for the guaranteed years', () => {
    expect(c.years[0].gtd).toBe(c.years[0].base);
    expect(c.years[1].gtd).toBe(c.years[1].base);
    expect(c.years[2].gtd).toBe(0);
  });

  it('pays rising base salaries', () => {
    for (let i = 1; i < c.years.length; i++) expect(c.years[i].base).toBeGreaterThan(c.years[i - 1].base);
  });
});

describe('cap hits and cuts', () => {
  const p = { contract: buildContract({ startSeason: 2026, years: 4, apy: 20_000, bonusPct: 0.25, gtdYears: 1 }) } as Player;

  it('cap hit = base + proration', () => {
    const y = p.contract!.years[1];
    expect(capHit(p, 2027)).toBe(y.base + y.proration);
    expect(capHit(p, 2031)).toBe(0);
  });

  it('cutting accelerates all remaining proration into dead money', () => {
    // In 2027 (year 2), remaining proration = 3 x 5,000; no guaranteed base left.
    expect(deadMoneyIfCut(p, 2027)).toBe(15_000);
  });

  it('dead money includes remaining guaranteed base', () => {
    expect(deadMoneyIfCut(p, 2026)).toBe(20_000 + p.contract!.years[0].base);
  });

  it('cap savings = cap hit minus dead money', () => {
    expect(capSavingsIfCut(p, 2027)).toBe(capHit(p, 2027) - 15_000);
  });
});

describe('team cap accounting', () => {
  it('starts every team under the cap', () => {
    const league = createLeague(1, 0);
    for (const t of league.teams) {
      expect(teamCapSpace(league, t)).toBeGreaterThan(0);
      expect(teamCapUsed(league, t, 2026)).toBeLessThanOrEqual(teamCapLimit(league, t, 2026));
    }
  });

  it('releasing a player moves his remaining bonus to dead money and frees the rest', () => {
    const league = createLeague(1, 0);
    const team = league.teams[0];
    const p = Object.values(league.players)
      .filter((x) => x.teamId === 0 && x.contract && x.contract.signingBonus > 0)
      .sort((a, b) => capHit(b, 2026) - capHit(a, 2026))[0];
    const before = teamCapSpace(league, team);
    const hit = capHit(p, 2026);
    const dead = deadMoneyIfCut(p, 2026);
    expect(releasePlayer(league, p)).toBe(dead);
    expect(team.deadMoney[2026]).toBe(dead);
    expect(teamCapSpace(league, team)).toBe(before + hit - dead);
    expect(p.teamId).toBeNull();
    expect(Object.values(team.depth).some((ids) => ids!.includes(p.id))).toBe(false);
  });
});

describe('cap and salary scales', () => {
  it('2026 cap is $301.2M and grows 6% a year', () => {
    expect(capForSeason(2026)).toBe(301_200);
    expect(capForSeason(2027)).toBe(319_300);
  });

  it('market value rises with overall and respects the minimum', () => {
    expect(marketApy('QB', 95, 28, 6)).toBeGreaterThan(marketApy('QB', 85, 28, 6));
    expect(marketApy('QB', 85, 28, 6)).toBeGreaterThan(marketApy('HB', 85, 28, 6));
    expect(marketApy('WR', 50, 24, 1)).toBe(minSalary(1));
  });
});
