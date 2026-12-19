import { CONFIG } from '../config';
import type { Rng } from './rng';
import { syncDepth } from './depth';
import { estimatedPotential } from './progression';
import { buildContract, canAfford, capHit, capSavingsIfCut, deadMoneyIfCut, defaultTerms, marketApy, minSalary, practiceSquad, practiceSquadContract, releasePlayer, restructureContract, teamCapSpace, teamPlayers } from './contracts';
import { createPlayer, rookieAge } from './playerGen';
import { addPracticeSquadPlayer, newPlayerId } from './league';
import { ROSTER_MINIMUMS, ROSTER_TEMPLATE, STARTERS } from './positions';
import { POSITIONS, type League, type Player, type Pos, type Team } from './types';

// ---------------------------------------------------------------------------
// Roster maintenance
// ---------------------------------------------------------------------------

/** How much a team would miss a player: quality, adjusted for what he costs. */
export function keepScore(league: League, p: Player): number {
  const fair = marketApy(p.pos, p.ovr, p.age, p.yearsPro);
  const hit = p.contract?.years.find((y) => y.season === league.season);
  const cost = hit ? hit.base + hit.proration : 0;
  // Young players are kept for their upside, and fresh draft picks for the capital spent on them.
  const upside = p.age <= 25 ? Math.max(0, estimatedPotential(p) - p.ovr) * 0.3 : 0;
  const draftCapital = p.draft && p.draft.year === league.season ? Math.max(0, CONFIG.roster.draftCapitalBase - CONFIG.roster.draftCapitalPerRound * p.draft.round) : 0;
  return p.ovr + (fair - cost) / 1500 - Math.max(0, p.age - 30) * 0.5 + upside + draftCapital;
}

/** Cuts the least valuable players down to the roster maximum, keeping position minimums. */
export function cutToMax(league: League, team: Team) {
  const max = CONFIG.roster.maxActive;
  let roster = teamPlayers(league, team.id);
  while (roster.length > max) {
    const counts = countByPos(roster);
    const cand = roster.filter((p) => counts[p.pos] > ROSTER_MINIMUMS[p.pos]).sort((a, b) => keepScore(league, a) - keepScore(league, b))[0];
    if (!cand) break;
    // Young cuts go to the practice squad when there is room; the rest are released.
    if (canMoveToPracticeSquad(league, cand)) moveToPracticeSquad(league, cand);
    else releasePlayer(league, cand);
    roster = teamPlayers(league, team.id);
  }
  syncDepth(league, team);
}

export function canMoveToPracticeSquad(league: League, p: Player): boolean {
  return p.teamId !== null && !p.ps && p.yearsPro <= CONFIG.roster.psMaxYearsPro && practiceSquad(league, p.teamId).length < CONFIG.roster.practiceSquad;
}

/** Moves a player from the 53 to the practice squad. His contract becomes a practice squad deal; any bonus left is dead money. */
export function moveToPracticeSquad(league: League, p: Player) {
  if (p.teamId === null) return;
  const team = league.teams[p.teamId];
  const dead = deadMoneyIfCut(p, league.season);
  if (dead > 0) team.deadMoney[league.season] = (team.deadMoney[league.season] ?? 0) + dead;
  for (const pos of Object.keys(team.depth) as Pos[]) team.depth[pos] = team.depth[pos]!.filter((id) => id !== p.id);
  p.ps = true;
  p.contract = practiceSquadContract(league.season);
}

/** Promotes a practice squad player to the 53 on a one-year minimum deal. */
export function promoteFromPracticeSquad(league: League, p: Player) {
  if (p.teamId === null || !p.ps) return;
  p.ps = false;
  p.contract = buildContract({ startSeason: league.season, years: 1, apy: minSalary(p.yearsPro), bonusPct: 0, gtdYears: 0 });
  syncDepth(league, league.teams[p.teamId]);
}

export function countByPos(roster: Player[]): Record<Pos, number> {
  const c = Object.fromEntries(POSITIONS.map((p) => [p, 0])) as Record<Pos, number>;
  for (const p of roster) c[p.pos]++;
  return c;
}

