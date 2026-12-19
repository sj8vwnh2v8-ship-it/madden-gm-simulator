import { CONFIG } from '../config';
import type { Game, League } from './types';
import { computeRecords, recPct, type TeamRecord } from './standings';
import { teamRatings, type TeamRatings } from './teamRating';

export interface PowerRow {
  teamId: number;
  rank: number;
  /** Rank after the previous week, or null before any games. */
  prev: number | null;
  score: number;
  ratings: TeamRatings;
  rec: TeamRecord;
  /** Most recent results first, e.g. ['W', 'L', 'W']. */
  last: string[];
}

function regularGames(league: League): Game[] {
  return league.games.filter((g) => g.played && !g.round && !g.preseason && g.season === league.season);
}

function scores(league: League, games: Game[], ratings: Map<number, TeamRatings>): Map<number, number> {
  const c = CONFIG.powerRankings;
  const recs = computeRecords(league, games);
  const avgRating = [...ratings.values()].reduce((s, r) => s + r.overall, 0) / Math.max(1, ratings.size);
  const out = new Map<number, number>();
  for (const t of league.teams) {
    const r = recs.get(t.id)!;
    const gp = r.w + r.l + r.t;
    const rating = ratings.get(t.id)!.overall - avgRating;
    if (!gp) {
      out.set(t.id, rating);
      continue;
    }
    const mine = games.filter((g) => g.home === t.id || g.away === t.id).sort((a, b) => b.week - a.week);
    const diff = (g: Game) => (g.home === t.id ? g.hs! - g.as! : g.as! - g.hs!);
    const recent = mine.slice(0, c.recentGames);
    const season = (r.pf - r.pa) / gp / c.pointsPerOvr + (recPct(r) - 0.5) * 2 * c.winPctOvr;
    const form =
      recent.reduce((s, g) => s + diff(g), 0) / recent.length / c.pointsPerOvr +
      (recent.reduce((s, g) => s + (diff(g) > 0 ? 1 : diff(g) < 0 ? 0 : 0.5), 0) / recent.length - 0.5) * 2 * c.winPctOvr;
    const results = season * (1 - c.recentWeight) + form * c.recentWeight;
    const w = gp / (gp + c.ratingGames);
    out.set(t.id, rating * (1 - w) + results * w);
  }
  return out;
}

const rank = (sc: Map<number, number>) => new Map([...sc.entries()].sort((a, b) => b[1] - a[1]).map(([id], i) => [id, i + 1]));

/** Power rankings: roster strength early in the season, results (record, point differential, recent form) as games are played. */
export function powerRankings(league: League): PowerRow[] {
  const ratings = new Map(league.teams.map((t) => [t.id, teamRatings(league, t)]));
  const games = regularGames(league);
  const now = rank(scores(league, games, ratings));
  const lastWeek = Math.max(0, ...games.map((g) => g.week));
  const prev = lastWeek ? rank(scores(league, games.filter((g) => g.week < lastWeek), ratings)) : null;
  const sc = scores(league, games, ratings);
  const recs = computeRecords(league, games);
  return league.teams
    .map((t) => ({
      teamId: t.id,
      rank: now.get(t.id)!,
      prev: prev?.get(t.id) ?? null,
      score: sc.get(t.id)!,
      ratings: ratings.get(t.id)!,
      rec: recs.get(t.id)!,
      last: games
        .filter((g) => g.home === t.id || g.away === t.id)
        .sort((a, b) => b.week - a.week)
        .slice(0, 5)
        .map((g) => {
          const d = g.home === t.id ? g.hs! - g.as! : g.as! - g.hs!;
          return d > 0 ? 'W' : d < 0 ? 'L' : 'T';
        }),
    }))
    .sort((a, b) => a.rank - b.rank);
}
