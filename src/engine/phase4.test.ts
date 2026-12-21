import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config';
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

describe('personalities and holdouts', () => {
  it('nobody holds out when a league starts; editing a personality ends a holdout; old saves drop invalid holdouts', async () => {
    const { applyPlayerEdit, editFromPlayer } = await import('./editPlayer');
    const { migrateLeague } = await import('./migrate');
    const l = createLeague(31, 0);
    const all = Object.values(l.players);
    expect(all.filter((p) => p.holdout)).toHaveLength(0);
    const share = (k: string) => all.filter((p) => p.personality === k).length / all.length;
    expect(share('Team Player') + share('Steady') + share('Leader')).toBeGreaterThan(0.55);
    expect(share('Diva')).toBeLessThan(0.08);
    const p = teamPlayers(l, 0).sort((a, b) => b.ovr - a.ovr)[0];
    p.holdout = l.season;
    p.personality = 'Diva';
    applyPlayerEdit(l, p.id, { ...editFromPlayer(p), personality: 'Team Player' });
    expect(p.holdout).toBeUndefined();
    const q = teamPlayers(l, 1)[0];
    q.holdout = l.season;
    q.personality = 'Team Player';
    const old = JSON.parse(JSON.stringify(l));
    old.version = 5;
    const m = migrateLeague(old);
    expect(m.players[q.id].holdout).toBeUndefined();
  });
});

describe('coaching schemes', () => {
  it('teams start in a recommended scheme, fits are spread across schemes, and fit moves the sim units', async () => {
    const s = await import('./schemes');
    const l = createLeague(41, 0);
    const offs = new Set(l.teams.map((t) => t.scheme!.off));
    const defs = new Set(l.teams.map((t) => t.scheme!.def));
    expect(offs.size).toBeGreaterThanOrEqual(3);
    expect(defs.size).toBeGreaterThanOrEqual(3);
    for (const t of l.teams) {
      const rec = s.recommendedSchemes(l, t, 'off');
      expect(rec.length).toBeGreaterThanOrEqual(1);
      expect(rec.length).toBeLessThanOrEqual(2);
      expect(rec).toContain(t.scheme!.off);
    }
    const t = l.teams[0];
    const best = s.rankSchemes(l, t, 'off');
    t.scheme = { off: best[0].scheme as never, def: 'Balanced' };
    const { buildLineup } = await import('./depth');
    const good = s.schemeEffects(l, t, buildLineup(l, t));
    t.scheme = { off: best[best.length - 1].scheme as never, def: 'Balanced' };
    const bad = s.schemeEffects(l, t, buildLineup(l, t));
    const sum = (u: Record<string, number>) => Object.values(u).reduce((a, b) => a + b, 0);
    expect(sum(good.units)).toBeGreaterThan(sum(bad.units));
  });
});