export function cpuCutdown(league: League) {
  for (const team of league.teams) if (team.id !== league.userTeamId) cutToMax(league, team);
}

/** CPU teams get under the cap: restructures first, then cuts. The user's team is left alone. */
export function cpuGetUnderCap(league: League, team: Team) {
  if (team.id === league.userTeamId) return;
  getUnderCap(league, team);
}

/** Cap needed to fill the 53 and the practice squad at minimum salaries. */
export function fillCost(league: League, team: Team): number {
  const open = Math.max(0, CONFIG.roster.maxActive - teamPlayers(league, team.id).length);
  const ps = Math.max(0, CONFIG.roster.practiceSquad - practiceSquad(league, team.id).length);
  return open * minSalary(0) + ps * CONFIG.roster.psSalary;
}

/**
 * Gets a team under this season's cap. First restructure a few big deals of core players
 * (never the same deal in back-to-back years), then release the players whose cuts save the
 * most relative to their value, keeping position minimums. Cut positions are refilled at
 * the minimum salary later, so as a last resort minimums may be broken.
 */
export function getUnderCap(league: League, team: Team, target = 0) {
  if (!league.settings.salaryCap || teamCapSpace(league, team) >= target) return;
  const c = CONFIG.cpuCap;
  const restructurable = teamPlayers(league, team.id)
    .filter((p) => p.ovr >= c.restructureMinOvr && p.age <= c.restructureMaxAge && p.contract && !p.contract.tag && !p.contract.tender && (p.contract.restructured ?? -9) < league.season - 1)
    .sort((a, b) => capHit(b, league.season) - capHit(a, league.season));
  for (const p of restructurable.slice(0, c.maxRestructures)) {
    if (teamCapSpace(league, team) >= target) break;
    restructureContract(p, league.season);
  }
  // Cut the least value per dollar saved; starters and stars are protected unless nothing else works.
  for (let i = 0; i < 80 && teamCapSpace(league, team) < target; i++) {
    const roster = teamPlayers(league, team.id);
    const counts = countByPos(roster);
    const rank = new Map<number, number>();
    for (const pos of POSITIONS) roster.filter((p) => p.pos === pos).sort((a, b) => b.ovr - a.ovr).forEach((p, j) => rank.set(p.id, j));
    const score = (p: Player) => keepScore(league, p) + (rank.get(p.id)! < STARTERS[p.pos] ? 12 : 0) + Math.max(0, p.ovr - 80) * 2 - capSavingsIfCut(p, league.season) / 4000;
    const saves = roster.filter((p) => capSavingsIfCut(p, league.season) > minSalary(p.yearsPro));
    const cand = saves.filter((p) => counts[p.pos] > ROSTER_MINIMUMS[p.pos]).sort((a, b) => score(a) - score(b))[0] ?? saves.sort((a, b) => score(a) - score(b))[0];
    if (!cand) break;
    releasePlayer(league, cand);
  }
  if (teamCapSpace(league, team) >= target) return;
  // Last resort: restructure every eligible deal (still never the same deal two years running),
  // then any cut that saves money at all.
  for (const p of teamPlayers(league, team.id).sort((a, b) => capHit(b, league.season) - capHit(a, league.season))) {
    if (teamCapSpace(league, team) >= target) return;
    if (p.contract && !p.contract.tag && !p.contract.tender && (p.contract.restructured ?? -9) < league.season - 1) restructureContract(p, league.season);
  }
  for (let i = 0; i < 80 && teamCapSpace(league, team) < target; i++) {
    const cand = teamPlayers(league, team.id)
      .filter((p) => capSavingsIfCut(p, league.season) > minSalary(0))
      .sort((a, b) => capSavingsIfCut(b, league.season) / Math.max(1, keepScore(league, b)) - capSavingsIfCut(a, league.season) / Math.max(1, keepScore(league, a)))[0];
    if (!cand) return;
    releasePlayer(league, cand);
  }
}

/**
 * Clears cap space for a target amount (re-signing the core): restructures first, then
 * releases low-value players whose cuts save money, never a starter-level player.
 */
