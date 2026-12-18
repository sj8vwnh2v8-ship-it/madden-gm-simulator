import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { advance } from './season';
import { teamPlayers } from './contracts';
import { activateBlocker, injuredReserve, injuryText, makeInjury, placeOnIr } from './injury';
import { Rng } from './rng';

describe('injured reserve and wear', () => {
  it('injuries carry a recovery range that narrows as he heals', () => {
    const inj = makeInjury(Rng.fromSeed(5), 'Hamstring strain', 6);
    expect(inj.lo).toBeLessThanOrEqual(6);
    expect(inj.hi).toBeGreaterThanOrEqual(6);
    expect(injuryText(inj)).toMatch(/^Out \d+(-\d+)? wks$/);
    expect(injuryText({ weeks: 30, desc: 'Torn ACL' })).toBe('Out for the season');
  });

  it('IR players stay on the team, off the 53, and come back after the minimum stay', () => {
    const l = createLeague(9, 0);
    const p = teamPlayers(l, 0).find((x) => x.pos === 'WR')!;
    p.injury = { weeks: 5, desc: 'High ankle sprain', lo: 4, hi: 6 };
    expect(placeOnIr(l, p)).toBe(true);
    expect(teamPlayers(l, 0).includes(p)).toBe(false);
    expect(injuredReserve(l, 0).includes(p)).toBe(true);
    expect(p.teamId).toBe(0);
    expect(activateBlocker(l, p)).toBeTruthy();
  });

  it('a season of games wears players down and CPU teams use IR', () => {
    const l = createLeague(4, 0);
    while (l.phase === 'preseason') advance(l);
    for (let w = 0; w < 10; w++) advance(l);
    const worn = Object.values(l.players).filter((p) => (p.wear ?? 0) > 0);
    expect(worn.length).toBeGreaterThan(200);
    const cpuIr = l.teams.filter((t) => t.id !== 0).reduce((n, t) => n + injuredReserve(l, t.id).length, 0);
    expect(cpuIr).toBeGreaterThan(30);
    // Every CPU team can still field 46.
    for (const t of l.teams) expect(teamPlayers(l, t.id).length).toBeGreaterThanOrEqual(46);
  });
});
