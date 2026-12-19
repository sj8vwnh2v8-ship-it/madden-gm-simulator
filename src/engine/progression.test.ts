import { describe, expect, it } from 'vitest';
import { Rng } from './rng';
import { createPlayer } from './playerGen';
import { estimatedPotential, expectedChange, initialPotential, potentialConfidence, potentialGrade, progressPlayer, projectedOvr, updateArchetype } from './progression';
import { ATTR_INDEX } from './types';
import { createLeague } from './league';
import { migrateLeague } from './migrate';
import { CONFIG } from '../config';
import type { Player } from './types';

const mk = (seed: number, opts: Partial<Pick<Player, 'pos' | 'ovr' | 'age' | 'yearsPro'>> = {}) =>
  createPlayer(Rng.fromSeed(seed), seed, { pos: opts.pos ?? 'WR', ovr: opts.ovr ?? 65, age: opts.age ?? 22, yearsPro: opts.yearsPro ?? 0 });

describe('potential', () => {
  it('is a ceiling at or above current OVR, with more headroom for younger players', () => {
    const rng = Rng.fromSeed(3);
    const young = Array.from({ length: 400 }, () => initialPotential(rng, 65, 21, 'Normal') - 65);
    const vet = Array.from({ length: 400 }, () => initialPotential(rng, 65, 28, 'Normal') - 65);
    const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
    expect(Math.min(...young, ...vet)).toBeGreaterThanOrEqual(0);
    expect(avg(young)).toBeGreaterThan(avg(vet) + 6);
    expect(avg(Array.from({ length: 400 }, () => initialPotential(rng, 65, 21, 'X-Factor') - 65))).toBeGreaterThan(avg(young) + 5);
  });

  it('grades from A+ to F', () => {
    expect(potentialGrade(95)).toBe('A+');
    expect(potentialGrade(84)).toBe('B+');
    expect(potentialGrade(70)).toBe('C');
    expect(potentialGrade(40)).toBe('F');
  });

  it('confidence starts low for rookies and is exact by year 4', () => {
    expect(potentialConfidence({ ...mk(1), yearsPro: 0, age: 22 }).level).toBe('Low');
    expect(potentialConfidence({ ...mk(1), yearsPro: 2, age: 24 }).level).toBe('Medium');
    expect(potentialConfidence({ ...mk(1), yearsPro: 3, age: 25 }).level).toBe('High');
    expect(potentialConfidence({ ...mk(1), yearsPro: 4, age: 26 }).level).toBe('Exact');
    const vet = { ...mk(2), yearsPro: 5, age: 27, potNoise: 2 };
    expect(estimatedPotential(vet)).toBe(Math.max(vet.ovr, vet.pot));
  });
});

describe('growth', () => {
  const base = { ...mk(5, { age: 22 }), ovr: 65, pot: 85, dev: 'Normal' as const };

  it('young players close part of the gap to potential; more with dev trait and playing time', () => {
    const bench = expectedChange(base, 1, 0);
    const starter = expectedChange(base, 1, 1);
    const star = expectedChange({ ...base, dev: 'X-Factor' }, 1, 1);
    expect(bench).toBeGreaterThan(3);
    expect(starter).toBeGreaterThan(bench);
    expect(star).toBeGreaterThan(starter);
    expect(expectedChange({ ...base, pot: 66 }, 1, 1)).toBeLessThan(1);
  });

  it('older players decline, running backs earlier than quarterbacks', () => {
    expect(expectedChange({ ...base, age: 31, pos: 'HB', pot: 65 }, 1, 1)).toBeLessThan(-5);
    expect(expectedChange({ ...base, age: 31, pos: 'QB', pot: 65 }, 1, 1)).toBeGreaterThan(-1);
  });

  it('over many players, young high-potential starters grow toward their ceiling and never far past it', () => {
    const rng = Rng.fromSeed(9);
    let gained = 0;
    for (let i = 0; i < 200; i++) {
      const p = { ...mk(100 + i, { age: 21, ovr: 62 }) };
      p.pot = 82;
      p.stats = { 2026: { gs: 17 } };
      for (let y = 0; y < 5; y++) {
        progressPlayer(p, rng, 1, 2026);
        p.age++;
      }
      gained += p.ovr - 62;
      expect(p.ovr).toBeLessThanOrEqual(p.pot + 6);
    }
    expect(gained / 200).toBeGreaterThan(10);
    expect(gained / 200).toBeLessThan(22);
  });

  it('projection for next season moves toward potential for the young, down for the old', () => {
    const young = { ...base, stats: { 2026: { gs: 16, gp: 16 } } };
    expect(projectedOvr(young, 2026)).toBeGreaterThan(young.ovr);
    const old = { ...mk(6, { pos: 'HB', age: 31, ovr: 80, yearsPro: 9 }), stats: {} };
    expect(projectedOvr(old, 2026)).toBeLessThan(80);
  });
});

describe('archetypes', () => {
  it('a growing player improves his archetype attributes most', () => {
    const rng = Rng.fromSeed(12);
    let arch = 0;
    let other = 0;
    for (let i = 0; i < 100; i++) {
      const p = { ...mk(300 + i, { pos: 'HB', age: 21, ovr: 64 }), archetype: 'Power Back', stats: { 2026: { gs: 17 } } };
      p.attrs = [...p.attrs];
      p.pot = 84;
      const before = [...p.attrs];
      for (let y = 0; y < 3; y++) progressPlayer(p, rng, 1, 2026);
      arch += p.attrs[ATTR_INDEX.TRK] - before[ATTR_INDEX.TRK] + p.attrs[ATTR_INDEX.BCV] - before[ATTR_INDEX.BCV];
      other += p.attrs[ATTR_INDEX.ELU] - before[ATTR_INDEX.ELU] + p.attrs[ATTR_INDEX.JKM] - before[ATTR_INDEX.JKM];
    }
    expect(arch).toBeGreaterThan(other * 1.4);
  });

  it('a deep threat who loses his speed becomes another kind of receiver', () => {
    const p = { ...mk(7, { pos: 'WR', age: 31, ovr: 80 }), archetype: 'Deep Threat' };
    p.attrs = [...p.attrs];
    p.attrs[ATTR_INDEX.SPD] = 92;
    expect(updateArchetype(p)).toBeNull();
    p.attrs[ATTR_INDEX.SPD] = 82;
    expect(updateArchetype(p)).toBe('Deep Threat');
    expect(p.archetype).not.toBe('Deep Threat');
    const edge = { ...mk(8, { pos: 'RE', age: 25, ovr: 75 }), archetype: 'Pass Coverage' };
    updateArchetype(edge);
    expect(['Speed Rusher', 'Power Rusher', 'Run Stopper']).toContain(edge.archetype);
  });
});

describe('save migration', () => {
  it('adds potential and preseason fields to version 1 saves', () => {
    const league = createLeague(3, 0);
    const old = JSON.parse(JSON.stringify(league));
    old.version = 1;
    delete old.preGames;
    delete old.draftClass;
    delete old.draftYear;
    for (const p of Object.values(old.players) as Record<string, unknown>[]) {
      delete p.pot;
      delete p.potNoise;
    }
    const m = migrateLeague(old);
    expect(m.version).toBe(CONFIG.saveVersion);
    expect(m.picks.length).toBe(32 * 7 * 3);
    expect(m.draftClass.length).toBeGreaterThan(200);
    expect(m.preGames).toEqual([]);
    for (const p of Object.values(m.players)) {
      expect(p.pot).toBeGreaterThanOrEqual(p.ovr);
      expect(Math.abs(p.potNoise)).toBeLessThanOrEqual(2);
    }
  });
});
