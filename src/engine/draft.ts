import { CONFIG } from '../config';
import { DRAFT_CLASS_CSV } from '../data/draft';
import { COLLEGES } from '../data/colleges';
import { parseCsvObjects, toCsv } from './csv';
import { createPlayer } from './playerGen';
import { estimatedPotential, potentialGrade } from './progression';
import { computeRecords } from './standings';
import { rookieContract, teamPlayers } from './contracts';
import { ROSTER_TEMPLATE, STARTERS } from './positions';
import { splitName } from './rosterCsv';
import type { Rng } from './rng';
import { DEV_TRAITS, POSITIONS, type DevTrait, type League, type Player, type Pos } from './types';

// ---------------------------------------------------------------------------
// Draft classes
// ---------------------------------------------------------------------------

/** How often each position shows up in a generated class (roughly the NFL draft mix). */
const POS_MIX: Record<Pos, number> = {
  QB: 4, HB: 6, FB: 1, WR: 11, TE: 5, LT: 4, LG: 3, C: 2.5, RG: 3, RT: 4,
  LE: 4.5, RE: 4.5, DT: 7, LOLB: 3.5, MLB: 4, ROLB: 3.5, CB: 11, FS: 4, SS: 4, K: 1, P: 1, LS: 0.4,
};

export interface ProspectRow {
  pos: Pos;
  first: string;
  last: string;
  college: string;
  age: number;
  ovr: number;
  pot?: number;
  dev?: DevTrait;
}

const DEV_CODES: Record<string, DevTrait> = { N: 'Normal', S: 'Star', SS: 'Superstar', X: 'X-Factor' };

/**
 * Draft class CSV: name,pos,college,age,ovr,pot,dev. `ovr` is the rating the player
 * would have as a rookie; `pot` his ceiling. Both are hidden in the game and shown
 * through scouting grades.
 */
export function parseDraftCsv(text: string): { rows: ProspectRow[]; errors: string[] } {
  const rows: ProspectRow[] = [];
  const errors: string[] = [];
  parseCsvObjects(text).forEach((r, i) => {
    const line = i + 2;
    const pos = (r.pos ?? '').toUpperCase() as Pos;
    if (!(POSITIONS as readonly string[]).includes(pos)) return void errors.push(`Row ${line}: unknown position "${r.pos ?? ''}"`);
    const [first, last] = splitName(r.name ?? '');
    const age = Number(r.age);
    const ovr = Number(r.ovr);
    if (!first || !Number.isFinite(age) || !Number.isFinite(ovr) || r.ovr === '') return void errors.push(`Row ${line}: needs name, age and ovr`);
    const devRaw = (r.dev ?? '').trim();
    const dev = DEV_CODES[devRaw.toUpperCase()] ?? (DEV_TRAITS as readonly string[]).find((d) => d.toLowerCase() === devRaw.toLowerCase());
    rows.push({
      pos,
      first,
      last,
      college: r.college || r.school || '',
      age: Math.round(age),
      ovr: Math.max(35, Math.min(90, Math.round(ovr))),
      pot: r.pot ? Math.max(Math.round(ovr), Math.min(99, Math.round(Number(r.pot)))) : undefined,
      dev: dev as DevTrait | undefined,
    });
  });
  return { rows, errors };
}

function prospectFromRow(league: League, rng: Rng, row: ProspectRow, year: number, real: boolean): Player {
  const p = createPlayer(rng, league.nextPlayerId++, { pos: row.pos, ovr: row.ovr, age: row.age, yearsPro: 0, first: row.first, last: row.last, dev: row.dev });
  if (row.pot !== undefined) p.pot = Math.max(p.ovr, row.pot);
  p.college = row.college || rng.pick(COLLEGES);
  p.real = real;
  p.draft = undefined;
  p.stats = {};
  void year;
  return p;
}

function generatedProspect(league: League, rng: Rng, year: number, ovr = generatedOvr(rng)): Player {
  const pos = rng.weighted([...POSITIONS], POSITIONS.map((p) => POS_MIX[p]));
  const age = rng.weighted([21, 22, 23, 24], [0.3, 0.45, 0.2, 0.05]);
  return prospectFromRow(league, rng, { pos, first: '', last: '', college: rng.pick(COLLEGES), age, ovr }, year, false);
}

function generatedOvr(rng: Rng): number {
  const d = CONFIG.draft;
  return Math.round(Math.max(d.ovrMin, Math.min(d.ovrMax, rng.normal(d.ovrMean, d.ovrSd))));
}

/**
 * Generated prospects to fill a class that already has `real` prospects. Real prospects take
 * the place of the best generated ones (a real file lists the top of the class), so the class
 * keeps the same overall strength.
 */
function fillClass(league: League, rng: Rng, year: number, real: number): Player[] {
  const n = Math.max(0, CONFIG.draft.classSize - real);
  const ovrs = Array.from({ length: CONFIG.draft.classSize }, () => generatedOvr(rng)).sort((a, b) => b - a);
  return ovrs.slice(CONFIG.draft.classSize - n).map((ovr) => generatedProspect(league, rng, year, ovr));
}

/** A full class for the given draft year: the real class file if there is one, filled out with generated prospects. */
export function buildDraftClass(league: League, rng: Rng, year: number, csv = DRAFT_CLASS_CSV[year]): Player[] {
  const out: Player[] = [];
  if (csv) for (const row of parseDraftCsv(csv).rows) out.push(prospectFromRow(league, rng, row, year, true));
  return [...out, ...fillClass(league, rng, year, out.length)];
}

