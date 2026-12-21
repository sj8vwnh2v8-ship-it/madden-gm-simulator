import { CONFIG } from '../config';
import { gamePlanValues, goForItChance, type GamePlanValues } from './strategy';
import { LEAGUE_TENDENCIES } from '../data/coachTendencies';
import { rivalry, rivalryLevel } from './rivalry';
import { gameWeather, homeEdge, resolvePlan, suggestPlan, weatherEffects, type DefPlan, type OffPlan, type Weather } from './gameDay';
import { coachInjuryMult, coachUnitBonus } from './coaches';
import { schemeEffects } from './schemes';
import { buildLineup, type Lineup } from './depth';
import type { Rng } from './rng';
import { attr } from './ratings';
import { injuryText, makeInjury } from './injury';
import type { BoxScore, Game, League, Player, StatKey, StatLine, Team, TeamGameStats } from './types';

// ---------------------------------------------------------------------------
// Unit ratings derived from the players on the field
// ---------------------------------------------------------------------------

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 50);
/** A rating as it plays today: wear and tear dulls speed, acceleration and agility. */
const A = (p: Player | null | undefined, a: Parameters<typeof attr>[1]) => {
  if (!p) return 40;
  const v = attr(p.attrs, a);
  const worn = p.wear && (a === 'SPD' || a === 'ACC' || a === 'AGI') ? v - (p.wear * CONFIG.injury.wearSpeed) / 100 : v;
  // A miserable player (morale under 30) loses up to 3 points of focus.
  return p.morale < 30 && (a === 'AWR' || a === 'CTH' || a === 'PRC') ? worn - (30 - p.morale) * 0.1 : worn;
};

interface Units {
  qbAcc: number;
  qbAwr: number;
  qbSpd: number;
  passBlock: number;
  runBlock: number;
  back: number;
  passRush: number;
  runDef: number;
  coverage: number;
}

function rusher(p: Player): number {
  return 0.4 * Math.max(A(p, 'FMV'), A(p, 'PMV')) + 0.25 * Math.min(A(p, 'FMV'), A(p, 'PMV')) + 0.2 * A(p, 'ACC') + 0.15 * A(p, 'STR');
}
function runStopper(p: Player): number {
  return (A(p, 'BSH') + A(p, 'TAK') + A(p, 'PUR') + A(p, 'STR')) / 4;
}
function cover(p: Player): number {
  return 0.35 * A(p, 'MCV') + 0.35 * A(p, 'ZCV') + 0.2 * A(p, 'SPD') + 0.1 * A(p, 'PRC');
}
function receiving(p: Player): number {
  return (2 * A(p, 'CTH') + A(p, 'CIT') + A(p, 'SRR') + A(p, 'MRR') + A(p, 'DRR') + 2 * A(p, 'SPD')) / 8;
}
function backRating(p: Player): number {
  return (A(p, 'BCV') + A(p, 'ELU') + A(p, 'TRK') + A(p, 'SPD') + A(p, 'ACC') + A(p, 'AGI')) / 6;
}

export interface QbStyle {
  mobility: number; // 0..1
  power: number; // 0..1, short-yardage running strength
  designed: number; // share of run calls that are QB runs
  scramble: number; // chance per dropback
  goalLine: number; // share of goal-line run calls that are QB keepers
}

/** How much a quarterback runs, from his speed, quickness, power and archetype. */
export function qbStyle(qb: Player): QbStyle {
  const s = CONFIG.sim;
  const mobility = Math.max(0, Math.min(1, ((A(qb, 'SPD') + A(qb, 'ACC') + A(qb, 'AGI')) / 3 - s.qbMobilityFloor) / s.qbMobilityRange));
  const power = Math.max(0, Math.min(1, ((A(qb, 'TRK') + A(qb, 'BCV')) / 2 - 60) / 30));
  const arch = qb.pos === 'QB' ? qb.archetype : 'Strong Arm';
  return {
    mobility,
    power,
    designed: (s.qbDesignedRun[arch] ?? 0.05) * mobility ** 1.5,
    scramble: s.scrambleBase + (s.qbScramble[arch] ?? 0.05) * mobility,
    goalLine: s.qbGoalLineBase + (s.qbGoalLine[arch] ?? 0.1) * power,
  };
}

function computeUnits(l: Lineup, form: number, bonus: Partial<Record<string, number>> = {}): Units {
  const qb = l.QB;
  const u: Units = {
    qbAcc: (A(qb, 'SAC') + A(qb, 'MAC') + A(qb, 'DAC')) / 3 + form,
    qbAwr: A(qb, 'AWR') + form,
    qbSpd: A(qb, 'SPD'),
    passBlock: avg(l.OL.map((p) => A(p, 'PBK'))) * 0.88 + A(l.TE[0], 'PBK') * 0.06 + A(l.HB[0], 'PBK') * 0.06 + form,
    runBlock: avg(l.OL.map((p) => A(p, 'RBK'))) * 0.8 + A(l.TE[0], 'RBK') * 0.1 + A(l.FB ?? l.TE[1], 'RBK') * 0.1 + form,
    back: backRating(l.HB[0]) + form,
    passRush: avg(l.DE.map(rusher)) * 0.6 + avg(l.DT.map(rusher)) * 0.4 + form,
    runDef: avg([...l.DE, ...l.DT, ...l.LB].map(runStopper)) * 0.85 + avg(l.S.map(runStopper)) * 0.15 + form,
    coverage: avg(l.CB.map(cover)) * 0.55 + avg(l.S.map(cover)) * 0.3 + avg(l.LB.map(cover)) * 0.15 + form,
  };
  for (const k in bonus) (u as unknown as Record<string, number>)[k] += bonus[k] ?? 0;
  return u;
}

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------

interface SideState {
  team: Team;
  lineup: Lineup;
  units: Units;
  coach: Partial<Record<string, number>>;
  scheme: { passTilt: number; qbRunMult: number };
  /** Unit changes on top of the lineup: scheme, home field, weather and game plan (kept when the lineup is rebuilt). */
  extra: Partial<Record<keyof Units, number>>;
  plan: { off: OffPlan; def: DefPlan; passTilt: number; intMult: number; toMult: number };
  injMult: number;
  gp: GamePlanValues;
  form: number;
  stats: TeamGameStats;
  quarters: number[];
}

const INJURIES = CONFIG.injury.types;

function emptyTeamStats(): TeamGameStats {
  return { firstDowns: 0, plays: 0, yards: 0, passYds: 0, rushYds: 0, rushAtt: 0, passAtt: 0, passCmp: 0, sacked: 0, turnovers: 0, penalties: 0, thirdAtt: 0, thirdConv: 0, top: 0 };
}

