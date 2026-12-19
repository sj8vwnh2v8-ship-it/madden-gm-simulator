import { CONFIG } from '../config';
import { ARCHETYPES, clampRating, computeOvr, weightedAttrIndices } from './ratings';
import { ATTR_INDEX, type Attr, type Player } from './types';
import { shiftAttrsToOvr } from './editPlayer';
import type { Rng } from './rng';

/** Share of a season a player started (0..1), from games started. */
export function playingTime(p: Player, season: number): number {
  return Math.min(1, (p.stats[season]?.gs ?? 0) / CONFIG.progression.fullTimeStarts);
}

/**
 * Expected OVR change over one offseason, before noise.
 *  - Growth phase (younger than the position's peak age): close a share of the gap to
 *    potential. The share depends on age, dev trait and playing time.
 *  - Prime (peak age and the year after): small drift.
 *  - Decline: an accelerating loss each year past the prime; dev trait slows it a little.
 * `pot` lets the UI project with the scouted (estimated) potential instead of the true one.
 */
export function expectedChange(p: Player, speed: number, playing: number, pot = p.pot): number {
  const c = CONFIG.progression;
  const peak = c.peakAge[p.pos];
  const gap = Math.max(0, pot - p.ovr);
  const devMult = c.devGrowth[p.dev];
  const playMult = c.playingTimeMin + (c.playingTimeMax - c.playingTimeMin) * playing;
  if (p.age < peak) {
    const rate = c.growthRateByAge.find(([age]) => p.age <= age)?.[1] ?? c.growthRateLate;
    return gap * rate * devMult * playMult * speed;
  }
  if (p.age <= peak + 1) return gap * c.primeGrowthRate * devMult * speed + c.primeDrift;
  return -c.declinePerYear * (p.age - peak - 1) - c.declineBase + c.devDeclineRelief[p.dev];
}

/** Offseason aging: applies after the season, before age increments. Returns the OVR change. */
export function progressPlayer(p: Player, rng: Rng, speed: number, season: number): number {
  const c = CONFIG.progression;
  const before = p.ovr;
  const peak = c.peakAge[p.pos];
  const change = expectedChange(p, speed, playingTime(p, season)) + rng.normal(0, p.age < peak ? c.youngNoise : c.oldNoise);
  const idx = weightedAttrIndices(p.pos);
  // Archetype attributes grow faster (a Power Back gains TRK/STR/BCV) and hold up better with age.
  const arch = new Set((ARCHETYPES[p.pos][p.archetype] ?? []).map((a) => ATTR_INDEX[a]));
  const archMult = (i: number) => (change > 0 ? (arch.has(i) ? c.archetypeGrowth : c.archetypeOtherGrowth) : arch.has(i) ? c.archetypeHold : 1);
  // OVR stretches attribute changes by ~1.15, so scale down to land near `change`.
  for (const i of idx) p.attrs[i] = clampRating(p.attrs[i] + (change / 1.15) * archMult(i) * rng.range(0.6, 1.4));
  // Archetype attributes outside the overall formula (a Scrambler's ACC) still grow with him.
  if (change > 0) for (const i of arch) if (!idx.includes(i)) p.attrs[i] = clampRating(p.attrs[i] + change * 0.8 * rng.range(0.6, 1.4));
  // Declining players lose a step of speed and quickness on top.
  if (change < 0) {
    for (const a of ['SPD', 'ACC', 'AGI'] as const) p.attrs[ATTR_INDEX[a]] = clampRating(p.attrs[ATTR_INDEX[a]] + change * 0.5 * rng.range(0.5, 1.2));
  }
  p.attrs[ATTR_INDEX.AWR] = clampRating(p.attrs[ATTR_INDEX.AWR] + (p.age < 30 ? 1 : 0));
  p.ovr = computeOvr(p.pos, p.attrs);
  // Land the overall on the intended change: the speed loss is part of the decline, not on top of it.
  const target = Math.max(1, Math.min(99, Math.round(before + change)));
  if (Math.abs(p.ovr - target) > 1) {
    p.attrs = shiftAttrsToOvr(p.pos, p.attrs, target);
    p.ovr = computeOvr(p.pos, p.attrs);
  }
  // Potential: young players' ceilings get revised (booms and busts); past the prime the
  // ceiling is simply where the player is now.
  if (p.age < peak) p.pot = Math.round(Math.min(99, p.pot + rng.normal(0, c.potRevisionSd)));
  else if (p.age > peak + 1) p.pot = p.ovr;
  p.pot = Math.max(p.pot, p.ovr);
  return p.ovr - before;
}

