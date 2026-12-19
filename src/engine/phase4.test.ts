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
