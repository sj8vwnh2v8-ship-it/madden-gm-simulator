import { CONFIG } from '../config';
import { buildLineup, type Lineup } from './depth';
import type { League, Player, Pos, Team } from './types';

export const OFF_SCHEMES = ['West Coast', 'Air Raid', 'Power Run', 'Spread Option', 'Balanced'] as const;
export const DEF_SCHEMES = ['4-3 Attack', '3-4 Two-Gap', 'Cover 2 Zone', 'Man Blitz', 'Balanced'] as const;
export type OffScheme = (typeof OFF_SCHEMES)[number];
export type DefScheme = (typeof DEF_SCHEMES)[number];
export interface TeamScheme {
  off: OffScheme;
  def: DefScheme;
}

type Fits = Partial<Record<Pos, string[]>>;

/** Archetypes each scheme wants at each position. Balanced wants nothing in particular. */
export const SCHEME_FITS: Record<OffScheme | DefScheme, Fits> = {
  'West Coast': { QB: ['Field General'], HB: ['Receiving Back', 'Elusive Back'], WR: ['Slot', 'Playmaker'], TE: ['Possession'], LT: ['Pass Protector', 'Agile'], RT: ['Pass Protector', 'Agile'], C: ['Pass Protector'] },
  'Air Raid': { QB: ['Strong Arm', 'Field General'], WR: ['Deep Threat', 'Playmaker'], TE: ['Vertical Threat'], LT: ['Pass Protector'], RT: ['Pass Protector'], LG: ['Pass Protector'], RG: ['Pass Protector'] },
  'Power Run': { QB: ['Field General', 'Strong Arm'], HB: ['Power Back'], FB: ['Blocking'], TE: ['Blocking'], WR: ['Physical'], LG: ['Power'], RG: ['Power'], C: ['Power'], LT: ['Power'], RT: ['Power'] },
  'Spread Option': { QB: ['Scrambler', 'Improviser'], HB: ['Elusive Back', 'Receiving Back'], WR: ['Slot', 'Playmaker'], TE: ['Vertical Threat'], LG: ['Agile'], RG: ['Agile'], C: ['Agile'] },
  '4-3 Attack': { LE: ['Speed Rusher'], RE: ['Speed Rusher'], DT: ['Power Rusher', 'Speed Rusher'], MLB: ['Field', 'Run Stopper'], LOLB: ['Run Stopper', 'Pass Coverage'], ROLB: ['Run Stopper', 'Pass Coverage'], CB: ['Zone', 'Man to Man'] },
  '3-4 Two-Gap': { LE: ['Run Stopper', 'Power Rusher'], RE: ['Run Stopper', 'Power Rusher'], DT: ['Run Stopper'], LOLB: ['Pass Rusher'], ROLB: ['Pass Rusher'], MLB: ['Run Stopper', 'Field'] },
  'Cover 2 Zone': { CB: ['Zone'], FS: ['Zone'], SS: ['Zone', 'Hybrid'], MLB: ['Pass Coverage', 'Field'], LOLB: ['Pass Coverage'], ROLB: ['Pass Coverage'], LE: ['Speed Rusher'], RE: ['Speed Rusher'] },
  'Man Blitz': { CB: ['Man to Man', 'Slot'], FS: ['Hybrid'], SS: ['Hybrid', 'Run Support'], LOLB: ['Pass Rusher'], ROLB: ['Pass Rusher'], LE: ['Speed Rusher', 'Power Rusher'], RE: ['Speed Rusher', 'Power Rusher'] },
  Balanced: {},
};

export const SCHEME_TEXT: Record<OffScheme | DefScheme, string> = {
  'West Coast': 'Short, timing passes and receiving backs. Wants an accurate Field General and quick slot receivers.',
  'Air Raid': 'Throws early and deep. Wants a Strong Arm QB, deep threats and pass-protecting tackles.',
  'Power Run': 'Runs first behind a physical line. Wants a Power Back, a fullback and road-grading guards.',
  'Spread Option': 'A mobile QB with option runs and RPOs. Wants a Scrambler or Improviser and agile linemen.',
  '4-3 Attack': 'Four linemen who get upfield. Wants speed rushers on the edges and a smart middle linebacker.',
  '3-4 Two-Gap': 'Big ends who hold the point while the outside linebackers rush the passer.',
  'Cover 2 Zone': 'Keeps everything in front. Wants zone corners and safeties and linebackers who cover.',
  'Man Blitz': 'Press man coverage and pressure from everywhere. Wants man corners and pass-rushing linebackers.',
  Balanced: 'No special demands: a little help everywhere, nothing big anywhere.',
};

/** Does this player's archetype suit the scheme? (null = the scheme has no preference at his position) */
export function playerFits(p: Player, scheme: OffScheme | DefScheme): boolean | null {
  const want = SCHEME_FITS[scheme][p.pos];
  if (!want) return null;
  return want.includes(p.archetype);
}