export function makeRoom(league: League, team: Team, target: number, protect: Set<number>) {
  if (!league.settings.salaryCap || teamCapSpace(league, team) >= target) return;
  const c = CONFIG.cpuCap;
  const restructurable = teamPlayers(league, team.id)
    .filter((p) => p.ovr >= c.restructureMinOvr && p.age <= c.restructureMaxAge && p.contract && !p.contract.tag && !p.contract.tender && (p.contract.restructured ?? -9) < league.season - 1)
    .sort((a, b) => capHit(b, league.season) - capHit(a, league.season));
  for (const p of restructurable.slice(0, c.maxRestructures)) {
    if (teamCapSpace(league, team) >= target) return;
    restructureContract(p, league.season);
  }
  for (let i = 0; i < 12 && teamCapSpace(league, team) < target; i++) {
    const roster = teamPlayers(league, team.id);
    const counts = countByPos(roster);
    const cand = roster
      .filter((p) => !protect.has(p.id) && p.ovr < 78 && counts[p.pos] > ROSTER_MINIMUMS[p.pos] && capSavingsIfCut(p, league.season) > 1_500)
      .sort((a, b) => keepScore(league, a) - capSavingsIfCut(a, league.season) / 1500 - (keepScore(league, b) - capSavingsIfCut(b, league.season) / 1500))[0];
    if (!cand) return;
    releasePlayer(league, cand);
  }
}

export function makeRookie(league: League, rng: Rng, pos: Pos, team: Team | null): Player {
  const ovr = Math.round(Math.max(45, Math.min(80, rng.normal(CONFIG.rookies.ovrMean, CONFIG.rookies.ovrSd))));
  const p = createPlayer(rng, newPlayerId(league), { pos, ovr, age: rookieAge(rng), yearsPro: 0 });
  const apy = Math.max(minSalary(0), Math.round((ovr >= 70 ? 2_500 + (ovr - 70) * 600 : minSalary(0)) / 5) * 5);
  p.contract = buildContract({ startSeason: league.season, years: 4, apy, bonusPct: ovr >= 66 ? 0.25 : 0.05, gtdYears: ovr >= 70 ? 2 : 0 });
  p.teamId = team ? team.id : null;
  league.players[p.id] = p;
  return p;
}

/** Positions where this team most needs a body (furthest below template). */
export function neediestPositions(league: League, team: Team): Pos[] {
  const counts = countByPos(teamPlayers(league, team.id));
  return [...POSITIONS].sort((a, b) => counts[a] / ROSTER_TEMPLATE[a] - counts[b] / ROSTER_TEMPLATE[b]);
}

export function refillRoster(league: League, rng: Rng, team: Team, freeAgents: Player[]) {
  // Fill position minimums, then up to the template, from free agents or generated players.
  for (let guard = 0; guard < 60; guard++) {
    const roster = teamPlayers(league, team.id);
    const counts = countByPos(roster);
    const need = POSITIONS.find((p) => counts[p] < ROSTER_MINIMUMS[p]) ?? (roster.length < CONFIG.roster.maxActive ? neediestPositions(league, team)[0] : undefined);
    if (!need) break;
    // The best free agent at the position the team can afford on a one-year deal.
    const fa = freeAgents
      .filter((p) => p.pos === need && p.teamId === null && !p.retired)
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 8)
      .find((p) => canAfford(league, team, buildContract({ ...defaultTerms(p, league.season, 1), bonusPct: 0, gtdYears: 0 })));
    if (fa) {
      fa.teamId = team.id;
      fa.contract = buildContract({ ...defaultTerms(fa, league.season, 1), bonusPct: 0, gtdYears: 0 });
      fa.ps = false;
      continue;
    }
    makeRookie(league, rng, need, team);
  }
  // Practice squad: undrafted rookies and young free agents first, then generated players.
  for (let guard = 0; guard < 40 && practiceSquad(league, team.id).length < CONFIG.roster.practiceSquad; guard++) {
    const fa = freeAgents.find((p) => p.teamId === null && p.yearsPro <= CONFIG.roster.psMaxYearsPro && p.age <= 26);
    if (fa) {
      fa.teamId = team.id;
      fa.ps = true;
      fa.contract = practiceSquadContract(league.season);
    } else addPracticeSquadPlayer(league, rng, team);
  }
}

