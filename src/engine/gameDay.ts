import { CONFIG } from '../config';
import { teamInfo } from '../data/teams';
import type { Game, League, Player } from './types';

export type WeatherKind = 'Dome' | 'Clear' | 'Rain' | 'Wind' | 'Snow' | 'Cold';
export interface Weather {
  kind: WeatherKind;
  temp: number | null; // null indoors
  text: string;
}

export const OFF_PLANS = ['Balanced', 'Run Heavy', 'Pass Heavy', 'Ball Control'] as const;
export const DEF_PLANS = ['Balanced', 'Blitz', 'Stop the Run', 'Coverage'] as const;
export type OffPlan = (typeof OFF_PLANS)[number];
export type DefPlan = (typeof DEF_PLANS)[number];
export interface GamePlan {
  off: OffPlan | 'Auto';
  def: DefPlan | 'Auto';
}

export const PLAN_TEXT: Record<OffPlan | DefPlan, string> = {
  Balanced: 'No tilt either way.',
  'Run Heavy': 'Run about 7% more, better run blocking, weaker pass protection.',
  'Pass Heavy': 'Throw about 5% more, a bit sharper passing, weaker run game, slightly more interceptions.',
  'Ball Control': 'Short, safe calls: 20% fewer turnovers, but fewer big passing plays.',
  Blitz: 'More pressure on the quarterback, weaker coverage behind it.',
  'Stop the Run': 'Load the box: better run defense, weaker coverage.',
  Coverage: 'Drop more into coverage: better pass defense, less pass rush.',
};

