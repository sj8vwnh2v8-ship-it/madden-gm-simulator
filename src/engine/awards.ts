import { computeRecords } from './standings';
import { postNews } from './news';
import { staff, coachName } from './coaches';
import type { AllProPick, AwardWinner, League, Player, Pos, StatKey, StatLine } from './types';

// ---------------------------------------------------------------------------
// Season awards and All-Pro, from regular-season stats
// ---------------------------------------------------------------------------

const OFF: Pos[] = ['QB', 'HB', 'FB', 'WR', 'TE'];
const DEF: Pos[] = ['LE', 'RE', 'DT', 'LOLB', 'MLB', 'ROLB', 'CB', 'FS', 'SS'];

const s = (l: StatLine, k: StatKey) => l[k] ?? 0;

/** Fantasy-style production score (yards, touchdowns, takeaways). */
export function productionScore(p: Player, l: StatLine): number {
  if (OFF.includes(p.pos)) {
    return s(l, 'py') / 25 + s(l, 'ptd') * 4 - s(l, 'pint') * 2 + s(l, 'ry') / 10 + s(l, 'rtd') * 6 + s(l, 'recy') / 10 + s(l, 'rectd') * 6 + s(l, 'rec') * 0.5 - s(l, 'fum') * 2;
  }
  if (DEF.includes(p.pos)) return s(l, 'sacks') * 5 + s(l, 'dint') * 6 + s(l, 'tk') * 0.6 + s(l, 'ff') * 4 + s(l, 'pd') * 1.5 + s(l, 'dtd') * 6 + s(l, 'fr') * 2;
  if (p.pos === 'K') return s(l, 'fgm') * 3 + s(l, 'xpm');
  if (p.pos === 'P') return s(l, 'pun') ? s(l, 'puny') / s(l, 'pun') : 0;
  return 0;
}

export function statLineText(p: Player, l: StatLine): string {
  if (p.pos === 'QB') return `${s(l, 'py').toLocaleString()} pass yds, ${s(l, 'ptd')} TD, ${s(l, 'pint')} INT${s(l, 'ry') >= 300 ? `, ${s(l, 'ry')} rush yds` : ''}`;
  if (p.pos === 'HB' || p.pos === 'FB') return `${s(l, 'ry').toLocaleString()} rush yds, ${s(l, 'rtd') + s(l, 'rectd')} TD, ${s(l, 'recy')} rec yds`;
  if (OFF.includes(p.pos)) return `${s(l, 'rec')} rec, ${s(l, 'recy').toLocaleString()} yds, ${s(l, 'rectd')} TD`;
  if (DEF.includes(p.pos)) return `${s(l, 'tk')} tkl, ${s(l, 'sacks')} sacks, ${s(l, 'dint')} INT, ${s(l, 'ff')} FF`;
  if (p.pos === 'K') return `${s(l, 'fgm')}/${s(l, 'fga')} FG`;
  return `${s(l, 'pun')} punts`;
}

const name = (p: Player) => `${p.first} ${p.last}`;

