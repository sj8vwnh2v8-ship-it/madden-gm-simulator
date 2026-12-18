import { DIVISIONS } from '../data/teams';
import type { Conference, Game, League } from './types';

export interface TeamRecord {
  teamId: number;
  w: number;
  l: number;
  t: number;
  divW: number;
  divL: number;
  divT: number;
  confW: number;
  confL: number;
  confT: number;
  pf: number;
  pa: number;
  streak: string;
  /** results[opp] = list of +1 win, 0 tie, -1 loss */
  results: Map<number, number[]>;
}

export const pct = (w: number, l: number, t: number) => (w + l + t === 0 ? 0 : (w + 0.5 * t) / (w + l + t));
export const recPct = (r: TeamRecord) => pct(r.w, r.l, r.t);
export const fmtRecord = (r: { w: number; l: number; t: number }) => `${r.w}-${r.l}${r.t ? `-${r.t}` : ''}`;

export function computeRecords(league: League, games: Game[] = league.games): Map<number, TeamRecord> {
  const recs = new Map<number, TeamRecord>();
  for (const t of league.teams)
    recs.set(t.id, { teamId: t.id, w: 0, l: 0, t: 0, divW: 0, divL: 0, divT: 0, confW: 0, confL: 0, confT: 0, pf: 0, pa: 0, streak: '', results: new Map() });
  const ordered = games.filter((g) => g.played && !g.round).sort((a, b) => a.week - b.week);
  for (const g of ordered) {
    const h = recs.get(g.home)!;
    const a = recs.get(g.away)!;
    const th = league.teams[g.home];
    const ta = league.teams[g.away];
    const sameDiv = th.conf === ta.conf && th.div === ta.div;
    const sameConf = th.conf === ta.conf;
    const res = Math.sign(g.hs! - g.as!);
    h.pf += g.hs!;
    h.pa += g.as!;
    a.pf += g.as!;
    a.pa += g.hs!;
    for (const [r, v] of [[h, res], [a, -res]] as [TeamRecord, number][]) {
      if (v > 0) r.w++;
      else if (v < 0) r.l++;
      else r.t++;
      if (sameDiv) v > 0 ? r.divW++ : v < 0 ? r.divL++ : r.divT++;
      if (sameConf) v > 0 ? r.confW++ : v < 0 ? r.confL++ : r.confT++;
      const ch = v > 0 ? 'W' : v < 0 ? 'L' : 'T';
      const m = /^([WLT])(\d+)$/.exec(r.streak);
      r.streak = m && m[1] === ch ? `${ch}${Number(m[2]) + 1}` : `${ch}1`;
    }
    push(h.results, g.away, res);
    push(a.results, g.home, -res);
  }
  return recs;
}

function push(m: Map<number, number[]>, k: number, v: number) {
  const arr = m.get(k);
  if (arr) arr.push(v);
  else m.set(k, [v]);
}

type Step = (teamId: number, group: number[]) => number | null;

function resultsPct(results: number[]): number {
  if (!results.length) return 0;
  return results.reduce((s, v) => s + (v > 0 ? 1 : v === 0 ? 0.5 : 0), 0) / results.length;
}

function makeSteps(recs: Map<number, TeamRecord>, kind: 'division' | 'wildcard'): Step[] {
  const r = (id: number) => recs.get(id)!;
  const h2h: Step = (id, group) => {
    const others = group.filter((g) => g !== id);
    if (kind === 'division' || group.length === 2) {
      const res = others.flatMap((o) => r(id).results.get(o) ?? []);
      if (!res.length) return null;
      return resultsPct(res);
    }
    // Wild card, 3+ teams: applies only to a sweep (beat all) or being swept (lost to all).
    const sweptAll = (t: number) => group.filter((g) => g !== t).every((o) => (r(t).results.get(o) ?? []).length > 0 && (r(t).results.get(o) ?? []).every((v) => v > 0));
    const lostAll = (t: number) => group.filter((g) => g !== t).every((o) => (r(t).results.get(o) ?? []).length > 0 && (r(t).results.get(o) ?? []).every((v) => v < 0));
    if (group.some(sweptAll)) return sweptAll(id) ? 1 : 0;
    if (group.some(lostAll)) return lostAll(id) ? -1 : 0;
    return null;
  };
  const divPct: Step = (id) => pct(r(id).divW, r(id).divL, r(id).divT);
  const confPct: Step = (id) => pct(r(id).confW, r(id).confL, r(id).confT);
  const common: Step = (id, group) => {
    const sets = group.map((g) => new Set(r(g).results.keys()));
    const commonOpps = [...sets[0]].filter((o) => sets.every((s) => s.has(o)));
    const res = commonOpps.flatMap((o) => r(id).results.get(o) ?? []);
    if (kind === 'wildcard' && res.length < 4) return null;
    if (!res.length) return null;
    return resultsPct(res);
  };
  const sov: Step = (id) => {
    let w = 0, l = 0, t = 0;
    for (const [opp, res] of r(id).results) for (const v of res) if (v > 0) { const o = r(opp); w += o.w; l += o.l; t += o.t; }
    return pct(w, l, t);
  };
  const sos: Step = (id) => {
    let w = 0, l = 0, t = 0;
    for (const [opp, res] of r(id).results) for (let i = 0; i < res.length; i++) { const o = r(opp); w += o.w; l += o.l; t += o.t; }
    return pct(w, l, t);
  };
  const net: Step = (id) => r(id).pf - r(id).pa;
  return kind === 'division' ? [h2h, divPct, common, confPct, sov, sos, net] : [h2h, confPct, common, sov, sos, net];
}