/** Deterministic 0..1 per game and purpose: weather is the same before and after the game, and doesn't touch the sim's RNG. */
function roll(league: League, game: Game, salt: number): number {
  let h = Math.imul(game.id ^ 0x3c6ef372, 0x9e3779b1) ^ Math.imul(league.seed + game.season * 31 + salt, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 13;
  h = Math.imul(h, 0x27d4eb2f);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Game-day weather at the home stadium (domes and the neutral-site Super Bowl are indoors). */
export function gameWeather(league: League, game: Game): Weather {
  const g = CONFIG.gameDay;
  const home = league.teams[game.home];
  if (game.neutral || g.domes.includes(home.abbr)) return { kind: 'Dome', temp: null, text: 'Indoors' };
  const info = teamInfo(home.abbr);
  // Preseason games are in August; regular season weeks 1-18 run September to early January; playoffs into late January.
  const week = game.preseason ? -2 : game.week;
  let temp = (g.septemberTemp[info.region] ?? 72) - Math.max(0, week - 5) * 4 * (info.warm ? 0.6 : 1);
  if (info.warm) temp = Math.max(g.warmFloor, temp);
  temp = Math.round(temp + (roll(league, game, 1) - 0.5) * 16);
  const r = roll(league, game, 2);
  let kind: WeatherKind = 'Clear';
  if (temp <= 34 && roll(league, game, 3) < g.snowChance) kind = 'Snow';
  else if (r < g.rainChance) kind = temp <= 34 ? 'Snow' : 'Rain';
  else if (r < g.rainChance + g.windChance) kind = 'Wind';
  else if (temp <= g.coldTemp) kind = 'Cold';
  const text = { Clear: 'Clear', Rain: 'Rain', Wind: 'Windy, 20+ mph gusts', Snow: 'Snow', Cold: 'Bitter cold', Dome: 'Indoors' }[kind];
  return { kind, temp, text: `${text}, ${temp}°F` };
}

export function weatherEffects(w: Weather) {
  return CONFIG.gameDay.weather[w.kind] ?? { qbAcc: 0, back: 0, passTilt: 0, fumble: 1, fgRange: 0, fgMult: 1 };
}

/** Home-field edge in rating points (0 at a neutral site). */
export function homeEdge(league: League, game: Game): number {
  if (game.neutral) return 0;
  const g = CONFIG.gameDay;
  return g.homeEdge + (g.loud.includes(league.teams[game.home].abbr) ? g.loudEdge : 0);
}

/** The ratings a game plan looks at (the sim's units). */
export interface MatchUnits {
  qbAcc: number;
  qbAwr: number;
  passBlock: number;
  runBlock: number;
  back: number;
  passRush: number;
  runDef: number;
  coverage: number;
}

/**
 * The plan that best attacks this opponent: run when our run game beats their run defense by more
 * than our passing beats their coverage and rush; on defense, take away what they do best.
 */
export function suggestPlan(me: MatchUnits, opp: MatchUnits): { off: OffPlan; def: DefPlan; why: { off: string; def: string } } {
  const e = CONFIG.gameDay.suggestEdge;
  const runEdge = (me.runBlock + me.back) / 2 - opp.runDef;
  const passEdge = (me.qbAcc * 0.5 + me.passBlock * 0.25 + me.qbAwr * 0.25) - (opp.coverage * 0.6 + opp.passRush * 0.4);
  let off: OffPlan = 'Balanced';
  let offWhy = 'No clear edge: stay balanced.';
  if (runEdge - passEdge > e) (off = 'Run Heavy'), (offWhy = 'Your run game is your best matchup.');
  else if (passEdge - runEdge > e) (off = 'Pass Heavy'), (offWhy = 'Your passing game is your best matchup.');
  else if (me.qbAwr < 70) (off = 'Ball Control'), (offWhy = 'Protect a shaky quarterback.');
  const theirRun = (opp.runBlock + opp.back) / 2 - me.runDef;
  const theirPass = (opp.qbAcc * 0.5 + opp.passBlock * 0.25 + opp.qbAwr * 0.25) - (me.coverage * 0.6 + me.passRush * 0.4);
  let def: DefPlan = 'Balanced';
  let defWhy = 'No clear weakness to attack: stay balanced.';
  if (me.passRush - opp.passBlock > CONFIG.gameDay.blitzEdge) (def = 'Blitz'), (defWhy = 'Your rush beats their pass protection.');
  else if (theirRun - theirPass > e) (def = 'Stop the Run'), (defWhy = 'Their run game is their best weapon.');
  else if (theirPass - theirRun > e) (def = 'Coverage'), (defWhy = 'Their passing game is their best weapon.');
  return { off, def, why: { off: offWhy, def: defWhy } };
}

/** The plan a team actually uses: the user's choice (Auto = suggested); CPU teams take the suggestion. */
export function resolvePlan(league: League, teamId: number, suggested: { off: OffPlan; def: DefPlan }): { off: OffPlan; def: DefPlan } {
  const p = teamId === league.userTeamId ? league.gamePlan : undefined;
  return { off: p && p.off !== 'Auto' ? p.off : suggested.off, def: p && p.def !== 'Auto' ? p.def : suggested.def };
}

export interface ReportLine {
  player: Player;
  status: 'Out' | 'IR' | 'Questionable';
  note: string;
}

/** Pre-game injury report: who's out (and for how long) and who's banged up. Best players first. */
export function injuryReport(league: League, teamId: number, limit = 8): ReportLine[] {
  const out: ReportLine[] = [];
  for (const p of Object.values(league.players)) {
    if (p.teamId !== teamId || p.ps) continue;
    if (p.injury) {
      const range = p.injury.lo !== undefined && p.injury.hi !== undefined && p.injury.hi > p.injury.lo ? `${p.injury.lo}-${p.injury.hi} wks` : `${p.injury.lo ?? p.injury.weeks} wk${(p.injury.lo ?? p.injury.weeks) === 1 ? '' : 's'}`;
      out.push({ player: p, status: p.ir ? 'IR' : 'Out', note: `${p.injury.desc}, ${range}` });
    } else if (league.settings.wearAndTear && (p.wear ?? 0) >= 60) {
      out.push({ player: p, status: 'Questionable', note: `Worn down (wear ${Math.round(p.wear ?? 0)})` });
    }
  }
  return out.sort((a, b) => b.player.ovr - a.player.ovr).slice(0, limit);
}
