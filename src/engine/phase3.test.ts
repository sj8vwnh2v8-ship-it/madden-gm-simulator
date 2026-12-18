import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { advance } from './season';
import { contractEndSeason, teamPlayers } from './contracts';
import { activateBlocker, injuredReserve, injuryText, makeInjury, placeOnIr } from './injury';
import { Rng } from './rng';
import { interest, makeOffer } from './negotiation';
import { isExpiring, resignAsk } from './offseason';
import { isHealthy } from './depth';
import { acceptJob, availableCoaches, coachName, coachUnitBonus, openJobs, staff } from './coaches';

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

describe('coaches', () => {
  it('every team starts with a real head coach and generated coordinators', () => {
    const l = createLeague(2, 0);
    const kc = l.teams.find((t) => t.abbr === 'KC')!;
    const s = staff(l, kc.id);
    expect(coachName(s.HC!)).toBe('Andy Reid');
    for (const t of l.teams) for (const r of ['HC', 'OC', 'DC'] as const) expect(staff(l, t.id)[r]).toBeTruthy();
    expect(availableCoaches(l).length).toBeGreaterThan(20);
    expect(Object.values(coachUnitBonus(l, kc.id)).every((v) => v! > 0)).toBe(true);
  });

  it('season end updates approval and Black Monday fills every job by the new league year', () => {
    const l = createLeague(6, 0);
    while (l.phase !== 'seasonEnd') advance(l);
    expect(l.expectedWins).toBeTruthy();
    expect(l.news.some((n) => n.text.startsWith('Owner approval'))).toBe(true);
    advance(l);
    for (const t of l.teams) expect(openJobs(l, t.id)).toEqual([]);
  }, 60_000);

  it('a GM far below expectations after the grace period is fired and can take a new job', () => {
    const l = createLeague(7, 0);
    l.hiredSeason = l.season - 3;
    l.approval = 5;
    while (l.phase !== 'seasonEnd') advance(l);
    if (l.approval < 22) {
      expect(l.fired).toBeTruthy();
      const offer = l.fired!.offers[0];
      expect(acceptJob(l, offer)).toBe(true);
      expect(l.userTeamId).toBe(offer);
      expect(l.fired).toBe(null);
    }
  }, 60_000);
});

describe('morale, holdouts and negotiation', () => {
  it('lowballing uses up patience until he walks; a fair offer signs him', () => {
    const l = createLeague(11, 0);
    const p = teamPlayers(l, 0).filter((x) => x.contract && !isExpiring(l, x)).sort((a, b) => b.ovr - a.ovr)[0];
    // Put him in the last year of his deal.
    p.contract!.years = p.contract!.years.filter((y) => y.season <= l.season);
    p.holdout = undefined;
    const ask = resignAsk(l, p);
    expect(interest(l, p, ask)).toBeGreaterThanOrEqual(97);
    const low = { ...ask, apy: Math.round(ask.apy * 0.5) };
    expect(interest(l, p, low)).toBe(0);
    let walked = false;
    for (let i = 0; i < 10 && !walked; i++) walked = makeOffer(l, p, low).negotiation.walked;
    expect(walked).toBe(true);
    expect(makeOffer(l, p, ask).ok).toBe(false);
    // A different player accepts his number.
    const q = teamPlayers(l, 0).filter((x) => x !== p && x.contract && !isExpiring(l, x) && x.ovr > 70)[0];
    q.contract!.years = q.contract!.years.filter((y) => y.season <= l.season);
    q.holdout = undefined;
    const r = makeOffer(l, q, resignAsk(l, q));
    expect(r.ok).toBe(true);
    expect(contractEndSeason(q.contract!)).toBeGreaterThan(l.season);
  });

  it('morale follows winning and playing time, and holdouts sit out until they report or sign', () => {
    const l = createLeague(12, 0);
    const p = teamPlayers(l, 0).sort((a, b) => b.ovr - a.ovr)[0];
    p.holdout = l.season;
    expect(isHealthy(p)).toBe(false);
    for (let i = 0; i < 30 && p.holdout; i++) advance(l);
    expect(p.holdout).toBeFalsy();
    const all = Object.values(l.players).filter((x) => x.teamId !== null);
    expect(new Set(all.map((x) => x.morale)).size).toBeGreaterThan(20);
  }, 60_000);
});