export interface SimOptions {
  keepPbp?: boolean;
  /** Collect a structured play feed for the Watch Game view (not saved). */
  watch?: boolean;
  playoff?: boolean;
  /** Preseason: starters play the first quarter, backups the rest; no overtime. */
  preseason?: boolean;
}

export interface SimResult {
  box: BoxScore;
  injured: Player[];
  plays?: WatchPlay[];
}

const K = () => CONFIG.sim.ratingImpact;
const name = (p: Player) => `${p.first[0]}.${p.last}`;
const fmtClock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/**
 * One event in the Watch Game feed. Field spots are absolute: yards from the home team's goal
 * line (0) to the away team's (100).
 */
export type WatchKind = 'run' | 'pass' | 'incomplete' | 'loss' | 'turnover' | 'punt' | 'kick' | 'fg' | 'info';
export interface WatchPlay {
  drive: number; // plays with the same number belong to one possession
  off: 0 | 1; // side with the ball at the snap: 0 home, 1 away
  q: number; // period (5+ = overtime)
  clock: number; // seconds left in the period at the snap
  down: number;
  dist: number;
  yard: number; // offense's distance from its own goal at the snap
  text: string;
  kind: WatchKind;
  from?: number;
  to?: number;
  good?: boolean; // field goal result
  score: [number, number]; // home, away after the play
  scored?: string; // scoring summary when the play put points up
}

class GameSim {
  sides: [SideState, SideState];
  players: Record<number, StatLine> = {};
  scoring: string[] = [];
  injuries: string[] = [];
  injured: Player[] = [];
  pbp: string[] | null;
  plays: WatchPlay[] | null = null;
  drive = 0;
  snapAt: Pick<WatchPlay, 'off' | 'q' | 'clock' | 'down' | 'dist' | 'yard'> | null = null;
  score: [number, number] = [0, 0];
  // Clock: seconds left in the current period, period number (5+ = overtime)
  period = 1;
  clock = 900;
  poss = 0; // index into sides of the team with the ball
  yard = 25; // offense's distance from its own goal line
  down = 1;
  dist = 10;
  otPossessions = 0;
  noise: number;
  injuryRate: number;
  /** Players held out of the lineup (preseason starters after the first quarter). */
  benched: Set<number> | null = null;
  wx!: Weather;
  /** Weather and the offense's plan change how often the ball comes out. */
  fumbleMult(): number {
    return weatherEffects(this.wx).fumble * this.off.plan.toMult;
  }

  constructor(
    private league: League,
    private game: Game,
    private rng: Rng,
    private opts: SimOptions,
  ) {
    const s = league.settings;
    this.noise = s.simRandomness * CONFIG.sim.randomness;
    this.injuryRate = s.injuries ? CONFIG.sim.injuryPerPlay * s.injuryRate : 0;
    this.wx = gameWeather(league, game);
    // Rivalry games: throw out the records (form swings more).
    const rivalLevel = rivalryLevel(rivalry(league, game.home, game.away)?.heat ?? 0);
    const formSd = CONFIG.sim.formSd * this.noise * (1 + CONFIG.rivalry.noisePerLevel * rivalLevel);
    const wx = weatherEffects(this.wx);
    const mk = (teamId: number): SideState => {
      const team = league.teams[teamId];
      const lineup = buildLineup(league, team);
      const form = rng.normal(0, formSd);
      const coach = coachUnitBonus(league, teamId);
      const scheme = schemeEffects(league, team, lineup);
      const extra: SideState['extra'] = { ...scheme.units };
      const add = (k: keyof Units, v: number) => (extra[k] = (extra[k] ?? 0) + v);
      add('qbAcc', wx.qbAcc);
      add('back', wx.back);
      const gp = gamePlanValues(league, team);
      const dl = CONFIG.strategy.dl[gp.dl][0];
      if (dl) add('passRush', dl), add('runDef', dl);
      const units = computeUnits(lineup, form, coach);
      const plan = { off: 'Balanced' as OffPlan, def: 'Balanced' as DefPlan, passTilt: 0, intMult: 1, toMult: 1 };
      return { team, lineup, units, coach, scheme, extra, plan, injMult: coachInjuryMult(league, teamId), gp, form, stats: emptyTeamStats(), quarters: [0, 0, 0, 0] };
    };
    this.sides = [mk(game.home), mk(game.away)];
    // Home-field edge (none at a neutral site).
    const edge = homeEdge(league, game);
    for (const k of Object.keys(this.sides[0].units) as (keyof Units)[]) if (k !== 'qbSpd') this.sides[0].extra[k] = (this.sides[0].extra[k] ?? 0) + edge;
    // Game plans: each side attacks the matchup (my team uses my plan; Auto = the suggestion).
    const withExtra = (sd: SideState): Units => {
      const u = { ...sd.units };
      for (const k in sd.extra) u[k as keyof Units] += sd.extra[k as keyof Units] ?? 0;
      return u;
    };
    const pre = this.sides.map(withExtra);
    this.sides.forEach((sd, i) => {
      const chosen = resolvePlan(league, sd.team.id, suggestPlan(pre[i], pre[1 - i]));
      const o = CONFIG.gameDay.offPlans[chosen.off] ?? {};
      const d = CONFIG.gameDay.defPlans[chosen.def] ?? {};
      for (const [k, v] of Object.entries({ runBlock: o.runBlock, back: o.back, passBlock: o.passBlock, qbAcc: o.qbAcc, passRush: d.passRush, coverage: d.coverage, runDef: d.runDef }))
        if (v) sd.extra[k as keyof Units] = (sd.extra[k as keyof Units] ?? 0) + v;
      sd.plan = { off: chosen.off, def: chosen.def, passTilt: o.passTilt ?? 0, intMult: o.intMult ?? 1, toMult: o.turnoverMult ?? 1 };
      sd.units = withExtra(sd);
    });
    this.pbp = opts.keepPbp ? [] : null;
    if (opts.watch) this.plays = [];
    for (const side of this.sides) for (const p of side.lineup.all) this.stat(p, 'gp', 1), this.stat(p, 'gs', 1);
  }

