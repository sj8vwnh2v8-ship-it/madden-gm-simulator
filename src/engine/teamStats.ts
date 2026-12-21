import type { Game, League, TeamGameStats } from './types';

export interface TeamSeasonStats {
  teamId: number;
  gp: number;
  pf: number;
  pa: number;
  yards: number;
  oppYards: number;
  plays: number;
  oppPlays: number;
  passYds: number;
  rushYds: number;
  oppPassYds: number;
  oppRushYds: number;
  turnovers: number;
  takeaways: number;
  sacks: number;
  sacked: number;
  thirdAtt: number;
  thirdConv: number;
  fourthAtt: number;
  fourthConv: number;
  fourthGo: number;
  fourthExp: number;
}

/** Team totals (offense and what it allowed) for the current regular season, from box scores. */
export function teamSeasonStats(league: League): TeamSeasonStats[] {
  const out = league.teams.map<TeamSeasonStats>((t) => ({
    teamId: t.id, gp: 0, pf: 0, pa: 0, yards: 0, oppYards: 0, plays: 0, oppPlays: 0, passYds: 0, rushYds: 0, oppPassYds: 0, oppRushYds: 0,
    turnovers: 0, takeaways: 0, sacks: 0, sacked: 0, thirdAtt: 0, thirdConv: 0, fourthAtt: 0, fourthConv: 0, fourthGo: 0, fourthExp: 0,
  }));
  for (const g of league.games) {
    if (!g.played || g.round) continue;
    const box = league.boxScores[g.id];
    if (!box) continue;
    const add = (id: number, me: TeamGameStats, opp: TeamGameStats, pf: number, pa: number) => {
      const s = out[id];
      s.gp++;
      s.pf += pf;
      s.pa += pa;
      s.yards += me.yards;
      s.oppYards += opp.yards;
      s.plays += me.plays;
      s.oppPlays += opp.plays;
      s.passYds += me.passYds;
      s.rushYds += me.rushYds;
      s.oppPassYds += opp.passYds;
      s.oppRushYds += opp.rushYds;
      s.turnovers += me.turnovers;
      s.takeaways += opp.turnovers;
      s.sacked += me.sacked;
      s.sacks += opp.sacked;
      s.thirdAtt += me.thirdAtt;
      s.thirdConv += me.thirdConv;
      s.fourthAtt += me.fourthAtt ?? 0;
      s.fourthConv += me.fourthConv ?? 0;
      s.fourthGo += me.fourthGo ?? 0;
      s.fourthExp += me.fourthExp ?? 0;
    };
    add(g.home, box.team.home, box.team.away, g.hs!, g.as!);
    add(g.away, box.team.away, box.team.home, g.as!, g.hs!);
  }
  return out;
}

const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** Records a played (non-preseason) game in the all-time head-to-head series. */
export function recordHeadToHead(league: League, g: Game) {
  if (g.preseason || !g.played) return;
  const h2h = (league.h2h ??= {});
  const k = key(g.home, g.away);
  const rec = (h2h[k] ??= [0, 0, 0]);
  if (g.hs === g.as) rec[2]++;
  else {
    const winner = g.hs! > g.as! ? g.home : g.away;
    rec[winner === Math.min(g.home, g.away) ? 0 : 1]++;
  }
}

/** Team `a`'s all-time record against `b` (since 2026): wins, losses, ties. */
export function headToHead(league: League, a: number, b: number): [number, number, number] {
  const rec = league.h2h?.[key(a, b)] ?? [0, 0, 0];
  return a < b ? [rec[0], rec[1], rec[2]] : [rec[1], rec[0], rec[2]];
}

/** "BUF leads 3-2", "Series tied 1-1", or null before any meeting. */
export function seriesText(league: League, a: number, b: number): string | null {
  const [w, l, t] = headToHead(league, a, b);
  if (!w && !l && !t) return null;
  const score = `${Math.max(w, l)}-${Math.min(w, l)}${t ? `-${t}` : ''}`;
  if (w === l) return `Series tied ${score}`;
  return `${league.teams[w > l ? a : b].abbr} leads the series ${score}`;
}