describe('owner goals', () => {
  it('sets three goals at Week 1 and scores them into approval after the season', async () => {
    const { advance, simToEndOfRegularSeason } = await import('./season');
    const { goalStatus } = await import('./goals');
    const l = createLeague(51, 3);
    simToEndOfRegularSeason(l);
    const og = l.ownerGoals!;
    expect(og.season).toBe(l.season);
    expect(og.goals).toHaveLength(3);
    for (const g of og.goals) expect(goalStatus(l, g).progress.length).toBeGreaterThan(0);
    while (l.phase === 'playoffs') advance(l);
    expect(l.phase).toBe('seasonEnd');
    expect(og.goals.every((g) => g.met !== undefined)).toBe(true);
    const owner = l.news.find((n) => /Owner approval/.test(n.text))!;
    expect(owner.text).toMatch(/Goal "/);
  });
});

describe('trade tools', () => {
  it('finds players who would start and builds need-safe packages', async () => {
    const { findStarters, tradeForNeed, evaluateTrade } = await import('./trade');
    const { positionNeed, STARTERS } = await import('./positions');
    const l = createLeague(61, 9);
    let built = 0;
    for (const pos of ['WR', 'CB', 'LT', 'HB', 'DT'] as const) {
      const list = findStarters(l, pos);
      const mine = teamPlayers(l, 9).filter((p) => p.pos === pos && !p.ps).sort((a, b) => b.ovr - a.ovr);
      for (const p of list) expect(p.ovr).toBeGreaterThan(mine[STARTERS[pos] - 1]?.ovr ?? 0);
      for (const target of list.slice(-3)) {
        const cpu = { teamId: target.teamId!, players: [target.id], picks: [] };
        const me = tradeForNeed(l, cpu);
        if (!me) continue;
        built++;
        expect(evaluateTrade(l, cpu, me).accept).toBe(true);
        // no starter whose loss opens a Medium+ hole
        const roster = teamPlayers(l, 9);
        for (const id of me.players) {
          const p = l.players[id];
          const others = roster.filter((x) => x.pos === p.pos && x.id !== id && !x.ps);
          const starter = [...others, p].sort((a, b) => b.ovr - a.ovr).indexOf(p) < STARTERS[p.pos];
          if (starter) expect(positionNeed(others, p.pos)).toBeLessThan(0.6);
        }
      }
    }
    expect(built).toBeGreaterThan(0);
  });
});

describe('contract realism', () => {
  it('agents, counters that sign, comparable deals and in-season freezes', async () => {
    const { agentStyle, askFactors, comparableDeals, marketRank, seasonFreeze } = await import('./contractMarket');
    const { makeOffer, negotiation } = await import('./negotiation');
    const { canExtend, resignAsk } = await import('./offseason');
    const l = createLeague(31, 0);
    const all = Object.values(l.players).filter((p) => p.teamId !== null);
    const styles = { Hardball: 0, Standard: 0, Friendly: 0 } as Record<string, number>;
    for (const p of all) styles[agentStyle(p)]++;
    expect(styles.Standard / all.length).toBeGreaterThan(0.4);
    expect(styles.Hardball / all.length).toBeGreaterThan(0.15);
    expect(styles.Friendly / all.length).toBeGreaterThan(0.1);
    // Mercenaries never get a hometown discount; factors only lower or raise by a few percent.
    for (const p of all.slice(0, 400)) for (const f of askFactors(l, p)) expect(Math.abs(1 - f.mult)).toBeLessThan(0.06);

    // A lowball offer gets a counter; accepting the counter signs him.
    const cands = teamPlayers(l, 0).filter((p) => canExtend(l, p) && p.ovr >= 70 && !p.holdout);
    expect(cands.length).toBeGreaterThan(0);
    let countered = 0;
    for (const p of cands) {
      const ask = resignAsk(l, p);
      const r = makeOffer(l, p, { years: ask.years, apy: Math.round(ask.apy * 0.88), bonusPct: ask.bonusPct, gtdYears: ask.gtdYears });
      if (r.answer !== 'decline' || !r.negotiation.counter) continue;
      countered++;
      const c = r.negotiation.counter;
      const before = p.contract!.years.length;
      const ok = makeOffer(l, p, c);
      if (ok.answer === 'blocked') continue; // cap space
      expect(ok.answer).toBe('accept');
      expect(p.contract!.years.length).toBeGreaterThan(before);
    }
    expect(countered).toBeGreaterThan(0);
    expect(negotiation(l, cands[0]).season).toBe(l.season);

    // Comparables: same position, closest overall; rank 1 for a record deal.
    const qb = all.filter((p) => p.pos === 'QB').sort((a, b) => b.ovr - a.ovr)[0];
    const comps = comparableDeals(l, qb);
    expect(comps.length).toBe(4);
    for (const c of comps) expect(l.players[c.id].pos).toBe('QB');
    expect(marketRank(l, qb, 99_000).rank).toBe(1);

    // In the regular season some players freeze talks; holdouts never do.
    l.phase = 'regular';
    const frozen = all.filter((p) => seasonFreeze(l, p));
    expect(frozen.length / all.length).toBeGreaterThan(0.05);
    expect(frozen.length / all.length).toBeLessThan(0.5);
    const f = frozen.find((p) => p.teamId === 0 && canExtend(l, p));
    if (f) expect(makeOffer(l, f, resignAsk(l, f)).answer).toBe('blocked');
    l.phase = 'preseason';
    expect(all.some((p) => seasonFreeze(l, p))).toBe(false);
  });
});

describe('game day', () => {
  it('weather is fixed per game, domes stay indoors, and my game plan is used', async () => {
    const { gameWeather, injuryReport } = await import('./gameDay');
    const { simulateGame, gamePreview } = await import('./sim');
    const { Rng } = await import('./rng');
    const l = createLeague(41, 0);
    const kinds: Record<string, number> = {};
    for (let i = 0; i < 400; i++) {
      const g = { id: 900000 + i, season: 2026, week: 1 + (i % 18), home: i % 32, away: (i + 5) % 32, played: false };
      const w = gameWeather(l, g);
      expect(gameWeather(l, g)).toEqual(w);
      if (['ATL', 'DET', 'NO', 'LV', 'IND'].includes(l.teams[g.home].abbr)) expect(w.kind).toBe('Dome');
      if (w.kind === 'Snow') expect(w.temp!).toBeLessThanOrEqual(34);
      kinds[w.kind] = (kinds[w.kind] ?? 0) + 1;
    }
    expect(kinds.Clear).toBeGreaterThan(150);
    expect((kinds.Rain ?? 0) + (kinds.Wind ?? 0) + (kinds.Snow ?? 0)).toBeGreaterThan(20);
    expect(gameWeather(l, { id: 1, season: 2026, week: 22, home: 0, away: 20, played: false, neutral: true }).kind).toBe('Dome');

    // My plan is used; CPU teams use the suggestion.
    const g = { id: 990001, season: 2026, week: 3, home: l.userTeamId, away: 7, played: false };
    l.gamePlan = { off: 'Ball Control', def: 'Blitz' };
    const prev = gamePreview(l, g);
    const r = simulateGame(l, g, Rng.fromSeed(3));
    expect(r.box.plans!.home).toBe('Ball Control / Blitz');
    expect(r.box.plans!.away).toBe(`${prev.suggested[1].off} / ${prev.suggested[1].def}`);
    expect(r.box.weather).toBe(prev.weather.text);
    expect(prev.edge).toBeGreaterThan(0);
    expect(gamePreview(l, { ...g, neutral: true }).edge).toBe(0);

    // Injury report lists injured players, best first.
    const p = teamPlayers(l, 0).sort((a, b) => b.ovr - a.ovr)[3];
    p.injury = { weeks: 3, desc: 'Ankle sprain', lo: 2, hi: 4 };
    const rep = injuryReport(l, 0);
    expect(rep.some((x) => x.player.id === p.id && x.status === 'Out' && x.note.includes('2-4 wks'))).toBe(true);
  });
});

describe('hall of fame and franchise history', () => {
  it('votes in great retired players after the wait, and builds franchise pages', async () => {
    const { hallOfFameVote, hofScore, franchiseSeasons, franchiseLeaders, franchiseSummary, addLegacyAll } = await import('./legacy');
    const { CONFIG } = await import('../config');
    const l = createLeague(51, 0);
    // Legacy: real stars get credit for their careers before 2026; long snappers don't.
    addLegacyAll(l, l.season);
    const all = Object.values(l.players).filter((p) => p.teamId !== null);
    const star = all.filter((p) => p.real && p.yearsPro >= 8).sort((a, b) => b.ovr - a.ovr)[0];
    expect(star.legacy!).toBeGreaterThan(30);
    for (const p of all.filter((x) => x.pos === 'LS')) expect(p.legacy).toBe(0);
    // A retired star becomes eligible after the wait, not before.
    star.retired = true;
    star.teamId = null;
    star.retiredSeason = l.season;
    star.legacy = 200;
    expect(hofScore(l, star)).toBeGreaterThanOrEqual(CONFIG.legacy.threshold);
    l.season += CONFIG.legacy.waitYears;
    expect(hallOfFameVote(l).map((h) => h.id)).not.toContain(star.id);
    l.season += 1;
    const cls = hallOfFameVote(l);
    expect(cls.find((h) => h.id === star.id)?.firstBallot).toBe(true);
    expect(hallOfFameVote(l).map((h) => h.id)).not.toContain(star.id); // only once
    expect(cls.length).toBeLessThanOrEqual(CONFIG.legacy.classMax);

    // Franchise history after a season.
    const l2 = createLeague(52, 0);
    simToEndOfRegularSeason(l2);
    l2.history.push({ season: 2026, champion: 3, runnerUp: 4, records: Object.fromEntries(l2.teams.map((t) => [t.id, [9, 8, 0]])), userTeamId: 0, playoffs: { 3: 'Won Super Bowl' } });
    expect(franchiseSeasons(l2, 3)[0]).toMatchObject({ season: 2026, w: 9, champion: true });
    expect(franchiseSummary(l2, 3).titles).toEqual([2026]);
    const lead = franchiseLeaders(l2, 3);
    expect(lead.career.find((x) => x.key === 'py')!.top[0].value).toBeGreaterThan(1500);
  });
});

describe('rivalries', () => {
  it('seeds real rivalries, heats up with big games and cools over time', async () => {
    const { rivalryInfo, recordRivalryGame, coolRivalries, listRivalries } = await import('./rivalry');
    const l = createLeague(61, 0);
    const id = (abbr: string) => l.teams.find((t) => t.abbr === abbr)!.id;
    expect(rivalryInfo(l, id('KC'), id('BUF'))!.level).toBe(3);
    expect(rivalryInfo(l, id('KC'), id('BUF'))!.seed!.origin).toMatch(/Mahomes|quarterbacks/);
    expect(rivalryInfo(l, id('NE'), id('IND'))!.label).toBe('Classic rivalry');
    expect(rivalryInfo(l, id('GB'), id('CHI'))!.level).toBe(3);
    // Every division pair is at least a rivalry.
    for (const a of l.teams) for (const b of l.teams) if (a.id < b.id && a.conf === b.conf && a.div === b.div) expect(rivalryInfo(l, a.id, b.id)!.level).toBeGreaterThanOrEqual(1);
    // Random non-rivals aren't.
    expect(rivalryInfo(l, id('JAX'), id('SEA'))).toBeNull();

    // Two conference title games make a new rivalry, with moments and a news story.
    const [a, b] = [id('JAX'), id('DEN')];
    for (const season of [2026, 2027]) recordRivalryGame(l, { id: 1, season, week: 21, home: a, away: b, hs: 27, as: 24, played: true, round: 'Conference' });
    const r = rivalryInfo(l, a, b)!;
    expect(r.level).toBeGreaterThanOrEqual(2);
    expect(r.moments[0]).toBe('2026 AFC Championship: JAX 27, DEN 24');
    expect(l.news.some((n) => n.text.startsWith('A rivalry is born'))).toBe(true);
    // Without new big games it cools off; division rivals never drop below a rivalry.
    for (let i = 0; i < 15; i++) coolRivalries(l);
    expect(rivalryInfo(l, a, b)?.level ?? 0).toBeLessThan(2);
    expect(rivalryInfo(l, id('BUF'), id('MIA'))!.level).toBeGreaterThanOrEqual(1);
    expect(rivalryInfo(l, id('KC'), id('BUF'))!.level).toBeLessThan(3); // current rivalries cool without new meetings
    expect(listRivalries(l, id('KC')).length).toBeGreaterThan(4);
  });
});

describe('breakouts', () => {
  it('hidden gems stay hidden until they break out; outplaying starters can break out', async () => {
    const { breakOut, breakoutChance, makeGenerational, outplaying } = await import('./breakout');
    const { estimatedPotential } = await import('./progression');
    const { Rng } = await import('./rng');
    const l = createLeague(71, 0);
    const rng = Rng.fromSeed(5);
    // Gems exist in the class and among young players, and the scouted ceiling ignores them.
    expect(l.draftClass.some((p) => p.gem)).toBe(true);
    const p = teamPlayers(l, 3).filter((x) => x.age <= 25 && x.yearsPro >= 1 && x.yearsPro <= 4 && x.ovr >= 62 && x.ovr <= 72 && x.breakout === undefined)[0];
    p.gem = 20;
    const seenBefore = estimatedPotential(p);
    expect(seenBefore).toBeLessThanOrEqual(Math.max(p.ovr, p.pot + 16));
    expect(breakoutChance(p, false)).toBeGreaterThan(0.25);
    const before = p.ovr;
    const dev = p.dev;
    breakOut(l, p, rng, l.season, true);
    expect(p.ovr - before).toBeGreaterThanOrEqual(13);
    expect(p.gem).toBeUndefined();
    expect(p.breakout).toBe(l.season);
    expect(['Normal', 'Star', 'Superstar', 'X-Factor'].indexOf(p.dev)).toBeGreaterThan(['Normal', 'Star', 'Superstar', 'X-Factor'].indexOf(dev));
    expect(l.news[0].text).toMatch(/^Breakout/);
    expect(breakoutChance(p, true)).toBe(0); // only once

    // Generational prospects are visible: X-Factor and an elite ceiling.
    const g = l.draftClass[0];
    makeGenerational(rng, g);
    expect(g.dev).toBe('X-Factor');
    expect(g.pot).toBeGreaterThanOrEqual(97);

    // After a season, some starters are flagged as outplaying their rating.
    simToEndOfRegularSeason(l);
    const hot = outplaying(l, l.season);
    expect(hot.size).toBeGreaterThan(3);
    for (const id of hot) expect(l.players[id].stats[l.season].gs!).toBeGreaterThanOrEqual(6);
  });
});

describe('draft depth', () => {
  it('medical flags appear at the combine, interviews reveal personality, the trade-up calculator finds an accepted package', async () => {
    const { medicalKnown, interviewProspect, personalityKnown, interviewsLeft, tradeUpQuote } = await import('./draftDepth');
    const { prospectValue } = await import('./draft');
    const { runCombine } = await import('./scouting');
    const { CONFIG } = await import('../config');
    const l = createLeague(81, 0);
    const flagged = l.draftClass.filter((p) => p.medical);
    expect(flagged.length / l.draftClass.length).toBeGreaterThan(0.03);
    expect(flagged.length / l.draftClass.length).toBeLessThan(0.12);
    expect(flagged.some(medicalKnown)).toBe(false);
    const before = prospectValue(flagged[0]);
    runCombine(l);
    expect(flagged.every(medicalKnown)).toBe(true);
    expect(prospectValue(flagged[0])).toBeLessThan(before);

    const p = l.draftClass[5];
    expect(personalityKnown(l, p)).toBe(false);
    expect(interviewProspect(l, p.id).ok).toBe(true);
    expect(personalityKnown(l, p)).toBe(true);
    expect(interviewProspect(l, p.id).ok).toBe(false);
    for (let i = 10; interviewsLeft(l) > 0; i++) interviewProspect(l, l.draftClass[i].id);
    expect(interviewProspect(l, l.draftClass[60].id).ok).toBe(false);
    expect(l.scouting.interviews!.length).toBe(CONFIG.draftDepth.interviews);

    // Trade up into a pick about ten spots ahead of my first.
    const mine = l.picks.filter((x) => x.owner === l.userTeamId && x.season === l.draftYear && x.round === 1)[0];
    const order = (await import('./picks')).pickSlot;
    const target = l.picks.filter((x) => x.season === l.draftYear && x.owner !== l.userTeamId && x.round === 1).sort((a, b) => Math.abs(order(l, a) - (order(l, mine) - 8)) - Math.abs(order(l, b) - (order(l, mine) - 8)))[0];
    const q = tradeUpQuote(l, target.id)!;
    expect(q.accept).toBe(true);
    expect(q.give.length).toBeGreaterThanOrEqual(2);
    expect(q.value).toBeGreaterThanOrEqual(q.targetValue * 0.95);
  });
});

describe('storylines', () => {
  it('posts a few headlines a week about streaks, rivals, hot seats and contract years', async () => {
    const { streak } = await import('./storylines');
    const l = createLeague(81, 6);
    simToEndOfRegularSeason(l);
    const stories = l.news.filter((n) => n.kind === 'story' && n.season === l.season);
    expect(stories.length).toBeGreaterThan(20);
    const perWeek = new Map<number, number>();
    for (const s of stories) if (!/^Breakout|^A rivalry is born/.test(s.text)) perWeek.set(s.week, (perWeek.get(s.week) ?? 0) + 1);
    expect(Math.max(...perWeek.values())).toBeLessThanOrEqual(4);
    expect(stories.some((s) => /straight|perfect|winless/.test(s.text))).toBe(true);
    expect(stories.some((s) => /^Rivalry:/.test(s.text))).toBe(true);
    expect(stories.some((s) => /^Contract year|^Hot seat/.test(s.text))).toBe(true);
    // No story is told twice.
    expect(new Set(stories.map((s) => s.text)).size).toBe(stories.length);
    for (const t of l.teams) expect(Math.abs(streak(l, t.id))).toBeLessThanOrEqual(17);
  });
});

describe('auto-manage', () => {
  it('fills the roster, uses IR and re-signs for me when turned on; news is counted', async () => {
    const { releasePlayer } = await import('./contracts');
    const { expiringPlayers } = await import('./offseason');
    const { simToSeasonEnd } = await import('./season');
    const { postNews } = await import('./news');
    const l = createLeague(91, 4);
    simToEndOfRegularSeason(l); // through Week 18
    const n0 = l.newsCount ?? 0;
    postNews(l, { season: l.season, week: l.week, text: 'test' });
    expect(l.newsCount).toBe(n0 + 1);

    const l2 = createLeague(92, 4);
    while (l2.phase === 'preseason') advance(l2);
    l2.auto = { resign: true, ir: true, fill: true, cutdown: true };
    // Release down to 40, and give a starter a long injury.
    const roster = teamPlayers(l2, 4).sort((a, b) => a.ovr - b.ovr);
    for (const p of roster.slice(0, roster.length - 40)) releasePlayer(l2, p);
    const hurt = teamPlayers(l2, 4).sort((a, b) => b.ovr - a.ovr)[0];
    hurt.injury = { weeks: 12, desc: 'Torn hamstring', lo: 10, hi: 14 };
    advance(l2);
    expect(hurt.ir).toBeTruthy();
    expect(teamPlayers(l2, 4).length).toBeGreaterThanOrEqual(46);

    simToSeasonEnd(l2);
    advance(l2); // to Re-Sign Players
    expect(l2.phase).toBe('resign');
    const exp = expiringPlayers(l2, 4).filter((p) => p.ovr >= 78 && p.age <= 29);
    advance(l2);
    expect(l2.phase).toBe('freeAgency');
    if (exp.length) expect(exp.some((p) => p.teamId === 4)).toBe(true);
  });
});

describe('game management', () => {
  it('real coaches carry measured tendencies; aggressive teams go for it more; overrides apply', async () => {
    const { coachTendencies, gamePlanValues, goForItChance, teamHc } = await import('./strategy');
    const { teamSeasonStats } = await import('./teamStats');
    const l = createLeague(61, 0);
    const by = (abbr: string) => l.teams.find((t) => t.abbr === abbr)!;
    // Dan Campbell (DET) and Ben Johnson (CHI) go for it more than an average coach; Jim Harbaugh (LAC) less.
    expect(coachTendencies(teamHc(l, by('DET'))).fourth).toBeGreaterThan(1.15);
    expect(coachTendencies(teamHc(l, by('CHI'))).fourth).toBeGreaterThan(1.05);
    expect(coachTendencies(teamHc(l, by('LAC'))).fourth).toBeLessThan(0.8);
    expect(goForItChance(1, 35, 1)).toBeGreaterThan(0.8);
    expect(goForItChance(1, 35, 1.3)).toBeGreaterThan(goForItChance(1, 35, 0.7));
    expect(goForItChance(8, 70, 1.3)).toBeLessThan(0.05);
    // Overrides: half the league very aggressive, half very conservative.
    for (const t of l.teams) t.strategy = { fourth: t.id % 2 ? 'Very aggressive' : 'Very conservative', rb: 'Committee' };
    expect(gamePlanValues(l, l.teams[1]).fourth).toBe(CONFIG.strategy.fourth['Very aggressive']);
    simToEndOfRegularSeason(l);
    const st = teamSeasonStats(l);
    const rate = (odd: number) => {
      const s = st.filter((x) => x.teamId % 2 === odd);
      return s.reduce((a, x) => a + x.fourthGo, 0) / s.reduce((a, x) => a + x.fourthExp, 0);
    };
    expect(rate(1)).toBeGreaterThan(rate(0) + 0.3);
    expect(st.reduce((a, x) => a + x.fourthAtt, 0) / 32).toBeGreaterThan(12);
  });
});

describe('free agency signings log', () => {
  it('records every signing with the new team, old team, contract and when', async () => {
    const { simToSeasonEnd, simOffseasonUntil } = await import('./season');
    const { offseasonStage } = await import('./offseason');
    const l = createLeague(73, 2);
    simToSeasonEnd(l);
    simOffseasonUntil(l, (x) => offseasonStage(x) >= 5); // through all three free agency days
    const s = (l.signings ?? []).filter((x) => x.season === l.season);
    expect(s.length).toBeGreaterThan(60);
    expect(s.some((x) => x.when.startsWith('Frenzy hour'))).toBe(true);
    expect(s.some((x) => x.when === 'Day 2' || x.when === 'Day 3')).toBe(true);
    // Most veterans came from another team, and the log matches the player's new deal.
    expect(s.filter((x) => x.from !== null && x.from !== x.teamId).length).toBeGreaterThan(s.length / 3);
    for (const x of s.slice(0, 20)) {
      expect(x.total).toBeGreaterThanOrEqual(x.gtd);
      expect(x.apy).toBeGreaterThan(0);
    }
  });
});
