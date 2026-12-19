import { CONFIG } from '../config';
import { QB_PROFILES } from '../data/qbProfiles';
import { parseCsvObjects, toCsv } from './csv';
import { createPlayer } from './playerGen';
import { computeOvr, clampRating } from './ratings';
import { allTeamPlayers, buildContract, defaultTerms, minSalary, practiceSquadContract, rookieContract } from './contracts';
import { autoDepth, syncDepth } from './depth';
import { shiftAttrsToOvr } from './editPlayer';
import { Rng } from './rng';
import { ATTRS, ATTR_INDEX, DEV_TRAITS, POSITIONS, type Attr, type Contract, type DevTrait, type DraftInfo, type League, type Player, type Pos, PERSONALITIES, type Personality } from './types';

/**
 * Roster CSV format, shared by the team data files, the in-game import and the export.
 * Required: pos, name, age, ovr. Everything else is optional:
 *   team      team abbreviation (the data files take it from the file name)
 *   status    53 (active), PS (practice squad) or IR (injured reserve; also PUP, NFI, SUS)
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
export const ROSTER_HEADER = ['team', 'status', 'pos', 'name', 'age', 'exp', 'ovr', 'dev', 'draft', 'apy', 'len', 'signed', 'bonus', 'archetype', 'pot', 'jersey', 'college', 'gen', 'detail', 'personality'];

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
  reserve?: string; // IR, PUP, NFI or SUS: on the team's reserve list (off the 53, still paid)
  personality?: Personality;
  line: number;
}

// ---------------------------------------------------------------------------
// nflverse / nflreadr roster files (load_rosters): season, team, position,
// depth_chart_position, status, full_name, birth_date, years_exp, college, jersey_number,
// entry_year, draft_club, draft_number. They have no ratings or contracts: players already
// in the league keep theirs, new players get an estimate from draft slot and experience.
// ---------------------------------------------------------------------------

const NFLVERSE_TEAM: Record<string, string> = { LA: 'LAR', STL: 'LAR', SD: 'LAC', OAK: 'LV', WSH: 'WAS', JAC: 'JAX' };
const SIDES: Record<string, [Pos, Pos]> = { T: ['LT', 'RT'], OT: ['LT', 'RT'], G: ['LG', 'RG'], OG: ['LG', 'RG'], DE: ['LE', 'RE'], EDGE: ['LE', 'RE'], OLB: ['LOLB', 'ROLB'], S: ['FS', 'SS'] };
const DIRECT: Record<string, Pos> = { RB: 'HB', HB: 'HB', NT: 'DT', DL: 'DT', ILB: 'MLB', LB: 'MLB', MLB: 'MLB', DB: 'CB', OL: 'LG', SAF: 'SS' };

export function isNflverseRoster(header: string[]): boolean {
  return header.includes('full_name') && header.includes('depth_chart_position') && !header.includes('pos');
}

/** Rough OVR for a real player with no ratings in the file: draft slot, years in the league, age. */
export function estimateOvr(pick: number | undefined, exp: number, age: number, pos: Pos): number {
  // Calibrated to Madden 27 rookie ratings: top-10 picks ~78-82, late firsts ~75, QBs a few lower.
  const start = (pick === undefined ? 56 : pick <= 10 ? 78 : pick <= 32 ? 75 : pick <= 64 ? 70 : pick <= 100 ? 66 : pick <= 160 ? 62 : 59) - (pos === 'QB' && pick !== undefined && pick <= 64 ? 4 : 0);
  let ovr = start + Math.min(exp, 5) * 1.8;
  if (exp >= 3) ovr = Math.max(ovr, 64); // still in the league after three years
  if (age > 31 && pos !== 'K' && pos !== 'P' && pos !== 'LS') ovr -= (age - 31) * 1.5;
  return Math.round(Math.max(50, Math.min(84, ovr)));
}

const SIDE_PAIR: Partial<Record<Pos, Pos>> = { LT: 'RT', RT: 'LT', LG: 'RG', RG: 'LG', LE: 'RE', RE: 'LE', LOLB: 'ROLB', ROLB: 'LOLB', FS: 'SS', SS: 'FS' };

function ageOn(birth: string, season: number): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(birth.trim());
  if (!m) return undefined;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return season - y - (mo > 9 || (mo === 9 && d > 1) ? 1 : 0); // age on Sept 1
}