  // -- helpers -----------------------------------------------------------------
  get off() {
    return this.sides[this.poss];
  }
  get def() {
    return this.sides[1 - this.poss];
  }
  stat(p: Player | null | undefined, k: StatKey, n: number) {
    if (!p) return;
    const line = (this.players[p.id] ??= {});
    line[k] = (line[k] ?? 0) + n;
  }
  statMax(p: Player, k: StatKey, n: number) {
    const line = (this.players[p.id] ??= {});
    line[k] = Math.max(line[k] ?? 0, n);
  }
  prefix = '';
  situation(): string {
    const o = this.off.team.abbr;
    const spot = this.yard === 50 ? '50' : this.yard < 50 ? `${o} ${this.yard}` : `${this.def.team.abbr} ${100 - this.yard}`;
    const dd = `${['1st', '2nd', '3rd', '4th'][Math.min(3, this.down - 1)]} & ${this.yard + this.dist >= 100 ? 'Goal' : this.dist}`;
    return `${this.periodLabel()} ${fmtClock(this.clock)} | ${o} ${dd} at ${spot}`;
  }
  log(text: string) {
    if (!this.pbp) return;
    this.pbp.push(`${this.prefix || this.situation()} | ${text}`);
  }
  /** Absolute field spot for a distance from the given side's own goal line. */
  abs(side: number, yard: number) {
    const y = Math.max(-10, Math.min(110, yard));
    return side === 0 ? y : 100 - y;
  }
  /** Adds a Watch Game event. from/to are distances from the snapping offense's own goal. */
  feed(text: string, kind: WatchKind, from?: number, to?: number, extra: Partial<WatchPlay> = {}) {
    if (!this.plays) return;
    const at = this.snapAt ?? { off: this.poss as 0 | 1, q: this.period, clock: this.clock, down: this.down, dist: this.dist, yard: this.yard };
    this.plays.push({
      drive: this.drive,
      ...at,
      text,
      kind,
      from: from === undefined ? undefined : this.abs(at.off, from),
      to: to === undefined ? undefined : this.abs(at.off, to),
      score: [this.score[0], this.score[1]],
      ...extra,
    });
  }
  /** Scrimmage play from the snap spot: green run, blue pass, red loss. */
  feedGain(text: string, kind: 'run' | 'pass', gain: number) {
    const y = this.snapAt?.yard ?? this.yard;
    this.feed(text, gain < 0 ? 'loss' : kind, y, y + gain);
  }
  periodLabel() {
    return this.period <= 4 ? `Q${this.period}` : 'OT';
  }
  addPoints(sideIdx: number, pts: number, desc: string) {
    this.score[sideIdx] += pts;
    const q = Math.min(this.period, 4) - 1;
    if (this.period > 4) {
      // Overtime points sit in a 5th column.
      if (this.sides[sideIdx].quarters.length < 5) this.sides.forEach((s) => s.quarters.push(0));
      this.sides[sideIdx].quarters[4] += pts;
    } else this.sides[sideIdx].quarters[q] += pts;
    const line = `${this.periodLabel()} ${fmtClock(this.clock)} ${this.sides[sideIdx].team.abbr} ${desc} (${this.sides[0].team.abbr} ${this.score[0]}-${this.score[1]} ${this.sides[1].team.abbr})`;
    this.scoring.push(line);
    if (this.pbp) this.pbp.push(`*** ${line}`);
    const last = this.plays?.at(-1);
    if (last) {
      last.score = [this.score[0], this.score[1]];
      last.scored = `${this.sides[sideIdx].team.abbr} ${desc}`;
    }
  }
  useClock(sec: number) {
    const used = Math.min(sec, this.clock);
    this.clock -= used;
    this.off.stats.top += used;
  }
  hurry(): boolean {
    if (this.period > 4) return this.clock <= 150 && this.score[this.poss] <= this.score[1 - this.poss];
    const half = this.period === 2 || this.period === 4;
    if (!half || this.clock > 120) return false;
    const diff = this.score[this.poss] - this.score[1 - this.poss];
    return this.period === 2 || diff <= 0;
  }
  playClock(base: number, stops: boolean): number {
    if (stops) return CONFIG.sim.secondsPerIncomplete;
    if (this.hurry()) return CONFIG.sim.secondsHurryUp + this.rng.int(0, 6);
    return Math.round(base * CONFIG.strategy.tempo[this.off.gp.tempo]) + this.rng.int(-6, 6);
  }
  weightedPick<T extends Player>(ps: T[], w: (p: T) => number): T {
    return this.rng.weighted(ps, ps.map(w));
  }

  // -- injuries ------------------------------------------------------------------
  maybeInjure(sideIdx: number, candidates: (Player | null | undefined)[]) {
    if (!this.injuryRate) return;
    if (!this.rng.chance(this.injuryRate * this.sides[sideIdx].injMult)) return;
    const ps = candidates.filter((p): p is Player => !!p && !p.injury);
    if (!ps.length) return;
    const p = this.rng.weighted(ps, ps.map((x) => (1.6 - A(x, 'INJ') / 100) * (1 + (CONFIG.injury.wearInjury * (x.wear ?? 0)) / 100)));
    const [desc, lo, hi] = this.rng.weighted(INJURIES, INJURIES.map((i) => i[3]));
    const toughness = A(p, 'TGH') > 85 && lo <= 2 && this.rng.chance(0.3) ? -1 : 0;
    const weeks = Math.max(1, this.rng.int(lo, hi) + toughness);
    p.injury = makeInjury(this.rng, desc, weeks);
    this.injured.push(p);
    this.injuries.push(`${this.sides[sideIdx].team.abbr} ${p.pos} ${p.first} ${p.last}: ${desc} (${injuryText(p.injury).replace('Out ', '')})`);
    if (this.pbp) this.pbp.push(`    Injury: ${p.pos} ${name(p)} (${desc})`);
    this.rebuildLineup(sideIdx);
  }

  rebuildLineup(sideIdx: number) {
    const side = this.sides[sideIdx];
    side.lineup = buildLineup(this.league, side.team, this.benched ?? undefined);
    side.units = computeUnits(side.lineup, side.form, side.coach);
    for (const k in side.extra) side.units[k as keyof Units] += side.extra[k as keyof Units] ?? 0;
    for (const np of side.lineup.all) if (!this.players[np.id]?.gp) this.stat(np, 'gp', 1);
  }

  /** Preseason: after the first quarter the starters (not the specialists) sit down. */
  benchStarters() {
    this.benched = new Set();
    for (const side of this.sides) for (const p of side.lineup.all) if (p.pos !== 'K' && p.pos !== 'P' && p.pos !== 'LS') this.benched.add(p.id);
    this.rebuildLineup(0);
    this.rebuildLineup(1);
  }

