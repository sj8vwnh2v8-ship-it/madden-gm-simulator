import { CONFIG } from '../config';
import { computeRecords } from './standings';
import { teamRating } from './teamRating';
import type { League, PickAsset } from './types';

/** Draft value chart: points for an overall pick number (1 = first overall). */
export function chartValue(overall: number): number {
  const c = CONFIG.pickValue;
  return Math.max(c.floor, Math.round(c.first * Math.exp(-c.decay * (overall - 1))));
}

/** Makes sure every team owns its own picks for the next draft and the two after (unless traded). */
export function ensurePicks(league: League) {
  for (let y = league.draftYear; y <= league.draftYear + CONFIG.trade.futureYears; y++) {
    if (league.picks.some((p) => p.season === y)) continue;
    for (let round = 1; round <= CONFIG.draft.rounds; round++)
      for (const t of league.teams) league.picks.push({ id: league.nextPickId++, season: y, round, orig: t.id, owner: t.id });
  }
}

export function teamPicks(league: League, teamId: number): PickAsset[] {
  return league.picks.filter((p) => p.owner === teamId).sort((a, b) => a.season - b.season || a.round - b.round || pickSlot(league, a) - pickSlot(league, b));
}

const orderCache = new WeakMap<League, { key: string; order: number[] }>();

/**
 * First-round order (team ids, worst first). Exact once the league year starts; during a
 * season it is projected from the record so far blended with team strength.
 */
export function projectedOrder(league: League): number[] {
  if (league.draftOrder && league.draftYear === league.season) return league.draftOrder;
  const key = `${league.season}-${league.phase}-${league.week}`;
  const hit = orderCache.get(league);
  if (hit && hit.key === key) return hit.order;
  const recs = computeRecords(league);
  const score = new Map<number, number>();
  for (const t of league.teams) {
    const r = recs.get(t.id)!;
    const gp = r.w + r.l + r.t;
    const ratingPct = 0.5 + (teamRating(league, t) - 75) * 0.06;
    const recPct = gp ? (r.w + r.t / 2) / gp : 0.5;
    const w = Math.min(1, gp / 17);
    score.set(t.id, recPct * w + ratingPct * (1 - w));
  }
  const order = league.teams.map((t) => t.id).sort((a, b) => score.get(a)! - score.get(b)! || a - b);
  orderCache.set(league, { key, order });
  return order;
}

/** Overall pick number (exact for this year's draft once the order is set, otherwise projected). */
export function pickSlot(league: League, pick: PickAsset): number {
  const order = projectedOrder(league);
  const idx = order.indexOf(pick.orig);
  if (pick.season === league.draftYear) return (pick.round - 1) * 32 + idx + 1;
  // Future years: regress the projection halfway to the middle of the round.
  return (pick.round - 1) * 32 + Math.round((idx + 1 + 16.5) / 2);
}

/** Value of a pick on the draft chart, discounted for years out. */
export function pickValue(league: League, pick: PickAsset): number {
  const years = Math.max(0, pick.season - league.draftYear);
  return Math.round(chartValue(pickSlot(league, pick)) * Math.pow(CONFIG.trade.futurePickDiscount, years));
}

export function pickLabel(league: League, pick: PickAsset, withOrig = true): string {
  const exact = pick.season === league.draftYear && !!league.draftOrder && league.draftYear === league.season;
  const slot = pickSlot(league, pick);
  const inRound = ((slot - 1) % 32) + 1;
  const via = withOrig && pick.orig !== pick.owner ? ` (${league.teams[pick.orig].abbr})` : '';
  return `${pick.season} R${pick.round}${exact ? ` #${inRound}` : ''}${via}`;
}
