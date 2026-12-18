import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { computeRecords, conferenceSeeds, divisionStandings, breakTie } from './standings';
import type { Game, League } from './types';

/** Replace the schedule with hand-written results. */
function withResults(league: League, results: [number, number, number, number][]): League {
  league.games = results.map(([home, away, hs, as], i) => ({ id: i + 1, season: 2026, week: 1 + (i % 18), home, away, hs, as, played: true }) as Game);
  return league;
}

describe('standings', () => {
  it('counts wins, losses, ties, division and conference records', () => {
    const league = withResults(createLeague(1, 0), [
      [0, 1, 20, 10], // BUF beats MIA (division)
      [0, 4, 7, 7], // BUF ties BAL (conference)
      [16, 0, 30, 3], // DAL beats BUF (non-conference)
    ]);
    const r = computeRecords(league).get(0)!;
    expect([r.w, r.l, r.t]).toEqual([1, 1, 1]);
    expect([r.divW, r.divL, r.divT]).toEqual([1, 0, 0]);
    expect([r.confW, r.confL, r.confT]).toEqual([1, 0, 1]);
    expect(r.pf).toBe(30);
    expect(r.pa).toBe(47);
    expect(r.streak).toBe('L1');
  });

  it('breaks a two-team division tie by head-to-head', () => {
    // BUF and MIA both 1-1; MIA won the head-to-head.
    const league = withResults(createLeague(1, 0), [
      [1, 0, 21, 14],
      [0, 2, 21, 14],
      [1, 3, 10, 13],
    ]);
    const east = divisionStandings(league)['AFC East'];
    expect(east.indexOf(1)).toBeLessThan(east.indexOf(0));
  });

  it('falls back to division record when head-to-head is split', () => {
    // BUF and MIA split; BUF 2-1 in division, MIA 1-2 in division, both 2-2 overall.
    const league = withResults(createLeague(1, 0), [
      [0, 1, 20, 10],
      [1, 0, 20, 10],
      [0, 2, 20, 10],
      [1, 3, 20, 10],
      [3, 1, 20, 10],
      [0, 16, 10, 20],
      [1, 16, 10, 20],
    ]);
    const recs = computeRecords(league);
    expect(recs.get(0)!.w).toBe(recs.get(1)!.w);
    const east = divisionStandings(league)['AFC East'];
    expect(east.indexOf(0)).toBeLessThan(east.indexOf(1));
  });

  it('restarts the tiebreak after the first team is separated', () => {
    const steps = [(id: number) => (id === 3 ? 1 : 0), (id: number, g: number[]) => (g.length === 2 ? (id === 2 ? 1 : 0) : 0)];
    expect(breakTie([1, 2, 3], steps, (id) => id)).toEqual([3, 2, 1]);
  });

  it('seeds four division winners first, then three wild cards', () => {
    const league = createLeague(3, 0);
    // Give every AFC team a record equal to its id order so seeding is predictable.
    const games: Game[] = [];
    let id = 1;
    for (let a = 0; a < 16; a++)
      for (let b = a + 1; b < 16; b++) games.push({ id: id++, season: 2026, week: 1, home: a, away: b, hs: 10, as: 20, played: true });
    league.games = games; // higher id beats lower id
    const seeds = conferenceSeeds(league, 'AFC');
    expect(seeds.length).toBe(16);
    const winners = seeds.slice(0, 4);
    // Division winners are the last team in each division (ids 3, 7, 11, 15).
    expect(new Set(winners)).toEqual(new Set([3, 7, 11, 15]));
    expect(seeds[0]).toBe(15);
    expect(seeds.slice(4, 7)).toEqual([14, 13, 12]);
  });
});
