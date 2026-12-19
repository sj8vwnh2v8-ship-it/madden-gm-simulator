import { CONFIG } from '../config';
import { productionScore, statLineText } from './awards';
import { postNews } from './news';
import type { Conference, Game, League, Player, StatKey, StatLine } from './types';

const OFF = new Set(['QB', 'HB', 'FB', 'WR', 'TE']);
const DEF = new Set(['LE', 'RE', 'DT', 'LOLB', 'MLB', 'ROLB', 'CB', 'FS', 'SS']);

export interface WeeklyPick {
  conf: Conference;
  side: 'Offense' | 'Defense';
  playerId: number;
  teamId: number;
  text: string;
}

/** Offensive and Defensive Players of the Week in each conference, from this week's box scores. */
export function playersOfWeek(league: League, games: Game[]): WeeklyPick[] {
  const best = new Map<string, { p: Player; line: StatLine; score: number; teamId: number }>();
  for (const g of games) {
    const box = league.boxScores[g.id];
    if (!box) continue;
    const away = new Set(box.awayIds);
    for (const [pid, line] of Object.entries(box.players)) {
      const p = league.players[Number(pid)];
      if (!p || !(OFF.has(p.pos) || DEF.has(p.pos))) continue;
      const teamId = away.has(p.id) ? g.away : g.home;
      // A win counts for a little: the award goes to the player who carried his team.
      const won = (teamId === g.home ? g.hs! - g.as! : g.as! - g.hs!) > 0;
      const score = productionScore(p, line) * (won ? 1.1 : 1);
      const key = `${league.teams[teamId].conf}-${OFF.has(p.pos) ? 'Offense' : 'Defense'}`;
      if (score > (best.get(key)?.score ?? 0)) best.set(key, { p, line, score, teamId });
    }
  }
  const out: WeeklyPick[] = [];
  for (const conf of ['AFC', 'NFC'] as Conference[])
    for (const side of ['Offense', 'Defense'] as const) {
      const b = best.get(`${conf}-${side}`);
      if (b) out.push({ conf, side, playerId: b.p.id, teamId: b.teamId, text: `${b.p.pos} ${b.p.first} ${b.p.last} (${league.teams[b.teamId].abbr}): ${statLineText(b.p, b.line)}` });
    }
  return out;
}

const LABEL: Partial<Record<StatKey, string>> = {
  py: 'passing yards',
  ptd: 'passing touchdowns',
  ry: 'rushing yards',
  rtd: 'rushing touchdowns',
  recy: 'receiving yards',
  rec: 'receptions',
  rectd: 'receiving touchdowns',
  sacks: 'sacks',
  dint: 'interceptions',
};

/** Thresholds crossed this week: [before, after) totals against a list. */
function crossed(before: number, after: number, marks: number[]): number | null {
  let hit: number | null = null;
  for (const m of marks) if (before < m && after >= m) hit = m;
  return hit;
}

/** Career and season milestones reached in this week's games. */
export function weeklyMilestones(league: League, games: Game[]): string[] {
  const c = CONFIG.milestones;
  const out: string[] = [];
  for (const g of games) {
    const box = league.boxScores[g.id];
    if (!box) continue;
    for (const [pid, line] of Object.entries(box.players)) {
      const p = league.players[Number(pid)];
      if (!p) continue;
      const mine = p.teamId === league.userTeamId;
      const team = p.teamId !== null ? league.teams[p.teamId].abbr : 'FA';
      const who = `${p.pos} ${p.first} ${p.last} (${team})`;
      const season = p.stats[league.season] ?? {};
      for (const key of Object.keys(LABEL) as StatKey[]) {
        const wk = line[key] ?? 0;
        if (!wk) continue;
        const now = season[key] ?? 0;
        const label = LABEL[key]!;
        const fmt = (n: number) => n.toLocaleString('en-US');
        const s = crossed(now - wk, now, [...(c.season[key] ?? []), ...(mine ? (c.seasonUser[key] ?? []) : [])]);
        if (s) out.push(`Milestone: ${who} reaches ${fmt(s)} ${label} this season.`);
        const career = Object.values(p.stats).reduce((t, l) => t + (l[key] ?? 0), 0);
        const k = crossed(career - wk, career, c.career[key] ?? []);
        if (k) out.push(`Milestone: ${who} reaches ${fmt(k)} career ${label} (since 2026).`);
      }
    }
  }
  return out;
}

/** After a regular-season week: Players of the Week and milestones in the news. */
export function weeklyHonors(league: League, games: Game[], week: number) {
  for (const m of weeklyMilestones(league, games)) postNews(league, { season: league.season, week, kind: 'record', text: m });
  const picks = playersOfWeek(league, games);
  if (!picks.length) return;
  const user = picks.find((x) => x.teamId === league.userTeamId);
  postNews(league, {
    season: league.season,
    week,
    kind: 'award',
    team: user?.teamId,
    text: `Week ${week} Players of the Week: ${picks.map((x) => `${x.conf} ${x.side} ${x.text}`).join('; ')}.`,
  });
  for (const x of picks) {
    const p = league.players[x.playerId];
    if (p) ((p.potw ??= {})[league.season] = (p.potw[league.season] ?? 0) + 1);
  }
}
