import { postNews } from './news';
import type { League, RecordEntry, StatKey } from './types';

/** Record categories tracked in the game (regular season). */
export const RECORD_STATS: { key: StatKey; label: string }[] = [
  { key: 'py', label: 'Passing yards' },
  { key: 'ptd', label: 'Passing TDs' },
  { key: 'ry', label: 'Rushing yards' },
  { key: 'rtd', label: 'Rushing TDs' },
  { key: 'rec', label: 'Receptions' },
  { key: 'recy', label: 'Receiving yards' },
  { key: 'rectd', label: 'Receiving TDs' },
  { key: 'sacks', label: 'Sacks' },
  { key: 'dint', label: 'Interceptions' },
];

/** Real NFL records through the 2025 season, for reference (approximate). */
export const NFL_SINGLE: Partial<Record<StatKey, [number, string]>> = {
  py: [5477, 'Peyton Manning, 2013'],
  ptd: [55, 'Peyton Manning, 2013'],
  ry: [2105, 'Eric Dickerson, 1984'],
  rtd: [28, 'LaDainian Tomlinson, 2006'],
  rec: [149, 'Michael Thomas, 2019'],
  recy: [1964, 'Calvin Johnson, 2012'],
  rectd: [23, 'Randy Moss, 2007'],
  sacks: [22.5, 'Michael Strahan 2001 / T.J. Watt 2021'],
  dint: [14, 'Dick "Night Train" Lane, 1952'],
};
export const NFL_CAREER: Partial<Record<StatKey, [number, string]>> = {
  py: [89214, 'Tom Brady'],
  ptd: [649, 'Tom Brady'],
  ry: [18355, 'Emmitt Smith'],
  rtd: [164, 'Emmitt Smith'],
  rec: [1549, 'Jerry Rice'],
  recy: [22895, 'Jerry Rice'],
  rectd: [197, 'Jerry Rice'],
  sacks: [200, 'Bruce Smith'],
  dint: [81, 'Paul Krause'],
};
export const NFL_TEAM: Record<string, [number, string]> = {
  wins: [16, '2007 Patriots'],
  points: [606, '2013 Broncos'],
};

export const TEAM_RECORDS: { key: string; label: string }[] = [
  { key: 'wins', label: 'Wins in a season' },
  { key: 'points', label: 'Points in a season' },
  { key: 'fewestAllowed', label: 'Fewest points allowed' },
];

/** Updates single-season, career and team records after a season; news for any record broken. */
export function updateRecords(league: League): string[] {
  const season = league.season;
  const rec = (league.records ??= { single: {}, career: {}, team: {} });
  const broken: string[] = [];
  const set = (book: Partial<Record<string, RecordEntry>>, key: string, e: RecordEntry, lower = false, label?: string) => {
    const cur = book[key];
    const better = !cur || (lower ? e.value < cur.value : e.value > cur.value);
    if (!better) return;
    // Only call it news when an established record (set in an earlier season) falls.
    if (cur && cur.season < season && label) broken.push(`${e.name} sets the league record for ${label}: ${e.value.toLocaleString()} (was ${cur.value.toLocaleString()}, ${cur.name}).`);
    book[key] = e;
  };
  for (const p of Object.values(league.players)) {
    const line = p.stats[season];
    const nm = `${p.first} ${p.last}`;
    for (const { key, label } of RECORD_STATS) {
      const v = line?.[key] ?? 0;
      if (v > 0) set(rec.single, key, { value: v, playerId: p.id, teamId: p.teamId ?? undefined, name: nm, season }, false, `${label.toLowerCase()} in a season`);
      const career = Object.values(p.stats).reduce((s, l) => s + (l[key] ?? 0), 0);
      if (career > 0) {
        const cur = rec.career[key];
        if (cur?.playerId === p.id) {
          cur.value = Math.max(cur.value, career);
          cur.season = season;
        } else set(rec.career, key, { value: career, playerId: p.id, teamId: p.teamId ?? undefined, name: nm, season }, false, `career ${label.toLowerCase()}`);
      }
    }
  }
  const h = league.history.find((x) => x.season === season);
  const pts = new Map<number, [number, number]>();
  for (const g of league.games) {
    if (!g.played || g.round) continue;
    const a = pts.get(g.home) ?? [0, 0];
    const b = pts.get(g.away) ?? [0, 0];
    pts.set(g.home, [a[0] + g.hs!, a[1] + g.as!]);
    pts.set(g.away, [b[0] + g.as!, b[1] + g.hs!]);
  }
  if (h) h.points = Object.fromEntries(pts);
  for (const t of league.teams) {
    const nm = `${season} ${t.name}`;
    const w = h?.records[t.id]?.[0];
    if (w !== undefined) set(rec.team, 'wins', { value: w, teamId: t.id, name: nm, season }, false, 'wins in a season');
    const p = pts.get(t.id);
    if (p) {
      set(rec.team, 'points', { value: p[0], teamId: t.id, name: nm, season }, false, 'points in a season');
      set(rec.team, 'fewestAllowed', { value: p[1], teamId: t.id, name: nm, season }, true, 'fewest points allowed');
    }
  }
  for (const text of broken) postNews(league, { season, week: league.week, kind: 'record', text });
  return broken;
}
