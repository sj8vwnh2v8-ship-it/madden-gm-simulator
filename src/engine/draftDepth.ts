import { CONFIG } from '../config';
import { clampRating, computeOvr } from './ratings';
import { pickLabel, pickValue } from './picks';
import { addProgress } from './scouting';
import { evaluateTrade, tradeContext, usedPick } from './trade';
import type { Rng } from './rng';
import { ATTR_INDEX, type League, type PickAsset, type Player } from './types';

// ---------------------------------------------------------------------------
// Medical red flags
// ---------------------------------------------------------------------------

const MEDICAL: [string, 1 | 2][] = [
  ['Torn ACL in college, fully rehabbed', 1],
  ['Shoulder surgery last year', 1],
  ['Recurring hamstring strains', 1],
  ['Foot fracture (screw inserted)', 1],
  ['Multiple concussions in college', 2],
  ['Two knee surgeries', 2],
  ['Back condition (spinal stenosis)', 2],
];

/** Some prospects carry a medical history: a lower injury rating, found by team doctors at the combine. */
export function rollMedical(rng: Rng, p: Player) {
  const c = CONFIG.draftDepth;
  if (!rng.chance(c.medicalChance)) return;
  const [desc, risk] = rng.weighted(MEDICAL, MEDICAL.map(([, r]) => (r === 1 ? 3 : 1)));
  p.medical = { desc, risk };
  p.attrs[ATTR_INDEX.INJ] = clampRating(p.attrs[ATTR_INDEX.INJ] - c.medicalInj[risk]);
  p.ovr = computeOvr(p.pos, p.attrs);
}

/** Known once the combine physicals are done (to every team), and always after he's drafted. */
export function medicalKnown(p: Player): boolean {
  return !!p.medical && (!!p.combine || p.draft !== undefined);
}

/** Draft-value penalty teams apply once a red flag is known. */
export function medicalPenalty(p: Player): number {
  return medicalKnown(p) ? CONFIG.draftDepth.medicalPenalty[p.medical!.risk] : 0;
}

// ---------------------------------------------------------------------------
// Interviews
// ---------------------------------------------------------------------------

const CHARACTER: Record<string, string> = {
  'Team Player': 'Coaches rave about him: first in, last out, puts the team first.',
  Leader: 'A natural captain. Teammates follow him.',
  Steady: 'Quiet and dependable. No concerns.',
  Competitor: 'Fiery and driven. Hates to lose, sometimes to a fault.',
  Mercenary: 'Business first. Will follow the money when his deal is up.',
  Diva: 'Talented but high-maintenance. Wants the spotlight and the ball.',
};

export function interviewsLeft(league: League): number {
  return CONFIG.draftDepth.interviews - (league.scouting.interviews?.length ?? 0);
}

export function interviewed(league: League, p: Player): boolean {
  return !!league.scouting.interviews?.includes(p.id);
}

/** Before the draft, a prospect's personality is unknown until the user interviews him. */
export function personalityKnown(league: League, p: Player): boolean {
  return !league.draftClass.includes(p) || interviewed(league, p);
}

export function characterReport(p: Player): string {
  return CHARACTER[p.personality] ?? '';
}

/** A formal interview: learn his personality and character, and add some scouting progress. */
export function interviewProspect(league: League, id: number): { ok: boolean; msg: string } {
  const p = league.draftClass.find((x) => x.id === id);
  if (!p) return { ok: false, msg: 'Only prospects in the upcoming class can be interviewed.' };
  if (interviewed(league, p)) return { ok: false, msg: 'Already interviewed.' };
  if (interviewsLeft(league) <= 0) return { ok: false, msg: `You've used all ${CONFIG.draftDepth.interviews} interviews for this class.` };
  (league.scouting.interviews ??= []).push(id);
  addProgress(p, CONFIG.draftDepth.interviewProgress);
  return { ok: true, msg: `${p.first} ${p.last}: ${p.personality}. ${characterReport(p)}` };
}

// ---------------------------------------------------------------------------
// Trade-up calculator
// ---------------------------------------------------------------------------

export interface TradeUpQuote {
  target: PickAsset;
  targetValue: number;
  give: PickAsset[];
  value: number;
  accept: boolean;
  text: string;
}

/**
 * What it costs to move up to a pick: the cheapest package of your picks (this draft and the next
 * two) that the owner accepts, using the same value chart and difficulty as every trade.
 */
export function tradeUpQuote(league: League, targetId: number): TradeUpQuote | null {
  const target = league.picks.find((p) => p.id === targetId);
  if (!target || target.owner === league.userTeamId || usedPick(league, target)) return null;
  const mine = league.picks.filter((p) => p.owner === league.userTeamId && !usedPick(league, p)).sort((a, b) => pickValue(league, b) - pickValue(league, a));
  const targetValue = pickValue(league, target);
  const ctx = tradeContext(league);
  const accepts = (give: PickAsset[]) =>
    evaluateTrade(league, { teamId: target.owner, players: [], picks: [target.id] }, { teamId: league.userTeamId, players: [], picks: give.map((p) => p.id) }, ctx).accept;
  // Start from your best pick worth less than the target (the swap), then add the smallest picks that close the gap.
  const base = mine.find((p) => pickValue(league, p) < targetValue);
  const give: PickAsset[] = base ? [base] : [];
  const rest = mine.filter((p) => p !== base).sort((a, b) => pickValue(league, a) - pickValue(league, b));
  let accept = give.length > 0 && accepts(give);
  while (!accept && give.length < CONFIG.trade.maxAssets) {
    const have = give.reduce((s, p) => s + pickValue(league, p), 0);
    const gap = targetValue * CONFIG.draftDepth.tradeUpTarget - have;
    // The smallest remaining pick that covers the gap, or else the biggest one left.
    const left = rest.filter((p) => !give.includes(p));
    if (!left.length) break;
    const next = left.find((p) => pickValue(league, p) >= gap) ?? left[left.length - 1];
    give.push(next);
    accept = accepts(give);
  }
  const value = give.reduce((s, p) => s + pickValue(league, p), 0);
  const text = accept
    ? `${league.teams[target.owner].abbr} would give you ${pickLabel(league, target)} for ${give.map((p) => pickLabel(league, p)).join(' + ')}.`
    : `You don't have enough picks to move up to ${pickLabel(league, target)}.`;
  return { target, targetValue, give, value, accept, text };
}
