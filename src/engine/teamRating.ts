import { buildLineup, type Lineup } from './depth';
import type { League, Player, Team } from './types';
import { CONFIG } from '../config';

/**
 * Team overall: weighted average of the starting lineup's OVR. The weights match how
 * much each unit moves results in the sim (the quarterback most of all).
 */
export function lineupRating(l: Lineup): number {
  const w = CONFIG.teamRating;
  let sum = 0;
  let wsum = 0;
  const add = (p: Player | null | undefined, weight: number) => {
    if (!p) return;
    sum += p.ovr * weight;
    wsum += weight;
  };
  add(l.QB, w.QB);
  add(l.HB[0], w.HB);
  l.WR.forEach((p) => add(p, w.WR));
  add(l.TE[0], w.TE);
  l.OL.forEach((p) => add(p, w.OL));
  l.DE.forEach((p) => add(p, w.DE));
  l.DT.forEach((p) => add(p, w.DT));
  l.LB.forEach((p) => add(p, w.LB));
  l.CB.forEach((p) => add(p, w.CB));
  l.S.forEach((p) => add(p, w.S));
  add(l.K, w.K);
  add(l.P, w.P);
  return wsum ? sum / wsum : 0;
}

export function teamRating(league: League, team: Team): number {
  return lineupRating(buildLineup(league, team));
}

export interface TeamRatings {
  overall: number;
  offense: number;
  defense: number;
  qb: number;
}

export function teamRatings(league: League, team: Team): TeamRatings {
  const l = buildLineup(league, team);
  const avg = (ps: Player[]) => ps.reduce((s, p) => s + p.ovr, 0) / Math.max(1, ps.length);
  return {
    overall: lineupRating(l),
    offense: avg([l.QB, l.QB, l.HB[0], ...l.WR, l.TE[0], ...l.OL].filter(Boolean)),
    defense: avg([...l.DE, ...l.DT, ...l.LB, ...l.CB, ...l.S]),
    qb: l.QB?.ovr ?? 0,
  };
}