/** Converts nflverse records to this game's columns. Released, retired and other inactive rows are skipped. */
function fromNflverse(objs: Record<string, string>[]): { recs: (Record<string, string> | null)[]; skipped: number } {
  const sideCount = new Map<string, number>();
  let skipped = 0;
  const recs = objs.map((r) => {
    const status = (r.status ?? '').toUpperCase();
    const ps = /^(DEV|PRA|PS|P)$/.test(status);
    const reserve = /^(RES|PUP|NFI|SUS)$/.test(status);
    // INA = a game-day inactive: still on the 53-man roster.
    if (status !== 'ACT' && status !== 'INA' && !ps && !reserve) {
      skipped++;
      return null;
    }
    const team = NFLVERSE_TEAM[(r.team ?? '').toUpperCase()] ?? (r.team ?? '').toUpperCase();
    const raw = (r.depth_chart_position || r.position || '').toUpperCase();
    let pos: string = raw;
    if (SIDES[raw]) {
      const k = `${team}-${raw}`;
      const n = sideCount.get(k) ?? 0;
      sideCount.set(k, n + 1);
      pos = SIDES[raw][n % 2];
    } else if (DIRECT[raw]) pos = DIRECT[raw];
    const season = Number(r.season) || CONFIG.startSeason;
    const exp = num(r.years_exp) ?? 0;
    const age = ageOn(r.birth_date ?? '', season) ?? 22 + exp;
    const pick = num(r.draft_number);
    const entry = num(r.entry_year) ?? num(r.rookie_year) ?? season - exp;
    const drafted = !!r.draft_club && pick !== undefined;
    return {
      team,
      status: ps ? 'PS' : reserve ? (status === 'RES' ? 'IR' : status) : '53',
      pos,
      name: r.full_name || `${r.first_name ?? ''} ${r.last_name ?? ''}`,
      age: String(age),
      exp: String(exp),
      ovr: '',
      est: String(estimateOvr(drafted ? pick : undefined, exp, age, (POSITIONS as readonly string[]).includes(pos) ? (pos as Pos) : 'WR')),
      draft: drafted ? `${entry}-${Math.min(7, Math.ceil(pick! / 32))}-${pick}` : `${entry}-UDFA`,
      jersey: r.jersey_number ?? '',
      college: (r.college ?? '').split(';')[0].trim(),
    };
  });
  return { recs, skipped };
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
export function parseRosterCsv(text: string, defaultTeam?: string): { rows: RosterRow[]; errors: string[]; skipped: number } {
  const rows: RosterRow[] = [];
  const errors: string[] = [];
  let objs: (Record<string, string> | null)[] = parseCsvObjects(text);
  let skipped = 0;
  if (objs.length && isNflverseRoster(Object.keys(objs[0]!))) ({ recs: objs, skipped } = fromNflverse(objs as Record<string, string>[]));
  objs.forEach((r, i) => {
    if (!r) return;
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
    const est = num(r.est);
    if (ovr === undefined && !hasAttrs && est === undefined) return void errors.push(`Row ${line}: missing ovr for ${first} ${last}`);
    const devRaw = (r.dev ?? '').trim();
    const dev = DEV_CODES[devRaw.toUpperCase()] ?? (DEV_TRAITS as readonly string[]).find((d) => d.toLowerCase() === devRaw.toLowerCase());
    const apy = num(r.apy);
    const len = num(r.len);
    const signed = num(r.signed);
    rows.push({
      team: (r.team || defaultTeam || '').toUpperCase() || undefined,
      ps: /^ps$/i.test(r.status ?? ''),
      reserve: /^(res|ir|pup|nfi|sus)$/i.test(r.status ?? '') ? ((r.status ?? '').toUpperCase() === 'RES' ? 'IR' : (r.status ?? '').toUpperCase()) : undefined,
      pos,
      first,
      last,
      age: Math.round(age),
      exp: num(r.exp),
      ovr: Math.max(30, Math.min(99, Math.round(ovr ?? est ?? 50))),
      ovrSet: ovr !== undefined,
      dev: dev as DevTrait | undefined,
      draft: parseDraft(r.draft),
      contract: apy !== undefined && len !== undefined && signed !== undefined ? { apy, len: Math.max(1, Math.min(CONFIG.contracts.maxImportedYears, Math.round(len))), signed: Math.round(signed), bonus: num(r.bonus) ?? 0 } : undefined,
      archetype: r.archetype || undefined,
      pot: num(r.pot),
      jersey: num(r.jersey),
      college: r.college || undefined,
      attrs: hasAttrs ? attrs : undefined,
      gen: /^y/i.test(r.gen ?? ''),
      personality: (PERSONALITIES as readonly string[]).find((x) => x.toLowerCase() === (r.personality ?? '').trim().toLowerCase()) as Personality | undefined,
      detail: parseContractDetail(r.detail),
      line,
    });
  });
  return { rows, errors, skipped };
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
  if (row.personality) p.personality = row.personality;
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
    p.ps ? 'PS' : p.ir ? (p.injury?.desc === 'PUP list' ? 'PUP' : p.injury?.desc === 'Non-football injury' ? 'NFI' : p.injury?.desc === 'Suspended' ? 'SUS' : 'IR') : '53',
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
    p.personality,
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
  skipped: number; // rows for released, retired or inactive players (nflverse files)
  reserve: number; // players placed on a reserve list (IR, PUP, NFI, suspended)
  errors: string[];
}

/** Name match key: case, punctuation and suffixes (Jr., III) don't matter. */
const nameKey = (first: string, last: string) =>
  `${first} ${last}`.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+(jr|sr|ii|iii|iv|v)$/, '').replace(/\s+/g, ' ').trim();

