import { CONFIG } from '../config';
import { buildLineup } from './depth';
import { teamCapSpace, teamPlayers } from './contracts';
import { computeRecords, divisionStandings } from './standings';
import type { Rng } from './rng';
import type { League } from './types';

export type GoalKind = 'wins' | 'playoffs' | 'division' | 'playoffWin' | 'confGame' | 'youngStarters' | 'franchiseQb' | 'capSpace' | 'offRank' | 'defRank';

export interface OwnerGoal {
  kind: GoalKind;
  target: number;
  text: string;
  reward: number;
  penalty: number;
  met?: boolean; // set when the season is scored
}

export interface GoalStatus {
  met: boolean | null; // null while it can still go either way
  progress: string;
}

const millions = (k: number) => `$${(k / 1000).toFixed(k % 1000 ? 1 : 0)}M`;

/**
 * The owner's three goals for the season, from the roster's expectations: a results goal
 * (wins for a rebuild, playoffs for the middle, division/playoff wins for a contender), a
 * roster goal (young starters or a franchise QB) and a management goal (cap room or a unit).
 */
export function setOwnerGoals(league: League, rng: Rng) {
  const c = CONFIG.ownerGoals;
  const id = league.userTeamId;
  const team = league.teams[id];
  const exp = league.expectedWins?.[id] ?? 8.5;
  const goals: OwnerGoal[] = [];
  if (exp >= 11) {
    goals.push(
      rng.chance(0.5)
        ? { kind: 'confGame', target: 1, text: 'Reach the conference championship game', reward: c.big, penalty: c.small }
        : { kind: 'playoffWin', target: 1, text: 'Win a playoff game', reward: c.big, penalty: c.mid },
    );
  } else if (exp >= 9.5) {
    goals.push(
      rng.chance(0.5)
        ? { kind: 'division', target: 1, text: `Win the ${team.conf} ${team.div}`, reward: c.big, penalty: c.mid }
        : { kind: 'playoffWin', target: 1, text: 'Win a playoff game', reward: c.big, penalty: c.mid },
    );
  } else if (exp >= 7.5) {
    goals.push({ kind: 'playoffs', target: 1, text: 'Make the playoffs', reward: c.big, penalty: c.mid });
  } else {
    const t = Math.round(exp) + 1;
    goals.push({ kind: 'wins', target: t, text: `Win at least ${t} games`, reward: c.mid, penalty: c.small });
  }
  const qb = buildLineup(league, team).QB;
  if (qb.ovr < c.franchiseQbOvr && exp < 10) {
    goals.push({ kind: 'franchiseQb', target: c.franchiseQbOvr, text: `Find a franchise QB: end the season with a ${c.franchiseQbOvr}+ starter`, reward: c.mid, penalty: c.small });
  } else {
    const t = exp >= 10 ? 2 : 3;
    goals.push({ kind: 'youngStarters', target: t, text: `Develop youth: ${t}+ players aged 24 or younger start 8+ games`, reward: c.small, penalty: c.small });
  }
  const third = rng.int(0, 2);
  const top = exp >= 9 ? 10 : 16;
  if (third === 0) goals.push({ kind: 'capSpace', target: c.capSpaceK, text: `Keep at least ${millions(c.capSpaceK)} in cap space at season's end`, reward: c.small, penalty: c.small });
  else if (third === 1) goals.push({ kind: 'offRank', target: top, text: `Finish top ${top} in points scored`, reward: c.small, penalty: c.small });
  else goals.push({ kind: 'defRank', target: top, text: `Finish top ${top} in fewest points allowed`, reward: c.small, penalty: c.small });
  league.ownerGoals = { season: league.season, teamId: id, goals };
}

function ranks(league: League): { off: number; def: number } {
  const recs = computeRecords(league);
  const ids = league.teams.map((t) => t.id);
  const off = [...ids].sort((a, b) => recs.get(b)!.pf - recs.get(a)!.pf).indexOf(league.userTeamId) + 1;
  const def = [...ids].sort((a, b) => recs.get(a)!.pa - recs.get(b)!.pa).indexOf(league.userTeamId) + 1;
  return { off, def };
}

