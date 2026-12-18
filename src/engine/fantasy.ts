import { Rng } from './rng';
import { allTeamPlayers } from './contracts';
import { ROSTER_TEMPLATE, STARTERS } from './positions';
import { autoDepth } from './depth';
import { fillPracticeSquad, fillRoster, fitCap } from './league';
import { postNews } from './news';
import type { League, Player } from './types';

/**
 * Fantasy draft start: every player on a 53, practice squad or reserve list goes into one pool
 * and the 32 teams draft new 53-man rosters in a snake order. Players keep their contracts.
 * Practice squads are refilled with generated players afterwards.
 */
export function startFantasyDraft(league: League, rng: Rng) {
  for (const t of league.teams) {
    for (const p of allTeamPlayers(league, t.id)) {
      if (p.ps && !p.real) {
        delete league.players[p.id]; // generated practice squad filler isn't worth drafting
        continue;
      }
      p.teamId = null;
      p.ps = false;
      p.holdout = undefined;
    }
    t.depth = {};
    t.rollover = {};
  }
  for (const p of Object.values(league.players)) if (p.teamId === null) p.ir = null;
  league.fantasy = { order: rng.shuffle(league.teams.map((t) => t.id)), pick: 0, rounds: 53, log: [] };
  league.tradeBlock = [];
}

export function fantasyPool(league: League): Player[] {
  return Object.values(league.players).filter((p) => p.teamId === null && !p.retired && p.contract && !league.draftClass.includes(p));
}

/** Team on the clock (snake order), or null when the draft is over. */
export function fantasyOnClock(league: League): number | null {
  const f = league.fantasy;
  if (!f || f.pick >= f.rounds * f.order.length) return null;
  const round = Math.floor(f.pick / f.order.length);
  const i = f.pick % f.order.length;
  return f.order[round % 2 === 0 ? i : f.order.length - 1 - i];
}

interface Needs {
  counts: Map<string, number>;
  size: number;
}

function teamNeeds(league: League, teamId: number): Needs {
  const counts = new Map<string, number>();
  let size = 0;
  for (const p of allTeamPlayers(league, teamId)) {
    counts.set(p.pos, (counts.get(p.pos) ?? 0) + 1);
    size++;
  }
  return { counts, size };
}

/** How much a team wants a player right now: overall, youth, and filling its needs. */
function fantasyScore(n: Needs, p: Player): number {
  const have = n.counts.get(p.pos) ?? 0;
  const need = have < STARTERS[p.pos] ? 10 : have < ROSTER_TEMPLATE[p.pos] ? 2 : -12;
  const youth = Math.max(-6, Math.min(4, (28 - p.age) * 0.7));
  const qb = p.pos === 'QB' ? 6 : 0;
  // Specialists only once the roster is mostly built.
  const late = (p.pos === 'K' || p.pos === 'P' || p.pos === 'LS') && n.size < 40 ? -30 : 0;
  return p.ovr + need + youth + qb + late - (p.injury ? Math.min(15, p.injury.weeks) : 0);
}

export function fantasyPick(league: League, playerId: number): boolean {
  const team = fantasyOnClock(league);
  const p = league.players[playerId];
  if (team === null || !p || p.teamId !== null) return false;
  p.teamId = team;
  const f = league.fantasy!;
  f.log.unshift(`${Math.floor(f.pick / f.order.length) + 1}.${(f.pick % f.order.length) + 1} ${league.teams[team].abbr}: ${p.pos} ${p.first} ${p.last} (${p.ovr})`);
  if (f.log.length > 60) f.log.length = 60;
  f.pick++;
  return true;
}

function cpuFantasyPick(league: League, teamId: number, pool: Player[]) {
  const needs = teamNeeds(league, teamId);
  let best: Player | null = null;
  let bestScore = -Infinity;
  for (const p of pool) {
    if (p.teamId !== null) continue;
    const s = fantasyScore(needs, p);
    if (s > bestScore) (best = p), (bestScore = s);
  }
  if (best) fantasyPick(league, best.id);
  else league.fantasy!.pick++;
}

/** CPU teams pick until the user is on the clock (or everyone, with `all`). */
export function simFantasy(league: League, rng: Rng, all = false) {
  // Pool sorted by overall once; a pick only needs to scan the top of it.
  const pool = fantasyPool(league).sort((a, b) => b.ovr - a.ovr);
  for (;;) {
    const t = fantasyOnClock(league);
    if (t === null) return finishFantasy(league, rng);
    if (t === league.userTeamId && !all) return;
    cpuFantasyPick(league, t, pool.filter((p) => p.teamId === null).slice(0, 120));
  }
}

/** Best available for the user (auto-pick). */
export function suggestFantasyPick(league: League): Player | null {
  const needs = teamNeeds(league, league.userTeamId);
  return fantasyPool(league).sort((a, b) => fantasyScore(needs, b) - fantasyScore(needs, a))[0] ?? null;
}

function finishFantasy(league: League, rng: Rng) {
  if (!league.fantasy) return;
  for (const t of league.teams) {
    fillRoster(league, rng, t); // every position at its minimum (a team that missed on a long snapper gets one)
    fitCap(league, rng, t);
    fillPracticeSquad(league, rng, t);
    t.depthAuto = true;
    autoDepth(league, t);
  }
  league.fantasy = null;
  postNews(league, { season: league.season, week: 0, kind: 'draft', text: 'The fantasy draft is complete. Training camp is open.' });
}
