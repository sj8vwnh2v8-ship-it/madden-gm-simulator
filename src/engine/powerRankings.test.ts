import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { powerRankings } from './powerRankings';
import { teamRating } from './teamRating';
import { advance } from './season';

describe('power rankings', () => {
  it('starts from roster strength and moves with results', () => {
    const league = createLeague(7, 0);
    const pre = powerRankings(league);
    expect(pre).toHaveLength(32);
    expect(new Set(pre.map((r) => r.rank)).size).toBe(32);
    const best = [...league.teams].sort((a, b) => teamRating(league, b) - teamRating(league, a))[0];
    expect(pre[0].teamId).toBe(best.id);
    expect(pre.every((r) => r.prev === null)).toBe(true);
    while (league.phase === 'preseason') advance(league);
    for (let w = 0; w < 10; w++) advance(league);
    const mid = powerRankings(league);
    expect(mid.every((r) => r.prev !== null && r.last.length === 5)).toBe(true);
    // the top 8 average a clearly better record than the bottom 8
    const wins = (rs: typeof mid) => rs.reduce((s, r) => s + r.rec.w, 0) / rs.length;
    expect(wins(mid.slice(0, 8))).toBeGreaterThan(wins(mid.slice(-8)) + 2);
  });
});
