import { TEAMS, DIVISIONS, CONFERENCES, divisionTeamIds } from '../data/teams';
import type { Game } from './types';
import { Rng } from './rng';

interface Matchup {
  home: number;
  away: number;
  division: boolean;
}

/** Same-place finish ranks (0-3) inside each division; defaults to seed order. */
export type DivRanks = Record<number, number>;

function teamAtRank(conf: 'AFC' | 'NFC', divIdx: number, rank: number, ranks: DivRanks): number {
  const ids = divisionTeamIds(conf, DIVISIONS[divIdx]);
  const sorted = [...ids].sort((a, b) => (ranks[a] ?? ids.indexOf(a)) - (ranks[b] ?? ids.indexOf(b)));
  return sorted[rank];
}

/**
 * The NFL scheduling formula:
 *  - 6 division games (home and away)
 *  - 4 vs a rotating division in the same conference (3-year cycle)
 *  - 4 vs a rotating division in the other conference (4-year cycle)
 *  - 2 vs same-place finishers in the other two same-conference divisions
 *  - 1 vs a same-place finisher in a non-rotation division of the other conference (17th game)
 */
export function buildMatchups(season: number, ranks: DivRanks): Matchup[] {
  const y = season;
  const out: Matchup[] = [];
  const intraPairs = [
    [[0, 1], [2, 3]],
    [[0, 2], [1, 3]],
    [[0, 3], [1, 2]],
  ][y % 3];

  for (const conf of CONFERENCES) {
    // Division games
    for (const div of DIVISIONS) {
      const ids = divisionTeamIds(conf, div);
      for (let i = 0; i < 4; i++)
        for (let j = i + 1; j < 4; j++) {
          out.push({ home: ids[i], away: ids[j], division: true });
          out.push({ home: ids[j], away: ids[i], division: true });
        }
    }
    // Intra-conference rotation: full 4x4, each team hosts 2.
    for (const [a, b] of intraPairs) {
      const A = divisionTeamIds(conf, DIVISIONS[a]);
      const B = divisionTeamIds(conf, DIVISIONS[b]);
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          const aHome = (i + j + y) % 2 === 0;
          out.push({ home: aHome ? A[i] : B[j], away: aHome ? B[j] : A[i], division: false });
        }
    }
    // Same-place games vs the two non-rotation divisions: orient the 4-cycle so each team hosts one.
    const [[a, b], [c, d]] = intraPairs;
    const flip = y % 2 === 1;
    for (let r = 0; r < 4; r++) {
      const ta = teamAtRank(conf, a, r, ranks);
      const tb = teamAtRank(conf, b, r, ranks);
      const tc = teamAtRank(conf, c, r, ranks);
      const td = teamAtRank(conf, d, r, ranks);
      const cycle: [number, number][] = [[ta, tc], [tc, tb], [tb, td], [td, ta]];
      for (const [h, v] of cycle) out.push({ home: flip ? v : h, away: flip ? h : v, division: false });
    }
  }

  // Inter-conference rotation (4-year cycle) and the 17th game.
  for (let d = 0; d < 4; d++) {
    const A = divisionTeamIds('AFC', DIVISIONS[d]);
    const N = divisionTeamIds('NFC', DIVISIONS[(d + y) % 4]);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const aHome = (i + j + y) % 2 === 1;
        out.push({ home: aHome ? A[i] : N[j], away: aHome ? N[j] : A[i], division: false });
      }
    const e = (d + y + 2) % 4;
    for (let r = 0; r < 4; r++) {
      const ta = teamAtRank('AFC', d, r, ranks);
      const tn = teamAtRank('NFC', e, r, ranks);
      const afcHome = y % 2 === 0;
      out.push({ home: afcHome ? ta : tn, away: afcHome ? tn : ta, division: false });
    }
  }
  return out;
}

const WEEKS = 18;
const MAX_BYES_PER_WEEK = 6;

/**
 * Places 272 matchups into 18 weeks:
 *  1. Color the games with 18 weeks so no team plays twice in a week (Kempe-chain
 *     edge coloring). With 17 games each, every team then misses exactly one week: its bye.
 *  2. Kempe swaps pull the byes together into at most 10 weeks (max 6 teams per week).
 *  3. Bye weeks go to weeks 5-14; the full week with the most division games becomes week 18.
 */
