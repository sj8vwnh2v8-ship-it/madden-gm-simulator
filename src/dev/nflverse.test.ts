import { it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createLeague } from '../engine/league';
import { importRosterCsv } from '../engine/rosterCsv';
import { withRng } from '../engine/season';
import { teamPlayers } from '../engine/contracts';

// Imports a local nflverse roster file: ROSTER_FILE=path CALIBRATE=1 npx vitest run src/dev/nflverse.test.ts
it('nflverse import', () => {
  const path = process.env.ROSTER_FILE;
  if (!path) return;
  const l = createLeague(3, 0);
  const r = withRng(l, (rng) => importRosterCsv(l, readFileSync(path, 'utf8'), rng));
  console.log({ ...r, errors: r.errors.slice(0, 10), nErrors: r.errors.length });
  const find = (n: string) => Object.values(l.players).find((p) => `${p.first} ${p.last}`.startsWith(n));
  for (const n of ['Kenneth Walker', 'Jalen Hurts', 'Aaron Rodgers', 'Josh Allen']) {
    const p = find(n);
    console.log(n, p && `${p.pos} ${p.ovr} age ${p.age} ${p.teamId !== null ? l.teams[p.teamId].abbr : 'FA'}`);
  }
  console.log('roster sizes', Math.min(...l.teams.map((t) => teamPlayers(l, t.id).length)), Math.max(...l.teams.map((t) => teamPlayers(l, t.id).length)));
});
