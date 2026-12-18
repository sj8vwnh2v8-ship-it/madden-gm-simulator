import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { simToEndOfRegularSeason } from './season';
import type { Player, StatKey } from './types';

/**
 * League-wide season averages and stat leaders against NFL norms (2015-2025 ranges),
 * averaged over three simulated seasons from fresh leagues.
 */
const SEASONS = 3;
const KEYS: StatKey[] = ['py', 'ptd', 'pint', 'ry', 'rtd', 'rec', 'recy', 'rectd', 'sacks', 'dint', 'tk', 'fgm', 'fga', 'pa', 'pc', 'ra', 'sk'];

const perTeamGame: Partial<Record<StatKey | 'pts', number>> = {};
const leaders: Partial<Record<StatKey, number[]>> = {};
const qbRush: Record<string, { ry: number; rtd: number; gp: number }> = {};
const QBS = ['Lamar Jackson', 'Josh Allen', 'Jared Goff', 'Matthew Stafford', 'Joe Burrow'];

for (let s = 0; s < SEASONS; s++) {
  const l = createLeague(500 + s, 0);
  simToEndOfRegularSeason(l);
  const games = l.games.filter((g) => g.played && !g.round);
  const teamGames = games.length * 2;
  const players = Object.values(l.players);
  const line = (p: Player) => p.stats[l.season] ?? {};
  perTeamGame.pts = (perTeamGame.pts ?? 0) + games.reduce((a, g) => a + g.hs! + g.as!, 0) / teamGames / SEASONS;
  for (const k of KEYS) {
    perTeamGame[k] = (perTeamGame[k] ?? 0) + players.reduce((a, p) => a + (line(p)[k] ?? 0), 0) / teamGames / SEASONS;
    const sorted = players.map((p) => line(p)[k] ?? 0).sort((a, b) => b - a);
    const acc = (leaders[k] ??= [0, 0]);
    acc[0] += sorted[0] / SEASONS;
    acc[1] += sorted[9] / SEASONS;
  }
  for (const name of QBS) {
    const p = players.find((x) => `${x.first} ${x.last}` === name);
    if (!p) continue;
    const st = line(p);
    const q = (qbRush[name] ??= { ry: 0, rtd: 0, gp: 0 });
    q.ry += st.ry ?? 0;
    q.rtd += st.rtd ?? 0;
    q.gp += st.gp ?? 0;
  }
}

const avg = (k: StatKey | 'pts') => perTeamGame[k] ?? 0;
/** Rushing yards per 17 games, so a missed game or two doesn't fail the test. */
const per17 = (name: string) => (qbRush[name].ry / Math.max(1, qbRush[name].gp)) * 17;

describe('league-wide season averages vs NFL norms (per team per game)', () => {
  it('scoring and volume', () => {
    expect(avg('pts')).toBeGreaterThan(20);
    expect(avg('pts')).toBeLessThan(25);
    expect(avg('pa')).toBeGreaterThan(30);
    expect(avg('pa')).toBeLessThan(37);
    expect(avg('ra')).toBeGreaterThan(24);
    expect(avg('ra')).toBeLessThan(30);
    expect(avg('py') + avg('ry')).toBeGreaterThan(300);
    expect(avg('py') + avg('ry')).toBeLessThan(365);
    expect(avg('ry')).toBeGreaterThan(105);
    expect(avg('ry')).toBeLessThan(135);
  });
  it('efficiency, sacks, turnovers and kicking', () => {
    expect(avg('pc') / avg('pa')).toBeGreaterThan(0.6);
    expect(avg('pc') / avg('pa')).toBeLessThan(0.69);
    expect(avg('sacks')).toBeGreaterThan(1.8);
    expect(avg('sacks')).toBeLessThan(3.2);
    expect(avg('dint')).toBeGreaterThan(0.5);
    expect(avg('dint')).toBeLessThan(1.0);
    expect(avg('fga')).toBeGreaterThan(1.4);
    expect(avg('fga')).toBeLessThan(2.2);
    expect(avg('fgm') / avg('fga')).toBeGreaterThan(0.78);
    expect(avg('fgm') / avg('fga')).toBeLessThan(0.92);
  });
});

describe('season stat leaders vs NFL ranges (leader and 10th place)', () => {
  const ranges: [StatKey, number, number, number, number][] = [
    // key, leader min, leader max, 10th min, 10th max
    ['py', 4200, 5300, 3600, 4400],
    ['ptd', 30, 48, 22, 32],
    ['pint', 12, 22, 9, 15],
    ['ry', 1350, 2100, 1000, 1450],
    ['rtd', 12, 22, 7, 12],
    ['rec', 105, 150, 85, 112],
    ['recy', 1350, 1950, 1050, 1300],
    ['rectd', 11, 18, 7, 11],
    ['sacks', 14, 24, 9, 14],
    ['dint', 6, 11, 4, 6],
    ['tk', 130, 185, 110, 150],
    ['fgm', 32, 42, 26, 34],
  ];
  for (const [k, lo, hi, lo10, hi10] of ranges) {
    it(`${k}: leader ${lo}-${hi}, 10th ${lo10}-${hi10}`, () => {
      const [first, tenth] = leaders[k]!;
      expect(first).toBeGreaterThanOrEqual(lo);
      expect(first).toBeLessThanOrEqual(hi);
      expect(tenth).toBeGreaterThanOrEqual(lo10);
      expect(tenth).toBeLessThanOrEqual(hi10);
    });
  }
});

describe('QB rushing by style', () => {
  it('an elite rushing QB (Scrambler) runs for roughly 700-1,000 yards', () => {
    expect(per17('Lamar Jackson')).toBeGreaterThan(650);
    expect(per17('Lamar Jackson')).toBeLessThan(1150);
  });
  it('a dual threat (Improviser) runs for roughly 450-650 yards with goal-line TDs', () => {
    expect(per17('Josh Allen')).toBeGreaterThan(420);
    expect(per17('Josh Allen')).toBeLessThan(720);
    expect(qbRush['Josh Allen'].rtd / SEASONS).toBeGreaterThanOrEqual(5);
  });
  it('pocket passers stay under 150', () => {
    for (const name of ['Jared Goff', 'Matthew Stafford', 'Joe Burrow']) expect(per17(name)).toBeLessThan(150);
  });
});