/** Orders a group of teams with identical records using NFL-style tiebreak steps. */
export function breakTie(group: number[], steps: Step[], coin: (id: number) => number): number[] {
  if (group.length <= 1) return [...group];
  for (const step of steps) {
    const vals = group.map((id) => step(id, group));
    if (vals.some((v) => v === null)) continue;
    const best = Math.max(...(vals as number[]));
    const top = group.filter((_, i) => vals[i] === best);
    if (top.length < group.length) {
      // The step separated the group: pick the winner, then restart for the rest.
      const first = breakTie(top, steps, coin)[0];
      return [first, ...breakTie(group.filter((g) => g !== first), steps, coin)];
    }
  }
  return [...group].sort((a, b) => coin(a) - coin(b));
}

function coinFor(league: League) {
  return (id: number) => ((id + 7) * 2654435761 + league.season * 97) % 1000;
}

export function divisionStandings(league: League, recs = computeRecords(league)): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  const steps = makeSteps(recs, 'division');
  for (const conf of ['AFC', 'NFC'] as Conference[]) {
    for (const div of DIVISIONS) {
      const ids = league.teams.filter((t) => t.conf === conf && t.div === div).map((t) => t.id);
      out[`${conf} ${div}`] = orderByRecord(ids, recs, (g) => breakTie(g, steps, coinFor(league)));
    }
  }
  return out;
}

function orderByRecord(ids: number[], recs: Map<number, TeamRecord>, tie: (g: number[]) => number[]): number[] {
  const groups = new Map<number, number[]>();
  for (const id of ids) {
    const p = recPct(recs.get(id)!);
    push(groups, p, id);
  }
  return [...groups.entries()].sort((a, b) => b[0] - a[0]).flatMap(([, g]) => tie(g));
}

/**
 * Full conference order: division winners take seeds 1-4, then wild cards.
 * In a wild-card tie only the top team from each division is compared at a time.
 */
export function conferenceSeeds(league: League, conf: Conference, recs = computeRecords(league)): number[] {
  const divs = divisionStandings(league, recs);
  const divRank = new Map<number, number>();
  for (const [k, ids] of Object.entries(divs)) if (k.startsWith(conf)) ids.forEach((id, i) => divRank.set(id, i));
  const steps = makeSteps(recs, 'wildcard');
  const coin = coinFor(league);

  const pickOrder = (pool: number[]): number[] => {
    const remaining = [...pool];
    const out: number[] = [];
    while (remaining.length) {
      const bestPct = Math.max(...remaining.map((id) => recPct(recs.get(id)!)));
      let tied = remaining.filter((id) => recPct(recs.get(id)!) === bestPct);
      // Eliminate all but the highest-ranked club from each division.
      const byDiv = new Map<string, number>();
      for (const id of tied) {
        const d = league.teams[id].div;
        const cur = byDiv.get(d);
        if (cur === undefined || divRank.get(id)! < divRank.get(cur)!) byDiv.set(d, id);
      }
      tied = [...byDiv.values()];
      const first = breakTie(tied, steps, coin)[0];
      out.push(first);
      remaining.splice(remaining.indexOf(first), 1);
    }
    return out;
  };

  const winners = Object.entries(divs).filter(([k]) => k.startsWith(conf)).map(([, ids]) => ids[0]);
  const others = league.teams.filter((t) => t.conf === conf && !winners.includes(t.id)).map((t) => t.id);
  return [...pickOrder(winners), ...pickOrder(others)];
}

/** Draft-style order of every team, worst first (used for the same-place schedule and later the draft). */
export function divisionRanks(league: League): Record<number, number> {
  const out: Record<number, number> = {};
  for (const ids of Object.values(divisionStandings(league))) ids.forEach((id, i) => (out[id] = i));
  return out;
}
