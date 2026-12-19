import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { cutToMax, simToEndOfRegularSeason } from './season';
import { teamRating } from './teamRating';
import { computeRecords } from './standings';
import { Rng } from './rng';
import type { League } from './types';

/**
 * Team strength drives results. The opening league is simulated for 50 independent
 * regular seasons (same rosters, different random streams).
 */
describe('team strength calibration (50 simulated seasons)', () => {
  const SEASONS = 50;
  const base = createLeague(7, 0);
  cutToMax(base, base.teams[0]);
  const rating = base.teams.map((t) => teamRating(base, t));
  const json = JSON.stringify(base);
  const wins = new Array(32).fill(0);
  let favWins = 0;
  let favGames = 0;
  for (let s = 0; s < SEASONS; s++) {
    const l: League = JSON.parse(json);
    l.rng = Rng.fromSeed(1000 + s).state;
    simToEndOfRegularSeason(l);
    const recs = computeRecords(l);
    for (const t of l.teams) wins[t.id] += (recs.get(t.id)!.w + recs.get(t.id)!.t / 2) / SEASONS;
    for (const g of l.games) {
      if (g.round || g.hs === undefined || g.as === undefined) continue;
      const gap = rating[g.home] - rating[g.away];
      // "Clearly better": a team rating edge of 4-8 points (about one tier of roster quality).
      if (Math.abs(gap) < 4 || Math.abs(gap) > 8) continue;
      const margin = gap > 0 ? g.hs - g.as : g.as - g.hs;
      favWins += margin > 0 ? 1 : margin === 0 ? 0.5 : 0;
      favGames++;
    }
  }
  const order = [...rating.keys()].sort((a, b) => rating[b] - rating[a]);
  const avg = (ids: number[]) => ids.reduce((s, i) => s + wins[i], 0) / ids.length;
  const top = avg(order.slice(0, 4));
  const bottom = avg(order.slice(-4));
  if (process.env.DBG) console.log(order.map((i) => `${base.teams[i].abbr} ${rating[i].toFixed(1)} ${wins[i].toFixed(1)}`).join("\n"));
  console.log(`top-4 rated teams ${top.toFixed(2)} wins, bottom-4 ${bottom.toFixed(2)}, clearly better wins ${((favWins / favGames) * 100).toFixed(1)}% of ${favGames}`);

  it('the best-rated teams average 11-13 wins', () => {
    expect(top).toBeGreaterThanOrEqual(11);
    expect(top).toBeLessThanOrEqual(13);
  });

  it('the worst-rated teams average 4-6 wins', () => {
    expect(bottom).toBeGreaterThanOrEqual(4);
    expect(bottom).toBeLessThanOrEqual(6);
  });

  it('a clearly better roster wins about 65-75% of games', () => {
    expect(favGames).toBeGreaterThan(500);
    expect(favWins / favGames).toBeGreaterThanOrEqual(0.65);
    expect(favWins / favGames).toBeLessThanOrEqual(0.75);
  });

  it('upsets still happen: no team wins every season and the worst still win some', () => {
    expect(Math.max(...wins)).toBeLessThan(15);
    expect(Math.min(...wins)).toBeGreaterThan(2.5);
  });

  it('team ratings have a realistic spread', () => {
    const mean = rating.reduce((a, b) => a + b) / 32;
    const sd = Math.sqrt(rating.reduce((a, b) => a + (b - mean) ** 2, 0) / 32);
    expect(sd).toBeGreaterThan(2.1); // Madden 27 Week 1 rosters give about 2.2
    expect(Math.max(...rating) - Math.min(...rating)).toBeGreaterThan(9);
  });
});
