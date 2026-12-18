import { it } from 'vitest';
import { createLeague } from '../engine/league';
import { simToEndOfRegularSeason, cutToMax } from '../engine/season';
import { teamRating } from '../engine/teamRating';
import { computeRecords } from '../engine/standings';
import { Rng } from '../engine/rng';
// Same opening league, N independent regular seasons: average wins by team vs rating.
it('repeat', () => {
  const N = Number(process.env.N ?? 20);
  const base = createLeague(Number(process.env.SEED ?? 7), 0);
  cutToMax(base, base.teams[0]);
  const r = base.teams.map((t) => teamRating(base, t));
  const json = JSON.stringify(base);
  const wins = new Array(32).fill(0);
  const gaps: Record<string, [number, number]> = {};
  for (let s = 0; s < N; s++) {
    const l = JSON.parse(json); l.rng = Rng.fromSeed(1000 + s).state;
    simToEndOfRegularSeason(l);
    for (const g of l.games) { if (g.round || g.hs === undefined) continue; const d = r[g.home] - r[g.away]; const fav = d >= 0 ? g.home : g.away; const gap = Math.abs(d); const k = gap < 2 ? '0-2' : gap < 4 ? '2-4' : gap < 6 ? '4-6' : gap < 8 ? '6-8' : '8+'; const m = fav === g.home ? g.hs - g.as : g.as - g.hs; gaps[k] ??= [0, 0]; gaps[k][0] += m > 0 ? 1 : m === 0 ? 0.5 : 0; gaps[k][1]++; }
    const recs = computeRecords(l);
    l.teams.forEach((t: { id: number }, i: number) => { wins[i] += (recs.get(t.id)!.w + recs.get(t.id)!.t / 2) / N; });
  }
  const order = [...r.keys()].sort((a, b) => r[b] - r[a]);
  const mean = r.reduce((a, b) => a + b) / 32;
  console.log(`sd ${Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / 32).toFixed(2)}`);
  console.log(order.map((i) => `${base.teams[i].abbr} ${r[i].toFixed(1)} ${wins[i].toFixed(1)}`).join('\n'));
  console.log(Object.entries(gaps).sort().map(([k, [w, n]]) => `${k}: ${(w / n * 100).toFixed(1)}% n=${n}`).join(' | '));
  const avg = (a: number[]) => a.reduce((x, y) => x + y) / a.length;
  console.log(`top4 ${avg(order.slice(0, 4).map((i) => wins[i])).toFixed(2)} bottom4 ${avg(order.slice(-4).map((i) => wins[i])).toFixed(2)}`);
});
