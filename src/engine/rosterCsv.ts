import { CONFIG } from '../config';
import { QB_PROFILES } from '../data/qbProfiles';
import { parseCsvObjects, toCsv } from './csv';
import { createPlayer } from './playerGen';
import { computeOvr, clampRating } from './ratings';
import { allTeamPlayers, buildContract, defaultTerms, minSalary, practiceSquadContract, rookieContract } from './contracts';
import { autoDepth, syncDepth } from './depth';
import { shiftAttrsToOvr } from './editPlayer';
import { Rng } from './rng';
import { ATTRS, ATTR_INDEX, DEV_TRAITS, POSITIONS, type Attr, type Contract, type DevTrait, type DraftInfo, type League, type Player, type Pos } from './types';

/**
 * Roster CSV format, shared by the team data files, the in-game import and the export.
 * Required: pos, name, age, ovr. Everything else is optional:
 *   team      team abbreviation (the data files take it from the file name)
 *   status    53 (active) or PS (practice squad)
 *   exp       accrued seasons before this one (years pro)
 *   dev       X, SS, S, N (or full names)
 *   draft     year-round-pick, e.g. 2018-1-7, or year-UDFA
 *   apy       average salary per year in $M; len = total contract years; signed = first season;
 *             bonus = signing bonus in $M. A blank contract is estimated (rookie scale from the
 *             draft slot, otherwise market value).
 *   archetype, pot, jersey, college, and any attribute column (SPD, ACC, ... RET) to set
 *   exact ratings. With attribute columns the OVR is recomputed from them, unless the ovr
 *   column was changed, in which case the position's key ratings move to match it.
 *   detail    exact contract written by the export (season-by-season base:bonus:guaranteed).
 *             It is used only while apy/len/signed/bonus still match it, so editing those
 *             columns replaces the contract.
 *   gen       Y for a generated (made-up) player.
 * Importing matches players already in the league by name, so their stats and history stay.
 */
export const ROSTER_HEADER = ['team', 'status', 'pos', 'name', 'age', 'exp', 'ovr', 'dev', 'draft', 'apy', 'len', 'signed', 'bonus', 'archetype', 'pot', 'jersey', 'college', 'gen', 'detail'];

export interface RosterRow {
  team?: string;
  ps: boolean;
  pos: Pos;
  first: string;
  last: string;
  age: number;
  exp?: number;
  ovr: number;
  ovrSet: boolean;
  dev?: DevTrait;
  draft?: DraftInfo | null;
  contract?: { apy: number; len: number; signed: number; bonus: number };
  archetype?: string;
  pot?: number;
  jersey?: number;
  college?: string;
  attrs?: Partial<Record<Attr, number>>;
  gen?: boolean;
  detail?: Contract;
  line: number;
}

/** Exact contract text for the detail column. */
export function contractDetail(c: Contract): string {
  return `${c.signedSeason}|${c.signingBonus}|${c.restructured ?? ''}|${c.years.map((y) => `${y.season}:${y.base}:${y.proration}:${y.gtd}`).join(';')}`;
}

function parseContractDetail(v: string | undefined): Contract | undefined {
  if (!v) return undefined;
  const [signed, bonus, restr, yrs] = v.split('|');
  const years = (yrs ?? '').split(';').map((y) => y.split(':').map(Number));
  if (!years.length || years.some((y) => y.length !== 4 || y.some((n) => !Number.isFinite(n)))) return undefined;
  const c: Contract = { signedSeason: Number(signed), signingBonus: Number(bonus), years: years.map(([season, base, proration, gtd]) => ({ season, base, proration, gtd })) };
  if (restr) c.restructured = Number(restr);
  return Number.isFinite(c.signedSeason) && Number.isFinite(c.signingBonus) ? c : undefined;
}

const DEV_CODES: Record<string, DevTrait> = { '': 'Normal', N: 'Normal', S: 'Star', SS: 'Superstar', X: 'X-Factor' };
const DEV_SHORT: Record<DevTrait, string> = { Normal: '', Star: 'S', Superstar: 'SS', 'X-Factor': 'X' };

