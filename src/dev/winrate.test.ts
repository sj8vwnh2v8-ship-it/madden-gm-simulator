import { it } from 'vitest';
import { createLeague } from '../engine/league';
import { simulateGame } from '../engine/sim';
import { Rng } from '../engine/rng';
import { buildLineup } from '../engine/depth';
import { computeOvr } from '../engine/ratings';
import { teamPlayers } from '../engine/contracts';
import type { Game, League } from '../engine/types';
const shift = (l: League, t: number, d: number) => { for (const p of teamPlayers(l, t)) { p.attrs = p.attrs.map((a) => Math.max(1, Math.min(99, a + d))); p.ovr = computeOvr(p.pos, p.attrs); } };
const ovr = (l: League, t: number) => { const x = buildLineup(l, l.teams[t]).all; return x.reduce((s, p) => s + p.ovr, 0) / x.length; };
it('sweep', () => {
  for (const d of [0, 1, 2, 3]) {
    const league = createLeague(99, 0); league.settings.injuries = false;
    shift(league, 2, d); shift(league, 3, -d);
    const rng = Rng.fromSeed(5); let w = 0; const n = 600;
    for (let i = 0; i < n; i++) { const h = i % 2 ? 2 : 3; const g: Game = { id: i, season: 2026, week: 1, home: h, away: 5 - h, played: false }; simulateGame(league, g, rng); const m = h === 2 ? g.hs! - g.as! : g.as! - g.hs!; w += m > 0 ? 1 : m === 0 ? 0.5 : 0; }
    console.log(`d=${d} gap=${(ovr(league, 2) - ovr(league, 3)).toFixed(1)} win=${(w / n * 100).toFixed(1)}`);
  }
});