export function buildSchedule(season: number, ranks: DivRanks, rng: Rng, firstGameId: number): Game[] {
  const matchups = buildMatchups(season, ranks);
  for (let attempt = 0; attempt < 50; attempt++) {
    const colors = colorGames(matchups, rng);
    if (!colors || !consolidateByes(matchups, colors, rng)) continue;
    const weekOf = assignWeeks(matchups, colors, rng);
    return matchups.map((m, i) => ({
      id: firstGameId + i,
      season,
      week: weekOf[colors[i]],
      home: m.home,
      away: m.away,
      played: false,
    }));
  }
  throw new Error('Could not build a schedule');
}

class Coloring {
  color: number[];
  at: Int32Array; // team * WEEKS + color -> game index or -1
  constructor(private matchups: Matchup[]) {
    this.color = new Array(matchups.length).fill(-1);
    this.at = new Int32Array(TEAMS.length * WEEKS).fill(-1);
  }
  free(t: number, c: number): boolean {
    return this.at[t * WEEKS + c] === -1;
  }
  set(e: number, c: number) {
    const m = this.matchups[e];
    if (this.color[e] >= 0) {
      this.at[m.home * WEEKS + this.color[e]] = -1;
      this.at[m.away * WEEKS + this.color[e]] = -1;
    }
    this.color[e] = c;
    if (c >= 0) {
      this.at[m.home * WEEKS + c] = e;
      this.at[m.away * WEEKS + c] = e;
    }
  }
  other(e: number, t: number): number {
    const m = this.matchups[e];
    return m.home === t ? m.away : m.home;
  }
  /** The alternating a/b path starting at t with its a-edge. Returns edges and the end vertex. */
  chain(t: number, a: number, b: number): { edges: number[]; end: number } {
    const edges: number[] = [];
    let v = t;
    let c = a;
    for (;;) {
      const e = this.at[v * WEEKS + c];
      if (e === -1 || edges.includes(e)) break;
      edges.push(e);
      v = this.other(e, v);
      c = c === a ? b : a;
    }
    return { edges, end: v };
  }
  swap(edges: number[], a: number, b: number) {
    const target = edges.map((e) => (this.color[e] === a ? b : a));
    for (const e of edges) this.set(e, -1);
    edges.forEach((e, i) => this.set(e, target[i]));
  }
}

function colorGames(matchups: Matchup[], rng: Rng): number[] | null {
  const col = new Coloring(matchups);
  const queue = rng.shuffle(matchups.map((_, i) => i));
  let guard = 0;
  while (queue.length) {
    if (++guard > 20000) return null;
    const e = queue.pop()!;
    const { home: u, away: v } = matchups[e];
    const common: number[] = [];
    const freeU: number[] = [];
    const freeV: number[] = [];
    for (let c = 0; c < WEEKS; c++) {
      const fu = col.free(u, c);
      const fv = col.free(v, c);
      if (fu && fv) common.push(c);
      if (fu) freeU.push(c);
      if (fv) freeV.push(c);
    }
    if (common.length) {
      col.set(e, rng.pick(common));
      continue;
    }
    // Free alpha at u (taken at v) and beta at v: flip the alpha/beta chain from v.
    let done = false;
    for (const alpha of rng.shuffle(freeU)) {
      for (const beta of rng.shuffle([...freeV])) {
        const { edges, end } = col.chain(v, alpha, beta);
        if (end === u) continue;
        col.swap(edges, alpha, beta);
        if (col.free(u, alpha) && col.free(v, alpha)) {
          col.set(e, alpha);
          done = true;
        }
        break;
      }
      if (done) break;
    }
    if (!done) {
      // Random walk: uncolor a neighbor at u and retry both.
      const c = rng.int(0, WEEKS - 1);
      const n = col.at[u * WEEKS + c];
      if (n >= 0) {
        col.set(n, -1);
        queue.unshift(n);
      }
      queue.push(e);
    }
  }
  return col.color;
}

function byeCounts(matchups: Matchup[], colors: number[]): number[] {
  const counts = new Array(WEEKS).fill(TEAMS.length);
  for (let i = 0; i < matchups.length; i++) counts[colors[i]] -= 2;
  return counts;
}