  // -- kicking -----------------------------------------------------------------
  kickoff(kickingSide: number) {
    this.drive++;
    this.snapAt = null;
    this.poss = 1 - kickingSide;
    const kickName = this.sides[kickingSide].team.abbr;
    const late = this.period >= 4 && this.clock < 150;
    const kickDiff = this.score[kickingSide] - this.score[1 - kickingSide];
    if (late && kickDiff < 0 && kickDiff >= -16) {
      // Onside kick
      if (this.rng.chance(0.12)) {
        this.poss = kickingSide;
        this.yard = 52;
        this.log(`${this.sides[kickingSide].team.abbr} recover the onside kick!`);
        this.feed(`${kickName} onside kick... RECOVERED by ${kickName}!`, 'kick', 35, 48);
      } else {
        this.yard = 52;
        this.log(`Onside kick recovered by ${this.off.team.abbr}`);
        this.feed(`${kickName} onside kick, recovered by ${this.off.team.abbr}`, 'kick', 65, 52);
      }
    } else if (this.rng.chance(0.003)) {
      this.yard = 100;
      this.feed(`${kickName} kick off. ${this.off.team.abbr} return it all the way, TOUCHDOWN!`, 'kick', -5, 100);
      this.addPoints(this.poss, 6, `kickoff return TD`);
      this.afterTouchdown(null);
      return;
    } else if (this.rng.chance(CONFIG.sim.kickoffTouchbackRate)) {
      this.yard = 35;
      this.feed(`${kickName} kick off, touchback. ${this.off.team.abbr} ball at the 35`, 'kick', 65, -3);
    } else {
      this.yard = Math.round(Math.max(8, Math.min(55, this.rng.normal(28, 7 * this.noise))));
      this.feed(`${kickName} kick off. ${this.off.team.abbr} return to the ${this.yard < 50 ? `${this.off.team.abbr} ${this.yard}` : this.yard}`, 'kick', 65, this.yard);
    }
    this.down = 1;
    this.dist = 10;
    if (this.period > 4) this.otPossessions++;
    this.useClock(this.yard === 35 ? 0 : 6);
  }

  fgProb(dist: number): number {
    const k = this.off.lineup.K;
    const eff = dist - (A(k, 'KPW') - 85) * 0.35;
    let p = eff <= 25 ? 0.99 : 0.99 - 0.0004 * (eff - 25) ** 2;
    p *= 1 + (A(k, 'KAC') - 80) * 0.006;
    p *= weatherEffects(this.wx).fgMult;
    return Math.max(0.02, Math.min(0.995, p));
  }
  fgRange(): number {
    const k = this.off.lineup.K;
    return CONFIG.sim.fgRangeBase + (A(k, 'KPW') - 70) * 0.35 + weatherEffects(this.wx).fgRange;
  }

  fieldGoal(): void {
    const dist = 100 - this.yard + 17;
    const k = this.off.lineup.K;
    this.stat(k, 'fga', 1);
    this.useClock(5);
    if (this.rng.chance(this.fgProb(dist))) {
      this.stat(k, 'fgm', 1);
      this.statMax(k, 'fglng', dist);
      this.log(`${name(k)} ${dist} yd field goal is GOOD`);
      this.feed(`${name(k)} ${dist} yd field goal is GOOD`, 'fg', this.yard - 7, 110, { good: true });
      this.addPoints(this.poss, 3, `FG ${name(k)} ${dist} yd`);
      this.kickoff(this.poss);
    } else {
      this.log(`${name(k)} ${dist} yd field goal is NO GOOD`);
      this.feed(`${name(k)} ${dist} yd field goal is NO GOOD`, 'fg', this.yard - 7, 110, { good: false });
      this.changePossession(Math.max(20, 100 - (this.yard - 7)));
    }
  }

  punt(): void {
    const p = this.off.lineup.P;
    const gross = Math.round(this.rng.normal(46 + (A(p, 'KPW') - 80) * 0.25, 6 * this.noise));
    this.stat(p, 'pun', 1);
    this.stat(p, 'puny', gross);
    const land = this.yard + gross;
    this.useClock(7);
    let newYard: number;
    if (land >= 100) {
      newYard = 20;
      this.log(`${name(p)} punts ${gross} yds, touchback`);
      this.feed(`${name(p)} punts ${gross} yds, touchback`, 'punt', this.yard, 100 - newYard);
    } else {
      const ret = this.rng.chance(0.45) ? 0 : Math.max(0, Math.round(this.rng.normal(9, 6)));
      newYard = Math.max(1, 100 - land + ret);
      this.log(`${name(p)} punts ${gross} yds${ret ? `, returned ${ret}` : ', fair catch'}`);
      this.feed(`${name(p)} punts ${gross} yds${ret ? `, returned ${ret}` : ', fair catch'}`, 'punt', this.yard, 100 - newYard);
    }
    this.changePossession(newYard);
  }

  changePossession(newYard: number) {
    this.drive++;
    this.poss = 1 - this.poss;
    this.yard = Math.max(1, Math.min(99, newYard));
    this.down = 1;
    this.dist = Math.min(10, 100 - this.yard);
    if (this.period > 4) this.otPossessions++;
  }

  afterTouchdown(scorer: Player | null) {
    const off = this.off;
    const diff = this.score[this.poss] - this.score[1 - this.poss];
    // Late in the game the chart decides; otherwise it's the coach's tendency.
    const chart = this.period >= 4 && [-2, -5, -10, -13, 1, 5, 12].includes(diff) && this.clock < 900;
    const goForTwo = chart || this.rng.chance(off.gp.twoPt * CONFIG.strategy.twoPtEarly);
    if (goForTwo) {
      off.stats.twoAtt = (off.stats.twoAtt ?? 0) + 1;
      const ok = this.rng.chance(CONFIG.strategy.twoPtSuccess);
      this.log(`Two-point try ${ok ? 'GOOD' : 'fails'}`);
      this.snapAt = null;
      this.feed(`Two-point try ${ok ? 'GOOD' : 'fails'}`, 'info');
      if (ok) this.addPoints(this.poss, 2, `two-point conversion`);
    } else {
      const k = off.lineup.K;
      this.stat(k, 'xpa', 1);
      if (this.rng.chance(Math.min(0.995, 0.95 + (A(k, 'KAC') - 80) * 0.002))) {
        this.stat(k, 'xpm', 1);
        this.score[this.poss] += 1;
        this.addKickPoint();
        this.snapAt = null;
        this.feed(`${name(k)} extra point is GOOD`, 'info');
      } else {
        this.log(`Extra point missed`);
        this.snapAt = null;
        this.feed(`${name(k)} extra point is NO GOOD`, 'info');
      }
    }
    void scorer;
    this.kickoff(this.poss);
  }
  addKickPoint() {
    const q = this.period > 4 ? 4 : this.period - 1;
    this.off.quarters[q] += 1;
    if (this.scoring.length) this.scoring[this.scoring.length - 1] = this.scoring[this.scoring.length - 1].replace(/\(([A-Z]+) \d+-\d+ ([A-Z]+)\)$/, `($1 ${this.score[0]}-${this.score[1]} $2)`);
  }

  touchdown(scorer: Player, how: string) {
    this.addPoints(this.poss, 6, `TD ${how}`);
    this.afterTouchdown(scorer);
  }

  // -- plays -------------------------------------------------------------------
  advance(gain: number): 'td' | 'safety' | 'first' | 'none' {
    this.yard += gain;
    if (this.yard >= 100) return 'td';
    if (this.yard <= 0) return 'safety';
    if (gain >= this.dist) {
      this.down = 1;
      this.dist = Math.min(10, 100 - this.yard);
      this.off.stats.firstDowns++;
      return 'first';
    }
    this.down++;
    this.dist -= gain;
    return 'none';
  }