/** Hidden ceiling for a new player: headroom shrinks with age, grows with dev trait. */
export function initialPotential(rng: Rng, ovr: number, age: number, dev: Player['dev']): number {
  const c = CONFIG.progression;
  const [mean, sd] = c.headroomByAge.find(([a]) => age <= a)?.slice(1) ?? [0, 1];
  const headroom = Math.max(0, rng.normal(mean, sd)) + c.devHeadroom[dev];
  return Math.max(ovr, Math.min(99, Math.round(ovr + headroom)));
}

// ---------------------------------------------------------------------------
// What the player card shows: an estimate of potential with a confidence level
// ---------------------------------------------------------------------------

export type Confidence = 'Low' | 'Medium' | 'High' | 'Exact';

export function potentialConfidence(p: Player): { level: Confidence; band: number } {
  const c = CONFIG.progression;
  if (p.yearsPro >= c.potExactAfterYears || p.age >= 28) return { level: 'Exact', band: 0 };
  const band = c.potBandByYears[p.yearsPro] ?? 0;
  return { level: band >= 6 ? 'Low' : band >= 3 ? 'Medium' : 'High', band };
}

/** Scouted potential: the true ceiling plus a fixed per-player error that shrinks with experience. */
export function estimatedPotential(p: Player): number {
  const { band } = potentialConfidence(p);
  return Math.max(p.ovr, Math.min(99, Math.round(p.pot + p.potNoise * band)));
}

/** Scouted range for the ceiling: the estimate plus or minus the confidence band. */
export function potentialRange(p: Player): [number, number] {
  const { band } = potentialConfidence(p);
  const est = estimatedPotential(p);
  return [Math.max(p.ovr, est - band), Math.min(99, est + band)];
}

const GRADES: [number, string][] = [
  [92, 'A+'], [88, 'A'], [85, 'A-'], [82, 'B+'], [79, 'B'], [76, 'B-'], [73, 'C+'], [70, 'C'], [67, 'C-'], [64, 'D+'], [61, 'D'], [58, 'D-'],
];

export function potentialGrade(pot: number): string {
  for (const [min, g] of GRADES) if (pot >= min) return g;
  return 'F';
}

