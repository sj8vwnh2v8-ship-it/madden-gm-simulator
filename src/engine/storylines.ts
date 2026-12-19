import { CONFIG } from '../config';
import { production } from './breakout';
import { contractEndSeason, teamPlayers } from './contracts';
import { buildLineup } from './depth';
import { postNews } from './news';
import { rivalryInfo } from './rivalry';
import { computeRecords } from './standings';
import { headToHead } from './teamStats';
import type { Game, League, NewsItem, Player } from './types';

interface Story {
  priority: number; // higher first; the user's team gets a big boost
  item: NewsItem;
}

function state(league: League) {
  if (!league.stories || league.stories.season !== league.season) league.stories = { season: league.season, flags: [], tradeIdx: league.stories?.tradeIdx ?? league.trades.length };
  return league.stories;
}

/** True the first time a key is seen this season (so a story isn't told twice). */
function once(league: League, key: string): boolean {
  const s = state(league);
  if (s.flags.includes(key)) return false;
  s.flags.push(key);
  return true;
}

/** Current streak for a team: positive = wins, negative = losses (regular season so far). */
export function streak(league: League, teamId: number): number {
  const games = league.games.filter((g) => g.played && !g.round && !g.preseason && (g.home === teamId || g.away === teamId)).sort((a, b) => a.week - b.week);
  let n = 0;
  for (let i = games.length - 1; i >= 0; i--) {
    const g = games[i];
    const mine = g.home === teamId ? g.hs! : g.as!;
    const theirs = g.home === teamId ? g.as! : g.hs!;
    const r = mine > theirs ? 1 : mine < theirs ? -1 : 0;
    if (r === 0 || (n !== 0 && Math.sign(n) !== r)) break;
    n += r;
  }
  return n;
}

const TRADE_REACTION: Record<string, string> = {
  Diva: 'blasts his old team on the way out: “They’ll regret this.”',
  Competitor: 'vows to make his old team pay when they meet.',
  Leader: 'thanks the fans in an emotional goodbye.',
  'Team Player': 'thanks the organization and the city on his way out.',
  Mercenary: 'shrugs it off: “It’s a business.”',
};

/**
 * After each regular-season week: headlines about streaks, rivalry games, coaches on the hot seat,
 * players in a contract year, and reactions to trades and benchings. A few a week, mine first.
 */
