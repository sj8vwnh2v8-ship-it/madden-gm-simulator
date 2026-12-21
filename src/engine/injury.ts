import { CONFIG } from '../config';
import { buildContract, minSalary, teamPlayers } from './contracts';
import { syncDepth } from './depth';
import { ROSTER_MINIMUMS } from './positions';
import type { Rng } from './rng';
import { ATTR_INDEX, type Injury, type League, type Player, type Pos, type Team } from './types';

// ---------------------------------------------------------------------------
// Recovery ranges
// ---------------------------------------------------------------------------

/** A new injury with the recovery range the team is told (the true length stays hidden). */
export function makeInjury(rng: Rng, desc: string, weeks: number): Injury {
  if (weeks >= 18) return { weeks, desc, fresh: true, lo: 18, hi: 18 };
  const spread = Math.max(1, Math.round(weeks * CONFIG.injury.rangeSpread));
  const lo = Math.max(1, weeks - rng.int(0, spread));
  const hi = Math.max(lo + 1, weeks + rng.int(0, spread));
  return { weeks, desc, fresh: true, lo, hi };
}

/** "Out 2-4 wks", "Out for the season", "Questionable". */
export function injuryText(inj: Injury): string {
  if (inj.weeks >= 18 && (inj.hi ?? inj.weeks) >= 18) return 'Out for the season';
  const lo = inj.lo ?? inj.weeks;
  const hi = inj.hi ?? inj.weeks;
  if (hi <= 1) return 'Out 1 wk';
  return lo === hi ? `Out ${lo} wks` : `Out ${lo}-${hi} wks`;
}

/** One week of healing: the hidden count and the shown range both tick down. */
export function healWeek(p: Player, extra = 0) {
  const inj = p.injury;
  if (!inj) return;
  if (inj.fresh) {
    inj.fresh = false;
    return;
  }
  inj.weeks -= 1 + extra;
  if (inj.weeks <= 0) {
    p.injury = null;
    return;
  }
  inj.lo = Math.min(inj.weeks, Math.max(1, (inj.lo ?? inj.weeks) - 1 - extra));
  inj.hi = Math.max(inj.weeks, (inj.hi ?? inj.weeks) - 1 - extra);
}

// ---------------------------------------------------------------------------
// Wear and tear
// ---------------------------------------------------------------------------

const WEAR_GROUP: Record<Pos, string> = {
  QB: 'QB', HB: 'HB', FB: 'FB', WR: 'WR', TE: 'TE',
  LT: 'OL', LG: 'OL', C: 'OL', RG: 'OL', RT: 'OL',
  LE: 'DL', RE: 'DL', DT: 'DL', LOLB: 'LB', MLB: 'LB', ROLB: 'LB',
  CB: 'DB', FS: 'DB', SS: 'DB', K: 'ST', P: 'ST', LS: 'ST',
};

/** Wear from one game: more for running backs and linemen, less for backups and tough players. */
export function addGameWear(p: Player, started: boolean, mult = 1) {
  const base = (CONFIG.injury.wearPerGame[WEAR_GROUP[p.pos]] ?? 4) * mult;
  const tgh = p.attrs[ATTR_INDEX.TGH] ?? 70;
  const add = base * (started ? 1 : 0.4) * (1.25 - tgh / 200);
  p.wear = Math.min(100, (p.wear ?? 0) + add);
}

export function recoverWear(p: Player, amount: number) {
  if (!p.wear) return;
  p.wear = Math.max(0, p.wear - amount);
  if (p.wear < 0.5) p.wear = 0;
}

export function wearLabel(wear: number | undefined): string {
  const w = wear ?? 0;
  return w >= 60 ? 'Worn down' : w >= 35 ? 'Fatigued' : w >= 15 ? 'Some wear' : 'Fresh';
}

// ---------------------------------------------------------------------------
// Injured reserve
// ---------------------------------------------------------------------------

export function injuredReserve(league: League, teamId: number): Player[] {
  const out: Player[] = [];
  for (const id in league.players) {
    const p = league.players[id];
    if (p.teamId === teamId && !p.retired && p.ir) out.push(p);
  }
  return out;
}