/**
 * Sets the rosters of every team named in the file. Players already in the league are matched
 * by name (same team first, then same position) and updated in place, so their stats and
 * history stay. Players on those teams who are not in the file become free agents (no dead
 * money: this is a data correction, not a release).
 */
export function importRosterCsv(league: League, text: string, rng: Rng): ImportSummary {
  const { rows, errors, skipped } = parseRosterCsv(text);
  const byAbbr = new Map(league.teams.map((t) => [t.abbr, t]));
  const teamsInFile = new Set<number>();
  const valid: RosterRow[] = [];
  const active = new Map<number, number>();
  const withPs = new Set<number>();
  let reserve = 0;
  for (const r of rows) {
    const t = r.team ? byAbbr.get(r.team) : undefined;
    if (!t) {
      errors.push(`Row ${r.line}: unknown team "${r.team ?? ''}" for ${r.first} ${r.last}`);
      continue;
    }
    if (r.ps) withPs.add(t.id);
    else if (!r.reserve) active.set(t.id, (active.get(t.id) ?? 0) + 1);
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
      if (r.reserve) reserve += applyReserve(rng, p, r.reserve, league.season) ? 1 : 0;
      continue;
    }
    used.add(old.id);
    updated++;
    // Same spot on the other side (LT/RT, LE/RE...): keep the side he already plays.
    if (!r.ovrSet && SIDE_PAIR[old.pos] === r.pos) r.pos = old.pos;
    updatePlayerFromRow(rng, league, old, r, t.id);
    if (r.reserve) reserve += applyReserve(rng, old, r.reserve, league.season) ? 1 : 0;
    else old.ir = null;
  }
  let removed = 0;
  for (const p of Object.values(league.players)) {
    if (p.teamId === null || !teamsInFile.has(p.teamId) || used.has(p.id)) continue;
    // Files without practice squads (like nflverse week snapshots) leave practice squads alone.
    if (p.ps && !withPs.has(p.teamId)) continue;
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
  return { teams: [...teamsInFile].map((id) => league.teams[id].abbr), added, updated, removed, skipped, reserve, errors };
}

const RESERVE: Record<string, [string, number, number]> = {
  IR: ['Injured reserve', 4, 17],
  PUP: ['PUP list', 4, 8],
  NFI: ['Non-football injury', 4, 10],
  SUS: ['Suspended', 2, 6],
};

/**
 * Puts a player on a reserve list from roster data: he stays on the team and its cap, off the
 * 53, with an injury (or suspension) of a plausible length (the data doesn't say how long).
 */
export function applyReserve(rng: Rng, p: Player, kind: string, season: number): boolean {
  const [desc, lo, hi] = RESERVE[kind.toUpperCase()] ?? RESERVE.IR;
  p.ps = false;
  p.ir = { season, week: 0 };
  if (!p.injury || p.injury.weeks < lo) {
    const weeks = rng.int(lo, hi);
    p.injury = { weeks, desc, lo, hi: Math.max(hi, weeks) };
  }
  return true;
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
  if (r.personality) p.personality = r.personality;
  if (r.archetype || posChanged) p.archetype = fresh.archetype;
  if (r.attrs) {
    p.attrs = fresh.attrs;
    p.ovr = fresh.ovr;
  } else if (!r.ovrSet) {
    // No ratings in the file (e.g. nflverse): he keeps his own, re-fit if his position changed.
    if (posChanged) setRatings(p, p.attrs, { ...r, ovr: p.ovr, ovrSet: true });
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
