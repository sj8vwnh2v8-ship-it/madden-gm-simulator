import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { createLeague } from '../engine/league';
import { practiceSquad, teamPlayers } from '../engine/contracts';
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
    totalReal += active.length - gen.length + ps.length - genPs.length;
    totalGen += gen.length + genPs.length;
    const byPos = POSITIONS.map((pos) => [pos, gen.filter((p) => p.pos === pos).length] as const).filter(([, n]) => n > 0);
    const dropped = file.length - (active.length - gen.length) - (ps.length - genPs.length);
    rows.push(`| ${t.abbr} | ${active.length - gen.length} | ${gen.length} | ${byPos.map(([pos, n]) => (n > 1 ? `${pos} ×${n}` : pos)).join(', ') || '-'} | ${genPs.length} |${dropped > 0 ? ` ${dropped} real player(s) moved off the 53 by roster limits` : ''}`);
  }
  lines.push(
    '# Roster notes',
    '',
    'Generated from `src/data/rosters/*.csv` by `CALIBRATE=1 npx vitest run src/dev/rosterNotes.test.ts`.',
    '',
    'The team files list the real players I know of on each roster, with approximate ratings, ages, experience and contracts.',
    'They reflect rosters as of the end of the 2025 season, plus the 2025 trades I know of. **Not included:**',
    '- 2026 free agency moves and the 2026 draft class (rookies drafted in April 2026).',
    '- Practice squad players: no team file names any, so all 16 practice squad spots per team are generated.',
    '- Retirements announced after the 2025 season (e.g. players who may have retired are still listed unless noted in the file).',
    '',
    'Every slot not covered by a real player is filled with a **generated player** (made-up name, ratings set for the depth slot',
    'and shifted by the strength of the team\'s real core). Generated names change with every new game, so this file lists the',
    'positions they fill. Edit a team file, or export/import rosters in Settings, to replace them.',
    '',
    `League total: ${totalReal} real players and ${totalGen} generated (including ${32 * 16} generated practice squad players).`,
    '',
    '| Team | Real on 53 | Generated on 53 | Generated positions (53-man roster) | Generated PS |',
    '|---|---|---|---|---|',
    ...rows,
    '',
    '## Known gaps and approximations',
    '',
    '- Ratings are my estimates in the spirit of Madden-style overalls, not official numbers.',
    '- Contracts: salary per year, length, first season and signing bonus are approximate. Rows without a contract use the rookie scale (if drafted in the last 4 years) or an estimated market deal.',
    '- Draft slot numbers are approximate and only used for rookie-scale salaries.',
    '- A few late-2025 depth players may be missing or on the wrong team; these show up as generated backups at that position.',
    '',
  );
  writeFileSync('docs/ROSTER_NOTES.md', lines.join('\n'));
});
