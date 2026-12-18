import { describe, expect, it } from 'vitest';
import { createLeague, newPlayerId } from './league';
import { createPlayer } from './playerGen';
import { advance, advanceLabel, attentionItems, canAdvance, cutToMax, preseasonGamesLeft, simPreseason } from './season';
import { buildPreseason } from './schedule';
import { computeRecords } from './standings';
import { buildLineup } from './depth';
import { Rng } from './rng';
import { TEAMS } from '../data/teams';
import { teamPlayers } from './contracts';
import { CONFIG } from '../config';

describe('preseason schedule', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    it(`3 games per team vs different non-division opponents, 1-2 at home (seed ${seed})`, () => {
      const games = buildPreseason(2026, Rng.fromSeed(seed), 1);
      expect(games.length).toBe(48);
      for (let id = 0; id < 32; id++) {
        const mine = games.filter((g) => g.home === id || g.away === id);
        expect(mine.map((g) => g.week).sort()).toEqual([1, 2, 3]);
        const opps = mine.map((g) => (g.home === id ? g.away : g.home));
        expect(new Set(opps).size).toBe(3);
        for (const o of opps) expect(`${TEAMS[o].conf}${TEAMS[o].div}`).not.toBe(`${TEAMS[id].conf}${TEAMS[id].div}`);
        const home = mine.filter((g) => g.home === id).length;
        expect(home).toBeGreaterThanOrEqual(1);
        expect(home).toBeLessThanOrEqual(2);
      }
      expect(games.every((g) => g.preseason)).toBe(true);
    });
  }
});

describe('preseason games', () => {
  const league = createLeague(31, 4);
  const starters = new Set(buildLineup(league, league.teams[4]).all.filter((p) => !['K', 'P'].includes(p.pos)).map((p) => p.id));
  const backups = teamPlayers(league, 4).filter((p) => !starters.has(p.id) && p.pos !== 'K' && p.pos !== 'P');

  it('are played one week at a time before Week 1 and can all be simmed', () => {
    expect(league.phase).toBe('preseason');
    expect(advanceLabel(league)).toBe('Play Preseason Week 1');
    advance(league);
    expect(league.preGames.filter((g) => g.played).length).toBe(16);
    expect(advanceLabel(league)).toBe('Play Preseason Week 2');
    simPreseason(league);
    expect(preseasonGamesLeft(league)).toBe(false);
    expect(league.phase).toBe('preseason');
    expect(advanceLabel(league)).toMatch(/Start .* Regular Season/);
  });

  it('do not count in the standings or season stats', () => {
    for (const r of computeRecords(league).values()) expect(r.w + r.l + r.t).toBe(0);
    for (const p of Object.values(league.players)) expect(p.stats[league.season]).toBeUndefined();
    const withPre = Object.values(league.players).filter((p) => p.preStats?.[league.season]);
    expect(withPre.length).toBeGreaterThan(32 * 30);
  });

  it('give starters about a quarter and backups the rest', () => {
    const attempts = (ids: Iterable<number>) => [...ids].reduce((s, id) => s + (league.players[id]?.preStats?.[league.season]?.pa ?? 0) + (league.players[id]?.preStats?.[league.season]?.ra ?? 0), 0);
    const starterTouches = attempts(starters);
    const backupTouches = attempts(backups.map((p) => p.id));
    expect(backupTouches).toBeGreaterThan(starterTouches * 1.8);
    expect(starterTouches).toBeGreaterThan(0);
    // Many backups and rookies get on the field.
    expect(backups.filter((p) => p.preStats?.[league.season]?.gp).length).toBeGreaterThan(20);
  });

  it('roster cuts are only required once the preseason games are done', () => {
    const big = createLeague(32, 0);
    // Camp bodies: push the user's roster over the limit.
    for (let i = 0; teamPlayers(big, 0).length <= CONFIG.roster.maxActive + 2; i++) {
      const p = createPlayer(Rng.fromSeed(900 + i), newPlayerId(big), { pos: 'WR', ovr: 55, age: 22, yearsPro: 0 });
      p.teamId = 0;
      big.players[p.id] = p;
    }
    expect(canAdvance(big)).toBe(true);
    simPreseason(big);
    expect(attentionItems(big).some((i) => i.level === 'block')).toBe(true);
    cutToMax(big, big.teams[0]);
    expect(canAdvance(big)).toBe(true);
    advance(big);
    expect(big.phase).toBe('regular');
    expect(big.week).toBe(1);
  });
});
