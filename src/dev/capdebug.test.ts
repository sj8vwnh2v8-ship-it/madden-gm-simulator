import { it } from 'vitest';
import { createLeague } from '../engine/league';
import { simToSeasonEnd, advance, isOffseason } from '../engine/season';
import { autoResignUser } from '../engine/offseason';
import { teamCapSpace, teamPlayers, teamPayroll, capHit, practiceSquad } from '../engine/contracts';

it('cap debug', () => {
  const l = createLeague(2026, 7);
  simToSeasonEnd(l);
  advance(l);
  const phi = l.teams.find((t) => t.abbr === 'PHI')!;
  const show = (tag: string) => console.log(tag, l.phase, 'space', teamCapSpace(l, phi), 'payroll', teamPayroll(l, phi.id, l.season), 'dead', phi.deadMoney[l.season] ?? 0, 'roll', phi.rollover[l.season] ?? 0, 'roster', teamPlayers(l, phi.id).length, 'ps', practiceSquad(l, phi.id).length);
  show('start');
  while (isOffseason(l)) {
    if (l.phase === 'resign') autoResignUser(l);
    advance(l);
    show('after');
  }
  const top = teamPlayers(l, phi.id).sort((a, b) => capHit(b, l.season) - capHit(a, l.season)).slice(0, 12);
  console.log(top.map((p) => `${p.pos} ${p.last} ${p.ovr} hit ${capHit(p, l.season)} restr ${p.contract?.restructured} tag ${p.contract?.tag ?? ''} yrs ${p.contract?.years.map((y) => y.season + ':' + y.base + '/' + y.proration + (y.void ? 'v' : '')).join(',')}`).join('\n'));
});