/** Picks the season's award winners and All-Pro team; writes them to the history entry, player cards and news. */
export function giveAwards(league: League): { awards: AwardWinner[]; allPro: AllProPick[] } {
  const season = league.season;
  const recs = computeRecords(league, league.games.filter((g) => !g.round));
  const winPct = (teamId: number) => {
    const r = recs.get(teamId);
    return r ? (r.w + r.t / 2) / Math.max(1, r.w + r.l + r.t) : 0.5;
  };
  const players = Object.values(league.players).filter((p) => (p.stats[season]?.gp ?? 0) >= 8 && p.teamId !== null);
  const line = (p: Player) => p.stats[season] ?? {};
  const score = new Map(players.map((p) => [p.id, productionScore(p, line(p))]));
  const sc = (p: Player) => score.get(p.id) ?? 0;
  const best = (pool: Player[], f: (p: Player) => number) => pool.reduce<Player | null>((b, p) => (!b || f(p) > f(b) ? p : b), null);
  const winner = (award: string, p: Player | null): AwardWinner | null =>
    p ? { award, playerId: p.id, name: name(p), pos: p.pos, teamId: p.teamId!, line: statLineText(p, line(p)) } : null;

  const offense = players.filter((p) => OFF.includes(p.pos));
  const defense = players.filter((p) => DEF.includes(p.pos));
  // MVP leans QB and winning, like the real vote.
  const mvp = best(offense, (p) => sc(p) * (p.pos === 'QB' ? 1.15 : 0.85) * (0.55 + winPct(p.teamId!)));
  const opoy = best(
    offense.filter((p) => p !== mvp),
    (p) => sc(p) * (p.pos === 'QB' ? 0.8 : 1.15),
  );
  const dpoy = best(defense, (p) => sc(p) + p.ovr * 0.1);
  const rookies = (pool: Player[]) => pool.filter((p) => p.yearsPro === 0);
  const oroy = best(rookies(offense), sc);
  const droy = best(rookies(defense), sc);

  const awards: AwardWinner[] = [];
  for (const [k, p] of [['MVP', mvp], ['Offensive Player of the Year', opoy], ['Defensive Player of the Year', dpoy], ['Offensive Rookie of the Year', oroy], ['Defensive Rookie of the Year', droy]] as const) {
    const w = winner(k, p);
    if (w) awards.push(w);
  }
  // Coach of the Year: the biggest jump over what the roster was expected to win.
  const coy = [...league.teams].sort((a, b) => (recs.get(b.id)?.w ?? 0) - (league.expectedWins?.[b.id] ?? 8.5) - ((recs.get(a.id)?.w ?? 0) - (league.expectedWins?.[a.id] ?? 8.5)))[0];
  const hc = staff(league, coy.id).HC;
  if (hc) {
    const r = recs.get(coy.id);
    awards.push({ award: 'Coach of the Year', coachId: hc.id, name: coachName(hc), teamId: coy.id, line: r ? `${r.w}-${r.l}${r.t ? `-${r.t}` : ''}` : '' });
  }

  // All-Pro first team.
  const SLOTS: [string, Pos[], number][] = [
    ['QB', ['QB'], 1], ['RB', ['HB'], 1], ['WR', ['WR'], 3], ['TE', ['TE'], 1], ['T', ['LT', 'RT'], 2], ['G', ['LG', 'RG'], 2], ['C', ['C'], 1],
    ['EDGE', ['LE', 'RE'], 2], ['DT', ['DT'], 2], ['LB', ['LOLB', 'MLB', 'ROLB'], 3], ['CB', ['CB'], 2], ['S', ['FS', 'SS'], 2], ['K', ['K'], 1], ['P', ['P'], 1],
  ];
  const allPro: AllProPick[] = [];
  for (const [slot, positions, n] of SLOTS) {
    const pool = players.filter((p) => positions.includes(p.pos) && (line(p).gs ?? 0) >= 10 || (positions.includes(p.pos) && (p.pos === 'K' || p.pos === 'P')));
    const rank = (p: Player) => (['T', 'G', 'C'].includes(slot) ? p.ovr + (line(p).gs ?? 0) * 0.2 : p.ovr * 0.5 + sc(p) * (slot === 'QB' ? 0.25 : slot === 'K' ? 1 : slot === 'P' ? 1.5 : 0.35));
    for (const p of pool.sort((a, b) => rank(b) - rank(a)).slice(0, n)) allPro.push({ slot, playerId: p.id, name: name(p), teamId: p.teamId! });
  }

  for (const a of awards) {
    const label = a.award === 'MVP' ? 'MVP' : a.award.replace('Offensive Player of the Year', 'OPOY').replace('Defensive Player of the Year', 'DPOY').replace('Offensive Rookie of the Year', 'OROY').replace('Defensive Rookie of the Year', 'DROY').replace('Coach of the Year', 'Coach of the Year');
    if (a.playerId !== undefined) {
      const p = league.players[a.playerId];
      (p.awards ??= []).push(`${season} ${label}`);
      p.morale = Math.min(100, p.morale + 10);
    }
    const t = league.teams[a.teamId];
    postNews(league, { season, week: league.week, kind: 'award', team: a.teamId, text: `${season} ${a.award}: ${a.pos ? `${a.pos} ` : ''}${a.name} (${t.abbr}), ${a.line}.` });
  }
  for (const a of allPro) (league.players[a.playerId].awards ??= []).push(`${season} All-Pro`);
  const mine = allPro.filter((a) => a.teamId === league.userTeamId);
  postNews(league, { season, week: league.week, kind: 'award', team: league.userTeamId, text: `${season} All-Pro team announced${mine.length ? `: ${mine.map((a) => a.name).join(', ')} from your team` : ''}.` });

  const h = league.history.find((x) => x.season === season);
  if (h) {
    h.awards = awards;
    h.allPro = allPro;
  }
  return { awards, allPro };
}
