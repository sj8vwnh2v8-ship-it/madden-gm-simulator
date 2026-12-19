import { CONFIG } from '../config';
import type { Player, Pos } from './types';

/** Roster spots per position when a full 53-man roster is generated. Sums to 53. */
export const ROSTER_TEMPLATE: Record<Pos, number> = {
  QB: 3, HB: 4, FB: 1, WR: 6, TE: 3, LT: 2, LG: 2, C: 2, RG: 2, RT: 2,
  LE: 2, RE: 2, DT: 4, LOLB: 2, MLB: 2, ROLB: 2, CB: 5, FS: 2, SS: 2, K: 1, P: 1, LS: 1,
};

/** Minimum bodies a roster must carry at each position to field a team. */
export const ROSTER_MINIMUMS: Record<Pos, number> = {
  QB: 2, HB: 2, FB: 0, WR: 4, TE: 2, LT: 1, LG: 1, C: 1, RG: 1, RT: 1,
  LE: 1, RE: 1, DT: 2, LOLB: 1, MLB: 1, ROLB: 1, CB: 4, FS: 1, SS: 1, K: 1, P: 1, LS: 1,
};

/** Starters per position in the base lineup (11 personnel offense, nickel defense). */
export const STARTERS: Record<Pos, number> = {
  QB: 1, HB: 1, FB: 1, WR: 3, TE: 1, LT: 1, LG: 1, C: 1, RG: 1, RT: 1,
  LE: 1, RE: 1, DT: 2, LOLB: 1, MLB: 1, ROLB: 1, CB: 3, FS: 1, SS: 1, K: 1, P: 1, LS: 1,
};

/** Who can slide over to fill a position when it runs out of healthy bodies. */
export const FALLBACKS: Record<Pos, Pos[]> = {
  QB: [], HB: ['FB', 'WR'], FB: ['HB', 'TE'], WR: ['TE', 'HB', 'CB'], TE: ['FB', 'WR', 'LT'],
  LT: ['RT', 'LG', 'RG', 'C'], RT: ['LT', 'RG', 'LG', 'C'], LG: ['RG', 'C', 'LT', 'RT'], RG: ['LG', 'C', 'RT', 'LT'], C: ['LG', 'RG', 'LT', 'RT'],
  LE: ['RE', 'DT', 'LOLB', 'ROLB'], RE: ['LE', 'DT', 'ROLB', 'LOLB'], DT: ['LE', 'RE', 'MLB'],
  LOLB: ['ROLB', 'MLB', 'SS'], ROLB: ['LOLB', 'MLB', 'SS'], MLB: ['LOLB', 'ROLB', 'SS'],
  CB: ['FS', 'SS', 'WR'], FS: ['SS', 'CB'], SS: ['FS', 'CB', 'MLB'],
  K: ['P'], P: ['K'], LS: ['C', 'TE', 'LG', 'RG'],
};

export const POSITION_GROUPS: { label: string; positions: Pos[] }[] = [
  { label: 'Offense', positions: ['QB', 'HB', 'FB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT'] },
  { label: 'Defense', positions: ['LE', 'RE', 'DT', 'LOLB', 'MLB', 'ROLB', 'CB', 'FS', 'SS'] },
  { label: 'Special Teams', positions: ['K', 'P', 'LS'] },
];

export const JERSEY_RANGES: Record<Pos, [number, number]> = {
  QB: [1, 19], HB: [20, 39], FB: [30, 49], WR: [10, 19], TE: [80, 89],
  LT: [60, 79], LG: [60, 79], C: [50, 79], RG: [60, 79], RT: [60, 79],
  LE: [90, 99], RE: [90, 99], DT: [90, 99], LOLB: [40, 59], MLB: [40, 59], ROLB: [40, 59],
  CB: [20, 39], FS: [20, 49], SS: [20, 49], K: [1, 19], P: [1, 19], LS: [40, 59],
};

/** 0..2 for one position's players: a weak or missing starter is a real need; a thin bench only a small one. */
export function positionNeed(at: Pick<Player, 'ovr'>[], pos: Pos): number {
  const sorted = [...at].sort((a, b) => b.ovr - a.ovr);
  const starterOvr = sorted[STARTERS[pos] - 1]?.ovr ?? 50;
  const missingBackups = Math.max(0, ROSTER_TEMPLATE[pos] - Math.max(sorted.length, STARTERS[pos]));
  const scale = (CONFIG.draft.needScale as Partial<Record<Pos, number>>)[pos] ?? 1;
  return Math.min(2, Math.max(0, (75 - starterOvr) / 10) + missingBackups * CONFIG.draft.backupNeedWeight) * scale;
}
