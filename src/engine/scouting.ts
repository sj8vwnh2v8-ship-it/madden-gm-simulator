import { CONFIG } from '../config';
import { coachScoutMult } from './coaches';
import { collegeRegion } from '../data/teams';
import { estimatedPotential, potentialGrade } from './progression';
import { ATTR_INDEX, type Attr, type League, type Player, type Scout, type ScoutingState, type ScoutRegion } from './types';

export const SCOUT_REGIONS: ScoutRegion[] = ['National', 'West', 'Central', 'Northeast', 'Southeast'];

export function defaultScouting(year: number): ScoutingState {
  const scouts: Scout[] = [
    { name: 'Dale Whitfield', tier: 3, region: 'National' },
    { name: 'Marcus Oyelaran', tier: 2, region: 'Southeast' },
    { name: 'Rick Lindqvist', tier: 1, region: 'West' },
    { name: 'Tony Castellano', tier: 1, region: 'Central' },
    { name: 'Gene Probst', tier: 1, region: 'Northeast' },
  ];
  return { year, scouts, regional: false, national: false, focus: [], focusDone: false, combine: false };
}

/** Resets the scouting calendar for a new class, keeping the staff and their regions. */
export function resetScouting(league: League) {
  const s = league.scouting;
  league.scouting = { ...defaultScouting(league.draftYear), scouts: s?.scouts ?? defaultScouting(league.draftYear).scouts };
}

export function prospectRegion(p: Player): ScoutRegion {
  return collegeRegion(p.college);
}

export function addProgress(p: Player, amount: number) {
  p.scout = Math.min(100, Math.round((p.scout ?? 0) + amount));
}

function scoutFor(league: League, region: ScoutRegion): Scout | undefined {
  return league.scouting.scouts.find((s) => s.region === region);
}

const bonus = (s: Scout | undefined, league: League) => (1 + (s ? CONFIG.scouting.tierBonus[s.tier] : 0)) * coachScoutMult(league);

/** Week 3: each regional scout covers the prospects in his region; the national scout skims everyone. */
export function regionalPass(league: League) {
  const c = CONFIG.scouting;
  const nat = scoutFor(league, 'National');
  for (const p of league.draftClass) {
    const s = scoutFor(league, prospectRegion(p));
    if (s) addProgress(p, c.regional * bonus(s, league));
    if (nat) addProgress(p, c.nationalOnAll * bonus(nat, league));
  }
  league.scouting.regional = true;
}

/** Week 8: the national pass, every scout adds to his region again and the national scout to the top of the board. */
export function nationalPass(league: League) {
  const c = CONFIG.scouting;
  const nat = scoutFor(league, 'National');
  const board = [...league.draftClass].sort((a, b) => b.ovr + b.pot - (a.ovr + a.pot));
  const top = new Set(board.slice(0, 100));
  for (const p of league.draftClass) {
    const s = scoutFor(league, prospectRegion(p));
    if (s) addProgress(p, c.nationalPass * bonus(s, league));
    if (nat && top.has(p)) addProgress(p, c.nationalPass * bonus(nat, league));
  }
  league.scouting.national = true;
}

/** Week 11: up to three focus prospects get a full workup (auto-picked from the board if none were chosen). */
export function focusPass(league: League) {
  const c = CONFIG.scouting;
  if (!league.scouting.focus.length) {
    league.scouting.focus = scoutedBoard(league)
      .filter((p) => (p.scout ?? 0) < 80)
      .slice(0, 3)
      .map((p) => p.id);
  }
  const nat = scoutFor(league, 'National');
  for (const id of league.scouting.focus) {
    const p = league.draftClass.find((x) => x.id === id);
    if (p) addProgress(p, c.focus * bonus(nat, league));
  }
  league.scouting.focusDone = true;
}

/** The combine: measurables become exact for every prospect, and everyone gets a little clearer. */
export function runCombine(league: League) {
  for (const p of league.draftClass) {
    p.combine = true;
    addProgress(p, CONFIG.scouting.combine);
  }
  league.scouting.combine = true;
}

/** Scouting calendar during the regular season (called after each week is played). */
export function scoutingWeek(league: League, weekPlayed: number) {
  if (league.scouting.year !== league.draftYear) resetScouting(league);
  if (weekPlayed >= 3 && !league.scouting.regional) regionalPass(league);
  if (weekPlayed >= 8 && !league.scouting.national) nationalPass(league);
  if (weekPlayed >= 11 && !league.scouting.focusDone) focusPass(league);
}

