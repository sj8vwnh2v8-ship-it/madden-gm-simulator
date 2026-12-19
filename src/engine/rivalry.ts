import { CONFIG } from '../config';
import { RIVALRIES, type RivalrySeed } from '../data/rivalries';
import { postNews } from './news';
import type { Game, League } from './types';

export interface RivalryState {
  heat: number;
  floor: number; // heat never cools below this (division rivals, classics)
  seed?: number; // index into RIVALRIES
  moments: string[]; // big games played in this league, newest last
}

export const rivalryKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

function teamId(league: League, abbr: string): number {
  return league.teams.findIndex((t) => t.abbr === abbr);
}

const sameDivision = (league: League, a: number, b: number) => league.teams[a].conf === league.teams[b].conf && league.teams[a].div === league.teams[b].div;

/** Starting heat for every division pair and every real rivalry. */
export function seedRivalries(league: League) {
  const c = CONFIG.rivalry;
  const out: Record<string, RivalryState> = {};
  for (const a of league.teams)
    for (const b of league.teams)
      if (a.id < b.id && sameDivision(league, a.id, b.id)) out[rivalryKey(a.id, b.id)] = { heat: c.divisionHeat, floor: c.divisionHeat, moments: [] };
  RIVALRIES.forEach((r, i) => {
    const a = teamId(league, r.teams[0]);
    const b = teamId(league, r.teams[1]);
    if (a < 0 || b < 0) return;
    const k = rivalryKey(a, b);
    const base = c.seedHeat[r.intensity];
    const div = sameDivision(league, a, b);
    const heat = r.era === 'classic' ? base * c.classicShare : base;
    const floor = div ? Math.max(c.divisionHeat, base) : r.era === 'classic' ? c.classicFloor : c.currentFloor;
    out[k] = { heat: Math.max(heat, floor), floor, seed: i, moments: [] };
  });
  league.rivalries = out;
}

export function rivalry(league: League, a: number, b: number): RivalryState | undefined {
  return league.rivalries?.[rivalryKey(a, b)];
}

/** 0 = none, 1 = rivalry, 2 = heated, 3 = fierce. */
export function rivalryLevel(heat: number): 0 | 1 | 2 | 3 {
  const t = CONFIG.rivalry.levels;
  return heat >= t[2] ? 3 : heat >= t[1] ? 2 : heat >= t[0] ? 1 : 0;
}

export interface RivalryInfo {
  key: string;
  a: number;
  b: number;
  level: 0 | 1 | 2 | 3;
  label: string;
  name: string;
  heat: number;
  division: boolean;
  seed?: RivalrySeed;
  moments: string[]; // real history, then this league's big games
}

export function rivalryInfo(league: League, a: number, b: number): RivalryInfo | null {
  const s = rivalry(league, a, b);
  if (!s) return null;
  const level = rivalryLevel(s.heat);
  if (!level) return null;
  const seed = s.seed !== undefined ? RIVALRIES[s.seed] : undefined;
  const division = sameDivision(league, a, b);
  const classic = seed?.era === 'classic' && !s.moments.length && level < 3;
  const label = classic ? 'Classic rivalry' : level === 3 ? 'Fierce rivalry' : level === 2 ? 'Heated rivalry' : division ? 'Division rivalry' : 'Rivalry';
  const name = seed?.name ?? (division ? 'Division rivals' : 'Playoff rivals');
  return { key: rivalryKey(a, b), a, b, level, label, name, heat: s.heat, division, seed, moments: [...(seed?.moments ?? []), ...s.moments] };
}

/** All rivalries at level 1+, hottest first; optionally only one team's. */
export function listRivalries(league: League, team?: number): RivalryInfo[] {
  const out: RivalryInfo[] = [];
  for (const k of Object.keys(league.rivalries ?? {})) {
    const [a, b] = k.split('-').map(Number);
    if (team !== undefined && a !== team && b !== team) continue;
    const info = rivalryInfo(league, a, b);
    if (info) out.push(info);
  }
  return out.sort((x, y) => y.heat - x.heat);
}

function roundName(league: League, g: Game): string {
  if (g.round === 'Conference') return `${league.teams[g.home].conf} Championship`;
  if (g.round === 'Super Bowl') return 'Super Bowl';
  return g.round ? `${g.round} round` : '';
}

/** After a game: big games heat rivalries up, and a new one can be born. */
export function recordRivalryGame(league: League, g: Game) {
  if (g.preseason || !g.played || g.hs === undefined || g.as === undefined) return;
  const c = CONFIG.rivalry;
  league.rivalries ??= {};
  const k = rivalryKey(g.home, g.away);
  const s = (league.rivalries[k] ??= { heat: 0, floor: 0, moments: [] });
  const before = rivalryLevel(s.heat);
  const margin = Math.abs(g.hs - g.as);
  let add = 0;
  if (g.round) add += c.playoffHeat[g.round] ?? 1;
  else if (margin <= 3 || g.ot) add += c.closeGameHeat;
  if (!add) return;
  s.heat = Math.min(c.maxHeat, s.heat + add);
  if (g.round) {
    const [w, l, ws, ls] = g.hs > g.as ? [g.home, g.away, g.hs, g.as] : [g.away, g.home, g.as, g.hs];
    s.moments.push(`${g.season} ${roundName(league, g)}: ${league.teams[w].abbr} ${ws}, ${league.teams[l].abbr} ${ls}${g.ot ? ' (OT)' : ''}`);
    if (s.moments.length > c.maxMoments) s.moments.shift();
  }
  const after = rivalryLevel(s.heat);
  if (after >= 2 && before < 2 && s.seed === undefined && !sameDivision(league, g.home, g.away)) {
    const [a, b] = [league.teams[g.home], league.teams[g.away]];
    postNews(league, { season: g.season, week: g.week, kind: 'general', text: `A rivalry is born: ${a.city} ${a.name} vs. ${b.city} ${b.name}.` });
  }
}

/** Each new league year, rivalries cool toward their floor unless the teams keep meeting in big games. */
export function coolRivalries(league: League) {
  const c = CONFIG.rivalry;
  for (const [k, s] of Object.entries(league.rivalries ?? {})) {
    s.heat = s.floor + (s.heat - s.floor) * (1 - c.coolPerYear);
    if (s.heat < 0.3 && !s.moments.length && s.seed === undefined) delete league.rivalries![k];
  }
}

/** This season's regular-season and playoff record against rivals (level 2+), for the owner. */
export function rivalRecord(league: League, team: number): { w: number; l: number } {
  let w = 0;
  let l = 0;
  for (const g of league.games) {
    if (!g.played || g.preseason || (g.home !== team && g.away !== team)) continue;
    const opp = g.home === team ? g.away : g.home;
    const s = rivalry(league, team, opp);
    if (!s || rivalryLevel(s.heat) < 2) continue;
    const mine = g.home === team ? g.hs! : g.as!;
    const theirs = g.home === team ? g.as! : g.hs!;
    if (mine > theirs) w++;
    else if (mine < theirs) l++;
  }
  return { w, l };
}
