import { computeOvr } from './ratings';
import { FALLBACKS, STARTERS } from './positions';
import { POSITIONS, type League, type Player, type Pos, type Team } from './types';
import { teamPlayers } from './contracts';

/** Available to play: not injured, not on IR and not holding out. */
export function isHealthy(p: Player): boolean {
  return (!p.injury || p.injury.weeks <= 0) && !p.ir && !p.holdout;
}

/** Rebuilds the depth chart from the roster: healthy players first, then by overall. */
export function autoDepth(league: League, team: Team): void {
  const roster = teamPlayers(league, team.id);
  const depth: Team['depth'] = {};
  for (const pos of POSITIONS) {
    depth[pos] = roster
      .filter((p) => p.pos === pos)
      .sort((a, b) => Number(isHealthy(b)) - Number(isHealthy(a)) || b.ovr - a.ovr)
      .map((p) => p.id);
  }
  team.depth = depth;
}

/** Keeps a manual depth chart valid: drops players who left, appends new ones at the bottom. */
export function syncDepth(league: League, team: Team): void {
  if (team.depthAuto) return autoDepth(league, team);
  const roster = teamPlayers(league, team.id);
  const byId = new Set(roster.map((p) => p.id));
  for (const pos of POSITIONS) {
    const list = (team.depth[pos] ?? []).filter((id) => byId.has(id) && league.players[id].pos === pos);
    for (const p of roster) if (p.pos === pos && !list.includes(p.id)) list.push(p.id);
    team.depth[pos] = list;
  }
}

export interface Lineup {
  QB: Player;
  HB: Player[]; // [RB1, RB2]
  FB: Player | null;
  WR: Player[];
  TE: Player[]; // [TE1, TE2]
  OL: Player[]; // LT LG C RG RT
  DE: Player[]; // LE RE
  DT: Player[];
  LB: Player[]; // LOLB MLB ROLB
  CB: Player[];
  S: Player[]; // FS SS
  K: Player;
  P: Player;
  all: Player[];
}

/**
 * Picks the healthy players who take the field. Walks the depth chart in order and,
 * if a position runs dry, slides in the best healthy player from a fallback position.
 */
export function buildLineup(league: League, team: Team, exclude?: Set<number>): Lineup {
  const used = new Set<number>();
  const roster = teamPlayers(league, team.id).filter(isHealthy);
  // Excluded players (preseason starters after the first quarter) only play if nobody else can.
  const free = (id: number, allowExcluded: boolean) => !used.has(id) && (allowExcluded || !exclude?.has(id));
  const take = (pos: Pos, n: number): Player[] => {
    const out: Player[] = [];
    const add = (p: Player) => {
      out.push(p);
      used.add(p.id);
    };
    for (const id of team.depth[pos] ?? []) {
      if (out.length >= n) break;
      const p = league.players[id];
      if (p && p.teamId === team.id && isHealthy(p) && free(id, false)) add(p);
    }
    for (const allowExcluded of exclude ? [false, true] : [false]) {
      for (const fb of [pos, ...FALLBACKS[pos]]) {
        if (out.length >= n) break;
        const cands = roster.filter((p) => p.pos === fb && free(p.id, allowExcluded)).sort((a, b) => computeOvr(pos, b.attrs) - computeOvr(pos, a.attrs));
        for (const p of cands) {
          if (out.length >= n) break;
          add(p);
        }
      }
      if (out.length < n) {
        const cands = roster.filter((p) => free(p.id, allowExcluded)).sort((a, b) => computeOvr(pos, b.attrs) - computeOvr(pos, a.attrs));
        for (const p of cands) {
          if (out.length >= n) break;
          add(p);
        }
      }
    }
    return out;
  };
  const QB = take('QB', 1)[0];
  const OL = [...take('LT', 1), ...take('LG', 1), ...take('C', 1), ...take('RG', 1), ...take('RT', 1)];
  const WR = take('WR', STARTERS.WR);
  const TE = take('TE', 2);
  const HB = take('HB', 2);
  const FB = take('FB', 1)[0] ?? null;
  const DE = [...take('LE', 1), ...take('RE', 1)];
  const DT = take('DT', STARTERS.DT);
  const LB = [...take('LOLB', 1), ...take('MLB', 1), ...take('ROLB', 1)];
  const CB = take('CB', STARTERS.CB);
  const S = [...take('FS', 1), ...take('SS', 1)];
  const K = take('K', 1)[0];
  const P = take('P', 1)[0] ?? K;
  const all = [QB, ...HB.slice(0, 1), ...WR, ...TE.slice(0, 1), ...OL, ...DE, ...DT, ...LB, ...CB, ...S, K, P].filter(Boolean);
  return { QB, HB, FB, WR, TE, OL, DE, DT, LB, CB, S, K, P, all };
}

export function starterIds(league: League, team: Team): Set<number> {
  return new Set(buildLineup(league, team).all.map((p) => p.id));
}
