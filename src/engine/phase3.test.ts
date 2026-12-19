import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { advance } from './season';
import { contractEndSeason, teamPlayers } from './contracts';
import { activateBlocker, injuredReserve, injuryText, makeInjury, placeOnIr } from './injury';
import { Rng } from './rng';
import { newsKind } from './news';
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

describe('awards, records and news', () => {
  it('a finished season has awards, an All-Pro team, records and point totals in history', () => {
    const l = createLeague(13, 0);
    while (l.phase !== 'seasonEnd') advance(l);
    const h = l.history.at(-1)!;
    const names = h.awards!.map((a) => a.award);
    for (const a of ['MVP', 'Offensive Player of the Year', 'Defensive Player of the Year', 'Offensive Rookie of the Year', 'Defensive Rookie of the Year', 'Coach of the Year']) expect(names).toContain(a);
    expect(h.allPro!.length).toBe(24); // QB RB 3WR TE 2T 2G C 2EDGE 2DT 3LB 2CB 2S K P
    expect(Object.keys(h.points!).length).toBe(32);
    expect(l.records.single.py!.value).toBeGreaterThan(3000);
    expect(l.records.team.wins!.value).toBeGreaterThanOrEqual(12);
    const mvp = l.players[h.awards![0].playerId!];
    expect(mvp.awards).toContain(`${l.season} MVP`);
    expect(newsKind({ season: 1, week: 1, text: 'Week 3: BUF 20 @ MIA 17. Win!' })).toBe('game');
    expect(l.news[0].season).toBe(l.season);
  }, 60_000);
});

describe('fantasy draft', () => {
  it('drafts full rosters for all 32 teams', async () => {
    const { startFantasyDraft, simFantasy } = await import('./fantasy');
    const { withRng } = await import('./season');
    const { teamPlayers: activeRoster, practiceSquad } = await import('./contracts');
    const l = createLeague(11, 0);
    withRng(l, (rng) => startFantasyDraft(l, rng));
    expect(l.fantasy).toBeTruthy();
    withRng(l, (rng) => simFantasy(l, rng, true));
    expect(l.fantasy).toBeNull();
    for (const t of l.teams) {
      expect(activeRoster(l, t.id).length).toBe(53);
      expect(practiceSquad(l, t.id).length).toBe(16);
    }
  }, 30000);
});

describe('free agency answers', () => {
  it("the user's offer gets an instant yes or no", async () => {
    const { makeOffer: faOffer, askApy } = await import('./freeAgency');
    const { defaultTerms } = await import('./contracts');
    const l = createLeague(21, 0);
    while (l.phase !== 'freeAgency') advance(l);
    const me = l.userTeamId;
    const free = Object.values(l.players)
      .filter((p) => p.teamId === null && !p.retired && p.yearsPro > 0 && p.ovr < 80 && p.ovr >= 65 && !l.fa!.offers.some((o) => o.playerId === p.id))
      .slice(0, 2);
    const [a, b] = free;
    const low = faOffer(l, { ...defaultTerms(a, l.season), apy: Math.round(askApy(l, a) * 0.5), playerId: a.id, teamId: me });
    if (low.ok || low.msg.includes('minimum')) expect(['rejected', undefined]).toContain(low.answer);
    else expect(low.answer).toBe('rejected');
    expect(l.fa!.offers.some((o) => o.playerId === a.id && o.teamId === me)).toBe(false);
    const high = faOffer(l, { ...defaultTerms(b, l.season), apy: Math.round(askApy(l, b) * 1.25), playerId: b.id, teamId: me });
    if (high.ok) {
      expect(high.answer).toBe('signed');
      expect(b.teamId).toBe(me);
    } else expect(high.msg).toMatch(/cap/i);
  }, 60000);
});
