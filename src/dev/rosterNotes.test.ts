import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { createLeague } from '../engine/league';
import { practiceSquad, teamPlayers } from '../engine/contracts';
import { injuredReserve } from '../engine/injury';
import { parseRosterCsv } from '../engine/rosterCsv';
import { TEAM_ROSTER_CSV } from '../data/rosters';
import { POSITIONS } from '../engine/types';

// Writes docs/ROSTER_NOTES.md: per team, the real players in the data file and the slots
// filled with generated players. Run: CALIBRATE=1 npx vitest run src/dev/rosterNotes.test.ts
it('roster notes', () => {
  const l = createLeague(1, 0);
  const lines: string[] = [];
  let totalReal = 0;
  let totalGen = 0;
  const rows: string[] = [];
  for (const t of [...l.teams].sort((a, b) => a.abbr.localeCompare(b.abbr))) {
    const file = parseRosterCsv(TEAM_ROSTER_CSV[t.abbr], t.abbr).rows;
    const active = teamPlayers(l, t.id);
    const ps = practiceSquad(l, t.id);
    const gen = active.filter((p) => !p.real);
    const genPs = ps.filter((p) => !p.real);
    totalReal += active.length - gen.length + ps.length - genPs.length + injuredReserve(l, t.id).length;
    totalGen += gen.length + genPs.length;
    const byPos = POSITIONS.map((pos) => [pos, gen.filter((p) => p.pos === pos).length] as const).filter(([, n]) => n > 0);
    const ir = injuredReserve(l, t.id).length;
    const dropped = file.length - (active.length - gen.length) - (ps.length - genPs.length) - ir;
    rows.push(`| ${t.abbr} | ${active.length - gen.length} | ${ir} | ${gen.length} | ${byPos.map(([pos, n]) => (n > 1 ? `${pos} ×${n}` : pos)).join(', ') || '-'} | ${genPs.length} |${dropped > 0 ? ` ${dropped} real player(s) released to make room for a missing position` : ''}`);
  }
  lines.push(
    '# Roster notes',
    '',
    'Generated from `src/data/rosters/*.csv` by `CALIBRATE=1 npx vitest run src/dev/rosterNotes.test.ts`.',
    '',
    'The team files follow the nflverse 2026 Week 1 roster file: every player on each 53-man roster plus each team\'s reserve lists',
    '(injured reserve, PUP, NFI, suspended), with team, position, age and experience from that file. Ratings, dev traits and contracts',
    'are approximate: players already in the earlier data kept theirs, the rest (mostly 2026 rookies and depth signings) are estimated',
    'from draft slot and experience. Rebuild from a newer file with',
    '`ROSTER_FILE=path CALIBRATE=1 npx vitest run src/dev/rebuildRosters.test.ts`. **Not included:**',
    '- Practice squads: the file has none, so all 16 practice squad spots per team are generated.',
    '- Reserve-list players start on IR with an estimated return date (the file doesn\'t say how long they are out).',
    '',
    'Every slot not covered by a real player is filled with a **generated player** (made-up name, ratings set for the depth slot',
    'and shifted by the strength of the team\'s real core). Generated names change with every new game, so this file lists the',
    'positions they fill. Edit a team file, or export/import rosters in Settings, to replace them.',
    '',
    `League total: ${totalReal} real players and ${totalGen} generated (including ${32 * 16} generated practice squad players).`,
    '',
    '| Team | Real on 53 | Reserve lists | Generated on 53 | Generated positions (53-man roster) | Generated PS |',
    '|---|---|---|---|---|---|',
    ...rows,
    '',
    '## Known gaps and approximations',
    '',
    '- Ratings: about 60 star and rookie overalls match the published Madden NFL 27 launch ratings (docs/ratings/madden27-confirmed.txt, applied with `python3 src/dev/applyRatings.py docs/ratings/madden27-confirmed.txt`). The rest are estimates in the same spirit; rookies are estimated from draft slot on the Madden 27 rookie scale.',
    '- Contracts: salary per year, length, first season and signing bonus are approximate. Rows without a contract use the rookie scale (if drafted in the last 4 years) or an estimated market deal.',
    '- Draft slot numbers are approximate and only used for rookie-scale salaries.',
    '- The file lists 3-4 edge rushers as OLB and generic DE/T/G/S spots; the game moves them to LE/RE, LT/RT, LG/RG and FS/SS to fill both sides.',
    '- A position the file leaves empty (a team with no long snapper, say) gets a generated player, and the weakest real player at the deepest position is released to keep 53.',
    '',
  );
  writeFileSync('docs/ROSTER_NOTES.md', lines.join('\n'));
});
