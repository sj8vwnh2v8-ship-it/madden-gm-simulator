import { CONFIG } from '../config';
import { COACH_TENDENCIES, LEAGUE_TENDENCIES, type CoachTendencies } from '../data/coachTendencies';
import type { Rng } from './rng';
import type { Coach, League, Team } from './types';

/**
 * Game management: how a team handles 4th downs, two-point tries, its running backs, its
 * defensive line rotation and its tempo. CPU teams follow their head coach's tendencies (real
 * coaches use measured data); I can override any of them on the Coaches screen.
 */
export const FOURTH_CALLS = ['Very conservative', 'Conservative', 'Balanced', 'Aggressive', 'Very aggressive'] as const;
export const TWO_PT_CALLS = ['Rarely', 'By the chart', 'Often'] as const;
export const RB_CALLS = ['Bell cow', 'Lead back', 'Committee'] as const;
export const DL_CALLS = ['Light', 'Normal', 'Heavy'] as const;
export const TEMPO_CALLS = ['Slow', 'Normal', 'Hurry-up'] as const;

export type FourthCall = (typeof FOURTH_CALLS)[number];
export type TwoPtCall = (typeof TWO_PT_CALLS)[number];
export type RbCall = (typeof RB_CALLS)[number];
export type DlCall = (typeof DL_CALLS)[number];
export type TempoCall = (typeof TEMPO_CALLS)[number];

/** My overrides. A missing field means "Coach's call". */
export interface Strategy {
  fourth?: FourthCall;
  twoPt?: TwoPtCall;
  rb?: RbCall;
  dl?: DlCall;
  tempo?: TempoCall;
}

/** What actually runs on game day. */
export interface GamePlanValues {
  fourth: number; // aggressiveness index (1 = league average)
  twoPt: number; // share of tries that are two-point attempts
  rbShare: number; // lead back's share of RB carries (data scale, league 0.69)
  dl: DlCall;
  tempo: TempoCall;
}

/** A coach's tendencies: measured for real coaches, rolled from his archetype otherwise. */
export function coachTendencies(c: Coach | null | undefined): CoachTendencies {
  if (!c) return LEAGUE_TENDENCIES;
  return c.tend ?? COACH_TENDENCIES[`${c.first} ${c.last}`] ?? LEAGUE_TENDENCIES;
}

/** Rolls tendencies for a generated head coach (offensive minds lean aggressive). */
export function rollTendencies(rng: Rng, archetype: Coach['archetype']): CoachTendencies {
  const t = CONFIG.strategy.generated;
  const lean = archetype === 'Offensive Guru' ? t.offLean : archetype === 'Defensive Genius' ? -t.offLean : 0;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  return {
    fourth: Math.round(clamp(1 + lean + rng.normal(0, t.fourthSd), 0.7, 1.3) * 100) / 100,
    twoPt: Math.round(clamp(LEAGUE_TENDENCIES.twoPt + rng.normal(0, t.twoPtSd), 0.03, 0.17) * 1000) / 1000,
    rbShare: Math.round(clamp(LEAGUE_TENDENCIES.rbShare + rng.normal(0, t.rbSd), 0.55, 0.9) * 100) / 100,
  };
}

export function teamHc(league: League, team: Team): Coach | null {
  return team.hc !== undefined && team.hc !== null ? (league.coaches[team.hc] ?? null) : null;
}

export function gamePlanValues(league: League, team: Team): GamePlanValues {
  const s = CONFIG.strategy;
  const t = coachTendencies(teamHc(league, team));
  const o = team.strategy ?? {};
  return {
    fourth: o.fourth ? s.fourth[o.fourth] : t.fourth,
    twoPt: o.twoPt ? s.twoPt[o.twoPt] : t.twoPt,
    rbShare: o.rb ? s.rb[o.rb] : t.rbShare,
    dl: o.dl ?? 'Normal',
    tempo: o.tempo ?? 'Normal',
  };
}

/** Labels for a coach's measured tendencies. */
export function fourthLabel(v: number): FourthCall {
  return v >= 1.15 ? 'Very aggressive' : v >= 1.05 ? 'Aggressive' : v > 0.95 ? 'Balanced' : v > 0.82 ? 'Conservative' : 'Very conservative';
}
export function twoPtLabel(v: number): TwoPtCall {
  return v >= 0.11 ? 'Often' : v <= 0.06 ? 'Rarely' : 'By the chart';
}
export function rbLabel(v: number): RbCall {
  return v >= 0.78 ? 'Bell cow' : v >= 0.64 ? 'Lead back' : 'Committee';
}

/**
 * Chance an average coach goes for it, from 2025-26 NFL play-by-play: by distance (1, 2, 3-4,
 * 5-10) and field position (opponent's 40 and in, midfield 41-60, own side), then scaled by the
 * team's aggressiveness on the odds.
 */
export function goForItChance(dist: number, yardsToGoal: number, aggressiveness: number): number {
  const s = CONFIG.strategy;
  const row = dist <= 1 ? 0 : dist <= 2 ? 1 : dist <= 4 ? 2 : dist <= 10 ? 3 : 4;
  if (row === 4) return 0;
  const col = yardsToGoal <= 40 ? 0 : yardsToGoal <= 60 ? 1 : 2;
  const p = s.goTable[row][col];
  const odds = (p / (1 - p)) * Math.pow(aggressiveness, s.oddsPower);
  return odds / (1 + odds);
}
