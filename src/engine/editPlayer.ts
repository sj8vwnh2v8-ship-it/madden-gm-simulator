import { ARCHETYPES, clampRating, computeOvr, weightedAttrIndices } from './ratings';
import { buildContract, minSalary, practiceSquadContract } from './contracts';
import { syncDepth } from './depth';
import type { DevTrait, League, Personality, Player, Pos } from './types';

/** Fields the in-game player editor can change. Money in $K. */
export interface PlayerEdit {
  first: string;
  last: string;
  pos: Pos;
  archetype: string;
  age: number;
  yearsPro: number;
  jersey: number;
  dev: DevTrait;
  personality: Personality;
  attrs: number[];
  pot: number;
  teamId: number | null;
  ps: boolean;
  /** New contract starting this season; omit to keep the current one. */
  contract?: { apy: number; years: number; bonus: number };
}

/** Moves the ratings that feed a position's overall up or down until the overall reaches the target. */
export function shiftAttrsToOvr(pos: Pos, attrs: number[], target: number): number[] {
  const out = [...attrs];
  const idx = weightedAttrIndices(pos);
  for (let guard = 0; guard < 120; guard++) {
    const ovr = computeOvr(pos, out);
    if (ovr === target) break;
    const step = ovr < target ? 1 : -1;
    let moved = false;
    for (const i of idx) {
      const v = clampRating(out[i] + step);
      if (v !== out[i]) moved = true;
      out[i] = v;
    }
    if (!moved) break;
  }
  return out;
}

export function editFromPlayer(p: Player): PlayerEdit {
  return {
    first: p.first,
    last: p.last,
    pos: p.pos,
    archetype: p.archetype,
    age: p.age,
    yearsPro: p.yearsPro,
    jersey: p.jersey,
    dev: p.dev,
    personality: p.personality,
    attrs: [...p.attrs],
    pot: p.pot,
    teamId: p.teamId,
    ps: !!p.ps,
  };
}

/** Applies an edit. Overall is recomputed from the ratings; potential is at least the new overall. */
export function applyPlayerEdit(league: League, id: number, e: PlayerEdit): Player {
  const p = league.players[id];
  const oldTeam = p.teamId;
  const int = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(v) ? v : lo)));
  p.first = e.first.trim() || p.first;
  p.last = e.last.trim() || p.last;
  p.pos = e.pos;
  p.archetype = ARCHETYPES[e.pos][e.archetype] ? e.archetype : Object.keys(ARCHETYPES[e.pos])[0];
  p.age = int(e.age, 18, 50);
  p.yearsPro = int(e.yearsPro, 0, 30);
  p.jersey = int(e.jersey, 0, 99);
  p.dev = e.dev;
  if (e.personality && e.personality !== p.personality) {
    p.personality = e.personality;
    // A happier personality ends a holdout or trade demand.
    if (e.personality !== 'Mercenary' && e.personality !== 'Diva') {
      p.holdout = undefined;
      p.demand = undefined;
      p.morale = Math.max(p.morale, 65);
    }
  }
  p.attrs = e.attrs.map((v) => clampRating(int(v, 0, 99)));
  p.ovr = computeOvr(p.pos, p.attrs);
  p.pot = Math.max(p.ovr, int(e.pot, 40, 99));
  p.teamId = e.teamId;
  p.ps = e.teamId !== null && e.ps;
  if (e.contract) {
    const years = int(e.contract.years, 1, 7);
    const apy = Math.max(0, Math.round(e.contract.apy));
    const total = apy * years;
    const bonusPct = total > 0 ? Math.max(0, Math.min(0.9, e.contract.bonus / total)) : 0;
    const gtdYears = apy >= 25_000 ? 3 : apy >= 12_000 ? 2 : apy >= 5_000 ? 1 : 0;
    p.contract = buildContract({ startSeason: league.season, years, apy, bonusPct, gtdYears: Math.min(gtdYears, years) });
  } else if (p.teamId !== null && !p.contract) {
    p.contract = p.ps ? practiceSquadContract(league.season) : buildContract({ startSeason: league.season, years: 1, apy: minSalary(p.yearsPro), bonusPct: 0, gtdYears: 0 });
  }
  if (p.teamId === null) p.contract = null;
  if (p.injury && p.teamId === null) p.injury = null;
  for (const t of new Set([oldTeam, p.teamId])) {
    if (t === null) continue;
    const team = league.teams[t];
    for (const pos of Object.keys(team.depth) as Pos[]) team.depth[pos] = team.depth[pos]!.filter((pid) => pid !== id || (t === p.teamId && !p.ps && pos === p.pos));
    syncDepth(league, team);
  }
  return p;
}
