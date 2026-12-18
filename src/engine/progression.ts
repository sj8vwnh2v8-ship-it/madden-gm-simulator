import { CONFIG } from '../config';
import { clampRating, computeOvr, weightedAttrIndices } from './ratings';
import { ATTR_INDEX, type Player } from './types';
import type { Rng } from './rng';

/** Expected overall change over one offseason, before noise. */
export function expectedChange(p: Player, speed: number): number {
  const peak = CONFIG.progression.peakAge[p.pos];
  const dev = CONFIG.progression.devBonus[p.dev];
  let base: number;
  if (p.age <= peak - 4) base = 2.2 + dev * 0.8;
  else if (p.age < peak) base = 0.8 + dev * 0.5;
  else if (p.age <= peak + 1) base = -0.5 + dev * 0.2;
  else base = -1.5 * (p.age - peak - 1) - 1.5 + dev * 0.2;
  if (p.age <= 24 && p.ovr < 65) base += 1.5;
  // Ceiling: the better a player already is, the harder it is to improve.
  if (base > 0) base *= Math.max(0.25, (99 - p.ovr) / 25) * speed;
  return base;
}

/** Offseason aging: applies after the season, before age increments. */
export function progressPlayer(p: Player, rng: Rng, speed: number): number {
  const before = p.ovr;
  const change = expectedChange(p, speed) + rng.normal(0, 2);
  const idx = weightedAttrIndices(p.pos);
  for (const i of idx) p.attrs[i] = clampRating(p.attrs[i] + change * rng.range(0.6, 1.4));
  // Declining players lose a step of speed and quickness on top.
  if (change < 0) {
    for (const a of ['SPD', 'ACC', 'AGI'] as const) p.attrs[ATTR_INDEX[a]] = clampRating(p.attrs[ATTR_INDEX[a]] + change * 0.5 * rng.range(0.5, 1.2));
  }
  p.attrs[ATTR_INDEX.AWR] = clampRating(p.attrs[ATTR_INDEX.AWR] + (p.age < 30 ? 1 : 0));
  p.ovr = computeOvr(p.pos, p.attrs);
  return p.ovr - before;
}

export function retirementChance(p: Player): number {
  const offset = p.pos === 'K' || p.pos === 'P' || p.pos === 'LS' ? CONFIG.retirement.kickerAgeOffset : 0;
  const age = p.age - offset;
  let chance = 0;
  for (const [a, c] of CONFIG.retirement.byAge) if (age >= a) chance = c;
  if (age >= 39) chance = 0.95;
  if (p.ovr < 70 && age >= 30) chance += 0.15;
  if (p.ovr >= 85) chance *= 0.5;
  if (p.injury && p.injury.weeks >= 10 && age >= 30) chance += 0.15;
  return Math.min(0.97, chance);
}
