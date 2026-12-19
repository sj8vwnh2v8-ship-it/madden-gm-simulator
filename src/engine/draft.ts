import { CONFIG } from '../config';
import { medicalPenalty, rollMedical } from './draftDepth';
import { makeGenerational, rollGem } from './breakout';
import { DRAFT_CLASS_CSV } from '../data/draft';
import { COLLEGES } from '../data/colleges';
import { parseCsvObjects, toCsv } from './csv';
import { createPlayer } from './playerGen';
import { estimatedPotential, potentialGrade } from './progression';
import { computeRecords } from './standings';
import { teamRating } from './teamRating';
import { rookieContract, teamPlayers } from './contracts';
import { chartValue, ensurePicks, pickLabel, pickValue } from './picks';
import { executeTrade, offerKey } from './trade';
import { resetScouting, scoutedBoard } from './scouting';
import { positionNeed } from './positions';
import { splitName } from './rosterCsv';
import type { Rng } from './rng';
import { DEV_TRAITS, POSITIONS, type DevTrait, type DraftSlot, type League, type PickAsset, type Player, type Pos, type TradeOffer } from './types';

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

let classShift = 0;

function generatedOvr(rng: Rng): number {
  const d = CONFIG.draft;
  return Math.round(Math.max(d.ovrMin, Math.min(d.ovrMax, rng.normal(d.ovrMean + classShift, d.ovrSd))));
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
  classShift = league.settings?.draftClassStrength ?? 0;
  const out: Player[] = [];
  if (csv) for (const row of parseDraftCsv(csv).rows) out.push(prospectFromRow(league, rng, row, year, true));
  const cls = [...out, ...fillClass(league, rng, year, out.length)];
  addClassSurprises(rng, cls);
  return cls;
}

/** Hidden gems all through the class (more among the overlooked), and now and then a generational talent at the top. */
export function addClassSurprises(rng: Rng, cls: Player[]) {
  const ranked = [...cls].sort((a, b) => prospectValue(b) - prospectValue(a));
  ranked.forEach((p, i) => (rollGem(rng, p, i >= 100), rollMedical(rng, p)));
  if (rng.chance(CONFIG.breakout.generationalChance)) {
    const top = ranked.slice(0, 5).filter((p) => !['K', 'P', 'LS', 'FB'].includes(p.pos));
    if (top.length) makeGenerational(rng, rng.pick(top));
  }
}

