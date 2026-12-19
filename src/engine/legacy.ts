import { CONFIG } from '../config';
import { postNews } from './news';
import { STARTERS } from './positions';
import type { League, Player, Pos, StatKey, StatLine } from './types';

export interface HofEntry {
  id: number;
  name: string;
  pos: string;
  inducted: number;
  retired: number;
  score: number;
  firstBallot: boolean;
  teams: string[]; // team abbreviations, most seasons first
  line: string; // career summary
}

const sum = (p: Player, k: StatKey) => Object.values(p.stats).reduce((s, l) => s + (l[k] ?? 0), 0);

/** The team he finished each season with. */
function seasonTeam(p: Player, season: number): number | undefined {
  const t = p.statTeams?.[season];
  return t?.[t.length - 1];
}

/** Super Bowls won with a team he played for that season. */
export function rings(league: League, p: Player): number {
  return league.history.filter((h) => h.champion !== null && seasonTeam(p, h.season) === h.champion && (p.stats[h.season]?.gp ?? 0) > 0).length;
}

/** Teams he played for (since the league began), most seasons first. */
export function careerTeams(league: League, p: Player): string[] {
  const n = new Map<number, number>();
  for (const s of Object.keys(p.stats).map(Number)) {
    const t = seasonTeam(p, s);
    if (t !== undefined) n.set(t, (n.get(t) ?? 0) + 1);
  }
  if (!n.size && p.teamId !== null) n.set(p.teamId, 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => league.teams[t]?.abbr ?? '?');
}

/** Career stat summary by position group. */
export function careerLine(p: Player): string {
  const f = (n: number) => Math.round(n).toLocaleString('en-US');
  const parts: string[] = [`${p.yearsPro} seasons`];
  if (p.pos === 'QB') parts.push(`${f(sum(p, 'py'))} pass yds`, `${f(sum(p, 'ptd'))} TD`);
  if (['QB', 'HB', 'FB'].includes(p.pos) && sum(p, 'ry') > 500) parts.push(`${f(sum(p, 'ry'))} rush yds`);
  if (['WR', 'TE', 'HB'].includes(p.pos) && sum(p, 'recy') > 500) parts.push(`${f(sum(p, 'recy'))} rec yds`);
  if (sum(p, 'sacks') >= 10) parts.push(`${sum(p, 'sacks').toFixed(1).replace(/\.0$/, '')} sacks`);
  if (sum(p, 'dint') >= 5) parts.push(`${f(sum(p, 'dint'))} INT`);
  if (parts.length < 3) parts.push(`peak ${Math.max(p.peakOvr ?? 0, p.ovr)} OVR`);
  return parts.join(', ');
}

/** Legacy points for a season at this rank among active players at his position. */
function rankPoints(rank: number, pos: Pos): number {
  const perSlot = rank / (STARTERS[pos] || 1);
  for (const [upTo, pts] of CONFIG.legacy.legacyRanks) if (perSlot <= upTo) return pts;
  return 0;
}

/**
 * At each league year start: the season just played adds to every active player's legacy (by
 * rank at his position) and peak. Real players also get an estimate for their careers before 2026.
 */
export function addLegacyAll(league: League, season: number) {
  const c = CONFIG.legacy;
  const byPos = new Map<Pos, Player[]>();
  for (const p of Object.values(league.players)) {
    if (p.retired || p.teamId === null) continue;
    if (!byPos.has(p.pos)) byPos.set(p.pos, []);
    byPos.get(p.pos)!.push(p);
  }
  for (const [pos, ps] of byPos) {
    ps.sort((a, b) => b.ovr - a.ovr);
    ps.forEach((p, i) => {
      const mult = c.specialistMult[pos] ?? 1;
      const pts = rankPoints(i + 1, pos) * mult;
      if (p.legacy === undefined)
        p.legacy = p.real ? Math.round(Math.min(c.preCap, Math.max(0, p.yearsPro - 1) * Math.max(0, p.ovr - c.preOvr) * c.preWeight) * mult) : 0;
      if ((p.stats[season]?.gp ?? 0) >= c.legacyMinGames) p.legacy += pts;
      p.peakOvr = Math.max(p.peakOvr ?? p.ovr, p.ovr);
    });
  }
}

/**
 * Hall of Fame case: awards and rings won in the league, career production since 2026, and legacy
 * points for every season near the top of his position (with an estimate for real players' careers before 2026).
 */
export function hofScore(league: League, p: Player): number {
  const c = CONFIG.legacy;
  let s = 0;
  for (const a of p.awards ?? []) {
    const k = a.replace(/^\d+ /, '');
    s += c.awardPoints[k] ?? 0;
  }
  s += rings(league, p) * c.ringPoints;
  s += p.legacy ?? 0;
  s += (sum(p, 'py') / 10_000) * 4 + (sum(p, 'ptd') / 50) * 3;
  s += (sum(p, 'ry') / 3_000) * 4 + (sum(p, 'rtd') / 25) * 3;
  s += (sum(p, 'recy') / 3_000) * 4 + (sum(p, 'rectd') / 25) * 3;
  s += (sum(p, 'sacks') / 25) * 4 + (sum(p, 'dint') / 12) * 4;
  return Math.round(s);
}

/**
 * The annual vote: players retired at least waitYears are eligible; the best cases over the bar
 * go in, at most classMax a year. Runs when the new league year begins (after the season `league.season - 1`).
 */
