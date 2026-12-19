import { CONFIG } from '../config';
import { capHit, contractYear, marketApy, remainingProration, teamCapSpace, teamPlayers, transferContract, yearsLeft } from './contracts';
import { syncDepth } from './depth';
import { chartValue, pickLabel, pickValue, teamPicks } from './picks';
import { estimatedPotential } from './progression';
import { ROSTER_MINIMUMS, ROSTER_TEMPLATE, STARTERS, positionNeed } from './positions';
import { teamRating } from './teamRating';
import { computeRecords } from './standings';
import type { Rng } from './rng';
import type { League, PickAsset, Player, Pos, TradeOffer, TradeSide } from './types';

// ---------------------------------------------------------------------------
// Value
// ---------------------------------------------------------------------------

export type TeamMode = 'contend' | 'rebuild' | 'neutral';

/** Per-evaluation cache: team ratings, modes and depth by position. */
export interface TradeContext {
  league: League;
  mode: Map<number, TeamMode>;
  depth: Map<number, Map<Pos, number[]>>; // team -> pos -> sorted OVRs
}

export function tradeContext(league: League): TradeContext {
  const ratings = league.teams.map((t) => ({ id: t.id, r: teamRating(league, t) })).sort((a, b) => b.r - a.r);
  const mode = new Map<number, TeamMode>();
  ratings.forEach(({ id }, i) => mode.set(id, i < 10 ? 'contend' : i >= 22 ? 'rebuild' : 'neutral'));
  const depth = new Map<number, Map<Pos, number[]>>();
  for (const t of league.teams) {
    const m = new Map<Pos, number[]>();
    for (const p of teamPlayers(league, t.id)) {
      if (!m.has(p.pos)) m.set(p.pos, []);
      m.get(p.pos)!.push(p.ovr);
    }
    for (const arr of m.values()) arr.sort((a, b) => b - a);
    depth.set(t.id, m);
  }
  return { league, mode, depth };
}

function ovrPoints(ovr: number): number {
  const t = CONFIG.trade;
  return ovr <= t.ovrBase ? 0 : t.ovrScale * Math.pow((ovr - t.ovrBase) / 30, t.ovrPower);
}

/** In-season or offseason, can this player be traded at all? (Expired deals belong to free agency.) */
export function isTradable(league: League, p: Player): boolean {
  if (p.teamId === null || p.retired || !p.contract || p.ir) return false;
  return yearsLeft(p.contract, league.season) > 0;
}

/** Team-neutral trade value on the draft-chart scale. */
export function basePlayerValue(league: League, p: Player): number {
  const t = CONFIG.trade;
  const peak = CONFIG.progression.peakAge[p.pos];
  const now = ovrPoints(p.ovr);
  const ageF = p.age <= peak + 1 ? 1 + 0.03 * Math.min(5, peak + 1 - p.age) : Math.max(0.1, 1 - 0.2 * (p.age - peak - 1));
  const upside = p.age < peak ? t.youthUpside * Math.max(0, ovrPoints(estimatedPotential(p)) - now) : 0;
  let v = (now * ageF + upside) * (t.positionPremium[p.pos] ?? 0.5) * (1 + (t.devBonus[p.dev] ?? 0));
  const talent = v;
  const c = p.contract;
  if (c) {
    const left = yearsLeft(c, league.season);
    let surplus = 0;
    for (let i = 0; i < Math.min(left, t.surplusYears); i++) {
      const s = league.season + i;
      const fair = marketApy(p.pos, p.ovr, p.age + i, p.yearsPro + i);
      const y = contractYear(c, s);
      surplus += (fair - (y ? y.base + y.proration : 0)) / 1000;
    }
    v += surplus * t.surplusPerMillion;
    if (left === 1) v *= t.rentalFactor;
  }
  // A big contract lowers a player's value but never below a share of his talent: good players always draw interest.
  return Math.max(1, Math.round(Math.max(v, talent * t.contractValueFloor)));
}

/** Where the player would rank at his position on the given team (0 = starter #1). */
function rankOn(ctx: TradeContext, teamId: number, p: Player): number {
  const ovrs = ctx.depth.get(teamId)?.get(p.pos) ?? [];
  const mine = p.teamId === teamId;
  let rank = 0;
  let skipped = false;
  for (const o of ovrs) {
    if (mine && !skipped && o === p.ovr) {
      skipped = true;
      continue;
    }
    if (o > p.ovr) rank++;
  }
  return rank;
}