function consolidateByes(matchups: Matchup[], colors: number[], rng: Rng): boolean {
  const col = new Coloring(matchups);
  colors.forEach((c, e) => col.set(e, c));
  for (let iter = 0; iter < 20000; iter++) {
    const counts = byeCounts(matchups, col.color);
    const withByes = counts.map((n, c) => ({ n, c })).filter((x) => x.n > 0);
    const tooMany = withByes.filter((x) => x.n > MAX_BYES_PER_WEEK);
    if (withByes.length <= 10 && tooMany.length === 0) {
      colors.splice(0, colors.length, ...col.color);
      return true;
    }
    // Move byes out of the emptiest bye week (or an overfull one) into another bye week.
    withByes.sort((x, y) => x.n - y.n);
    const a = tooMany.length ? rng.pick(tooMany).c : rng.chance(0.8) ? withByes[0].c : rng.pick(withByes).c;
    const targets = withByes.filter((x) => x.c !== a && x.n + 2 <= MAX_BYES_PER_WEEK);
    const b = targets.length ? rng.pick(targets).c : rng.int(0, WEEKS - 1);
    if (b === a) continue;
    const teams = [...Array(TEAMS.length).keys()].filter((t) => col.free(t, a));
    const t = rng.pick(teams);
    const { edges } = col.chain(t, b, a);
    col.swap(edges, a, b);
  }
  return false;
}

function assignWeeks(matchups: Matchup[], colors: number[], rng: Rng): number[] {
  const counts = byeCounts(matchups, colors);
  const byeColors = rng.shuffle([...Array(WEEKS).keys()].filter((c) => counts[c] > 0));
  const fullColors = [...Array(WEEKS).keys()].filter((c) => counts[c] === 0);
  const divGames = (c: number) => matchups.filter((m, i) => colors[i] === c && m.division).length;
  fullColors.sort((x, y) => divGames(y) - divGames(x));
  const week18 = fullColors.shift()!;
  rng.shuffle(fullColors);
  const weekOf = new Array(WEEKS).fill(0);
  weekOf[week18] = 18;
  const byeWeeks = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const openWeeks = [1, 2, 3, 4, 15, 16, 17];
  // Fewer than 10 bye weeks: the unused middle weeks become full weeks.
  rng.shuffle(byeWeeks);
  byeColors.forEach((c, i) => (weekOf[c] = byeWeeks[i]));
  const rest = [...openWeeks, ...byeWeeks.slice(byeColors.length)];
  fullColors.forEach((c, i) => (weekOf[c] = rest[i]));
  return weekOf;
}

/**
 * Preseason: 3 weeks, every team plays 3 different non-division opponents, with
 * 1 or 2 home games each. Random pairings, retried until valid.
 */
export function buildPreseason(season: number, rng: Rng, firstGameId: number, weeks = 3): Game[] {
  const divOf = (id: number) => `${TEAMS[id].conf}-${TEAMS[id].div}`;
  for (let attempt = 0; attempt < 500; attempt++) {
    const met = new Set<string>();
    const homes = new Array(TEAMS.length).fill(0);
    const games: Game[] = [];
    let ok = true;
    for (let week = 1; week <= weeks && ok; week++) {
      const open = rng.shuffle(TEAMS.map((_, i) => i));
      while (open.length) {
        const a = open.shift()!;
        const idx = open.findIndex((b) => divOf(a) !== divOf(b) && !met.has(`${Math.min(a, b)}-${Math.max(a, b)}`));
        if (idx < 0) {
          ok = false;
          break;
        }
        const b = open.splice(idx, 1)[0];
        met.add(`${Math.min(a, b)}-${Math.max(a, b)}`);
        const [home, away] = homes[a] < homes[b] || (homes[a] === homes[b] && rng.chance(0.5)) ? [a, b] : [b, a];
        homes[home]++;
        games.push({ id: firstGameId + games.length, season, week, home, away, played: false, preseason: true });
      }
    }
    if (ok && homes.every((h) => h >= 1 && h <= 2)) return games;
  }
  throw new Error('Could not build a preseason schedule');
}