// ---------------------------------------------------------------------------
// What the user sees
// ---------------------------------------------------------------------------

/** Half-width of the displayed rating range at a given scouting progress. */
export function scoutBand(progress: number): number {
  const c = CONFIG.scouting;
  return c.minBand + (c.maxBand - c.minBand) * (1 - Math.min(100, progress) / 100);
}

/** Deterministic per-prospect error in [-1, 1] (fixed, so the estimate converges instead of jumping around). */
function err(p: Player, salt: number): number {
  let h = (p.id * 2654435761 + salt * 40503) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return ((h % 2001) / 1000 - 1) * 0.9;
}

export const GRADE_NAMES = ['Elite', 'Great', 'Good', 'Solid', 'Decent', 'Marginal', 'Poor'] as const;

export function gradeName(v: number): string {
  if (v >= 90) return 'Elite';
  if (v >= 84) return 'Great';
  if (v >= 78) return 'Good';
  if (v >= 72) return 'Solid';
  if (v >= 66) return 'Decent';
  if (v >= 58) return 'Marginal';
  return 'Poor';
}

const PHYSICAL: Attr[] = ['SPD', 'ACC', 'AGI', 'STR', 'JMP'];

/** Scouted view of one attribute: a range and its grade names (exact physicals after the combine). */
export function scoutedAttr(p: Player, a: Attr): { lo: number; hi: number; grade: string } {
  const v = p.attrs[ATTR_INDEX[a]];
  if (p.combine && PHYSICAL.includes(a)) return { lo: v, hi: v, grade: gradeName(v) };
  const band = scoutBand(p.scout ?? 0);
  const mid = v + err(p, ATTR_INDEX[a] + 7) * band;
  const lo = Math.max(20, Math.round(mid - band));
  const hi = Math.min(99, Math.round(mid + band));
  const g1 = gradeName(lo);
  const g2 = gradeName(hi);
  return { lo, hi, grade: g1 === g2 ? g1 : `${g1}–${g2}` };
}

/** Scouted overall range (what the user's staff believes). */
export function scoutedOvr(p: Player): { lo: number; hi: number; est: number } {
  const band = scoutBand(p.scout ?? 0) * 0.8;
  const est = Math.round(p.ovr + err(p, 1) * band);
  return { lo: Math.round(est - band), hi: Math.round(est + band), est };
}

/** Scouted ceiling grade (letter), sharpened by scouting. */
export function scoutedPotential(p: Player): { est: number; grade: string; band: number } {
  const band = scoutBand(p.scout ?? 0) * 0.9;
  const est = Math.max(p.ovr, Math.min(99, Math.round(p.pot + err(p, 2) * band)));
  return { est, grade: potentialGrade(est), band };
}

/** The user's board: ranked by their own scouted view, not the consensus. */
export function scoutedBoard(league: League): Player[] {
  const val = (p: Player) => 0.45 * scoutedOvr(p).est + 0.55 * scoutedPotential(p).est - (p.age - 21) * 0.6 + (p.pos === 'QB' ? 3 : ['K', 'P', 'LS'].includes(p.pos) ? -12 : p.pos === 'FB' ? -6 : 0) - (p.medical && p.combine ? CONFIG.draftDepth.medicalPenalty[p.medical.risk] : 0);
  return [...league.draftClass].sort((a, b) => val(b) - val(a));
}

/** Consensus grade used around the league (as before scouting). */
export function consensusGrade(p: Player): string {
  return potentialGrade(estimatedPotential(p));
}

export function setScoutRegion(league: League, scoutIdx: number, region: ScoutRegion) {
  const scouts = league.scouting.scouts;
  const other = scouts.findIndex((s) => s.region === region);
  if (other >= 0 && other !== scoutIdx) scouts[other].region = scouts[scoutIdx].region;
  scouts[scoutIdx].region = region;
}

export function toggleFocus(league: League, id: number): boolean {
  const f = league.scouting.focus;
  if (league.scouting.focusDone) return false;
  const i = f.indexOf(id);
  if (i >= 0) f.splice(i, 1);
  else if (f.length < 3) f.push(id);
  else return false;
  return true;
}
