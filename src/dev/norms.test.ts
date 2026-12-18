import { it } from 'vitest';
import { createLeague } from '../engine/league';
import { simToEndOfRegularSeason } from '../engine/season';
import type { StatKey } from '../engine/types';
const QBS = ['Lamar Jackson', 'Josh Allen', 'Jalen Hurts', 'Jayden Daniels', 'Patrick Mahomes', 'Jared Goff', 'Matthew Stafford', 'Joe Burrow'];
const KEYS: StatKey[] = ['py', 'ptd', 'pint', 'ry', 'rtd', 'ra', 'rec', 'recy', 'rectd', 'sacks', 'dint', 'tk', 'fgm'];
it('norms', () => {
  const N = Number(process.env.N ?? 3);
  const lead: Record<string, number[]> = {};
  const qb: Record<string, string[]> = {};
  for (let s = 0; s < N; s++) {
    const l = createLeague(500 + s, 0);
    simToEndOfRegularSeason(l);
    const tg = l.games.filter((g) => g.played).length * 2;
    const sum = (k: StatKey) => Object.values(l.players).reduce((a, p) => a + (p.stats[l.season]?.[k] ?? 0), 0) / tg;
    console.log(`per team-game: FGA ${sum('fga').toFixed(2)} FGM ${sum('fgm').toFixed(2)} TD ${(sum('rtd') + sum('rectd') + sum('dtd')).toFixed(2)} rushYds ${sum('ry').toFixed(0)} rushAtt ${sum('ra').toFixed(1)} passAtt ${sum('pa').toFixed(1)} tk ${sum('tk').toFixed(1)} int ${sum('dint').toFixed(2)}`);
    const ps = Object.values(l.players);
    for (const k of KEYS) { const v = ps.map((p) => p.stats[l.season]?.[k] ?? 0).sort((a, b) => b - a); (lead[k] ??= []).push(v[0], v[4], v[9]); }
    for (const n of QBS) { const p = ps.find((x) => `${x.first} ${x.last}` === n)!; const st = p.stats[l.season] ?? {}; (qb[n] ??= []).push(`${st.ra ?? 0}-${st.ry ?? 0}-${st.rtd ?? 0}(${st.gp ?? 0}g)`); }
  }
  for (const k of KEYS) { const v = lead[k]; const avg = (i: number) => (v.filter((_, j) => j % 3 === i).reduce((a, b) => a + b, 0) / N).toFixed(0); console.log(`${k.padEnd(6)} #1 ${avg(0)} #5 ${avg(1)} #10 ${avg(2)}`); }
  for (const n of QBS) console.log(n.padEnd(18), qb[n].join('  '));
});