function starters(l: Lineup, side: 'off' | 'def'): Player[] {
  return side === 'off'
    ? [l.QB, l.HB[0], l.FB, ...l.WR, l.TE[0], ...l.OL].filter((p): p is Player => !!p)
    : [...l.DE, ...l.DT, ...l.LB, ...l.CB, ...l.S];
}

/** Share (0..1) of the starters at the scheme's key positions whose archetype fits; the QB counts triple. */
export function schemeFit(league: League, team: Team, scheme: OffScheme | DefScheme, lineup = buildLineup(league, team)): number {
  if (scheme === 'Balanced') return 0;
  const side = (OFF_SCHEMES as readonly string[]).includes(scheme) ? 'off' : 'def';
  let fit = 0;
  let total = 0;
  for (const p of starters(lineup, side)) {
    const f = playerFits(p, scheme);
    if (f === null) continue;
    const w = p.pos === 'QB' ? 3 : 1;
    total += w;
    if (f) fit += w;
  }
  return total ? fit / total : 0;
}

const baselineCache = new WeakMap<League, { season: number; values: Record<string, number> }>();

/** League-average fit for each scheme this season (a scheme with broad wants fits everyone a bit). */
export function schemeBaseline(league: League): Record<string, number> {
  const hit = baselineCache.get(league);
  if (hit && hit.season === league.season) return hit.values;
  const values: Record<string, number> = {};
  const lineups = league.teams.map((t) => buildLineup(league, t));
  for (const scheme of [...OFF_SCHEMES, ...DEF_SCHEMES]) {
    if (scheme === 'Balanced') continue;
    values[scheme] = league.teams.reduce((s, t, i) => s + schemeFit(league, t, scheme, lineups[i]), 0) / league.teams.length;
  }
  baselineCache.set(league, { season: league.season, values });
  return values;
}

/**
 * How much better than an average roster this team fits the scheme: 0 = league average,
 * 1 = every key starter fits. Balanced is a fixed small edge.
 */
export function relativeFit(league: League, team: Team, scheme: OffScheme | DefScheme, lineup = buildLineup(league, team)): number {
  if (scheme === 'Balanced') return CONFIG.schemes.balancedFit;
  const base = Math.min(0.9, schemeBaseline(league)[scheme] ?? 0.3);
  return (schemeFit(league, team, scheme, lineup) - base) / (1 - base);
}

/** Schemes for one side ranked by how well the current starters fit (fit = share of key starters who fit). */
export function rankSchemes(league: League, team: Team, side: 'off' | 'def'): { scheme: OffScheme | DefScheme; fit: number; rel: number }[] {
  const lineup = buildLineup(league, team);
  const list = side === 'off' ? OFF_SCHEMES : DEF_SCHEMES;
  return list
    .map((scheme) => ({ scheme, fit: scheme === 'Balanced' ? NaN : schemeFit(league, team, scheme, lineup), rel: relativeFit(league, team, scheme, lineup) }))
    .sort((a, b) => b.rel - a.rel);
}

/** One or two recommended schemes per side: the best fit, plus the runner-up if it's close. */
export function recommendedSchemes(league: League, team: Team, side: 'off' | 'def'): (OffScheme | DefScheme)[] {
  const r = rankSchemes(league, team, side);
  const out = [r[0].scheme];
  if (r[1] && r[1].rel >= r[0].rel - CONFIG.schemes.recommendWithin) out.push(r[1].scheme);
  return out;
}

export function teamScheme(team: Team): TeamScheme {
  return team.scheme ?? { off: 'Balanced', def: 'Balanced' };
}

/** CPU teams (and new leagues) run the scheme their starters fit best. */
export function pickBestSchemes(league: League, team: Team) {
  team.scheme = { off: rankSchemes(league, team, 'off')[0].scheme as OffScheme, def: rankSchemes(league, team, 'def')[0].scheme as DefScheme };
}

/**
 * Sim effect: the scheme's emphasized units get a bonus that grows with fit; a scheme the
 * players don't fit costs a little. Also tilts the pass/run mix.
 */
export function schemeEffects(league: League, team: Team, lineup: Lineup): { units: Record<string, number>; passTilt: number; qbRunMult: number } {
  const c = CONFIG.schemes;
  const s = teamScheme(team);
  const units: Record<string, number> = {};
  const add = (keys: string[], v: number) => keys.forEach((k) => (units[k] = (units[k] ?? 0) + v));
  for (const [scheme, side] of [[s.off, 'Off'], [s.def, 'Def']] as const) {
    const bonus = Math.max(-c.maxPenalty, c.maxBonus * relativeFit(league, team, scheme, lineup));
    add(c.units[scheme === 'Balanced' ? `Balanced${side}` : scheme], bonus);
  }
  return { units, passTilt: c.passTilt[s.off] ?? 0, qbRunMult: c.qbRunMult[s.off] ?? 1 };
}