  safety() {
    this.log('SAFETY');
    const defIdx = 1 - this.poss;
    this.addPoints(defIdx, 2, 'safety');
    this.drive++;
    this.snapAt = null;
    // Free kick: the scoring team receives.
    this.poss = defIdx;
    this.yard = Math.round(this.rng.normal(38, 6));
    this.down = 1;
    this.dist = 10;
    this.feed(`Free kick after the safety, ${this.off.team.abbr} ball`, 'kick', 80, this.yard);
  }

  tackler(kind: 'run' | 'short' | 'deep', target?: Player): Player {
    const d = this.def.lineup;
    // Better tacklers make more of the stops.
    const tw = (p: Player) => (A(p, 'TAK') + A(p, 'PUR')) / 150;
    if (kind === 'run') {
      const pool = [...d.LB, ...d.DE, ...d.DT, ...d.S, ...d.S, ...d.CB.slice(0, 2)];
      return this.weightedPick(pool, tw);
    }
    if (target && (target.pos === 'TE' || target.pos === 'HB' || target.pos === 'FB')) {
      return this.weightedPick([...d.LB, ...d.LB.slice(1, 2), ...d.S], (p) => tw(p) * (A(p, 'ZCV') / 70));
    }
    return this.weightedPick(kind === 'deep' ? [...d.CB, ...d.S, ...d.S] : [...d.CB, ...d.CB, ...d.S, ...d.LB], (p) => tw(p) * (cover(p) / 70) ** 2);
  }

  /** Ball-hawks: interceptions go mostly to the best cover players with good hands. */
  interceptor(deep: boolean): Player {
    const d = this.def.lineup;
    const pool = deep ? [...d.CB, ...d.S, ...d.S] : [...d.CB, ...d.CB, ...d.S, ...d.LB];
    return this.weightedPick(pool, (p) => (cover(p) / 70) ** 4 * (A(p, 'CTH') / 60));
  }

  /** Credits a tackle, with a chance of an assist to a second defender (combined tackles). */
  tackle(tk: Player, kind: 'run' | 'short' | 'deep') {
    this.stat(tk, 'tk', 1);
    if (this.rng.chance(CONFIG.sim.assistChance)) {
      const other = this.tackler(kind);
      if (other !== tk) this.stat(other, 'tk', 1);
    }
  }

  run(): void {
    const s = CONFIG.sim;
    const off = this.off;
    const def = this.def;
    const l = off.lineup;
    const style = qbStyle(l.QB);
    const goalLine = this.yard >= 97;
    const sneak = this.dist <= 1 && this.down >= 3 && this.rng.chance(s.qbSneakBase + 0.25 * style.power);
    const qbRun = sneak || this.rng.chance(goalLine ? style.goalLine : style.designed * this.off.scheme.qbRunMult);
    // Lead-back share: the coach's rotation (bell cow to committee) plus the talent gap.
    const lean = (off.gp.rbShare - LEAGUE_TENDENCIES.rbShare) * CONFIG.strategy.rbShareScale;
    const rb1Share = l.HB[1] ? Math.max(0.42, Math.min(0.82, s.rb1CarryShare + lean + 0.012 * (l.HB[0].ovr - l.HB[1].ovr))) : 1;
    const carrier = qbRun ? l.QB : this.rng.chance(rb1Share) ? l.HB[0] : l.HB[1];
    const back = qbRun ? (A(l.QB, 'SPD') + A(l.QB, 'ACC') + A(l.QB, 'AGI') + A(l.QB, 'BCV') + A(l.QB, 'ELU')) / 5 : backRating(carrier) + (carrier === l.HB[0] ? off.form : 0);
    let mean = s.runMeanBase + K() * (s.runPerBlockDiff * (off.units.runBlock - def.units.runDef) + s.runPerBackDiff * (back - 75));
    if (qbRun && !sneak) mean += s.qbDesignedRunBonus * style.mobility;
    if (this.yard >= 80) mean -= s.redZoneRunPenalty; // compressed field
    let gain = sneak ? Math.round(Math.max(0, this.rng.normal(1.7 + style.power, 1.3))) : Math.round(Math.max(-5, this.rng.normal(mean - 0.75, s.runSd * this.noise)));
    if (!sneak && this.rng.chance(s.breakawayChance + K() * (back - 75) * 0.0012)) gain += Math.round(this.rng.exp(s.breakawayMean));
    // Short yardage and goal line are tighter.
    if (this.yard + gain >= 100) gain = 100 - this.yard;
    off.stats.plays++;
    off.stats.rushAtt++;
    this.stat(carrier, 'ra', 1);
    if (this.down === 3) off.stats.thirdAtt++;
    const fumble = this.rng.chance(s.fumbleRun * (1 + (K() * (70 - A(carrier, 'CAR'))) / 40) * this.fumbleMult());
    const tk = this.tackler('run');
    this.maybeInjure(this.poss, [carrier, ...l.OL]);
    this.maybeInjure(1 - this.poss, [tk, ...def.lineup.DT, ...def.lineup.LB]);
    if (fumble) {
      const g = Math.min(gain, 99 - this.yard);
      this.stat(carrier, 'ry', g);
      this.stat(carrier, 'fum', 1);
      off.stats.rushYds += g;
      off.stats.yards += g;
      this.tackle(tk, 'run');
      this.stat(tk, 'ff', 1);
      this.log(`${name(carrier)} runs for ${g} yds, FUMBLE recovered by ${def.team.abbr}`);
      this.feed(`${name(carrier)} ${g} yd rush, FUMBLE recovered by ${def.team.abbr}`, 'turnover', this.yard, this.yard + g);
      off.stats.turnovers++;
      this.useClock(this.playClock(s.secondsPerRun, false));
      this.changePossession(100 - (this.yard + g));
      return;
    }
    this.stat(carrier, 'ry', gain);
    this.statMax(carrier, 'rlng', gain);
    off.stats.rushYds += gain;
    off.stats.yards += gain;
    const wasThird = this.down === 3;
    const r = this.advance(gain);
    if (wasThird && (r === 'first' || r === 'td')) off.stats.thirdConv++;
    this.useClock(this.playClock(s.secondsPerRun, false));
    if (r === 'td') {
      this.stat(carrier, 'rtd', 1);
      this.log(`${name(carrier)} runs for ${gain} yds, TOUCHDOWN`);
      this.feedGain(`${name(carrier)} ${gain} yd rush, TOUCHDOWN`, 'run', gain);
      this.touchdown(carrier, `${name(carrier)} ${gain} yd run`);
      return;
    }
    this.tackle(tk, 'run');
    this.feedGain(`${name(carrier)} ${gain} yd rush${r === 'safety' ? ', tackled in the end zone' : r === 'first' ? ', first down' : ''}`, 'run', gain);
    if (r === 'safety') return this.safety();
    this.log(`${name(carrier)} runs for ${gain} yds (${name(tk)})`);
  }

