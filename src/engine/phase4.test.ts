import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { capHit, remainingProration, teamCapSpace, teamPlayers } from './contracts';
import { executeTrade, tradeCapImpact } from './trade';
import { draftClassGrades, mockDraft, pickGrade } from './draft';
import { advance, simToEndOfRegularSeason } from './season';
import { withRng } from './season';
import { simDraft } from './draft';

describe('trade cap impact', () => {
  it('predicts both teams cap space after the trade', () => {
    const l = createLeague(21, 0);
    const p = teamPlayers(l, 0).filter((x) => x.contract && remainingProration(x.contract, l.season) > 0).sort((a, b) => capHit(b, l.season) - capHit(a, l.season))[0];
    const mine = { teamId: 0, players: [p.id], picks: [] };
    const theirs = { teamId: 5, players: [], picks: [] };
    const imp = tradeCapImpact(l, mine, theirs);
    expect(imp.players[0].dead).toBe(remainingProration(p.contract!, l.season));
    const [me, them] = imp.teams;
    executeTrade(l, mine, theirs);
    expect(teamCapSpace(l, l.teams[0])).toBe(me.after);
    expect(teamCapSpace(l, l.teams[5])).toBe(them.after);
    expect(teamCapSpace(l, l.teams[0], l.season + 1)).toBe(me.nextAfter);
    expect(teamCapSpace(l, l.teams[5], l.season + 1)).toBe(them.nextAfter);
  });
});

describe('mock draft and pick grades', () => {
  it('mocks 32 unique picks and grades steals above reaches', () => {
    const l = createLeague(22, 0);
    const t0 = performance.now();
    const mock = mockDraft(l, 32);
    expect(performance.now() - t0).toBeLessThan(1500);
    expect(mock).toHaveLength(32);
    expect(new Set(mock.map((m) => m.playerId)).size).toBe(32);
    expect(pickGrade(1, 20, 0)).toBe('A+');
    expect(pickGrade(20, 20, 0)).toBe('B+');
    expect(pickGrade(80, 10, 0)).toBe('F');
    expect(pickGrade(25, 20, 1)).not.toBe(pickGrade(25, 20, 0));
  });

  it('grades every team after a live draft', () => {
    const l = createLeague(23, 0);
    simToEndOfRegularSeason(l);
    for (let i = 0; i < 40 && l.phase !== 'draft'; i++) advance(l);
    expect(l.phase).toBe('draft');
    if (!l.draft) advance(l);
    const mock = mockDraft(l, 10);
    expect(mock[0].overall).toBe(l.draft!.slots[l.draft!.next].overall);
    withRng(l, (rng) => simDraft(l, rng, true));
    const grades = draftClassGrades(l);
    expect(grades.length).toBeGreaterThan(28);
    expect(l.draft!.slots.filter((s) => s.grade).length).toBe(l.draft!.slots.length);
  });
});