/** Regular-season weeks served on IR (a player placed in the preseason starts counting at Week 1). */
export function irWeeksServed(league: League, p: Player): number {
  if (!p.ir) return 0;
  if (p.ir.season < league.season) return 99;
  const now = league.phase === 'regular' ? league.week : league.phase === 'playoffs' ? 19 + (league.week - 19) : league.phase === 'preseason' ? 1 : 99;
  return Math.max(0, now - Math.max(1, p.ir.week));
}

export function canPlaceOnIr(_league: League, p: Player): boolean {
  return p.teamId !== null && !p.ir && !p.ps && !!p.injury && p.injury.weeks >= CONFIG.injury.irMinWeeks;
}

export function placeOnIr(league: League, p: Player) {
  if (!canPlaceOnIr(league, p)) return false;
  p.ir = { season: league.season, week: league.phase === 'regular' ? league.week : league.phase === 'playoffs' ? 19 : 0 };
  syncDepth(league, league.teams[p.teamId!]);
  return true;
}

/** Why he can't come off IR yet (null = he can). */
export function activateBlocker(league: League, p: Player): string | null {
  if (!p.ir) return 'Not on IR.';
  if (p.injury) return 'Still injured.';
  const served = irWeeksServed(league, p);
  if (served < CONFIG.injury.irMinGames) return `Must stay on IR ${CONFIG.injury.irMinGames - served} more week(s).`;
  if (teamPlayers(league, p.teamId!).length >= CONFIG.roster.maxActive) return 'The 53-man roster is full: release someone first.';
  return null;
}

export function activateFromIr(league: League, p: Player): boolean {
  if (activateBlocker(league, p)) return false;
  p.ir = null;
  syncDepth(league, league.teams[p.teamId!]);
  return true;
}

/** Signs the best free agent at a position to a one-year minimum deal (in-season injury replacement). */
function signReplacement(league: League, teamId: number, pos: Pos): Player | null {
  let best: Player | null = null;
  for (const id in league.players) {
    const p = league.players[id];
    if (p.teamId !== null || p.retired || p.pos !== pos || p.injury) continue;
    if (!best || p.ovr > best.ovr) best = p;
  }
  if (!best) return null;
  best.teamId = teamId;
  best.ps = false;
  best.ir = null;
  best.contract = buildContract({ startSeason: league.season, years: 1, apy: minSalary(best.yearsPro), bonusPct: 0, gtdYears: 0 });
  return best;
}

/**
 * CPU teams: long-term injuries go on IR and are replaced with a free agent; healthy players
 * who have served their time come back (the lowest-value player is released to make room).
 */
export function cpuManageIr(league: League, keepScore: (p: Player) => number, releaseFn: (p: Player) => void, only?: Team) {
  for (const team of only ? [only] : league.teams) {
    if (!only && team.id === league.userTeamId) continue;
    const roster = teamPlayers(league, team.id);
    for (const p of roster) {
      if (!canPlaceOnIr(league, p)) continue;
      placeOnIr(league, p);
      const counts = teamPlayers(league, team.id).filter((x) => x.pos === p.pos && !x.injury).length;
      if (counts < Math.max(1, ROSTER_MINIMUMS[p.pos])) signReplacement(league, team.id, p.pos);
      else if (teamPlayers(league, team.id).length < CONFIG.roster.maxActive) signReplacement(league, team.id, p.pos);
    }
    for (const p of injuredReserve(league, team.id)) {
      if (p.injury || irWeeksServed(league, p) < CONFIG.injury.irMinGames) continue;
      const active = teamPlayers(league, team.id);
      if (active.length >= CONFIG.roster.maxActive) {
        const cut = active.filter((x) => x.pos === p.pos || x.ovr < p.ovr).sort((a, b) => keepScore(a) - keepScore(b))[0];
        if (!cut || keepScore(cut) > keepScore(p)) continue;
        releaseFn(cut);
      }
      p.ir = null;
    }
    syncDepth(league, team);
  }
}
