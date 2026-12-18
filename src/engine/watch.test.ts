import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { advance, simPreseason, cutToMax } from './season';
import type { WatchPlay } from './sim';

describe('watch game feed', () => {
  const base = createLeague(21, 4);
  simPreseason(base);
  cutToMax(base, base.teams[4]);
  advance(base); // into Week 1
  const json = JSON.stringify(base);

  const plain = JSON.parse(json);
  advance(plain);
  const watched = JSON.parse(json);
  let feed: WatchPlay[] = [];
  let gameId = -1;
  advance(watched, { onWatch: (id, plays) => ((gameId = id), (feed = plays)) });

  it('watching does not change any result', () => {
    expect(watched.games.map((g: { hs?: number }) => g.hs)).toEqual(plain.games.map((g: { hs?: number }) => g.hs));
    expect(JSON.stringify(watched.rng)).toBe(JSON.stringify(plain.rng));
  });

  it("is the user's game, ends with the final score, and draws inside the field", () => {
    const g = watched.games.find((x: { id: number }) => x.id === gameId);
    expect(g.home === 4 || g.away === 4).toBe(true);
    expect(feed.length).toBeGreaterThan(100);
    expect(feed.at(-1)!.text).toBe('Final');
    expect(feed.at(-1)!.score).toEqual([g.hs, g.as]);
    for (const p of feed) {
      if (p.from === undefined) continue;
      expect(p.from).toBeGreaterThanOrEqual(-10);
      expect(p.to!).toBeLessThanOrEqual(110);
    }
    const kinds = new Set(feed.map((p) => p.kind));
    for (const k of ['run', 'pass', 'punt', 'kick'] as const) expect(kinds.has(k)).toBe(true);
    // Lines move in the offense's direction for gains: home drives toward 100.
    for (const p of feed.filter((x) => (x.kind === 'run' || x.kind === 'pass') && x.to !== x.from)) {
      expect(Math.sign(p.to! - p.from!)).toBe(p.off === 0 ? 1 : -1);
    }
    // Drives: each one belongs to a single offense.
    const offByDrive = new Map<number, number>();
    for (const p of feed.filter((x) => x.kind !== 'info' && x.kind !== 'kick')) {
      if (!offByDrive.has(p.drive)) offByDrive.set(p.drive, p.off);
      expect(offByDrive.get(p.drive), p.text).toBe(p.off);
    }
    expect(offByDrive.size).toBeGreaterThan(14);
  });
});
