import { it } from 'vitest';
import { createLeague } from '../engine/league';
import { advance, simOffseason, simToEndOfRegularSeason, cutToMax } from '../engine/season';
import { teamRating } from '../engine/teamRating';
import { buildLineup } from '../engine/depth';
import { computeRecords } from '../engine/standings';
// Consecutive seasons: per season, rank teams by preseason rating; track wins of top 4 / bottom 4.
it('spread', () => {
  const N = Number(process.env.N ?? 10);
  const l = createLeague(Number(process.env.SEED ?? 7), 0);
  const top: number[] = [], bot: number[] = [], sds: number[] = [];
  const xs: number[] = [], ys: number[] = [];
  for (let y = 0; y < N; y++) {
    cutToMax(l, l.teams[0]);
    const r = l.teams.map((t) => teamRating(l, t));
    const mean = r.reduce((a, b) => a + b) / 32;
    sds.push(Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / 32));
    simToEndOfRegularSeason(l);
    const recs = computeRecords(l);
    const w = l.teams.map((t) => recs.get(t.id)!.w + recs.get(t.id)!.t / 2);
    const order = [...l.teams.keys()].sort((a, b) => r[b] - r[a]);
    top.push(...order.slice(0, 4).map((i) => w[i])); bot.push(...order.slice(-4).map((i) => w[i]));
    l.teams.forEach((_, i) => { xs.push(r[i] - mean); ys.push(w[i]); });
    const st = l.teams.flatMap((t) => buildLineup(l, t).all.slice(0, 24).map((p) => p.ovr));
    const qbs = l.teams.map((t) => buildLineup(l, t).QB.ovr);
    const sd = (a: number[]) => { const m = a.reduce((x, y) => x + y) / a.length; return `${m.toFixed(1)}±${Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length).toFixed(1)}`; };
    console.log(`yr ${l.season} rating ${mean.toFixed(1)} sd ${sds.at(-1)!.toFixed(2)} starters ${sd(st)} QBs ${sd(qbs)}`);
    if (y === 0 || y === N - 1) console.log(`season ${l.season}: ratings ${Math.min(...r).toFixed(1)}..${Math.max(...r).toFixed(1)} sd ${sds.at(-1)!.toFixed(2)}`, order.slice(0, 4).map((i) => `${l.teams[i].abbr}:${r[i].toFixed(1)}/${w[i]}`).join(' '), '|', order.slice(-4).map((i) => `${l.teams[i].abbr}:${r[i].toFixed(1)}/${w[i]}`).join(' '));
    while (l.phase !== 'seasonEnd') advance(l);
    simOffseason(l);
  }
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const mx = avg(xs), my = avg(ys);
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const corr = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / Math.sqrt(xs.reduce((s, x) => s + (x - mx) ** 2, 0) * ys.reduce((s, y) => s + (y - my) ** 2, 0));
  console.log(`top4 avg wins ${avg(top).toFixed(2)} bottom4 ${avg(bot).toFixed(2)} avg sd ${avg(sds).toFixed(2)} wins per rating pt ${slope.toFixed(2)} corr ${corr.toFixed(2)}`);
});
