import { it } from 'vitest';
import { createLeague } from '../engine/league';
import { simToEndOfRegularSeason } from '../engine/season';

it('calibrate', () => {
  const t0 = Date.now();
  const league = createLeague(Number(process.env.SEED ?? 42), 0);
  if (process.env.NOWEAR) league.settings.wearAndTear = false;
  const t1 = Date.now();
  simToEndOfRegularSeason(league);
  const t2 = Date.now();
  const boxes = Object.values(league.boxScores);
  const n = boxes.length * 2;
  let pts = 0, yds = 0, pass = 0, rush = 0, att = 0, ra = 0, sk = 0, to = 0, cmp = 0, plays = 0, ints = 0;
  for (const g of league.games.filter((g) => g.played)) pts += g.hs! + g.as!;
  for (const b of boxes) for (const t of [b.team.home, b.team.away]) {
    yds += t.yards; pass += t.passYds; rush += t.rushYds; att += t.passAtt; ra += t.rushAtt; sk += t.sacked; to += t.turnovers; cmp += t.passCmp; plays += t.plays;
  }
  for (const b of boxes) for (const l of Object.values(b.players)) ints += l.pint ?? 0;
  const inj = boxes.reduce((s, b) => s + b.injuries.length, 0);
  const ot = league.games.filter((g) => g.ot).length;
  const ties = league.games.filter((g) => g.played && g.hs === g.as).length;
  console.log(JSON.stringify({ create: t1 - t0, season: t2 - t1, ppg: pts / n, yds: yds / n, pass: pass / n, rush: rush / n, att: att / n, ra: ra / n, cmpPct: cmp / att, sacks: sk / n, to: to / n, ints: ints / n, plays: plays / n, inj: inj / boxes.length, ot, ties }));
  // records spread
  const w = league.teams.map((t) => league.games.filter((g) => g.played && ((g.home === t.id && g.hs! > g.as!) || (g.away === t.id && g.as! > g.hs!))).length);
  console.log('wins', w.join(' '));
});
