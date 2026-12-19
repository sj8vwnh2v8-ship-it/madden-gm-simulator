import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { advance, simToEndOfRegularSeason, userSeasonResult } from './season';
import { headToHead, teamSeasonStats } from './teamStats';

describe('weekly honors and season recap data', () => {
  it('posts Players of the Week, milestones and playoff results', () => {
    const l = createLeague(11, 0);
    simToEndOfRegularSeason(l);
    const potw = l.news.filter((n) => /Players of the Week/.test(n.text));
    expect(potw.length).toBe(18);
    expect(potw[0].kind).toBe('award');
    const honored = Object.values(l.players).filter((p) => p.potw?.[l.season]);
    const total = honored.reduce((s, p) => s + p.potw![l.season], 0);
    expect(total).toBe(18 * 4);
    expect(l.news.some((n) => n.kind === 'record' && /reaches 5,000 passing yards|reaches 1,500 rushing yards|reaches 15 sacks|reaches 1,500 receiving yards|this season/.test(n.text))).toBe(true);
    const withStats = Object.values(l.players).filter((p) => p.stats[l.season]?.gp);
    expect(withStats.every((p) => (p.statTeams?.[l.season]?.length ?? 0) >= 1)).toBe(true);
    const onTeam = withStats.filter((p) => p.teamId !== null && p.statTeams![l.season].length === 1);
    expect(onTeam.filter((p) => p.statTeams![l.season][0] === p.teamId).length / onTeam.length).toBeGreaterThan(0.97);
    const ts = teamSeasonStats(l);
    expect(ts.every((t) => t.gp === 17)).toBe(true);
    const avgPts = ts.reduce((s, t) => s + t.pf, 0) / (32 * 17);
    expect(avgPts).toBeGreaterThan(17);
    expect(avgPts).toBeLessThan(28);
    expect(ts.reduce((s, t) => s + t.turnovers, 0)).toBe(ts.reduce((s, t) => s + t.takeaways, 0));
    // division rivals met twice
    const div = l.teams.find((t) => t.id !== 0 && t.conf === l.teams[0].conf && t.div === l.teams[0].div)!;
    const [w, lo, ti] = headToHead(l, 0, div.id);
    expect(w + lo + ti).toBe(2);
    expect(headToHead(l, div.id, 0)).toEqual([lo, w, ti]);
    while (l.phase === 'playoffs' || l.phase === 'regular') advance(l);
    const h = l.history.at(-1)!;
    expect(Object.keys(h.playoffs!)).toHaveLength(14);
    expect(h.playoffs![h.champion!]).toBe('Won Super Bowl');
    expect(h.playoffs![h.runnerUp!]).toBe('Lost Super Bowl');
    // the Home banner agrees with the playoff results for every team
    for (const t of l.teams) {
      l.userTeamId = t.id;
      const r = userSeasonResult(l)!;
      const ended = h.playoffs![t.id];
      if (!ended) expect(r.kind).toBe('missed');
      else if (ended === 'Won Super Bowl') expect(r.kind).toBe('champ');
      else expect(r.kind === 'out' && `Lost ${r.round}`).toBe(ended);
    }
    l.userTeamId = h.userTeamId;
    const atEnd = userSeasonResult(l);
    while (l.phase === 'seasonEnd') advance(l);
    expect(l.phase).toBe('resign');
    expect(userSeasonResult(l)?.kind).toBe(atEnd!.kind);
  });
});