/** Next season's OVR as the scouts see it: expected change using the estimated potential, no noise. */
export function projectedOvr(p: Player, season: number, speed = 1): number {
  // Before any games are played, last season's playing time is the best guess.
  const basis = p.stats[season]?.gp ? season : season - 1;
  const change = expectedChange(p, speed * CONFIG.progression.speed, playingTime(p, basis), estimatedPotential(p));
  return Math.max(0, Math.min(99, Math.round(p.ovr + change)));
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

// ---------------------------------------------------------------------------
// In-season XP and training (Phase 2)
// ---------------------------------------------------------------------------

const OFFENSE = new Set(['QB', 'HB', 'FB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT']);

/**
 * Weekly XP: playing in a game (more for starting) plus the team's training focus.
 * Every `threshold` XP (faster for better dev traits) a player below his ceiling and not
 * past his prime gains a small step on his position's key ratings.
 * Returns players who improved this week.
 */
export function weeklyXp(players: Player[], lines: Record<number, { gp?: number; gs?: number }>, focus: string, rng: Rng, mult: (p: Player) => number = () => 1): Player[] {
  const c = CONFIG.xp;
  const out: Player[] = [];
  for (const p of players) {
    const line = lines[p.id];
    let xp = (line?.gp ? c.perGame : 0) + (line?.gs ? c.perStart : 0) + (c.training[focus] ?? 0);
    const covered = focus === 'Offense' ? OFFENSE.has(p.pos) : focus === 'Defense' ? !OFFENSE.has(p.pos) && !['K', 'P', 'LS'].includes(p.pos) : focus === 'Young Players' ? p.age <= 25 : false;
    if (covered) xp += c.focusBonus;
    p.xp = (p.xp ?? 0) + xp * (c.devMult[p.dev] ?? 1) * mult(p);
    if (p.xp < c.threshold) continue;
    p.xp -= c.threshold;
    const peak = CONFIG.progression.peakAge[p.pos];
    if (p.age > peak + 1 || p.ovr >= p.pot) continue;
    const before = p.ovr;
    const idx = weightedAttrIndices(p.pos);
    for (const i of idx) if (rng.chance(0.6)) p.attrs[i] = clampRating(p.attrs[i] + 1);
    p.ovr = Math.min(p.pot, computeOvr(p.pos, p.attrs));
    if (p.ovr > before) out.push(p);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Dev trait changes (once per offseason, at most one tier)
// ---------------------------------------------------------------------------

const TIERS: Player['dev'][] = ['Normal', 'Star', 'Superstar', 'X-Factor'];
/** OVR a full-time starter needs to earn the next tier up. */
const UP_OVR: Record<string, number> = { Normal: 78, Star: 85, Superstar: 91 };
/** Below this OVR (or benched) a player can drop from the tier. */
const KEEP_OVR: Record<string, number> = { Star: 72, Superstar: 80, 'X-Factor': 86 };

/** Moves the dev trait with performance: big seasons by young starters go up, poor or benched seasons go down (one tier max). */
export function devTraitChange(p: Player, season: number, rng: Rng): -1 | 0 | 1 {
  const c = CONFIG.devChange;
  const tier = TIERS.indexOf(p.dev);
  const starts = p.stats[season]?.gs ?? 0;
  if (tier < 3 && p.age <= c.upAge && starts >= 12 && p.ovr >= UP_OVR[p.dev] && rng.chance(c.upChance)) {
    p.dev = TIERS[tier + 1];
    p.devHistory = season;
    return 1;
  }
  const peak = CONFIG.progression.peakAge[p.pos];
  if (tier > 0 && (p.ovr < KEEP_OVR[p.dev] || (starts < 4 && p.yearsPro >= 3) || p.age > peak + 3) && rng.chance(c.downChance)) {
    p.dev = TIERS[tier - 1];
    p.devHistory = season;
    return -1;
  }
  return 0;
}

/** The archetype whose key attributes are highest (excluding `skip`). */
export function bestArchetype(p: Player, skip?: string): string {
  let best = p.archetype;
  let bestScore = -1;
  for (const [name, attrs] of Object.entries(ARCHETYPES[p.pos])) {
    if (name === skip) continue;
    const score = attrs.reduce((s, a) => s + p.attrs[ATTR_INDEX[a]], 0) / attrs.length;
    if (score > bestScore) [best, bestScore] = [name, score];
  }
  return best;
}

/**
 * Archetypes follow the attributes: a player with an archetype that doesn't exist for his position gets
 * his best fit, and a speed-based style is lost once the speed is gone (an aging Deep Threat becomes a
 * Possession or Physical receiver). Returns the old archetype when it changed.
 */
export function updateArchetype(p: Player): string | null {
  const old = p.archetype;
  if (!ARCHETYPES[p.pos][old]) p.archetype = bestArchetype(p);
  else {
    const rule = CONFIG.progression.archetypeFallback[p.pos]?.[old];
    if (rule && p.attrs[ATTR_INDEX[rule[0] as Attr]] < rule[1]) p.archetype = bestArchetype(p, old);
  }
  return p.archetype !== old ? old : null;
}