/** Replaces the upcoming class from CSV text, filled out to a full class. */
export function importDraftClass(league: League, rng: Rng, text: string): { count: number; generated: number; errors: string[] } {
  const { rows, errors } = parseDraftCsv(text);
  const cls: Player[] = rows.map((r) => prospectFromRow(league, rng, r, league.draftYear, true));
  const real = cls.length;
  cls.push(...fillClass(league, rng, league.draftYear, real));
  league.draftClass = cls;
  return { count: real, generated: cls.length - real, errors };
}

export function exportDraftClass(league: League): string {
  return toCsv(
    ['name', 'pos', 'college', 'age', 'ovr', 'pot', 'dev'],
    league.draftClass.map((p) => [`${p.first} ${p.last}`, p.pos, p.college ?? '', p.age, p.ovr, p.pot, p.dev === 'Normal' ? '' : p.dev]),
    [`${league.draftYear} draft class. ovr = rating as a rookie, pot = ceiling (both hidden in the game).`],
  );
}

// ---------------------------------------------------------------------------
// Scouting view and draft order
// ---------------------------------------------------------------------------

/** What teams believe a prospect is worth: scouted ceiling counts more than current OVR, youth helps. */
export function prospectValue(p: Player): number {
  const est = estimatedPotential(p);
  const posAdj = p.pos === 'QB' ? 3 : p.pos === 'K' || p.pos === 'P' || p.pos === 'LS' ? -12 : p.pos === 'FB' ? -6 : p.pos === 'HB' ? -1 : 0;
  return 0.45 * p.ovr + 0.55 * est - (p.age - 21) * 0.6 + posAdj;
}

/** The consensus board: prospects ranked by scouted value. */
export function bigBoard(league: League): Player[] {
  return [...league.draftClass].sort((a, b) => prospectValue(b) - prospectValue(a));
}

/** Projected round from a board rank (1-based). */
export function projectedRound(rank: number): string {
  if (rank > CONFIG.draft.rounds * 32) return 'UDFA';
  return `Rd ${Math.ceil(rank / 32)}`;
}

export function prospectGrade(p: Player): string {
  return potentialGrade(estimatedPotential(p));
}

/**
 * Draft order for the season just completed: non-playoff teams by record (worst first),
 * then playoff teams by how far they went; Super Bowl champion last.
 */
export function draftOrder(league: League, rng: Rng): number[] {
  const recs = computeRecords(league);
  const exitRound = new Map<number, number>();
  for (const g of league.games) {
    if (!g.round || !g.played) continue;
    const roundIdx = ['Wild Card', 'Divisional', 'Conference', 'Super Bowl'].indexOf(g.round) + 1;
    for (const t of [g.home, g.away]) exitRound.set(t, Math.max(exitRound.get(t) ?? 0, roundIdx));
    if (g.round === 'Super Bowl') exitRound.set(g.hs! > g.as! ? g.home : g.away, 5);
  }
  const pct = (id: number) => {
    const r = recs.get(id)!;
    return (r.w + r.t / 2) / Math.max(1, r.w + r.l + r.t);
  };
  const coin = new Map(league.teams.map((t) => [t.id, rng.next()]));
  return league.teams
    .map((t) => t.id)
    .sort((a, b) => (exitRound.get(a) ?? 0) - (exitRound.get(b) ?? 0) || pct(a) - pct(b) || coin.get(a)! - coin.get(b)!);
}

/** How much a team needs a position: below its template count, or a weak starter. */
function needAt(league: League, teamId: number, pos: Pos, taken: Player[]): number {
  const roster = [...teamPlayers(league, teamId), ...taken].filter((p) => p.pos === pos).sort((a, b) => b.ovr - a.ovr);
  const short = Math.max(0, ROSTER_TEMPLATE[pos] - roster.length);
  const starterOvr = roster[STARTERS[pos] - 1]?.ovr ?? 50;
  return Math.min(2, short * 0.6 + Math.max(0, (75 - starterOvr) / 10));
}

export interface DraftPick {
  round: number;
  pick: number;
  teamId: number;
  playerId: number;
}

/**
 * Runs all seven rounds. Every team (yours included, until the Phase 2 draft room) picks
 * the best scouted value plus a bonus for positional need, with a little noise.
 * Drafted players join the league on rookie-scale contracts.
 */
export function runDraft(league: League, rng: Rng, order: number[]): DraftPick[] {
  const d = CONFIG.draft;
  const pool = new Set(league.draftClass);
  const picks: DraftPick[] = [];
  const takenBy = new Map<number, Player[]>(league.teams.map((t) => [t.id, []]));
  const value = new Map(league.draftClass.map((p) => [p, prospectValue(p)]));
  let overall = 0;
  for (let round = 1; round <= d.rounds; round++) {
    for (const teamId of order) {
      overall++;
      let best: Player | null = null;
      let bestScore = -Infinity;
      for (const p of pool) {
        const score = value.get(p)! + d.needBonus * needAt(league, teamId, p.pos, takenBy.get(teamId)!) + rng.normal(0, d.noise);
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
      if (!best) break;
      pool.delete(best);
      takenBy.get(teamId)!.push(best);
      best.draft = { year: league.draftYear, round, pick: overall, teamId };
      best.teamId = teamId;
      best.contract = rookieContract(league.draftYear, overall);
      league.players[best.id] = best;
      picks.push({ round, pick: overall, teamId, playerId: best.id });
    }
  }
  // Everyone left is an undrafted free agent.
  for (const p of pool) {
    p.draft = null;
    p.teamId = null;
    p.contract = null;
  }
  league.draftClass = [...pool];
  return picks;
}