const ordinal = (n: number) => ['1st', '2nd', '3rd', '4th'][n - 1] ?? `${n}th`;

/** Where a goal stands now. Results are final once the regular season (or playoffs) is over. */
export function goalStatus(league: League, g: OwnerGoal): GoalStatus {
  if (g.met !== undefined) return { met: g.met, progress: g.met ? 'Done' : 'Missed' };
  const id = league.userTeamId;
  const recs = computeRecords(league);
  const r = recs.get(id)!;
  const gp = r.w + r.l + r.t;
  const regularOver = league.phase !== 'preseason' && league.phase !== 'regular';
  const seasonOver = league.phase === 'seasonEnd';
  const team = league.teams[id];
  const seed = (league.playoffSeeds?.[team.conf] ?? []).indexOf(id);
  const missedPlayoffs = regularOver && (seed < 0 || seed >= 7);
  const playoffGames = league.games.filter((x) => x.round && x.played && (x.home === id || x.away === id));
  const playoffWins = playoffGames.filter((x) => (x.home === id ? x.hs! > x.as! : x.as! > x.hs!)).length;
  const eliminated = missedPlayoffs || playoffGames.length > playoffWins || seasonOver;
  switch (g.kind) {
    case 'wins':
      return { met: r.w >= g.target ? true : regularOver || r.w + (17 - gp) < g.target ? false : null, progress: `${r.w} of ${g.target} wins` };
    case 'playoffs':
      return { met: regularOver ? !missedPlayoffs : null, progress: `${r.w}-${r.l}${r.t ? `-${r.t}` : ''}` };
    case 'division': {
      const div = divisionStandings(league, recs)[`${team.conf} ${team.div}`];
      const place = div.indexOf(id) + 1;
      return { met: regularOver ? place === 1 : null, progress: `${ordinal(place)} in the division` };
    }
    case 'playoffWin':
      return { met: playoffWins >= 1 ? true : eliminated ? false : null, progress: `${playoffWins} playoff win${playoffWins === 1 ? '' : 's'}` };
    case 'confGame': {
      const reached = league.games.some((x) => (x.round === 'Conference' || x.round === 'Super Bowl') && (x.home === id || x.away === id));
      return { met: reached ? true : eliminated ? false : null, progress: reached ? 'Made it' : `${playoffWins} playoff win${playoffWins === 1 ? '' : 's'}` };
    }
    case 'youngStarters': {
      const n = teamPlayers(league, id).filter((p) => p.age <= 24 && (p.stats[league.season]?.gs ?? 0) >= 8).length;
      return { met: n >= g.target ? true : regularOver ? false : null, progress: `${n} of ${g.target}` };
    }
    case 'franchiseQb': {
      const qb = buildLineup(league, team).QB;
      return { met: regularOver ? qb.ovr >= g.target : null, progress: `Starter: ${qb.first[0]}. ${qb.last} (${qb.ovr})` };
    }
    case 'capSpace': {
      const space = teamCapSpace(league, team);
      return { met: regularOver ? space >= g.target : null, progress: `${millions(space)} now` };
    }
    case 'offRank':
    case 'defRank': {
      const rk = ranks(league)[g.kind === 'offRank' ? 'off' : 'def'];
      return { met: regularOver ? rk <= g.target : null, progress: gp ? `#${rk} now` : 'No games yet' };
    }
  }
}

/** Scores the goals for the approval update (season end). */
export function scoreOwnerGoals(league: League): { delta: number; reasons: string[] } {
  const og = league.ownerGoals;
  if (!og || og.season !== league.season || og.teamId !== league.userTeamId) return { delta: 0, reasons: [] };
  let delta = 0;
  const reasons: string[] = [];
  for (const g of og.goals) {
    const met = goalStatus(league, g).met === true;
    g.met = met;
    delta += met ? g.reward : -g.penalty;
    reasons.push(`Goal "${g.text}" ${met ? `met (+${g.reward})` : `missed (-${g.penalty})`}`);
  }
  return { delta, reasons };
}