/** Replaces the upcoming class from CSV text, filled out to a full class. */
export function importDraftClass(league: League, rng: Rng, text: string): { count: number; generated: number; errors: string[] } {
  const { rows, errors } = parseDraftCsv(text);
  const cls: Player[] = rows.map((r) => prospectFromRow(league, rng, r, league.draftYear, true));
  const real = cls.length;
  cls.push(...fillClass(league, rng, league.draftYear, real));
  addClassSurprises(rng, cls);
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
  return 0.45 * p.ovr + 0.55 * est - (p.age - 21) * 0.6 + posAdj - medicalPenalty(p);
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
export function needAt(league: League, teamId: number, pos: Pos, taken: Player[]): number {
  return positionNeed([...teamPlayers(league, teamId), ...taken].filter((p) => p.pos === pos), pos);
}


/** Need at every position for one team (one roster scan). */
export function needMap(league: League, teamId: number): Record<Pos, number> {
  const roster = teamPlayers(league, teamId);
  const out = {} as Record<Pos, number>;
  for (const pos of POSITIONS) out[pos] = positionNeed(roster.filter((p) => p.pos === pos), pos);
  return out;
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

// ---------------------------------------------------------------------------
// The live draft (Phase 2): pick by pick, with draft-day trades
// ---------------------------------------------------------------------------

/** Sets up the draft board: every pick of this year's draft, in order. */
export function startDraft(league: League) {
  const order = league.draftOrder ?? league.teams.map((t) => t.id);
  const year = league.draftYear;
  const slots: DraftSlot[] = [];
  let overall = 0;
  for (let round = 1; round <= CONFIG.draft.rounds; round++) {
    for (const orig of order) {
      overall++;
      const pk = league.picks.find((p) => p.season === year && p.round === round && p.orig === orig);
      if (pk) slots.push({ overall, round, pickId: pk.id });
    }
  }
  league.draft = { year, slots, next: 0, offers: [], log: [], rank: Object.fromEntries(bigBoard(league).map((p, i) => [p.id, i + 1])) };
}

export function slotPick(league: League, slot: DraftSlot): PickAsset {
  return league.picks.find((p) => p.id === slot.pickId)!;
}

export function onTheClock(league: League): { slot: DraftSlot; teamId: number } | null {
  const d = league.draft;
  if (!d || d.next >= d.slots.length) return null;
  const slot = d.slots[d.next];
  return { slot, teamId: slotPick(league, slot).owner };
}

export function draftDone(league: League): boolean {
  return !!league.draft && league.draft.next >= league.draft.slots.length;
}

export function userOnClock(league: League): boolean {
  return onTheClock(league)?.teamId === league.userTeamId;
}

/** Drafts a prospect with the pick on the clock. */
export function makePick(league: League, playerId: number): Player | null {
  const now = onTheClock(league);
  if (!now) return null;
  const p = league.draftClass.find((x) => x.id === playerId);
  if (!p) return null;
  const { slot, teamId } = now;
  const rank = league.draft!.rank?.[p.id];
  if (rank) slot.grade = pickGrade(rank, slot.overall, needMap(league, teamId)[p.pos]);
  p.draft = { year: league.draftYear, round: slot.round, pick: slot.overall, teamId };
  p.teamId = teamId;
  p.ps = false;
  p.contract = { ...rookieContract(league.draftYear, slot.overall), rookie: true };
  league.players[p.id] = p;
  league.draftClass = league.draftClass.filter((x) => x !== p);
  slot.playerId = p.id;
  const t = league.teams[teamId];
  const line = `R${slot.round} #${slot.overall} ${t.abbr}: ${p.pos} ${p.first} ${p.last} (${p.college})${slot.grade ? ` · ${slot.grade}` : ''}`;
  league.draft!.log.push(line);
  league.draft!.next++;
  league.draft!.offers = [];
  if (teamId === league.userTeamId || slot.overall === 1)
    league.news.unshift({ season: league.season, week: league.week, text: slot.overall === 1 ? `${t.abbr} take ${p.pos} ${p.first} ${p.last} (${p.college}) first overall in the ${league.draftYear} draft.` : `You drafted ${line}.` });
  return p;
}

/** CPU choice: consensus value plus positional need, with a little noise. */
export function cpuChoice(league: League, rng: Rng, teamId: number): Player | null {
  const d = CONFIG.draft;
  const need = needMap(league, teamId);
  let best: Player | null = null;
  let bestScore = -Infinity;
  for (const p of league.draftClass) {
    const score = prospectValue(p) + d.needBonus * need[p.pos] + rng.normal(0, d.noise);
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

/** The user's auto pick: their own scouted board plus need. */
export function userAutoChoice(league: League): Player | null {
  const board = scoutedBoard(league).slice(0, 25);
  const need = needMap(league, league.userTeamId);
  let best: Player | null = null;
  let bestScore = -Infinity;
  board.forEach((p, i) => {
    const score = -i + CONFIG.draft.needBonus * need[p.pos];
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  });
  return best;
}

/** A CPU team on a later pick trades up into this slot when a prospect it likes has fallen. */
function draftDayTrade(league: League, rng: Rng): boolean {
  const now = onTheClock(league);
  if (!now || now.teamId === league.userTeamId || !rng.chance(CONFIG.trade.draftTradeChance)) return false;
  const year = league.draftYear;
  const later = league.draft!.slots.slice(league.draft!.next + 1, league.draft!.next + 40).map((s) => slotPick(league, s)).filter((p) => p.owner !== league.userTeamId && p.owner !== now.teamId);
  if (!later.length) return false;
  const buyerPick = rng.pick(later);
  const buyer = buyerPick.owner;
  const need = chartValue(now.slot.overall) * 1.05;
  const give: PickAsset[] = [buyerPick];
  let value = chartValue(league.draft!.slots.find((s) => s.pickId === buyerPick.id)!.overall);
  const extras = league.picks
    .filter((p) => p.owner === buyer && p.id !== buyerPick.id && !league.draft!.slots.some((s) => s.pickId === p.id && s.playerId !== undefined) && (p.season > year || league.draft!.slots.findIndex((s) => s.pickId === p.id) > league.draft!.next))
    .sort((a, b) => pickValue(league, b) - pickValue(league, a));
  for (const pk of extras) {
    if (value >= need || give.length >= 3) break;
    const v = pickValue(league, pk);
    if (value + v > need * 1.6) continue;
    give.push(pk);
    value += v;
  }
  if (value < need) return false;
  executeTrade(league, { teamId: now.teamId, players: [], picks: [now.slot.pickId] }, { teamId: buyer, players: [], picks: give.map((p) => p.id) });
  league.draft!.log.push(`Trade: ${league.teams[buyer].abbr} move up to #${now.slot.overall} with ${league.teams[now.teamId].abbr}.`);
  return true;
}

/** Offers to the user, on the clock, from teams that want to move up. */
export function userTradeDownOffers(league: League, rng: Rng): TradeOffer[] {
  const now = onTheClock(league);
  if (!now || now.teamId !== league.userTeamId) return [];
  const d = league.draft!;
  const target = chartValue(now.slot.overall);
  const out: TradeOffer[] = [];
  const later = d.slots.slice(d.next + 1, d.next + 50).map((s) => ({ s, pk: slotPick(league, s) })).filter((x) => x.pk.owner !== league.userTeamId);
  rng.shuffle(later);
  const used = new Set<number>();
  for (const { s, pk } of later) {
    if (out.length >= 2 || used.has(pk.owner)) continue;
    const give: PickAsset[] = [pk];
    let value = chartValue(s.overall);
    const want = target * rng.range(1.02, 1.15);
    const extras = league.picks
      .filter((p) => p.owner === pk.owner && p.id !== pk.id && !d.slots.some((x) => x.pickId === p.id && (x.playerId !== undefined || d.slots.indexOf(x) <= d.next)))
      .sort((a, b) => pickValue(league, a) - pickValue(league, b));
    for (const x of extras) {
      if (value >= want || give.length >= 3) break;
      give.push(x);
      value += pickValue(league, x);
    }
    if (value < target) continue;
    used.add(pk.owner);
    out.push({
      id: league.nextOfferId++,
      from: { teamId: pk.owner, players: [], picks: give.map((p) => p.id) },
      to: { teamId: league.userTeamId, players: [], picks: [now.slot.pickId] },
      note: `${league.teams[pk.owner].abbr} want to move up to #${now.slot.overall}: ${give.map((p) => pickLabel(league, p)).join(' + ')}`,
      expires: offerKey(league),
    });
  }
  return out;
}

/**
 * Sims picks until the user is on the clock (or the draft ends). With `throughUser`, the
 * user's picks are made automatically too.
 */
export function simDraft(league: League, rng: Rng, throughUser = false) {
  for (let guard = 0; guard < 400; guard++) {
    const now = onTheClock(league);
    if (!now) return;
    if (now.teamId === league.userTeamId) {
      if (!throughUser) {
        if (!league.draft!.offers.length) league.draft!.offers = userTradeDownOffers(league, rng);
        return;
      }
      const p = userAutoChoice(league);
      if (!p) return;
      makePick(league, p.id);
      continue;
    }
    if (draftDayTrade(league, rng)) continue;
    const p = cpuChoice(league, rng, now.teamId);
    if (!p) {
      league.draft!.next = league.draft!.slots.length;
      return;
    }
    makePick(league, p.id);
  }
}

/** After the last pick: used picks go away, undrafted prospects become free agents, the next class arrives. */
export function finishDraft(league: League, rng: Rng): Player[] {
  const year = league.draftYear;
  const grades = draftClassGrades(league);
  const mine = grades.find((g) => g.teamId === league.userTeamId);
  if (grades.length)
    league.news.unshift({
      season: league.season,
      week: league.week,
      kind: 'draft',
      text: `${year} draft grades: ${mine ? `your class ${mine.grade} (#${grades.indexOf(mine) + 1} of ${grades.length}); ` : ''}best ${grades.slice(0, 3).map((g) => `${league.teams[g.teamId].abbr} ${g.grade}`).join(', ')}.`,
    });
  league.picks = league.picks.filter((p) => p.season !== year);
  const undrafted = [...league.draftClass].sort((a, b) => prospectValue(b) - prospectValue(a)).slice(0, 140);
  for (const p of undrafted) {
    p.draft = null;
    p.teamId = null;
    p.contract = null;
    league.players[p.id] = p;
  }
  league.draftYear = year + 1;
  league.draftClass = buildDraftClass(league, rng, league.draftYear);
  ensurePicks(league);
  resetScouting(league);
  return undrafted;
}

// ---------------------------------------------------------------------------
// Mock draft and pick grades
// ---------------------------------------------------------------------------

/** Grade for taking the prospect ranked `rank` on the consensus board at pick `overall`. */
export function pickGrade(rank: number, overall: number, need: number): string {
  const d = CONFIG.draft;
  const ratio = chartValue(rank) / chartValue(overall) + (need >= 0.6 ? d.gradeNeedBonus : 0);
  return d.gradeScale.find(([min]) => ratio >= min)![1];
}

/** Each team's class grade (average of its pick grades), best first. */
export function draftClassGrades(league: League): { teamId: number; grade: string; picks: number; gpa: number }[] {
  const pts = CONFIG.draft.gradePoints;
  const by = new Map<number, number[]>();
  for (const s of league.draft?.slots ?? []) {
    if (!s.grade || s.playerId === undefined) continue;
    const team = league.players[s.playerId]?.draft?.teamId;
    if (team === undefined) continue;
    (by.get(team) ?? by.set(team, []).get(team)!).push(pts[s.grade] ?? 2);
  }
  const letter = (gpa: number) => Object.entries(pts).sort((a, b) => b[1] - a[1]).find(([, v]) => gpa >= v - 0.15)?.[0] ?? 'F';
  return [...by.entries()]
    .map(([teamId, g]) => {
      const gpa = g.reduce((s, x) => s + x, 0) / g.length;
      return { teamId, gpa, grade: letter(gpa), picks: g.length };
    })
    .sort((a, b) => b.gpa - a.gpa);
}

export interface MockPick {
  overall: number;
  teamId: number;
  playerId: number;
}

/**
 * A media mock draft: the next `count` picks, each team taking the consensus best player plus need
 * (no noise). Before the draft it uses the set draft order, or the current standings.
 */
export function mockDraft(league: League, count = 32): MockPick[] {
  const d = CONFIG.draft;
  let order: { overall: number; teamId: number }[];
  if (league.draft && !draftDone(league)) {
    order = league.draft.slots.slice(league.draft.next, league.draft.next + count).map((s) => ({ overall: s.overall, teamId: slotPick(league, s).owner }));
  } else {
    const recs = computeRecords(league);
    const pct = (id: number) => {
      const r = recs.get(id)!;
      return (r.w + r.t / 2) / Math.max(1, r.w + r.l + r.t);
    };
    // Before games are played, the weakest rosters are projected to pick first.
    const rating = new Map(league.teams.map((t) => [t.id, teamRating(league, t)]));
    const teams = league.draftOrder ?? league.teams.map((t) => t.id).sort((a, b) => pct(a) - pct(b) || rating.get(a)! - rating.get(b)!);
    order = [];
    for (let round = 1; order.length < count && round <= d.rounds; round++)
      for (const orig of teams) {
        if (order.length >= count) break;
        const pk = league.picks.find((p) => p.season === league.draftYear && p.round === round && p.orig === orig);
        if (pk) order.push({ overall: order.length + 1, teamId: pk.owner });
      }
  }
  const pool = new Set(league.draftClass);
  const value = new Map(league.draftClass.map((p) => [p, prospectValue(p)]));
  const taken = new Map<number, Player[]>();
  const out: MockPick[] = [];
  for (const { overall, teamId } of order) {
    let best: Player | null = null;
    let bestScore = -Infinity;
    const mine = taken.get(teamId) ?? [];
    const need = needMap(league, teamId);
    for (const pos of new Set(mine.map((p) => p.pos))) need[pos] = needAt(league, teamId, pos, mine);
    for (const p of pool) {
      const score = value.get(p)! + d.needBonus * need[p.pos];
      if (score > bestScore) [best, bestScore] = [p, score];
    }
    if (!best) break;
    pool.delete(best);
    taken.set(teamId, [...mine, best]);
    out.push({ overall, teamId, playerId: best.id });
  }
  return out;
}