export function weeklyStorylines(league: League, games: Game[], week: number) {
  const c = CONFIG.stories;
  const me = league.userTeamId;
  const out: Story[] = [];
  const add = (priority: number, team: number | undefined, text: string) =>
    out.push({ priority: priority + (team === me ? c.userBoost : 0), item: { season: league.season, week, kind: 'story', team, text } });
  const recs = computeRecords(league);
  const T = (id: number) => league.teams[id];

  // Rivalry results.
  for (const g of games) {
    if (g.round || g.hs === undefined) continue;
    const r = rivalryInfo(league, g.home, g.away);
    const mine = g.home === me || g.away === me;
    if (!r || (r.level < 3 && !(mine && r.level >= 2))) continue;
    const [w, l, ws, ls] = g.hs > g.as! ? [g.home, g.away, g.hs, g.as!] : [g.away, g.home, g.as!, g.hs];
    const [sw, sl, st] = headToHead(league, w, l);
    add(5 + r.level, mine ? me : w, `Rivalry: ${T(w).abbr} beat ${T(l).abbr} ${ws}-${ls}${r.seed ? ` in the latest chapter of ${r.name}` : ''}. Series since 2026: ${T(w).abbr} ${sw}-${sl}${st ? `-${st}` : ''}.`);
  }

  // Streaks and perfect starts.
  for (const t of league.teams) {
    const s = streak(league, t.id);
    const rec = recs.get(t.id)!;
    if (s > 0 && rec.l === 0 && rec.t === 0 && rec.w >= c.perfectFrom && rec.w % 2 === 0 && once(league, `perfect-${t.id}-${rec.w}`))
      add(8 + rec.w / 2, t.id, `Still perfect: the ${t.city} ${t.name} are ${rec.w}-0.`);
    else if (c.winStreaks.includes(s) && once(league, `w-${t.id}-${s}`)) add(4 + s / 2, t.id, `The ${t.name} have won ${s} straight (${rec.w}-${rec.l}${rec.t ? `-${rec.t}` : ''}).`);
    else if (c.lossStreaks.includes(-s) && once(league, `l-${t.id}-${-s}`))
      add(3 - s / 3, t.id, rec.w === 0 ? `Still winless: the ${t.name} fall to 0-${rec.l}.` : `The ${t.name} have lost ${-s} straight.`);
  }

  // Coaches on the hot seat: well behind the owner's expectations in the second half.
  if (week >= c.hotSeatWeeks[0] && week <= c.hotSeatWeeks[1]) {
    for (const t of league.teams) {
      const rec = recs.get(t.id)!;
      const gp = rec.w + rec.l + rec.t;
      const exp = (league.expectedWins?.[t.id] ?? 8.5) * (gp / 17);
      const behind = exp - (rec.w + rec.t / 2);
      if (behind < c.hotSeatBehind || rec.w > rec.l) continue;
      if (t.id === me) {
        if (league.approval < c.ownerImpatientBelow && once(league, `seat-${t.id}`)) add(9, me, `The owner is growing impatient: ${rec.w}-${rec.l} against hopes for about ${Math.round(exp)} wins by now. Your approval is ${league.approval}.`);
        continue;
      }
      const hc = t.hc !== undefined && t.hc !== null ? league.coaches[t.hc] : null;
      if (hc && once(league, `seat-${t.id}`)) add(6, t.id, `Hot seat: ${t.abbr} head coach ${hc.first} ${hc.last} is ${rec.w}-${rec.l}, well short of expectations.`);
    }
  }

  // Contract years: big production in the last year of a deal (mid-season).
  if (week === c.contractYearWeek) {
    const byPos = new Map<string, Player[]>();
    for (const p of Object.values(league.players)) {
      if (p.teamId === null || p.retired || p.ps || !p.contract || (p.stats[league.season]?.gs ?? 0) < 5) continue;
      if (!byPos.has(p.pos)) byPos.set(p.pos, []);
      byPos.get(p.pos)!.push(p);
    }
    for (const [, ps] of byPos) {
      const ranked = ps.filter((p) => production(p.pos, p.stats[league.season]) > 0).sort((a, b) => production(b.pos, b.stats[league.season]) - production(a.pos, a.stats[league.season]));
      for (const p of ranked.slice(0, Math.max(1, Math.round(ranked.length * 0.08)))) {
        if (contractEndSeason(p.contract!) !== league.season || !once(league, `cy-${p.id}`)) continue;
        add(4 + (p.ovr - 75) / 5, p.teamId!, `Contract year: ${T(p.teamId!).abbr} ${p.pos} ${p.first} ${p.last} is playing for a big payday (${statBit(p, league.season)}), and his deal is up after the season.`);
      }
    }
  }

  // Reactions to trades since last week.
  const st = state(league);
  for (const tr of league.trades.slice(st.tradeIdx)) {
    for (const side of tr.sides) {
      const best = side.players.map((id) => league.players[id]).filter((p) => p && p.ovr >= c.reactionOvr).sort((a, b) => b.ovr - a.ovr)[0];
      if (!best || !TRADE_REACTION[best.personality]) continue;
      add(5, best.teamId ?? undefined, `${best.pos} ${best.first} ${best.last}, traded by ${T(side.teamId).abbr}, ${TRADE_REACTION[best.personality]}`);
    }
  }
  st.tradeIdx = league.trades.length;

  // Benchings on my team: a healthy star who'd been starting didn't start this week.
  // Compare games started with last week's snapshot: he started last game but not this one.
  if (games.some((g) => g.home === me || g.away === me)) {
    const prevGs = st.gs ?? {};
    const prevStarted = new Set(st.started ?? []);
    const started: number[] = [];
    const nowGs: Record<number, number> = {};
    const mine = teamPlayers(league, me);
    for (const p of mine) {
      nowGs[p.id] = p.stats[league.season]?.gs ?? 0;
      if (nowGs[p.id] > (prevGs[p.id] ?? 0)) started.push(p.id);
    }
    st.gs = nowGs;
    st.started = started;
    // Missing a game hurt isn't a benching: he must be healthy and still out of next week's lineup.
    const lineupNow = new Set(buildLineup(league, league.teams[me]).all.map((p) => p.id));
    for (const p of mine) {
      if (p.injury || p.ir || p.holdout || p.ovr < c.benchOvr || !prevStarted.has(p.id) || started.includes(p.id) || lineupNow.has(p.id) || nowGs[p.id] < 3 || !once(league, `bench-${p.id}`)) continue;
      const hit = c.benchMorale[p.personality] ?? 5;
      p.morale = Math.max(0, p.morale - hit);
      const quote =
        p.personality === 'Team Player' || p.personality === 'Leader' ? 'says he’ll do whatever helps the team.' : p.personality === 'Diva' ? 'wants answers: “I’m a starter in this league.”' : 'isn’t happy about losing his starting job.';
      add(6, me, `${p.pos} ${p.first} ${p.last} (${p.ovr}) ${quote}${hit ? ` Morale -${hit}.` : ''}`);
    }
  }

  out.sort((a, b) => b.priority - a.priority);
  // Oldest first so the newest-first feed reads best story on top.
  for (const s of out.slice(0, c.perWeek).reverse()) postNews(league, s.item);
}

function statBit(p: Player, season: number): string {
  const l = p.stats[season] ?? {};
  const f = (n: number | undefined) => Math.round(n ?? 0).toLocaleString('en-US');
  switch (p.pos) {
    case 'QB':
      return `${f(l.py)} yds, ${f(l.ptd)} TD`;
    case 'HB':
    case 'FB':
      return `${f((l.ry ?? 0) + (l.recy ?? 0))} scrimmage yds`;
    case 'WR':
    case 'TE':
      return `${f(l.rec)} catches, ${f(l.recy)} yds`;
    case 'CB':
    case 'FS':
    case 'SS':
      return `${f(l.dint)} INT, ${f(l.tk)} tackles`;
    default:
      return `${(l.sacks ?? 0).toFixed(1).replace(/\.0$/, '')} sacks, ${f(l.tk)} tackles`;
  }
}