  pass(forceDeep = false): void {
    const s = CONFIG.sim;
    const off = this.off;
    const def = this.def;
    const l = off.lineup;
    const qb = l.QB;
    const u = off.units;
    const du = def.units;
    const wasThird = this.down === 3;
    off.stats.plays++;
    if (wasThird) off.stats.thirdAtt++;
    const rushDiff = du.passRush - u.passBlock;

    // Sack
    const sackP = Math.max(0.02, Math.min(0.16, s.sackBase + K() * (s.sackPerRushDiff * rushDiff - 0.001 * (u.qbAwr - 75))));
    if (this.rng.chance(sackP)) {
      const d = def.lineup;
      const sacker = this.weightedPick([...d.DE, ...d.DE, ...d.DT, ...d.LB], rusher);
      const loss = Math.min(this.yard - 1 + 1, Math.max(1, Math.round(this.rng.normal(7, 2.5))));
      this.stat(qb, 'sk', 1);
      this.stat(qb, 'sky', loss);
      this.stat(sacker, 'sacks', 1);
      this.stat(sacker, 'tk', 1);
      off.stats.sacked++;
      off.stats.yards -= loss;
      off.stats.passYds -= loss;
      this.useClock(this.playClock(s.secondsPerRun, false));
      this.maybeInjure(this.poss, [qb, qb, qb, ...l.OL]);
      if (this.rng.chance(0.06)) {
        this.stat(sacker, 'ff', 1);
        this.stat(qb, 'fum', 1);
        off.stats.turnovers++;
        this.log(`${name(qb)} sacked by ${name(sacker)}, FUMBLE recovered by ${def.team.abbr}`);
        this.feed(`${name(qb)} sacked by ${name(sacker)}, FUMBLE recovered by ${def.team.abbr}`, 'turnover', this.yard, this.yard - loss);
        this.changePossession(100 - Math.max(1, this.yard - loss));
        return;
      }
      this.log(`${name(qb)} sacked by ${name(sacker)} for -${loss}`);
      this.feed(`${name(qb)} sacked by ${name(sacker)} for a loss of ${loss}`, 'loss', this.yard, this.yard - loss);
      const r = this.advance(-loss);
      if (r === 'safety') this.safety();
      return;
    }

    // Scramble
    if (!forceDeep && this.rng.chance(qbStyle(qb).scramble)) {
      let gain = Math.max(0, Math.round(this.rng.normal(4 + (A(qb, 'SPD') - 70) * 0.14, 4.5 * this.noise)));
      if (A(qb, 'SPD') >= 85 && this.rng.chance(0.05 + (A(qb, 'SPD') - 85) * 0.01)) gain += Math.round(this.rng.exp(14));
      gain = Math.min(100 - this.yard, gain);
      this.stat(qb, 'ra', 1);
      this.stat(qb, 'ry', gain);
      this.statMax(qb, 'rlng', gain);
      off.stats.rushAtt++;
      off.stats.rushYds += gain;
      off.stats.yards += gain;
      const r = this.advance(gain);
      if (wasThird && (r === 'first' || r === 'td')) off.stats.thirdConv++;
      this.useClock(this.playClock(s.secondsPerRun, false));
      if (r === 'td') {
        this.stat(qb, 'rtd', 1);
        this.log(`${name(qb)} scrambles for ${gain} yds, TOUCHDOWN`);
        this.feedGain(`${name(qb)} scrambles, ${gain} yd rush, TOUCHDOWN`, 'run', gain);
        this.touchdown(qb, `${name(qb)} ${gain} yd run`);
      } else {
        this.log(`${name(qb)} scrambles for ${gain} yds`);
        this.feedGain(`${name(qb)} scrambles, ${gain} yd rush${r === 'first' ? ', first down' : ''}`, 'run', gain);
      }
      return;
    }

    // Target
    const cands: Player[] = [];
    const weights: number[] = [];
    const addT = (p: Player | null | undefined, w: number) => {
      if (!p) return;
      cands.push(p);
      weights.push(w * (receiving(p) / 75) ** 2);
    };
    addT(l.WR[0], 0.2);
    addT(l.WR[1], 0.16);
    addT(l.WR[2], 0.12);
    addT(l.TE[0], 0.17);
    addT(l.HB[0], 0.13);
    addT(l.TE[1], 0.05);
    addT(l.HB[1], 0.05);
    addT(l.FB, 0.02);
    const target = this.rng.weighted(cands, weights);
    const isBack = target.pos === 'HB' || target.pos === 'FB';
    const toGo = 100 - this.yard;
    let depth: 'short' | 'mid' | 'deep' = forceDeep
      ? 'deep'
      : this.rng.weighted(['short', 'mid', 'deep'] as const, isBack ? [0.92, 0.08, 0] : [0.58, 0.29, 0.13]);
    if (toGo < 12 && depth === 'deep') depth = 'mid';

    const wrIdx = l.WR.indexOf(target);
    const d = def.lineup;
    const matchup = wrIdx >= 0 && d.CB[wrIdx] ? cover(d.CB[wrIdx]) : isBack ? avg(d.LB.map(cover)) : avg([...d.LB, ...d.S].map(cover));
    const cov = 0.5 * matchup + 0.5 * du.coverage;
    const recv = receiving(target);
    const pressure = K() * Math.max(0, rushDiff) * 0.003;
    let comp = s.compBase[depth] + K() * (s.compPerQbAcc * (u.qbAcc - 75) + s.compPerRecv * (recv - 75) - s.compPerCoverage * (cov - 75)) - pressure;
    if (depth === 'deep') comp += K() * (A(qb, 'THP') - 85) * 0.003;
    if (this.yard >= 80) comp -= s.redZoneCompPenalty;
    comp = Math.max(0.12, Math.min(0.93, comp));
    const depthFactor = { short: 0.7, mid: 1.15, deep: 1.9 }[depth];
    const k = K();
    const intP = Math.max(0.003, s.intBase * off.plan.intMult * off.plan.toMult * depthFactor * (1 + k * (cov - 75) * 0.03) * (1 - k * (u.qbAcc - 75) * 0.02) * (1 + k * (75 - u.qbAwr) * 0.015));

    off.stats.passAtt++;
    this.stat(qb, 'pa', 1);
    this.stat(target, 'tg', 1);
    const r0 = this.rng.next();
    if (r0 < intP) {
      const picker = this.interceptor(depth === 'deep');
      this.stat(qb, 'pint', 1);
      this.stat(picker, 'dint', 1);
      off.stats.turnovers++;
      const air = depth === 'deep' ? 25 : depth === 'mid' ? 14 : 6;
      const spot = Math.min(99, this.yard + air);
      const ret = Math.max(0, Math.round(this.rng.normal(9, 11)));
      this.useClock(this.playClock(s.secondsPerPassComplete, false));
      this.log(`${name(qb)} pass ${depth} intended for ${name(target)} INTERCEPTED by ${name(picker)}`);
      this.feed(`${name(qb)} pass ${depth} INTERCEPTED by ${name(picker)}${ret ? `, returned ${ret}` : ''}`, 'turnover', this.yard, spot - ret);
      this.changePossession(100 - spot + ret);
      if (this.yard >= 100 || this.rng.chance(0.04)) {
        this.stat(picker, 'dtd', 1);
        this.yard = 100;
        this.touchdown(picker, `${name(picker)} interception return`);
      }
      return;
    }
    if (r0 < intP + comp) {
      const ay = CONFIG.sim.airYards;
      let air = depth === 'short' ? Math.round(Math.max(-3, Math.min(9, this.rng.normal(ay.short, 3)))) : depth === 'mid' ? this.rng.int(ay.mid[0], ay.mid[1]) : Math.round(Math.max(20, Math.min(60, this.rng.normal(ay.deep, 7))));
      air = Math.min(air, toGo);
      const yacMul = 1 + (K() * (avg([A(target, 'SPD'), A(target, 'ELU'), A(target, 'BCV')]) - CONFIG.sim.yacBaseline)) / 80;
      const yacMean = { short: 3.7, mid: 3.0, deep: 4.5 }[depth] * Math.max(0.4, yacMul);
      let gain = air + Math.round(this.rng.exp(yacMean * this.noise));
      gain = Math.min(gain, toGo);
      off.stats.passCmp++;
      off.stats.passYds += gain;
      off.stats.yards += gain;
      this.stat(qb, 'pc', 1);
      this.stat(qb, 'py', gain);
      this.statMax(qb, 'plng', gain);
      this.stat(target, 'rec', 1);
      this.stat(target, 'recy', gain);
      this.statMax(target, 'reclng', gain);
      const tk = this.tackler(depth === 'deep' ? 'deep' : 'short', target);
      this.maybeInjure(this.poss, [target, target, ...l.OL.slice(0, 2)]);
      this.maybeInjure(1 - this.poss, [tk]);
      if (this.rng.chance(s.fumbleCatch * (1 + (70 - A(target, 'CAR')) / 40) * this.fumbleMult()) && this.yard + gain < 100) {
        this.stat(target, 'fum', 1);
        this.stat(tk, 'ff', 1);
        this.tackle(tk, 'short');
        off.stats.turnovers++;
        this.useClock(this.playClock(s.secondsPerPassComplete, false));
        this.log(`${name(qb)} pass to ${name(target)} for ${gain}, FUMBLE recovered by ${def.team.abbr}`);
        this.feed(`${name(qb)} pass to ${name(target)} for ${gain}, FUMBLE recovered by ${def.team.abbr}`, 'turnover', this.yard, this.yard + gain);
        this.changePossession(100 - (this.yard + gain));
        return;
      }
      const r = this.advance(gain);
      if (wasThird && (r === 'first' || r === 'td')) off.stats.thirdConv++;
      const outOfBounds = this.rng.chance(0.3);
      this.useClock(this.playClock(s.secondsPerPassComplete, outOfBounds && this.hurry()));
      if (r === 'td') {
        this.stat(qb, 'ptd', 1);
        this.stat(target, 'rectd', 1);
        this.log(`${name(qb)} pass ${depth} to ${name(target)} for ${gain} yds, TOUCHDOWN`);
        this.feedGain(`${name(qb)} ${gain} yd pass to ${name(target)}, TOUCHDOWN`, 'pass', gain);
        this.touchdown(target, `${name(target)} ${gain} yd pass from ${name(qb)}`);
        return;
      }
      this.tackle(tk, depth === 'deep' ? 'deep' : 'short');
      this.log(`${name(qb)} pass ${depth} to ${name(target)} for ${gain} yds (${name(tk)})`);
      this.feedGain(`${name(qb)} ${gain} yd pass to ${name(target)}${r === 'first' ? ', first down' : ''}`, 'pass', gain);
      return;
    }
    // Incomplete
    if (this.rng.chance(0.25)) {
      const pd = this.tackler(depth === 'deep' ? 'deep' : 'short', target);
      this.stat(pd, 'pd', 1);
    }
    this.useClock(this.playClock(0, true));
    this.log(`${name(qb)} pass ${depth} intended for ${name(target)} incomplete`);
    {
      const air = depth === 'deep' ? 28 : depth === 'mid' ? 13 : 5;
      this.feed(`${name(qb)} pass ${depth} intended for ${name(target)}, incomplete`, 'incomplete', this.yard, Math.min(105, this.yard + air));
    }
    this.down++;
  }

