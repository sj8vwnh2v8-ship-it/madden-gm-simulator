import { it } from 'vitest';
import { createLeague } from '../engine/league';
import { advance, simOffseason, simToEndOfRegularSeason, cutToMax } from '../engine/season';
import { teamCapSpace, teamPlayers } from '../engine/contracts';
it('long', () => {
  const l = createLeague(8, 0);
  console.log('start top22', (l.teams.map((t) => teamPlayers(l, t.id).sort((a, b) => b.ovr - a.ovr).slice(0, 22).reduce((s, p) => s + p.ovr, 0) / 22).reduce((a, b) => a + b) / 32).toFixed(1));
  for (let y = 0; y < 8; y++) {
    cutToMax(l, l.teams[0]);
    simToEndOfRegularSeason(l); while (l.phase !== 'seasonEnd') advance(l); simOffseason(l);
    const sizes = l.teams.map((t) => teamPlayers(l, t.id).length);
    const neg = l.teams.filter((t) => teamCapSpace(l, t) < 0).map((t) => t.abbr);
    const ovr = l.teams.map((t) => { const r = teamPlayers(l, t.id).sort((a, b) => b.ovr - a.ovr).slice(0, 22); return r.reduce((s, p) => s + p.ovr, 0) / 22; });
    console.log(l.season, 'KB', Math.round(JSON.stringify(l).length / 1024), 'players', Object.keys(l.players).length, 'size', Math.min(...sizes), Math.max(...sizes), 'overcap', neg.join(','), 'top22 avg', (ovr.reduce((a, b) => a + b) / 32).toFixed(1), 'champ', l.teams[l.history.at(-1)!.champion!].abbr);
  }
});