/** Value of a player to a specific team: its mode (contend/rebuild) and positional need. */
export function playerValueFor(ctx: TradeContext, p: Player, teamId: number): number {
  const t = CONFIG.trade;
  let v = basePlayerValue(ctx.league, p);
  if (v <= 0) return v; // only free agents without a contract value can land here
  const mode = ctx.mode.get(teamId);
  const m = mode === 'contend' ? t.contender : mode === 'rebuild' ? t.rebuilder : null;
  if (m) {
    if (p.age >= 29) v *= m.oldMult;
    else if (p.age <= 25) v *= m.youngMult;
  }
  const rank = rankOn(ctx, teamId, p);
  if (rank < STARTERS[p.pos]) v *= t.needMult;
  else if (rank >= ROSTER_TEMPLATE[p.pos]) v *= t.surplusMult;
  return Math.round(v);
}

export function pickValueFor(ctx: TradeContext, pick: PickAsset, teamId: number): number {
  const mode = ctx.mode.get(teamId);
  const mult = mode === 'contend' ? CONFIG.trade.contender.pickMult : mode === 'rebuild' ? CONFIG.trade.rebuilder.pickMult : 1;
  return Math.round(pickValue(ctx.league, pick) * mult);
}

/** Total value of one side's assets as `teamId` sees them. */
export function sideValue(ctx: TradeContext, side: TradeSide, teamId: number): number {
  const L = ctx.league;
  let v = 0;
  for (const id of side.players) v += playerValueFor(ctx, L.players[id], teamId);
  for (const id of side.picks) {
    const pk = L.picks.find((p) => p.id === id);
    if (pk) v += pickValueFor(ctx, pk, teamId);
  }
  return v;
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

export function tradeWindowOpen(league: League): { open: boolean; reason?: string } {
  switch (league.phase) {
    case 'regular':
      if (league.settings.tradeDeadline !== false && league.week > CONFIG.trade.deadlineWeek)
        return { open: false, reason: 'The trade deadline has passed. Trading reopens when the new league year starts.' };
      return { open: true };
    case 'playoffs':
    case 'seasonEnd':
      return { open: false, reason: 'Trades reopen when the new league year starts.' };
    default:
      return { open: true };
  }
}

function rosterLimit(league: League): number {
  return league.phase === 'regular' || league.phase === 'playoffs' ? CONFIG.roster.maxActive : league.phase === 'preseason' ? CONFIG.offseason.maxRoster : CONFIG.offseason.maxRoster;
}

/** Change in this season's cap space for the team on side `me` if the trade goes through. */
export function capDelta(league: League, me: TradeSide, other: TradeSide): number {
  let d = 0;
  for (const id of me.players) {
    const p = league.players[id];
    d += capHit(p, league.season) - remainingProration(p.contract!, league.season); // hit leaves, bonus stays as dead money
  }
  for (const id of other.players) {
    const y = contractYear(league.players[id].contract, league.season);
    d -= y ? y.base : 0; // only the base salary follows the player
  }
  return d;
}

export interface TradeCapLine {
  playerId: number;
  from: number;
  to: number;
  capHit: number; // this season's hit on the current team
  base: number; // this season's base salary (what the new team takes)
  dead: number; // remaining bonus left behind as dead money now
  yearsLeft: number;
  remaining: number; // base salary still owed, this season on
}

export interface TradeCapTeam {
  teamId: number;
  now: number;
  after: number;
  nextNow: number;
  nextAfter: number;
  dead: number;
}

/** What the trade does to both teams' cap: per player, and space this season and next. */
export function tradeCapImpact(league: League, a: TradeSide, b: TradeSide): { players: TradeCapLine[]; teams: TradeCapTeam[] } {
  const season = league.season;
  const players: TradeCapLine[] = [];
  for (const [side, other] of [[a, b], [b, a]] as const)
    for (const id of side.players) {
      const p = league.players[id];
      const c = p.contract;
      players.push({
        playerId: id,
        from: side.teamId,
        to: other.teamId,
        capHit: capHit(p, season),
        base: contractYear(c, season)?.base ?? 0,
        dead: c ? remainingProration(c, season) : 0,
        yearsLeft: c ? yearsLeft(c, season) : 0,
        remaining: c ? c.years.filter((y) => y.season >= season && !y.void).reduce((s, y) => s + y.base, 0) : 0,
      });
    }
  const nextDelta = (me: TradeSide, other: TradeSide) => {
    let d = 0;
    for (const id of me.players) d += capHit(league.players[id], season + 1); // bonus is accelerated into this season
    for (const id of other.players) d -= contractYear(league.players[id].contract, season + 1)?.base ?? 0;
    return d;
  };
  const teams = ([[a, b], [b, a]] as const).map(([me, other]) => {
    const team = league.teams[me.teamId];
    const now = teamCapSpace(league, team);
    const nextNow = teamCapSpace(league, team, season + 1);
    return {
      teamId: me.teamId,
      now,
      after: now + capDelta(league, me, other),
      nextNow,
      nextAfter: nextNow + nextDelta(me, other),
      dead: players.filter((x) => x.from === me.teamId).reduce((s, x) => s + x.dead, 0),
    };
  });
  return { players, teams };
}

export function validateTrade(league: League, a: TradeSide, b: TradeSide): string[] {
  const errs: string[] = [];
  const w = tradeWindowOpen(league);
  if (!w.open) errs.push(w.reason!);
  for (const [me, other] of [[a, b], [b, a]] as const) {
    const team = league.teams[me.teamId];
    if (me.players.length + me.picks.length > CONFIG.trade.maxAssets) errs.push(`${team.abbr}: at most ${CONFIG.trade.maxAssets} assets per side.`);
    if (me.players.length > CONFIG.trade.maxPlayers) errs.push(`${team.abbr}: at most ${CONFIG.trade.maxPlayers} players per side.`);
    for (const id of me.players) {
      const p = league.players[id];
      if (!p || p.teamId !== me.teamId) errs.push(`${team.abbr} doesn't have that player.`);
      else if (!isTradable(league, p)) errs.push(`${p.first} ${p.last}'s contract has expired.`);
    }
    for (const id of me.picks) {
      const pk = league.picks.find((x) => x.id === id);
      if (!pk || pk.owner !== me.teamId) errs.push(`${team.abbr} doesn't own that pick.`);
    }
    if (league.settings.salaryCap) {
      const space = teamCapSpace(league, team);
      const after = space + capDelta(league, me, other);
      if (after < 0 && after < space) errs.push(`${team.abbr} would be over the cap by $${(-after / 1000).toFixed(1)}M.`);
    }
    const roster = teamPlayers(league, me.teamId);
    const size = roster.length - me.players.filter((id) => !league.players[id]?.ps).length + other.players.length;
    if (size > rosterLimit(league) && other.players.length > me.players.length) errs.push(`${team.abbr} would have ${size} players (limit ${rosterLimit(league)}).`);
    if (me.teamId !== league.userTeamId) {
      for (const id of me.players) {
        const p = league.players[id];
        if (!p) continue;
        const left = roster.filter((x) => x.pos === p.pos && !me.players.includes(x.id)).length + other.players.filter((x) => league.players[x]?.pos === p.pos).length;
        if (left < ROSTER_MINIMUMS[p.pos]) errs.push(`${team.abbr} won't go below the minimum at ${p.pos}.`);
      }
    }
  }
  if (!a.players.length && !a.picks.length && !b.players.length && !b.picks.length) errs.push('Add something to the trade.');
  return [...new Set(errs)];
}

/** Surplus the CPU side wants on top of an even deal, by difficulty. */
export function requiredSurplus(league: League, cpuGives: number, cpuIsVsUser: boolean): number {
  if (!cpuIsVsUser) return 5;
  const d = CONFIG.trade.difficulty[league.settings.tradeDifficulty] ?? CONFIG.trade.difficulty.Normal;
  return d.flat + d.share * cpuGives;
}

export interface Evaluation {
  /** Value the CPU team receives and gives (its own view). */
  gets: number;
  gives: number;
  required: number;
  /** gets - gives - required: >= 0 means the CPU accepts. */
  margin: number;
  accept: boolean;
  /** -1 .. 1 for the value meter (0 = just acceptable). */
  meter: number;
  errors: string[];
}

/** The CPU side's verdict on a trade (`cpu` is the CPU team's side, `other` the user's). */
export function evaluateTrade(league: League, cpu: TradeSide, other: TradeSide, ctx = tradeContext(league)): Evaluation {
  const gets = sideValue(ctx, other, cpu.teamId);
  const gives = sideValue(ctx, cpu, cpu.teamId);
  const required = requiredSurplus(league, gives, other.teamId === league.userTeamId);
  const margin = gets - gives - required;
  const errors = validateTrade(league, cpu, other);
  const scale = Math.max(60, gives * 0.35);
  return { gets, gives, required, margin, accept: margin >= 0 && errors.length === 0, meter: Math.max(-1, Math.min(1, margin / scale)), errors };
}

// ---------------------------------------------------------------------------
// Execution
// ---------------------------------------------------------------------------

export function sideText(league: League, s: TradeSide): string {
  const items = [
    ...s.players.map((id) => {
      const p = league.players[id];
      return `${p.pos} ${p.first} ${p.last}`;
    }),
    ...s.picks.map((id) => pickLabel(league, league.picks.find((p) => p.id === id)!)),
  ];
  return items.length ? items.join(', ') : 'nothing';
}

export function executeTrade(league: League, a: TradeSide, b: TradeSide) {
  const text = `${league.teams[a.teamId].abbr} trade ${sideText(league, a)} to ${league.teams[b.teamId].abbr} for ${sideText(league, b)}.`;
  for (const [from, to] of [[a, b], [b, a]] as const) {
    for (const id of from.players) transferContract(league, league.players[id], to.teamId);
    for (const id of from.picks) {
      const pk = league.picks.find((p) => p.id === id);
      if (pk) pk.owner = to.teamId;
    }
  }
  league.tradeBlock = league.tradeBlock.filter((id) => league.players[id]?.teamId === league.userTeamId);
  // Offers that include moved assets are void.
  const moved = new Set([...a.players, ...b.players]);
  const movedPicks = new Set([...a.picks, ...b.picks]);
  const stale = (o: TradeOffer) => [...o.from.players, ...o.to.players].some((id) => moved.has(id)) || [...o.from.picks, ...o.to.picks].some((id) => movedPicks.has(id));
  league.offers = league.offers.filter((o) => !stale(o));
  if (league.draft) league.draft.offers = league.draft.offers.filter((o) => !stale(o));
  league.trades.unshift({ season: league.season, week: league.week, phase: league.phase, sides: [structuredClone(a), structuredClone(b)], text });
  if (league.trades.length > 150) league.trades.length = 150;
  const userInvolved = a.teamId === league.userTeamId || b.teamId === league.userTeamId;
  league.news.unshift({ season: league.season, week: league.week, text: `${userInvolved ? 'Trade completed: ' : 'Trade: '}${text}` });
  if (league.news.length > 200) league.news.length = 200;
  for (const t of [a.teamId, b.teamId]) {
    const team = league.teams[t];
    if (team.id !== league.userTeamId) team.depthAuto = true;
    syncDepth(league, team);
  }
}

// ---------------------------------------------------------------------------
// Counters and offers
// ---------------------------------------------------------------------------

interface Asset {
  kind: 'player' | 'pick';
  id: number;
}

/** Assets a team could put in a deal. CPU teams keep their starting QB and top young stars off the table. */
function availableAssets(ctx: TradeContext, teamId: number, exclude: TradeSide): Asset[] {
  const L = ctx.league;
  const out: Asset[] = [];
  const qb1 = teamPlayers(L, teamId).filter((p) => p.pos === 'QB').sort((a, b) => b.ovr - a.ovr)[0];
  for (const p of teamPlayers(L, teamId)) {
    if (exclude.players.includes(p.id) || !isTradable(L, p)) continue;
    if (teamId !== L.userTeamId && p === qb1 && p.ovr >= 75) continue;
    out.push({ kind: 'player', id: p.id });
  }
  for (const pk of teamPicks(L, teamId)) if (!exclude.picks.includes(pk.id) && !usedPick(L, pk)) out.push({ kind: 'pick', id: pk.id });
  return out;
}

/** Picks already spent in the draft under way. */
export function usedPick(league: League, pk: PickAsset): boolean {
  return !!league.draft?.slots.some((s) => s.pickId === pk.id && s.playerId !== undefined);
}

function withAsset(side: TradeSide, a: Asset): TradeSide {
  return a.kind === 'player' ? { ...side, players: [...side.players, a.id] } : { ...side, picks: [...side.picks, a.id] };
}

function withoutAsset(side: TradeSide, a: Asset): TradeSide {
  return a.kind === 'player' ? { ...side, players: side.players.filter((x) => x !== a.id) } : { ...side, picks: side.picks.filter((x) => x !== a.id) };
}

function assetValue(ctx: TradeContext, a: Asset, teamId: number): number {
  if (a.kind === 'player') return playerValueFor(ctx, ctx.league.players[a.id], teamId);
  return pickValueFor(ctx, ctx.league.picks.find((p) => p.id === a.id)!, teamId);
}

function fits(side: TradeSide, a: Asset): boolean {
  const n = side.players.length + side.picks.length;
  return n < CONFIG.trade.maxAssets && (a.kind === 'pick' || side.players.length < CONFIG.trade.maxPlayers);
}

/**
 * The CPU's counter to a proposal it rejected: first it asks for more from the other side
 * (the single asset that closes the gap with the least overpay, then greedy), and if that
 * isn't possible it takes something of its own back out.
 */
export function counterOffer(league: League, cpu: TradeSide, other: TradeSide): { cpu: TradeSide; other: TradeSide } | null {
  const ctx = tradeContext(league);
  let ev = evaluateTrade(league, cpu, other, ctx);
  if (ev.accept) return { cpu, other };
  let c = cpu;
  let o = other;
  for (let step = 0; step < 4 && !ev.accept; step++) {
    const gap = -ev.margin;
    const candidates = availableAssets(ctx, o.teamId, o)
      .filter((a) => fits(o, a))
      .map((a) => ({ a, v: assetValue(ctx, a, c.teamId) }))
      .filter((x) => x.v > 0);
    const closing = candidates.filter((x) => x.v >= gap).sort((x, y) => x.v - y.v);
    let next: { cpu: TradeSide; other: TradeSide } | null = null;
    for (const cand of closing.slice(0, 6)) {
      const trial = { cpu: c, other: withAsset(o, cand.a) };
      const e = evaluateTrade(league, trial.cpu, trial.other, ctx);
      if (e.accept) return trial;
      if (!next && e.errors.length === 0) next = trial;
    }
    if (!next) {
      const best = candidates.sort((x, y) => y.v - x.v).find((x) => x.v < gap);
      if (best) next = { cpu: c, other: withAsset(o, best.a) };
    }
    if (!next) {
      // Nothing more to ask for: take back the CPU's cheapest asset instead.
      const mine = [...c.players.map((id) => ({ kind: 'player' as const, id })), ...c.picks.map((id) => ({ kind: 'pick' as const, id }))]
        .map((a) => ({ a, v: assetValue(ctx, a, c.teamId) }))
        .sort((x, y) => x.v - y.v);
      if (mine.length <= 1) return null;
      next = { cpu: withoutAsset(c, mine[0].a), other: o };
    }
    c = next.cpu;
    o = next.other;
    ev = evaluateTrade(league, c, o, ctx);
  }
  return ev.accept ? { cpu: c, other: o } : null;
}

/**
 * Builds the best package `buyer` would give for `wanted` (assets owned by `seller`), such
 * that the seller accepts. Returns the buyer's side or null.
 */
function buildPackage(ctx: TradeContext, buyer: number, wanted: TradeSide, rng: Rng | null, sellerIsUser: boolean, keep: number[] = []): TradeSide | null {
  const L = ctx.league;
  const seller = wanted.teamId;
  // When I'm the buyer, the seller wants the full difficulty surplus and I decide what's worth paying.
  const userBuys = buyer === L.userTeamId;
  const target = sideValue(ctx, wanted, seller) + requiredSurplus(L, sideValue(ctx, wanted, seller), userBuys);
  const ceiling = userBuys ? Infinity : sideValue(ctx, wanted, buyer); // a CPU buyer won't pay more than it's worth to them
  if (ceiling <= 0) return null;
  const pool = availableAssets(ctx, buyer, { teamId: buyer, players: keep, picks: [] })
    .map((a) => ({ a, sell: assetValue(ctx, a, seller), buy: assetValue(ctx, a, buyer) }))
    .filter((x) => x.sell > 5 && x.buy > 0);
  // Prefer assets the seller values more than the buyer does (good fits for both).
  pool.sort((x, y) => y.sell / Math.max(1, y.buy) - x.sell / Math.max(1, x.buy) + (rng ? rng.normal(0, 0.15) : 0));
  let side: TradeSide = { teamId: buyer, players: [], picks: [] };
  let got = 0;
  let cost = 0;
  // Single asset that covers it with the least overpay, if there is one.
  const single = pool.filter((x) => x.sell >= target && x.buy <= ceiling).sort((x, y) => x.buy - y.buy)[0];
  if (single) {
    side = withAsset(side, single.a);
    got = single.sell;
    cost = single.buy;
  } else {
    for (const x of pool) {
      if (got >= target) break;
      if (!fits(side, x.a) || cost + x.buy > ceiling) continue;
      side = withAsset(side, x.a);
      got += x.sell;
      cost += x.buy;
    }
  }
  if (got < target) return null;
  void sellerIsUser;
  return side;
}

/** Offers from CPU teams for the user's assets (the trade block, or a chosen package). */
export function getOffers(league: League, wanted: TradeSide, rng: Rng, max = 6): TradeOffer[] {
  const ctx = tradeContext(league);
  const offers: { o: TradeOffer; score: number }[] = [];
  for (const t of league.teams) {
    if (t.id === league.userTeamId) continue;
    const pkg = buildPackage(ctx, t.id, wanted, rng, true);
    if (!pkg) continue;
    if (validateTrade(league, pkg, wanted).length) continue;
    offers.push({
      o: { id: league.nextOfferId++, from: pkg, to: wanted, note: `${t.abbr} offer`, expires: offerKey(league) },
      score: sideValue(ctx, pkg, league.userTeamId),
    });
  }
  return offers.sort((a, b) => b.score - a.score).slice(0, max).map((x) => x.o);
}

/** "What would it take?": the package the CPU asks of the user for the CPU assets selected. */
export function askingPrice(league: League, cpuSide: TradeSide): TradeSide | null {
  const res = counterOffer(league, cpuSide, { teamId: league.userTeamId, players: [], picks: [] });
  if (!res) return null;
  if (res.cpu.players.length !== cpuSide.players.length || res.cpu.picks.length !== cpuSide.picks.length) return null;
  return res.other;
}

export function offerKey(league: League): string {
  return `${league.season}-${league.phase}-${league.week}`;
}

// ---------------------------------------------------------------------------
// CPU activity
// ---------------------------------------------------------------------------

/** One attempt at a CPU-to-CPU trade: a team with a weak starter buys a player from a team that can spare him. */
export function tryCpuTrade(league: League, rng: Rng, ctx = tradeContext(league)): boolean {
  // In season, buyers are contenders (or winning teams); in the offseason anyone can buy.
  const recs = league.phase === 'regular' ? computeRecords(league) : null;
  const cpuTeams = league.teams.filter((t) => {
    if (t.id === league.userTeamId) return false;
    if (!recs) return true;
    const r = recs.get(t.id)!;
    return ctx.mode.get(t.id) === 'contend' || (ctx.mode.get(t.id) === 'neutral' && r.w > r.l);
  });
  if (!cpuTeams.length) return false;
  const buyer = rng.pick(cpuTeams);
  const buyerMode = ctx.mode.get(buyer.id);
  // Find the buyer's weakest starting spot relative to the league.
  const needs = (Object.keys(STARTERS) as Pos[])
    .filter((p) => !['K', 'P', 'LS', 'FB'].includes(p))
    .map((pos) => ({ pos, ovr: ctx.depth.get(buyer.id)?.get(pos)?.[STARTERS[pos] - 1] ?? 50 }))
    .sort((a, b) => a.ovr - b.ovr);
  const need = needs[rng.int(0, 2)];
  if (!need) return false;
  const candidates = Object.values(league.players).filter(
    (p) =>
      p.teamId !== null &&
      p.teamId !== buyer.id &&
      p.teamId !== league.userTeamId &&
      !p.ps &&
      p.pos === need.pos &&
      p.ovr >= need.ovr + 4 &&
      isTradable(league, p) &&
      (buyerMode !== 'rebuild' || p.age <= 26),
  );
  if (!candidates.length) return false;
  const target = rng.pick(candidates);
  // Deadline sellers are rebuilding or losing teams.
  if (recs) {
    const r = recs.get(target.teamId!)!;
    if (ctx.mode.get(target.teamId!) === 'contend' || r.w > r.l + 1) return false;
  }
  const wanted: TradeSide = { teamId: target.teamId!, players: [target.id], picks: [] };
  if (ctx.mode.get(wanted.teamId) === 'contend' && rankOn(ctx, wanted.teamId, target) < STARTERS[target.pos]) return false;
  const pkg = buildPackage(ctx, buyer.id, wanted, rng, false);
  if (!pkg) return false;
  if (sideValue(ctx, wanted, buyer.id) - sideValue(ctx, pkg, buyer.id) < 0) return false;
  if (validateTrade(league, pkg, wanted).length) return false;
  executeTrade(league, wanted, pkg);
  return true;
}

/** Weekly CPU trade activity (and unsolicited offers for players on the user's block). */
export function weeklyTrades(league: League, rng: Rng) {
  if (!tradeWindowOpen(league).open) return;
  const t = CONFIG.trade;
  const nearDeadline = league.phase === 'regular' && league.week >= t.deadlineWeek - 2;
  const expected = league.phase === 'regular' ? t.cpuTradesPerWeek * (nearDeadline ? t.deadlineBoost : 1) : t.offseasonTrades / 4;
  let n = Math.floor(expected) + (rng.chance(expected % 1) ? 1 : 0);
  const ctx = tradeContext(league);
  for (let tries = 0; n > 0 && tries < n * 12; tries++) if (tryCpuTrade(league, rng, ctx)) n--;
  // Offers for the user's trade block.
  const key = offerKey(league);
  league.offers = league.offers.filter((o) => o.expires === key);
  for (const id of league.tradeBlock) {
    const p = league.players[id];
    if (!p || p.teamId !== league.userTeamId || !rng.chance(t.userOfferChance * (nearDeadline ? 2 : 1))) continue;
    const offers = getOffers(league, { teamId: league.userTeamId, players: [id], picks: [] }, rng, 3);
    if (!offers.length) continue;
    const o = rng.pick(offers);
    o.note = `${league.teams[o.from.teamId].abbr} want ${p.pos} ${p.first} ${p.last}`;
    league.offers.push(o);
  }
}

/** Value-chart worth of the slot on the clock, for draft-day trades. */
export function slotValue(overall: number): number {
  return chartValue(overall);
}

/**
 * A package for a CPU player built around my needs: it never includes a starter whose loss
 * would open a Medium or bigger hole (position need 0.6+), so it leans on depth, surplus and picks.
 */
export function tradeForNeed(league: League, cpuSide: TradeSide): TradeSide | null {
  const ctx = tradeContext(league);
  const me = league.userTeamId;
  const roster = teamPlayers(league, me);
  const keep: number[] = [];
  for (const p of roster) {
    if (p.ps) continue;
    const others = roster.filter((x) => x.pos === p.pos && x.id !== p.id && !x.ps);
    const starter = [...others, p].sort((a, b) => b.ovr - a.ovr).indexOf(p) < STARTERS[p.pos];
    if (starter && positionNeed(others, p.pos) >= CONFIG.trade.keepNeedAbove) keep.push(p.id);
  }
  const side = buildPackage(ctx, me, cpuSide, null, false, keep);
  if (!side) return null;
  return evaluateTrade(league, cpuSide, side, ctx).accept ? side : null;
}

/** Players on other teams who would start for me at a position (better than my starter there), best first. */
export function findStarters(league: League, pos: Pos, limit = 25): Player[] {
  const mine = teamPlayers(league, league.userTeamId).filter((p) => p.pos === pos && !p.ps).sort((a, b) => b.ovr - a.ovr);
  const bar = mine[STARTERS[pos] - 1]?.ovr ?? 0;
  return Object.values(league.players)
    .filter((p) => p.teamId !== null && p.teamId !== league.userTeamId && !p.ps && p.pos === pos && p.ovr > bar && isTradable(league, p))
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, limit);
}