  kneel() {
    this.off.stats.plays++;
    this.off.stats.rushAtt++;
    this.stat(this.off.lineup.QB, 'ra', 1);
    this.stat(this.off.lineup.QB, 'ry', -1);
    this.off.stats.rushYds -= 1;
    this.off.stats.yards -= 1;
    this.log(`${name(this.off.lineup.QB)} kneels`);
    this.feed(`${name(this.off.lineup.QB)} kneels`, 'loss', this.yard, this.yard - 1);
    this.advance(-1);
    this.useClock(40);
  }

  // -- play calling ----------------------------------------------------------
  /** One snap, including 4th-down and end-of-half decisions. */
  snap(): void {
    if (this.pbp) this.prefix = this.situation();
    if (this.plays) this.snapAt = { off: this.poss as 0 | 1, q: this.period, clock: this.clock, down: this.down, dist: this.dist, yard: this.yard };
    const diff = this.score[this.poss] - this.score[1 - this.poss];
    const late = this.period === 4 || this.period > 4;
    const endOfHalf = (this.period === 2 || this.period === 4 || this.period > 4) && this.clock <= 8;
    const fgDist = 100 - this.yard + 17;
    // Overtime, tied, in range: play for the walk-off field goal on third down or late.
    if (this.period > 4 && diff === 0 && this.otPossessions >= 2 && fgDist <= this.fgRange() - 3 && (this.down >= 3 || this.clock < 40)) return this.fieldGoal();

    // Victory formation
    if (this.period === 4 && diff > 0 && this.clock <= 40 * (5 - this.down) && this.clock < 130) return this.kneel();
    // Last-second field goal
    if (endOfHalf && fgDist <= this.fgRange() + 3 && (this.period === 2 || diff >= -3)) return this.fieldGoal();
    if (endOfHalf && this.period === 2) return this.kneel();
    if (endOfHalf) return this.pass(true);

    if (this.down === 4) {
      // Desperation: behind late with too little time to get the ball back (two scores down, a
      // bit earlier). Otherwise the coach's tendency decides.
      const trailingLate = late && diff < 0 && (this.clock < 150 || (diff < -8 && this.clock < 360));
      const needTd = trailingLate && diff < -3;
      const inRange = fgDist <= this.fgRange();
      // Protecting a late lead: kick it.
      const protecting = late && diff > 0 && this.clock < 300;
      let go = false;
      if (needTd) go = true;
      else if (trailingLate && !inRange) go = true;
      else if (!protecting && this.dist <= 10) {
        const st = this.off.stats;
        st.fourthExp = (st.fourthExp ?? 0) + goForItChance(this.dist, 100 - this.yard, 1);
        // With a two-score lead, take the points (the real table leaves out lopsided games).
        const comfy = diff >= CONFIG.strategy.leadKickBy ? CONFIG.strategy.leadKickMult : 1;
        go = this.rng.chance(goForItChance(this.dist, 100 - this.yard, this.off.gp.fourth * comfy));
        if (go) st.fourthGo = (st.fourthGo ?? 0) + 1;
      }
      if (!go) {
        if (inRange) return this.fieldGoal();
        return this.punt();
      }
      const off = this.off;
      const before = this.score[this.poss];
      const possBefore = this.poss;
      off.stats.fourthAtt = (off.stats.fourthAtt ?? 0) + 1;
      // Defenses sell out on 4th down (NFL conversion rate about 55%).
      const du = this.def.units;
      const k = CONFIG.strategy.fourthDefBonus + (this.yard >= 90 ? CONFIG.strategy.fourthGoalLineBonus : 0);
      du.runDef += k, du.coverage += k, du.passRush += k;
      if (this.rng.chance(this.dist <= 2 ? 0.45 : 0.85)) this.pass();
      else this.run();
      du.runDef -= k, du.coverage -= k, du.passRush -= k;
      if ((this.poss === possBefore && (this.down as number) === 1) || this.score[possBefore] >= before + 6) off.stats.fourthConv = (off.stats.fourthConv ?? 0) + 1;
      if (this.down > 4) {
        this.log(`Turnover on downs`);
        this.feed(`Turnover on downs`, 'info');
        this.changePossession(100 - this.yard);
      }
      return;
    }

    let passRate = CONFIG.sim.passRateBase;
    if (this.down === 3 && this.dist >= 5) passRate = 0.86;
    else if (this.down === 3 && this.dist <= 2) passRate = 0.45;
    else if (this.down === 2 && this.dist >= 8) passRate = 0.64;
    else if (this.dist <= 2) passRate = 0.35;
    if (late && diff < -8) passRate = 0.82;
    else if (late && diff > 8) passRate = 0.3;
    if (this.hurry()) passRate = 0.8;
    else passRate += this.off.scheme.passTilt + this.off.plan.passTilt + weatherEffects(this.wx).passTilt;
    if (this.rng.chance(passRate)) this.pass();
    else this.run();
    if (this.down > 4) {
      this.log(`Turnover on downs`);
      this.feed(`Turnover on downs`, 'info');
      this.changePossession(100 - this.yard);
    }
  }

