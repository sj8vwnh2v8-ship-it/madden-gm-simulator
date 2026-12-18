import { it } from 'vitest';
import { createLeague } from '../engine/league';
import { advance, simToSeasonEnd, stageLabel } from '../engine/season';
import { autoResignUser } from '../engine/offseason';
import { teamCapSpace, teamPlayers } from '../engine/contracts';

it('offseason profile', () => {
  const l = createLeague(5, 0);
  let t = performance.now();
  simToSeasonEnd(l);
  const before = new Map(Object.values(l.players).filter((p) => p.ovr >= 80 && p.teamId !== null).map((p) => [p.id, p.teamId]));
  console.log('season', Math.round(performance.now() - t));
  for (let i = 0; i < 40 && l.phase !== 'preseason'; i++) {
    const label = stageLabel(l) || l.phase;
    if (l.phase === 'resign') autoResignUser(l);
    t = performance.now();
    if (l.phase === 'freeAgency') {
      const fa = Object.values(l.players).filter((p) => p.teamId === null && !p.retired && p.yearsPro > 0).sort((a, b) => b.ovr - a.ovr);
      console.log('  FA pool before day', l.fa!.day, ': 80+', fa.filter((p) => p.ovr >= 80).length, '75-79', fa.filter((p) => p.ovr >= 75 && p.ovr < 80).length, '70-74', fa.filter((p) => p.ovr >= 70 && p.ovr < 75).length);
    }
    advance(l);
    const fa = Object.values(l.players).filter((p) => p.teamId === null && !p.retired);
    console.log(label, '->', l.phase, l.fa?.day ?? '', Math.round(performance.now() - t), 'ms; FAs', fa.length, 'top FA', fa.sort((a, b) => b.ovr - a.ovr).slice(0, 5).map((p) => p.ovr).join(','), 'overcap', l.teams.filter((x) => teamCapSpace(l, x) < 0).length, 'roster', Math.min(...l.teams.map((x) => teamPlayers(l, x.id).length)), Math.max(...l.teams.map((x) => teamPlayers(l, x.id).length)));
  }
  const moved = [...before].filter(([id, t]) => l.players[id] && !l.players[id].retired && l.players[id].teamId !== t);
  console.log('80+ players who changed teams:', moved.length, 'of', before.size);
  console.log(moved.slice(0, 25).map(([id, t]) => { const p = l.players[id]; return `${p.pos} ${p.first} ${p.last} ${p.ovr}: ${l.teams[t!].abbr} -> ${p.teamId === null ? 'FA' : l.teams[p.teamId].abbr}`; }).join('\n'));
  console.log(l.news.filter((n) => /let|won't re-sign|couldn't fit|tag/.test(n.text)).slice(0, 15).map((n) => n.text).join('\n'));
  console.log(l.news.slice(0, 30).map((n) => n.text).join('\n'));
  const fa = Object.values(l.players).filter((p) => p.teamId === null && !p.retired).sort((a, b) => b.ovr - a.ovr).slice(0, 8);
  console.log(fa.map((p) => `${p.pos} ${p.last} ${p.ovr} age ${p.age} yp ${p.yearsPro}`).join('\n'));
});
