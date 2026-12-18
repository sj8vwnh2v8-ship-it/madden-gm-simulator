import { describe, expect, it } from 'vitest';
import { buildMatchups, buildSchedule } from './schedule';
import { Rng } from './rng';
import { TEAMS } from '../data/teams';

describe('schedule', () => {
  for (const season of [2026, 2027, 2028, 2029]) {
    it(`builds a valid 17-game, 18-week schedule for ${season}`, () => {
      const games = buildSchedule(season, {}, Rng.fromSeed(season), 1);
      expect(games.length).toBe(272);
      for (let t = 0; t < 32; t++) {
        const mine = games.filter((g) => g.home === t || g.away === t);
        expect(mine.length).toBe(17);
        const homes = mine.filter((g) => g.home === t).length;
        expect(homes === 8 || homes === 9).toBe(true);
        const weeks = new Set(mine.map((g) => g.week));
        expect(weeks.size).toBe(17); // never twice in a week
        const bye = [...Array(18).keys()].map((i) => i + 1).filter((w) => !weeks.has(w));
        expect(bye.length).toBe(1);
        expect(bye[0]).toBeGreaterThanOrEqual(5);
        expect(bye[0]).toBeLessThanOrEqual(14);
        // division rivals twice, once at each venue
        const rivals = TEAMS.map((x, i) => ({ x, i })).filter(({ x, i }) => i !== t && x.conf === TEAMS[t].conf && x.div === TEAMS[t].div);
        for (const { i } of rivals) {
          const vs = mine.filter((g) => g.home === i || g.away === i);
          expect(vs.length).toBe(2);
          expect(vs.filter((g) => g.home === t).length).toBe(1);
        }
      }
      // nobody is on bye in week 18, and no week has more than 6 teams on bye
      expect(games.filter((g) => g.week === 18).length).toBe(16);
      for (let w = 1; w <= 18; w++) expect(games.filter((g) => g.week === w).length).toBeGreaterThanOrEqual(13);
    });
  }

  it('pairs division rivals twice and everyone else at most once', () => {
    const m = buildMatchups(2026, {});
    const count = new Map<string, number>();
    for (const g of m) {
      const k = [g.home, g.away].sort((a, b) => a - b).join('-');
      count.set(k, (count.get(k) ?? 0) + 1);
    }
    for (const [k, c] of count) {
      const [a, b] = k.split('-').map(Number);
      const sameDiv = TEAMS[a].conf === TEAMS[b].conf && TEAMS[a].div === TEAMS[b].div;
      expect(c).toBe(sameDiv ? 2 : 1);
    }
  });

  it('is deterministic for a seed', () => {
    const a = buildSchedule(2026, {}, Rng.fromSeed(7), 1);
    const b = buildSchedule(2026, {}, Rng.fromSeed(7), 1);
    expect(a).toEqual(b);
  });
});
