import { it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseRosterCsv, formatDraft, type RosterRow } from '../engine/rosterCsv';
import { TEAM_ROSTER_CSV } from '../data/rosters';
import { ATTRS, POSITIONS, type Pos } from '../engine/types';

// Rebuilds src/data/rosters/*.csv from an nflverse roster file (load_rosters, one week):
//   ROSTER_FILE=path CALIBRATE=1 npx vitest run src/dev/rebuildRosters.test.ts
// Team membership, positions, ages, experience and reserve lists come from the file. Players
// already in the bundled data keep their ratings, dev trait and contract; new players get an
// estimate. Practice squad rows in the bundled data stay unless the file has the player elsewhere.

const key = (first: string, last: string) =>
  `${first} ${last}`.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+(jr|sr|ii|iii|iv|v)$/, '').replace(/\s+/g, ' ').trim();

const FAMILY: Record<Pos, string> = {
  QB: 'QB', HB: 'HB', FB: 'FB', WR: 'WR', TE: 'TE', LT: 'T', RT: 'T', LG: 'G', RG: 'G', C: 'C',
  LE: 'DE', RE: 'DE', DT: 'DT', LOLB: 'LB', MLB: 'LB', ROLB: 'LB', CB: 'CB', FS: 'S', SS: 'S', K: 'K', P: 'P', LS: 'LS',
};

const money = (n: number) => String(Math.round(n * 100) / 100);

it('rebuild bundled rosters', () => {
  const path = process.env.ROSTER_FILE;
  if (!path) return;
  const source = (process.env.ROSTER_SOURCE ?? 'nflverse roster file').replace(/[\r\n]/g, ' ');
  const { rows: incoming, errors } = parseRosterCsv(readFileSync(path, 'utf8'));
  if (errors.length) console.log('parse errors', errors.length, errors.slice(0, 5));

  const old = new Map<string, (RosterRow & { abbr: string })[]>();
  const oldPs: (RosterRow & { abbr: string })[] = [];
  const titles: Record<string, string> = {};
  for (const [abbr, text] of Object.entries(TEAM_ROSTER_CSV)) {
    titles[abbr] = /^#\s*(.+?) 20\d\d roster/.exec(text)?.[1] ?? abbr;
    for (const r of parseRosterCsv(text, abbr).rows) {
      const row = { ...r, abbr };
      if (r.ps) oldPs.push(row);
      else old.set(key(r.first, r.last), [...(old.get(key(r.first, r.last)) ?? []), row]);
    }
  }
  const inFile = new Set(incoming.map((r) => key(r.first, r.last)));
  const out: Record<string, RosterRow[]> = Object.fromEntries(Object.keys(TEAM_ROSTER_CSV).map((a) => [a, []]));
  const used = new Set<RosterRow>();
  let kept = 0;
  let fresh = 0;
  let moved = 0;
  for (const r of incoming) {
    if (!r.team || !out[r.team]) continue;
    // Same name is not enough (two Justin Jeffersons): the position family or the team must agree too.
    const sameFamily = (o: RosterRow) => FAMILY[o.pos] === FAMILY[r.pos] || (FAMILY[o.pos] === 'DE' && (r.pos === 'LOLB' || r.pos === 'ROLB'));
    const cands = old.get(key(r.first, r.last)) ?? [];
    const o = cands.find((c) => c.abbr === r.team && sameFamily(c)) ?? cands.find(sameFamily) ?? cands.find((c) => c.abbr === r.team);
    if (o) used.add(o);
    if (!o) {
      fresh++;
      out[r.team].push(r);
      continue;
    }
    kept++;
    if (o.abbr !== r.team) moved++;
    out[r.team].push({
      ...r,
      first: o.first,
      last: o.last,
      pos: FAMILY[o.pos] === FAMILY[r.pos] || (FAMILY[o.pos] === 'DE' && (r.pos === 'LOLB' || r.pos === 'ROLB')) ? o.pos : r.pos,
      ovr: o.ovr,
      ovrSet: true,
      dev: o.dev,
      draft: r.draft ?? o.draft,
      contract: o.contract,
      archetype: o.archetype,
      jersey: r.jersey ?? o.jersey,
      college: o.college ?? r.college,
      attrs: o.attrs,
    });
  }
  let psKept = 0;
  // Old practice squads are kept only when the file has none of its own (a Week 1 file may list them, a later week always does).
  const fileHasPs = incoming.some((r) => r.ps);
  for (const r of oldPs) {
    if (fileHasPs || inFile.has(key(r.first, r.last))) continue;
    out[r.abbr].push(r);
    psKept++;
  }
  const order = (r: RosterRow) => (r.ps ? 2 : r.reserve ? 1 : 0);
  for (const [abbr, rows] of Object.entries(out)) {
    rows.sort((a, b) => order(a) - order(b) || POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || b.ovr - a.ovr);
    const lines = [
      `# ${titles[abbr]} 2026 roster. APPROXIMATE: team, position, age and reserve status from the ${source}; ratings, attributes, archetypes and dev traits from Madden NFL 27 (latest ratings update) where the player is in it, otherwise estimated; contracts are estimates. Edit freely.`,
      '# status: 53 = active roster, PS = practice squad, IR / PUP / NFI / SUS = reserve lists (on the team and its cap, off the 53). dev: X, SS, S or blank (Normal).',
      '# draft: year-round-pick (e.g. 2018-1-7) or year-UDFA. Contract: apy and bonus in $M, len = total years, signed = first season. Blank contract = estimated.',
      ['status,pos,name,age,exp,ovr,dev,draft,apy,len,signed,bonus,archetype,jersey,college', ...ATTRS.map((a) => a.toLowerCase())].join(','),
      ...rows.map((r) => {
        const c = r.contract;
        const dev = { Normal: '', Star: 'S', Superstar: 'SS', 'X-Factor': 'X' }[r.dev ?? 'Normal'];
        const name = `${r.first} ${r.last}`.trim();
        return [
          r.ps ? 'PS' : r.reserve ?? '53',
          r.pos,
          /[",]/.test(name) ? `"${name.replace(/"/g, '""')}"` : name,
          r.age,
          r.exp ?? '',
          r.ovr,
          dev,
          formatDraft(r.draft, r.draft === null && r.exp !== undefined ? 2026 - r.exp : undefined),
          c ? money(c.apy) : '',
          c ? c.len : '',
          c ? c.signed : '',
          c ? money(c.bonus) : '',
          r.archetype ?? '',
          r.jersey ?? '',
          r.college && /[",]/.test(r.college) ? `"${r.college.replace(/"/g, '""')}"` : r.college ?? '',
          ...ATTRS.map((a) => r.attrs?.[a] ?? ''),
        ].join(',');
      }),
    ];
    writeFileSync(`src/data/rosters/${abbr}.csv`, lines.join('\n') + '\n');
  }
  console.log({ kept, fresh, moved, psKept, dropped: [...old.values()].flat().length - used.size });
});