  // -- game loop -------------------------------------------------------------
  run4Quarters(): void {
    const firstReceiver = this.rng.int(0, 1);
    this.prefix = '';
    this.kickoff(1 - firstReceiver);
    for (this.period = 1; this.period <= 4; this.period++) {
      this.clock = 900;
      if (this.period === 2 && this.opts.preseason) this.benchStarters();
      if (this.period === 3) {
        this.prefix = '';
        this.kickoff(firstReceiver);
      }
      while (this.clock > 0) this.snap();
      this.snapAt = null;
      this.feed(this.period === 2 ? 'Halftime' : this.period === 4 ? 'End of regulation' : `End of Q${this.period}`, 'info', undefined, undefined, { q: this.period, clock: 0 });
    }
  }

  overtime(): void {
    // Both teams get a possession (2025 rule), then sudden death.
    const regSeason = !this.opts.playoff;
    this.otPossessions = 0;
    for (let ot = 0; ; ot++) {
      this.period = 5 + ot;
      this.clock = regSeason ? 600 : 900;
      if (ot === 0) {
        this.snapAt = null;
        this.feed('Overtime', 'info');
        this.kickoff(this.rng.int(0, 1));
      }
      while (this.clock > 0) {
        this.snap();
        if (this.otPossessions >= 3 && this.score[0] !== this.score[1]) return;
      }
      if (regSeason || this.score[0] !== this.score[1]) return;
    }
  }

  play(): SimResult {
    this.run4Quarters();
    if (this.score[0] === this.score[1] && !this.opts.preseason) {
      this.game.ot = true;
      this.overtime();
    }
    this.game.hs = this.score[0];
    this.game.as = this.score[1];
    this.game.played = true;
    const box: BoxScore = {
      gameId: this.game.id,
      quarters: { home: this.sides[0].quarters, away: this.sides[1].quarters },
      team: { home: this.sides[0].stats, away: this.sides[1].stats },
      weather: this.wx.text,
      plans: { home: `${this.sides[0].plan.off} / ${this.sides[0].plan.def}`, away: `${this.sides[1].plan.off} / ${this.sides[1].plan.def}` },
      players: this.players,
      awayIds: Object.keys(this.players).map(Number).filter((id) => this.league.players[id]?.teamId === this.game.away),
      scoring: this.scoring,
      injuries: this.injuries,
    };
    if (this.pbp) box.pbp = this.pbp;
    if (this.plays) {
      this.snapAt = null;
      this.feed('Final', 'info');
    }
    return { box, injured: this.injured, plays: this.plays ?? undefined };
  }
}

export function simulateGame(league: League, game: Game, rng: Rng, opts: SimOptions = {}): SimResult {
  return new GameSim(league, game, rng, opts).play();
}

/** Before kickoff: weather, home edge and the suggested plan for each side (no randomness, nothing changes). */
export function gamePreview(league: League, game: Game) {
  const weather = gameWeather(league, game);
  const wx = weatherEffects(weather);
  const edge = homeEdge(league, game);
  const units = [game.home, game.away].map((teamId, i) => {
    const team = league.teams[teamId];
    const lineup = buildLineup(league, team);
    const u = computeUnits(lineup, 0, coachUnitBonus(league, teamId));
    for (const [k, v] of Object.entries(schemeEffects(league, team, lineup).units)) u[k as keyof Units] += v ?? 0;
    u.qbAcc += wx.qbAcc;
    u.back += wx.back;
    if (i === 0) for (const k of Object.keys(u) as (keyof Units)[]) if (k !== 'qbSpd') u[k] += edge;
    return u;
  });
  return {
    weather,
    edge,
    units,
    suggested: [suggestPlan(units[0], units[1]), suggestPlan(units[1], units[0])],
  };
}