export function hallOfFameVote(league: League): HofEntry[] {
  const c = CONFIG.legacy;
  league.hallOfFame ??= [];
  const inducted = new Set(league.hallOfFame.map((h) => h.id));
  const season = league.season;
  const cands = Object.values(league.players)
    .filter((p) => p.retired && p.retiredSeason !== undefined && p.retiredSeason <= season - 1 - c.waitYears && !inducted.has(p.id))
    .map((p) => ({ p, score: hofScore(league, p) }))
    .filter((x) => x.score >= c.threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, c.classMax);
  const out: HofEntry[] = cands.map(({ p, score }) => ({
    id: p.id,
    name: `${p.first} ${p.last}`,
    pos: p.pos,
    inducted: season,
    retired: p.retiredSeason!,
    score,
    firstBallot: p.retiredSeason === season - 1 - c.waitYears,
    teams: careerTeams(league, p),
    line: careerLine(p),
  }));
  for (const e of out) {
    league.hallOfFame.push(e);
    postNews(league, { season, week: 0, kind: 'award', text: `Hall of Fame: ${e.pos} ${e.name} (${e.teams.slice(0, 2).join(', ')}) is inducted${e.firstBallot ? ' on the first ballot' : ''}.` });
  }
  return out;
}

/** Retired players not yet voted in, with their case and the season after which they're first on the ballot (best first). */
export function hofCandidates(league: League, limit = 15) {
  const c = CONFIG.legacy;
  const inducted = new Set((league.hallOfFame ?? []).map((h) => h.id));
  return Object.values(league.players)
    .filter((p) => p.retired && p.retiredSeason !== undefined && !inducted.has(p.id))
    .map((p) => ({ p, score: hofScore(league, p), eligible: p.retiredSeason! + c.waitYears }))
    .filter((x) => x.score >= c.threshold * 0.6)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// ---------------------------------------------------------------------------
// Franchise history
// ---------------------------------------------------------------------------

export interface FranchiseSeason {
  season: number;
  w: number;
  l: number;
  t: number;
  pf?: number;
  pa?: number;
  playoff?: string;
  champion: boolean;
  user: boolean; // the user ran this team that season
}

export function franchiseSeasons(league: League, teamId: number): FranchiseSeason[] {
  return league.history
    .filter((h) => h.records[teamId])
    .map((h) => {
      const [w, l, t] = h.records[teamId];
      return { season: h.season, w, l, t, pf: h.points?.[teamId]?.[0], pa: h.points?.[teamId]?.[1], playoff: h.playoffs?.[teamId], champion: h.champion === teamId, user: h.userTeamId === teamId };
    })
    .reverse();
}

const LEADER_STATS: [StatKey, string][] = [
  ['py', 'Passing yards'],
  ['ptd', 'Passing TD'],
  ['ry', 'Rushing yards'],
  ['rtd', 'Rushing TD'],
  ['recy', 'Receiving yards'],
  ['rec', 'Receptions'],
  ['sacks', 'Sacks'],
  ['dint', 'Interceptions'],
  ['tk', 'Tackles'],
  ['fgm', 'Field goals'],
];

/** Lines a player put up for this team (seasons he finished there). */
function teamLines(p: Player, teamId: number): [number, StatLine][] {
  return Object.entries(p.stats)
    .map(([s, l]) => [Number(s), l] as [number, StatLine])
    .filter(([s]) => seasonTeam(p, s) === teamId);
}

/** Franchise career leaders and single-season bests (since the league began). */
export function franchiseLeaders(league: League, teamId: number) {
  const career: { label: string; key: StatKey; top: { id: number; name: string; value: number }[] }[] = [];
  const single: { label: string; key: StatKey; id: number; name: string; value: number; season: number }[] = [];
  const players = Object.values(league.players).filter((p) => p.statTeams && Object.values(p.statTeams).some((t) => t.includes(teamId)));
  for (const [key, label] of LEADER_STATS) {
    const tot = players
      .map((p) => ({ id: p.id, name: `${p.first[0]}. ${p.last}`, value: teamLines(p, teamId).reduce((s, [, l]) => s + (l[key] ?? 0), 0) }))
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 3);
    if (tot.length) career.push({ label, key, top: tot });
    let best: (typeof single)[number] | null = null;
    for (const p of players)
      for (const [s, l] of teamLines(p, teamId)) {
        const v = l[key] ?? 0;
        if (v > 0 && (!best || v > best.value)) best = { label, key, id: p.id, name: `${p.first[0]}. ${p.last}`, value: v, season: s };
      }
    if (best) single.push(best);
  }
  return { career, single };
}

/** All-time summary for a team since the league began. */
export function franchiseSummary(league: League, teamId: number) {
  const seasons = franchiseSeasons(league, teamId);
  const w = seasons.reduce((s, x) => s + x.w, 0);
  const l = seasons.reduce((s, x) => s + x.l, 0);
  const t = seasons.reduce((s, x) => s + x.t, 0);
  return {
    seasons: seasons.length,
    w,
    l,
    t,
    titles: seasons.filter((x) => x.champion).map((x) => x.season),
    playoffs: seasons.filter((x) => x.playoff).length,
    best: [...seasons].sort((a, b) => b.w - a.w || a.l - b.l)[0],
    hof: (league.hallOfFame ?? []).filter((h) => h.teams[0] === league.teams[teamId].abbr),
  };
}