function num(v: string | undefined): number | undefined {
  if (v === undefined || v.trim() === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export function splitName(full: string): [string, string] {
  const t = full.trim().replace(/\s+/g, ' ');
  const sp = t.indexOf(' ');
  return sp > 0 ? [t.slice(0, sp), t.slice(sp + 1)] : [t, ''];
}

export function parseDraft(v: string | undefined): DraftInfo | null | undefined {
  if (!v) return undefined;
  const m = /^(\d{4})-(\d+)-(\d+)$/.exec(v.trim());
  if (m) return { year: Number(m[1]), round: Number(m[2]), pick: Number(m[3]) };
  if (/^\d{4}-UDFA$/i.test(v.trim())) return null;
  return undefined;
}

export function formatDraft(d: DraftInfo | null | undefined, fallbackYear?: number): string {
  if (d) return `${d.year}-${d.round}-${d.pick}`;
  if (d === null && fallbackYear) return `${fallbackYear}-UDFA`;
  return '';
}

/** Parses roster CSV text. Rows with problems are skipped and reported in `errors`. */
export function parseRosterCsv(text: string, defaultTeam?: string): { rows: RosterRow[]; errors: string[] } {
  const rows: RosterRow[] = [];
  const errors: string[] = [];
  parseCsvObjects(text).forEach((r, i) => {
    const line = i + 2;
    const pos = (r.pos ?? '').toUpperCase() as Pos;
    if (!(POSITIONS as readonly string[]).includes(pos)) return void errors.push(`Row ${line}: unknown position "${r.pos ?? ''}"`);
    const [first, last] = splitName(r.name ?? `${r.first ?? ''} ${r.last ?? ''}`);
    if (!first) return void errors.push(`Row ${line}: missing name`);
    const age = num(r.age);
    const ovr = num(r.ovr);
    if (age === undefined || age < 18 || age > 50) return void errors.push(`Row ${line}: bad age for ${first} ${last}`);
    const attrs: Partial<Record<Attr, number>> = {};
    for (const a of ATTRS) {
      const v = num(r[a.toLowerCase()]);
      if (v !== undefined) attrs[a] = clampRating(v);
    }
    const hasAttrs = Object.keys(attrs).length >= 20;
    if (ovr === undefined && !hasAttrs) return void errors.push(`Row ${line}: missing ovr for ${first} ${last}`);
    const devRaw = (r.dev ?? '').trim();
    const dev = DEV_CODES[devRaw.toUpperCase()] ?? (DEV_TRAITS as readonly string[]).find((d) => d.toLowerCase() === devRaw.toLowerCase());
    const apy = num(r.apy);
    const len = num(r.len);
    const signed = num(r.signed);
    rows.push({
      team: (r.team || defaultTeam || '').toUpperCase() || undefined,
      ps: /^ps$/i.test(r.status ?? ''),
      pos,
      first,
      last,
      age: Math.round(age),
      exp: num(r.exp),
      ovr: Math.max(30, Math.min(99, Math.round(ovr ?? 50))),
      ovrSet: ovr !== undefined,
      dev: dev as DevTrait | undefined,
      draft: parseDraft(r.draft),
      contract: apy !== undefined && len !== undefined && signed !== undefined ? { apy, len: Math.max(1, Math.min(7, Math.round(len))), signed: Math.round(signed), bonus: num(r.bonus) ?? 0 } : undefined,
      archetype: r.archetype || undefined,
      pot: num(r.pot),
      jersey: num(r.jersey),
      college: r.college || undefined,
      attrs: hasAttrs ? attrs : undefined,
      gen: /^y/i.test(r.gen ?? ''),
      detail: parseContractDetail(r.detail),
      line,
    });
  });
  return { rows, errors };
}

/** A contract from the row's columns, or an estimate when they are blank or already expired. */
export function contractForRow(rng: Rng, p: Player, row: Pick<RosterRow, 'contract' | 'draft' | 'ps' | 'detail'>, season: number): Contract {
  if (row.ps) return practiceSquadContract(season);
  const c = row.contract;
  if (row.detail && c && detailMatches(row.detail, c)) return structuredClone(row.detail);
  if (c && c.signed + c.len - 1 >= season) {
    const apy = Math.max(minSalary(p.yearsPro), Math.round(c.apy * 1000));
    const total = apy * c.len;
    const bonusPct = Math.max(0, Math.min(0.9, (c.bonus * 1000) / total));
    // Big deals carry real guarantees: the first two or three seasons of base salary.
    const gtdYears = apy >= 25_000 ? 3 : apy >= 12_000 ? 2 : apy >= 5_000 ? 1 : 0;
    return buildContract({ startSeason: c.signed, years: c.len, apy, bonusPct, gtdYears });
  }
  const d = row.draft;
  if (d && d.year + CONFIG.rookieScale.years - 1 >= season) return rookieContract(d.year, d.pick);
  return estimatedContract(rng, p, season);
}

function detailMatches(d: Contract, c: NonNullable<RosterRow['contract']>): boolean {
  const [apy, len, signed, bonus] = summaryColumns(d).map(Number);
  return Math.abs(apy - c.apy) < 0.006 && len === c.len && signed === c.signed && Math.abs(bonus - c.bonus) < 0.006;
}

/** A market-value contract already part of the way through its term. */
export function estimatedContract(rng: Rng, p: Player, season: number): Contract {
  const terms = defaultTerms(p, season);
  const total = p.yearsPro <= 3 ? 4 : Math.max(terms.years, rng.int(1, p.age <= 29 ? 5 : 2));
  const elapsed = rng.int(0, Math.min(total - 1, p.yearsPro));
  // Rookie-deal players are paid on the rookie scale, not market value.
  const apy = p.yearsPro <= 3 ? Math.min(terms.apy, p.ovr >= 80 ? 6_000 : 2_500) : terms.apy;
  return buildContract({ ...terms, apy: Math.max(apy, minSalary(p.yearsPro)), years: total, startSeason: season - elapsed });
}

/** Builds a player from a roster row (not yet added to the league). */
export function playerFromRow(rng: Rng, id: number, row: RosterRow, season: number): Player {
  const prof = row.pos === 'QB' && !row.attrs ? QB_PROFILES[`${row.first} ${row.last}`] : undefined;
  let physical: Partial<Record<Attr, number>> | undefined;
  if (prof) {
    const { archetype: _a, ...rest } = prof;
    void _a;
    physical = rest;
  }
  const yearsPro = row.exp ?? (row.draft ? Math.max(0, season - row.draft.year) : Math.max(0, row.age - 22));
  const p = createPlayer(rng, id, {
    pos: row.pos,
    ovr: row.ovr,
    age: row.age,
    dev: row.dev ?? 'Normal',
    first: row.first,
    last: row.last,
    yearsPro,
    archetype: row.archetype ?? prof?.archetype,
    physical,
  });
  if (row.attrs) {
    for (const [a, v] of Object.entries(row.attrs) as [Attr, number][]) p.attrs[ATTR_INDEX[a]] = v;
    setRatings(p, p.attrs, row);
  }
  if (row.pot !== undefined) p.pot = Math.max(p.ovr, Math.min(99, Math.round(row.pot)));
  p.pot = Math.max(p.pot, p.ovr);
  if (row.jersey !== undefined) p.jersey = row.jersey;
  if (row.college) p.college = row.college;
  if (row.draft !== undefined) p.draft = row.draft;
  p.ps = row.ps || undefined;
  p.real = !row.gen;
  p.contract = contractForRow(rng, p, row, season);
  return p;
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

/** Sets ratings from a row: OVR follows the attributes unless the row's ovr column says otherwise. */
function setRatings(p: Player, attrs: number[], row: RosterRow) {
  p.attrs = [...attrs];
  p.ovr = computeOvr(p.pos, p.attrs);
  if (row.ovrSet && row.ovr !== p.ovr) {
    p.attrs = shiftAttrsToOvr(p.pos, p.attrs, row.ovr);
    p.ovr = computeOvr(p.pos, p.attrs);
  }
}

function contractColumns(p: Player): [string, string, string, string] {
  const c = p.contract;
  if (!c || p.ps) return ['', '', '', ''];
  return summaryColumns(c);
}

function summaryColumns(c: Contract): [string, string, string, string] {
  const total = c.years.reduce((s, y) => s + y.base + y.proration, 0);
  return [(total / c.years.length / 1000).toFixed(2), String(c.years.length), String(c.years[0].season), (c.signingBonus / 1000).toFixed(2)];
}

export function playerToRow(league: League, p: Player, withAttrs = true): (string | number)[] {
  const team = p.teamId !== null ? league.teams[p.teamId].abbr : 'FA';
  return [
    team,
    p.ps ? 'PS' : '53',
    p.pos,
    `${p.first} ${p.last}`.trim(),
    p.age,
    p.yearsPro,
    p.ovr,
    DEV_SHORT[p.dev],
    formatDraft(p.draft, p.draft === null ? league.season - p.yearsPro : undefined),
    ...contractColumns(p),
    p.archetype,
    p.pot,
    p.jersey,
    p.college ?? '',
    p.real ? '' : 'Y',
    p.contract && !p.ps ? contractDetail(p.contract) : '',
    ...(withAttrs ? ATTRS.map((a) => p.attrs[ATTR_INDEX[a]]) : []),
  ];
}

/** Every rostered player (active and practice squad), team by team, with full ratings. */
export function exportRosterCsv(league: League, teamIds: number[] = league.teams.map((t) => t.id)): string {
  const rows: (string | number)[][] = [];
  for (const id of teamIds) {
    const players = allTeamPlayers(league, id).sort((a, b) => Number(!!a.ps) - Number(!!b.ps) || POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || b.ovr - a.ovr);
    for (const p of players) rows.push(playerToRow(league, p));
  }
  return toCsv([...ROSTER_HEADER, ...ATTRS], rows, [
    `GM Simulator rosters, ${league.season} season. Edit and re-import in Settings > Import rosters.`,
    'Money in $M. Attribute columns are optional on import; when present they set the ratings and the OVR is recomputed.',
  ]);
}

// ---------------------------------------------------------------------------
// Import into a running league
// ---------------------------------------------------------------------------

export interface ImportSummary {
  teams: string[];
  added: number; // new players
  updated: number; // players already in the league, updated in place (stats kept)
  removed: number; // left out of the file: now free agents
  errors: string[];
}

const nameKey = (first: string, last: string) => `${first} ${last}`.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();

/**
 * Sets the rosters of every team named in the file. Players already in the league are matched
 * by name (same team first, then same position) and updated in place, so their stats and
 * history stay. Players on those teams who are not in the file become free agents (no dead
 * money: this is a data correction, not a release).
 */
export function importRosterCsv(league: League, text: string, rng: Rng): ImportSummary {
  const { rows, errors } = parseRosterCsv(text);
  const byAbbr = new Map(league.teams.map((t) => [t.abbr, t]));
  const teamsInFile = new Set<number>();
  const valid: RosterRow[] = [];
  for (const r of rows) {
    const t = r.team ? byAbbr.get(r.team) : undefined;
    if (!t) {
      errors.push(`Row ${r.line}: unknown team "${r.team ?? ''}" for ${r.first} ${r.last}`);
      continue;
    }
    teamsInFile.add(t.id);
    valid.push(r);
  }
  const byName = new Map<string, Player[]>();
  for (const p of Object.values(league.players)) {
    if (p.retired) continue;
    const k = nameKey(p.first, p.last);
    byName.set(k, [...(byName.get(k) ?? []), p]);
  }
  const used = new Set<number>();
  let added = 0;
  let updated = 0;
  for (const r of valid) {
    const t = byAbbr.get(r.team!)!;
    const cands = (byName.get(nameKey(r.first, r.last)) ?? []).filter((p) => !used.has(p.id));
    const old = cands.find((p) => p.teamId === t.id && p.pos === r.pos) ?? cands.find((p) => p.teamId === t.id) ?? cands.find((p) => p.pos === r.pos);
    if (!old) {
      const p = playerFromRow(rng, league.nextPlayerId++, r, league.season);
      p.teamId = t.id;
      league.players[p.id] = p;
      used.add(p.id);
      added++;
      continue;
    }
    used.add(old.id);
    updated++;
    updatePlayerFromRow(rng, league, old, r, t.id);
  }
  let removed = 0;
  for (const p of Object.values(league.players)) {
    if (p.teamId === null || !teamsInFile.has(p.teamId) || used.has(p.id)) continue;
    p.teamId = null;
    p.contract = null;
    p.ps = false;
    removed++;
  }
  for (const team of league.teams) syncDepth(league, team);
  for (const id of teamsInFile) {
    const team = league.teams[id];
    if (team.depthAuto) autoDepth(league, team);
  }
  return { teams: [...teamsInFile].map((id) => league.teams[id].abbr), added, updated, removed, errors };
}

/** Applies a row to a player already in the league, keeping his id, stats and history. */
function updatePlayerFromRow(rng: Rng, league: League, p: Player, r: RosterRow, teamId: number) {
  const fresh = playerFromRow(rng, p.id, r, league.season);
  const posChanged = p.pos !== r.pos;
  p.first = r.first;
  p.last = r.last;
  p.pos = r.pos;
  p.age = r.age;
  p.yearsPro = r.exp ?? p.yearsPro;
  if (r.dev) p.dev = r.dev;
  if (r.archetype || posChanged) p.archetype = fresh.archetype;
  if (r.attrs) {
    p.attrs = fresh.attrs;
    p.ovr = fresh.ovr;
  } else if (posChanged || computeOvr(p.pos, p.attrs) !== r.ovr) {
    // No attribute columns: keep his ratings profile and move it to the new overall.
    setRatings(p, p.attrs, { ...r, ovrSet: true });
  }
  p.pot = Math.max(p.ovr, r.pot !== undefined ? fresh.pot : p.pot);
  if (r.jersey !== undefined) p.jersey = r.jersey;
  if (r.college) p.college = r.college;
  if (r.draft !== undefined) p.draft = r.draft;
  p.real = !r.gen;
  const wasPs = !!p.ps;
  p.ps = r.ps || undefined;
  // Keep the current contract when the row has none and his status did not change.
  if (r.contract || !p.contract || p.teamId !== teamId || wasPs !== r.ps) p.contract = fresh.contract;
  if (p.teamId !== teamId) p.injury = null;
  p.teamId = teamId;
}
