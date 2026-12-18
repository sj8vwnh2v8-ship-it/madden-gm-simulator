import { it } from 'vitest';
import { createLeague } from '../engine/league';
import { advance, simToSeasonEnd } from '../engine/season';
import { expiringPlayers, testMarketChance, teamMovesOn, wantsToTestMarket } from '../engine/offseason';
import { teamPlayers, teamCapSpace } from '../engine/contracts';

it('why stars leave', () => {
  const l = createLeague(5, 0);
  simToSeasonEnd(l);
  advance(l);
  const exp = l.teams.flatMap((t) => expiringPlayers(l, t.id)).filter((p) => p.ovr >= 80);
  const all = l.teams.flatMap((t) => teamPlayers(l, t.id));
  console.log('expiring 80+:', exp.length, 'of', all.filter((p) => p.ovr >= 80).length, '| expiring all', l.teams.flatMap((t) => expiringPlayers(l, t.id)).length, 'of', all.length);
  console.log('wants to test:', exp.filter((p) => wantsToTestMarket(l, p)).length, 'avg chance', (exp.reduce((s, p) => s + testMarketChance(l, p), 0) / exp.length).toFixed(2));
  console.log('moves on:', exp.filter((p) => teamMovesOn(l, p, teamPlayers(l, p.teamId!), false)).length);
  const space = l.teams.map((t) => Math.round(teamCapSpace(l, t) / 1000));
  console.log('cap space at resign ($M):', space.sort((a, b) => a - b).join(' '));
  advance(l);
  const left = exp.filter((p) => p.teamId === null);
  console.log('80+ expiring who reached FA:', left.length);
});
