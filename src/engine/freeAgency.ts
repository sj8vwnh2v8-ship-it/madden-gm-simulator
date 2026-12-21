import { CONFIG } from '../config';
import { collegeRegion, teamInfo } from '../data/teams';
import { buildContract, canAfford, contractGuaranteed, contractTotal, defaultTerms, marketApy, minSalary, teamCapSpace, teamPlayers, type ContractTerms } from './contracts';
import { syncDepth } from './depth';
import { positionNeed, ROSTER_MINIMUMS, ROSTER_TEMPLATE, STARTERS } from './positions';
import { teamRating } from './teamRating';
import type { Rng } from './rng';
import { POSITIONS, type FaOffer, type League, type Player, type Pos, type Team } from './types';

// ---------------------------------------------------------------------------
// Motivations
// ---------------------------------------------------------------------------

export const MOTIVATIONS = [
  'Highest Offer',
  'Super Bowl Chase',
  'Historic Championships',
  'Head Coach Record',
  'Franchise QB',
  'Mentor at Position',
  'Top of Depth Chart',
  'Scheme Fit',
  'Big Market',
  'Close to Home',
  'Warm Weather',
  'No Income Tax',
] as const;
export type Motivation = (typeof MOTIVATIONS)[number];

function hash(a: number, b = 0): number {
  let h = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x27d4eb2f, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  return h >>> 0;
}

/** A player's three motivations, fixed for his career (derived from his id, so nothing is stored). */
export function motivations(p: Player): Motivation[] {
  const out: Motivation[] = [];
  if (p.personality === 'Mercenary' || p.personality === 'Diva') out.push('Highest Offer');
  if (p.personality === 'Competitor') out.push('Super Bowl Chase');
  for (let i = 0; out.length < 3 && i < 40; i++) {
    const m = MOTIVATIONS[hash(p.id, i) % MOTIVATIONS.length];
    if (!out.includes(m)) out.push(m);
  }
  return out;
}

/** League facts the motivations read, computed once per batch of decisions. */
export interface FaContext {
  league: League;
  rosters: Map<number, Player[]>; // active rosters, kept current as players sign
  space: Map<number, number>; // cap space this season, kept current as players sign
  rank: Map<number, number>; // team rating rank, 0 = best
  qb: Map<number, number>;
  winPct: Map<number, number>;
}

export function faContext(league: League): FaContext {
  const rated = league.teams.map((t) => ({ id: t.id, r: teamRating(league, t) })).sort((a, b) => b.r - a.r);
  const rank = new Map(rated.map((x, i) => [x.id, i]));
  const rosters = new Map<number, Player[]>(league.teams.map((t) => [t.id, []]));
  for (const id in league.players) {
    const p = league.players[id];
    if (p.teamId !== null && !p.retired && !p.ps) rosters.get(p.teamId)!.push(p);
  }
  const space = new Map(league.teams.map((t) => [t.id, teamCapSpace(league, t)]));
  const qb = new Map<number, number>();
  for (const t of league.teams) qb.set(t.id, Math.max(0, ...rosters.get(t.id)!.filter((p) => p.pos === 'QB').map((p) => p.ovr)));
  const winPct = new Map<number, number>();
  const recent = league.history.slice(-3);
  for (const t of league.teams) {
    let w = 0;
    let g = 0;
    for (const h of recent) {
      const r = h.records[t.id];
      if (r) {
        w += r[0] + r[2] / 2;
        g += r[0] + r[1] + r[2];
      }
    }
    winPct.set(t.id, g ? w / g : 0.5);
  }
  return { league, rosters, space, rank, qb, winPct };
}

function titles(league: League, team: Team): number {
  return teamInfo(team.abbr).titles + league.history.filter((h) => h.champion === team.id).length;
}

/** Where the player would slot at his position on the team (0 = the starter). */
export function depthRank(league: League, teamId: number, p: Player, roster = teamPlayers(league, teamId)): number {
  let n = 0;
  for (const x of roster) if (x.pos === p.pos && x.id !== p.id && x.ovr > p.ovr) n++;
  return n;
}

/** 0..2: how much the roster needs a body or a better starter at the position. */
function posNeed(roster: Player[], pos: Pos): number {
  return positionNeed(roster.filter((p) => p.pos === pos), pos);
}

export function motivationFit(ctx: FaContext, p: Player, teamId: number, m: Motivation): number {
  const L = ctx.league;
  const team = L.teams[teamId];
  const info = teamInfo(team.abbr);
  switch (m) {
    case 'Highest Offer':
      return 0.5; // handled through the money itself
    case 'Super Bowl Chase':
      return 1 - (ctx.rank.get(teamId) ?? 16) / 31;
    case 'Historic Championships':
      return Math.min(1, titles(L, team) / 6);
    case 'Head Coach Record':
      return ctx.winPct.get(teamId) ?? 0.5;
    case 'Franchise QB':
      return Math.max(0, Math.min(1, ((ctx.qb.get(teamId) ?? 60) - 70) / 22));
    case 'Mentor at Position':
      return ctx.rosters.get(teamId)!.some((x) => x.pos === p.pos && x.id !== p.id && x.age >= 29 && x.ovr >= 82) ? 1 : 0.15;
    case 'Top of Depth Chart': {
      const r = depthRank(L, teamId, p, ctx.rosters.get(teamId));
      return r < STARTERS[p.pos] ? 1 : r < STARTERS[p.pos] + 1 ? 0.4 : 0;
    }
    case 'Scheme Fit':
      return (hash(teamId * 97 + p.pos.length, p.archetype.length * 31 + p.archetype.charCodeAt(0)) % 100) / 100;
    case 'Big Market':
      return (info.market - 1) / 2;
    case 'Close to Home':
      return collegeRegion(p.college ?? String(p.id)) === info.region ? 1 : 0;
    case 'Warm Weather':
      return info.warm ? 1 : 0;
    case 'No Income Tax':
      return info.noTax ? 1 : 0;
  }
}

/** 0..1: how well the team matches the player's three motivations. */
export function teamFit(ctx: FaContext, p: Player, teamId: number): number {
  const ms = motivations(p);
  return ms.reduce((s, m) => s + motivationFit(ctx, p, teamId, m), 0) / ms.length;
}

// ---------------------------------------------------------------------------
// Asks and offers
// ---------------------------------------------------------------------------

export function faStatus(p: Player): 'UFA' | 'RFA' | 'ERFA' {
  return p.yearsPro >= 4 ? 'UFA' : p.yearsPro === 3 ? 'RFA' : 'ERFA';
}

/** Years the player wants. */
export function preferredYears(p: Player): number {
  return defaultTerms(p, 0).years;
}

/** What the player asks per year ($K): fair value, personality, and the market drying up after the Frenzy. */
export function askApy(league: League, p: Player): number {
  const fa = CONFIG.freeAgency;
  let ask = marketApy(p.pos, p.ovr, p.age, p.yearsPro) * (fa.personalityAsk[p.personality] ?? 1);
  if (league.phase === 'freeAgency' && league.fa) ask *= 1 - fa.askDecayPerDay * (league.fa.day - 1);
  else if (league.phase !== 'resign') ask *= 0.8; // leftovers after free agency take less
  return Math.max(minSalary(p.yearsPro), Math.round(ask / 5) * 5);
}

export function offerTerms(o: FaOffer, season: number): ContractTerms {
  return { startSeason: season, years: o.years, apy: o.apy, bonusPct: o.bonusPct, gtdYears: o.gtdYears };
}

/** Money value of an offer to the player: APY, plus guarantees, minus distance from the length he wants. */
export function offerMoney(p: Player, terms: ContractTerms): number {
  const c = buildContract(terms);
  const total = Math.max(1, contractTotal(c));
  const gtdShare = Math.min(1, contractGuaranteed(c) / total);
  const yearsOff = Math.abs(terms.years - preferredYears(p));
  return terms.apy * (1 + 0.3 * gtdShare) * (1 - 0.04 * yearsOff);
}

/** The player's score for an offer from a team: money times how well the team fits his motivations. */
export function offerScore(ctx: FaContext, p: Player, terms: ContractTerms, teamId: number): number {
  const fit = teamFit(ctx, p, teamId);
  const moneyBoost = motivations(p).includes('Highest Offer') ? 1.08 : 1;
  // Established veterans also lean toward contenders, whatever their listed motivations.
  const ring = p.ovr >= 78 && p.age >= 27 ? 1 + CONFIG.freeAgency.contenderPull * (motivationFit(ctx, p, teamId, 'Super Bowl Chase') * 2 - 1) : 1;
  return offerMoney(p, terms) * moneyBoost * ring * (1 + CONFIG.freeAgency.motivationWeight * (fit * 2 - 1));
}

/** The score an offer must reach for the player to sign. */
export function askScore(league: League, p: Player): number {
  const terms = { ...defaultTerms(p, league.season), apy: askApy(league, p) };
  return offerMoney(p, terms) * CONFIG.freeAgency.askFloorShare;
}

/**
 * Interest meter (0-100) for a team: its offer (or a market-rate offer if it has none)
 * against the player's ask and the best competing offer.
 */
export function interest(league: League, p: Player, teamId: number, ctx = faContext(league)): number {
  const mine = league.fa?.offers.find((o) => o.playerId === p.id && o.teamId === teamId);
  const terms = mine ? offerTerms(mine, league.season) : { ...defaultTerms(p, league.season), apy: askApy(league, p) };
  const score = offerScore(ctx, p, terms, teamId);
  const others = (league.fa?.offers ?? []).filter((o) => o.playerId === p.id && o.teamId !== teamId).map((o) => offerScore(ctx, p, offerTerms(o, league.season), o.teamId));
  const bar = Math.max(askScore(league, p), ...others);
  return Math.max(0, Math.min(100, Math.round(50 + (score / bar - 1) * 250)));
}

export function rosterMax(league: League): number {
  return league.phase === 'regular' || league.phase === 'playoffs' ? CONFIG.roster.maxActive : CONFIG.offseason.maxRoster;
}

/** Restricted players can only get offer sheets: tagged (non-exclusive or transition) or tendered RFAs. */
export function isRestricted(league: League, p: Player): boolean {
  if (league.phase !== 'freeAgency' || p.teamId === null || !p.contract) return false;
  const c = p.contract;
  return (c.tag === 'franchise' || c.tag === 'transition' || (!!c.tender && c.tender !== 'erfa')) && c.signedSeason === league.season;
}

/** Picks a team must send when the original team declines to match an offer sheet. */
export function sheetCompensation(league: League, p: Player, signingTeam: number): number[] | null {
  const c = p.contract;
  if (!c) return null;
  const own = (round: number, season: number) => league.picks.find((pk) => pk.owner === signingTeam && pk.round === round && pk.season === season);
  const y = league.draftYear;
  if (c.tag === 'franchise') {
    const a = own(1, y);
    const b = own(1, y + 1);
    return a && b ? [a.id, b.id] : null;
  }
  if (c.tag === 'transition' || c.tender === 'rofr') return [];
  const round = c.tender === '1st' ? 1 : c.tender === '2nd' ? 2 : c.tender === 'original' ? (p.draft?.round ?? 0) : 0;
  if (!round) return [];
  const pk = own(round, y);
  return pk ? [pk.id] : null;
}

export interface OfferResult {
  ok: boolean;
  msg: string;
  /** For the user's offers in free agency: signed now, thinking it over, or turned down now. */
  answer?: 'signed' | 'thinking' | 'rejected';
}

/** The user (or a CPU team) makes or replaces an offer during free agency. */
export function makeOffer(league: League, o: Omit<FaOffer, 'hour'>): OfferResult {
  const p = league.players[o.playerId];
  const fa = league.fa;
  if (!p || !fa || league.phase !== 'freeAgency') return { ok: false, msg: 'Free agency is not open.' };
  const restricted = isRestricted(league, p);
  if (p.teamId !== null && !restricted) return { ok: false, msg: 'He is under contract.' };
  if (restricted && p.teamId === o.teamId) return { ok: false, msg: 'He is already yours.' };
  if (restricted && sheetCompensation(league, p, o.teamId) === null) return { ok: false, msg: 'You need to own the compensation picks for an offer sheet.' };
  if (o.years < 1 || o.years > 7) return { ok: false, msg: 'Contracts run 1-7 years.' };
  const team = league.teams[o.teamId];
  const c = buildContract(offerTerms({ ...o, hour: 0 }, league.season));
  if (!canAfford(league, team, c)) return { ok: false, msg: `Not enough cap space ($${(teamCapSpace(league, team) / 1000).toFixed(1)}M).` };
  if (o.apy < minSalary(p.yearsPro)) return { ok: false, msg: 'Below the league minimum.' };
  fa.offers = fa.offers.filter((x) => !(x.playerId === o.playerId && x.teamId === o.teamId));
  fa.offers.push({ ...o, sheet: restricted || undefined, hour: (fa.day - 1) * 12 + fa.hour });
  if (restricted) return { ok: true, msg: `Offer sheet submitted. ${league.teams[p.teamId!].abbr} decide whether to match when the clock moves.`, answer: 'thinking' };
  if (o.teamId !== league.userTeamId) return { ok: true, msg: 'Offer made.' };
  return answerUserOffer(league, p, o.teamId);
}

/** The player answers the user's offer right away: yes, no, or he'll think it over (and why). */
function answerUserOffer(league: League, p: Player, teamId: number): OfferResult {
  const fa = league.fa!;
  const cfg = CONFIG.freeAgency;
  const ctx = faContext(league);
  const mine = fa.offers.find((x) => x.playerId === p.id && x.teamId === teamId)!;
  const terms = offerTerms(mine, league.season);
  const score = offerScore(ctx, p, terms, teamId);
  const ask = askScore(league, p);
  const rivals = fa.offers.filter((x) => x.playerId === p.id && x.teamId !== teamId);
  const rivalBest = Math.max(0, ...rivals.map((x) => offerScore(ctx, p, offerTerms(x, league.season), x.teamId)));
  const who = `${p.pos} ${p.first} ${p.last}`;
  const wants = `He wants about ${fmtM(askApy(league, p))}/yr for ${preferredYears(p)} yr.`;
  if (score < ask * cfg.instantNoShare) {
    fa.offers = fa.offers.filter((x) => x !== mine);
    return { ok: false, answer: 'rejected', msg: `✗ ${who} turns it down. ${wants}` };
  }
  const frenzy = fa.day === 1;
  const starWaits = frenzy && p.ovr >= cfg.starWaitOvr && score < ask * cfg.starInstantShare;
  const roomOnRoster = (ctx.rosters.get(teamId)?.length ?? 0) < rosterMax(league);
  if (score >= ask && score >= rivalBest * cfg.instantYesOverRivals && !starWaits && roomOnRoster) {
    fa.offers = fa.offers.filter((x) => x !== mine);
    signWith(league, p, teamId, terms);
    logFa(league, `${league.teams[teamId].abbr} sign ${who} (${p.ovr}): ${mine.years} yr, ${fmtM(mine.apy)}/yr.`, true);
    return { ok: true, answer: 'signed', msg: `✓ ${who} signs: ${mine.years} yr, ${fmtM(mine.apy)}/yr.` };
  }
  const why =
    score < ask
      ? `It's a little under what he wants. ${wants}`
      : rivals.length && rivalBest * cfg.instantYesOverRivals > score
        ? `${rivals.length} other team${rivals.length > 1 ? 's have' : ' has'} made ${rivals.length > 1 ? 'offers' : 'an offer'} close to or better than yours.`
        : starWaits
          ? 'He wants to see what the rest of the market offers first.'
          : 'Your roster is full.';
  return { ok: true, answer: 'thinking', msg: `… ${who} will think it over. ${why} He decides as the clock moves.` };
}

export function withdrawOffer(league: League, playerId: number, teamId: number) {
  if (league.fa) league.fa.offers = league.fa.offers.filter((x) => !(x.playerId === playerId && x.teamId === teamId));
}

function signWith(league: League, p: Player, teamId: number, terms: ContractTerms) {
  const seasons = Object.keys(p.statTeams ?? {}).map(Number).sort((a, b) => b - a);
  const last = seasons.length ? p.statTeams![seasons[0]] : [];
  const from = p.teamId ?? (last.length ? last[last.length - 1] : null);
  p.teamId = teamId;
  p.ps = false;
  p.ir = null;
  p.contract = buildContract(terms);
  recordSigning(league, p, teamId, from);
  if (league.fa) league.fa.offers = league.fa.offers.filter((x) => x.playerId !== p.id);
  const t = league.teams[teamId];
  if (t.depthAuto || teamId !== league.userTeamId) syncDepth(league, t);
}

/** Logs a signing for the Free Agents > Signed tab (kept for this league year and the one before). */
function recordSigning(league: League, p: Player, teamId: number, from: number | null) {
  const c = p.contract!;
  const fa = league.fa;
  const when =
    league.phase === 'freeAgency' && fa ? (fa.day === 1 ? `Frenzy hour ${Math.max(1, fa.hour)}` : `Day ${fa.day}`) : league.phase === 'udfa' ? 'Undrafted' : league.phase === 'preseason' ? 'Camp' : league.phase === 'regular' || league.phase === 'playoffs' ? `Week ${league.week}` : 'Offseason';
  const yrs = c.years.filter((y) => !y.void);
  const gtd = contractGuaranteed(c);
  const total = contractTotal(c);
  league.signings = [
    { season: league.season, playerId: p.id, teamId, from, years: yrs.length, apy: Math.round(total / Math.max(1, yrs.length)), total, gtd, when, ovr: p.ovr, age: p.age },
    ...(league.signings ?? []).filter((x) => x.season >= league.season - 1),
  ].slice(0, 1500);
}

function logFa(league: League, text: string, news = false) {
  league.fa?.log.unshift(text);
  if (league.fa && league.fa.log.length > 300) league.fa.log.length = 300;
  if (news) {
    league.news.unshift({ season: league.season, week: league.week, text });
    if (league.news.length > 200) league.news.length = 200;
  }
}

const fmtM = (k: number) => `$${(k / 1000).toFixed(1)}M`;

/** Signs a free agent right away (outside the Frenzy window): he signs if the offer meets his ask. */
export function signFreeAgent(league: League, p: Player, teamId: number, terms: Omit<ContractTerms, 'startSeason'>): OfferResult {
  if (p.teamId !== null) return { ok: false, msg: 'He is under contract.' };
  if (league.phase === 'freeAgency') return { ok: false, msg: 'During free agency, make an offer instead.' };
  const team = league.teams[teamId];
  const full = { ...terms, startSeason: league.season };
  const c = buildContract(full);
  if (!canAfford(league, team, c)) return { ok: false, msg: 'Not enough cap space.' };
  if (teamPlayers(league, teamId).length >= rosterMax(league)) return { ok: false, msg: `Roster is full (${rosterMax(league)}).` };
  const ctx = faContext(league);
  if (offerScore(ctx, p, full, teamId) < askScore(league, p)) return { ok: false, msg: `${p.first} ${p.last} turned it down. He wants about ${fmtM(askApy(league, p))} a year.` };
  signWith(league, p, teamId, full);
  if (teamId === league.userTeamId) logFa(league, `Signed ${p.pos} ${p.first} ${p.last}: ${terms.years} yr, ${fmtM(terms.apy)}/yr.`, true);
  return { ok: true, msg: `Signed ${p.first} ${p.last}.` };
}

// ---------------------------------------------------------------------------
// CPU behaviour
// ---------------------------------------------------------------------------

/** Cap a CPU team keeps free: its rookie class (before the draft) plus a buffer. */
export function cpuReserve(league: League, teamId: number): number {
  const picks = league.phase === 'draft' || league.phase === 'udfa' || league.phase === 'preseason' ? 0 : league.picks.filter((p) => p.owner === teamId && p.season === league.draftYear).length;
  // Room to fill out the 53 at the minimum after the draft picks arrive.
  const open = Math.max(0, CONFIG.roster.maxActive - teamPlayers(league, teamId).length - picks);
  return picks * CONFIG.offseason.rookieReservePerPick + open * minSalary(0) + CONFIG.offseason.cpuCapBuffer;
}

/** Terms a CPU team offers: market-ish money, short deals for backups and for anyone 32 or older. */
export function cpuTerms(league: League, p: Player, teamId: number, rng: Rng, roster = teamPlayers(league, teamId)): ContractTerms {
  const base = defaultTerms(p, league.season);
  const starter = depthRank(league, teamId, p, roster) < STARTERS[p.pos];
  let years = base.years;
  if (p.age >= 32) years = Math.min(years, 2);
  if (!starter) years = Math.min(years, 2);
  const apy = Math.max(minSalary(p.yearsPro), Math.round((askApy(league, p) * rng.range(0.97, 1.12)) / 5) * 5);
  return {
    startSeason: league.season,
    years,
    apy,
    bonusPct: starter ? base.bonusPct : Math.min(0.1, base.bonusPct),
    gtdYears: starter ? Math.min(base.gtdYears, years) : 0,
  };
}

function pendingFor(league: League, teamId: number): FaOffer[] {
  return league.fa?.offers.filter((o) => o.teamId === teamId) ?? [];
}

function cpuMakeOffers(league: League, rng: Rng, perTeam: number) {
  const pool = Object.values(league.players).filter((p) => p.teamId === null && !p.retired && p.yearsPro > 0);
  pool.sort((a, b) => b.ovr - a.ovr);
  const top = pool.slice(0, 220);
  const ctx = faContext(league);
  for (const team of rng.shuffle(league.teams.filter((t) => t.id !== league.userTeamId))) {
    const pending = pendingFor(league, team.id);
    const rosterList = ctx.rosters.get(team.id)!;
    const roster = rosterList.length + pending.length;
    let budget = ctx.space.get(team.id)! - cpuReserve(league, team.id) - pending.reduce((s, o) => s + o.apy, 0);
    if (roster >= CONFIG.offseason.cpuTargetRoster || budget < minSalary(1)) continue;
    let made = 0;
    // Pending offers count as if signed, so a team doesn't chase two starters for one spot.
    const plus = [...rosterList, ...pending.map((o) => league.players[o.playerId])];
    const need = Object.fromEntries(POSITIONS.map((pos) => [pos, posNeed(plus, pos)])) as Record<Pos, number>;
    const cands = top
      .filter((p) => !pending.some((o) => o.playerId === p.id))
      .map((p) => ({ p, s: p.ovr + need[p.pos] * 6 - Math.max(0, p.age - 30) * 1.5 + rng.normal(0, 2) }))
      .sort((a, b) => b.s - a.s);
    for (const { p } of cands) {
      if (made >= perTeam) break;
      const rank = depthRank(league, team.id, p, plus);
      // Only chase players who would play: a starter, or depth below the template.
      if (rank >= ROSTER_TEMPLATE[p.pos]) continue;
      // No star money at a position that already has good starters (no second star running back).
      const weakestStarter = plus.filter((x) => x.pos === p.pos).sort((a, b) => b.ovr - a.ovr)[STARTERS[p.pos] - 1];
      if (p.ovr >= 80 && weakestStarter && weakestStarter.ovr >= CONFIG.freeAgency.cpuFilledStarterOvr) continue;
      const terms = cpuTerms(league, p, team.id, rng, plus);
      const hit = buildContract(terms).years[0];
      if (hit.base + hit.proration > budget) continue;
      budget -= hit.base + hit.proration;
      plus.push(p);
      league.fa!.offers.push({ playerId: p.id, teamId: team.id, years: terms.years, apy: terms.apy, bonusPct: terms.bonusPct, gtdYears: terms.gtdYears, hour: (league.fa!.day - 1) * 12 + league.fa!.hour });
      made++;
    }
  }
}

/** Occasional CPU offer sheets for the user's tendered or tagged players. */
function cpuOfferSheets(league: League, rng: Rng) {
  for (const p of teamPlayers(league, league.userTeamId)) {
    if (!isRestricted(league, p) || p.ovr < 76 || !rng.chance(0.06)) continue;
    const team = rng.pick(league.teams.filter((t) => t.id !== league.userTeamId));
    if (league.fa!.offers.some((o) => o.playerId === p.id && o.teamId === team.id)) continue;
    const terms = { ...cpuTerms(league, p, team.id, rng), apy: Math.round(askApy(league, p) * 1.1) };
    if (sheetCompensation(league, p, team.id) === null || !canAfford(league, team, buildContract(terms))) continue;
    league.fa!.offers.push({ playerId: p.id, teamId: team.id, years: terms.years, apy: terms.apy, bonusPct: terms.bonusPct, gtdYears: terms.gtdYears, hour: 0, sheet: true });
  }
}

/** Players holding offers decide. Better players are more decisive in the Frenzy. */
function decide(league: League, rng: Rng, chance: (p: Player) => number) {
  const fa = league.fa!;
  const ctx = faContext(league);
  const byPlayer = new Map<number, FaOffer[]>();
  for (const o of fa.offers) {
    if (!byPlayer.has(o.playerId)) byPlayer.set(o.playerId, []);
    byPlayer.get(o.playerId)!.push(o);
  }
  const ids = [...byPlayer.keys()].sort((a, b) => league.players[b].ovr - league.players[a].ovr);
  for (const id of ids) {
    const p = league.players[id];
    const offers = byPlayer.get(id)!.filter((o) => {
      const y = buildContract(offerTerms(o, league.season)).years[0];
      return (!league.settings.salaryCap || ctx.space.get(o.teamId)! >= y.base + y.proration) && ctx.rosters.get(o.teamId)!.length < rosterMax(league);
    });
    if (!offers.length) continue;
    const scored = offers.map((o) => ({ o, s: offerScore(ctx, p, offerTerms(o, league.season), o.teamId) })).sort((a, b) => b.s - a.s);
    const best = scored[0];
    if (best.s < askScore(league, p) || !rng.chance(chance(p))) continue;
    if (best.o.sheet) resolveSheet(league, p, best.o);
    else {
      signWith(league, p, best.o.teamId, offerTerms(best.o, league.season));
      ctx.rosters.get(best.o.teamId)!.push(p);
      ctx.space.set(best.o.teamId, ctx.space.get(best.o.teamId)! - (p.contract!.years[0].base + p.contract!.years[0].proration));
      const user = best.o.teamId === league.userTeamId;
      logFa(league, `${league.teams[best.o.teamId].abbr} sign ${p.pos} ${p.first} ${p.last} (${p.ovr}): ${best.o.years} yr, ${fmtM(best.o.apy)}/yr.`, user || p.ovr >= CONFIG.freeAgency.signingNewsOvr);
      if (!user && offers.some((o) => o.teamId === league.userTeamId)) logFa(league, `${p.first} ${p.last} chose ${league.teams[best.o.teamId].abbr} over your offer.`, true);
    }
  }
}

/** An offer sheet was signed: the original team matches or takes the compensation. */
function resolveSheet(league: League, p: Player, o: FaOffer) {
  const orig = p.teamId!;
  league.fa!.offers = league.fa!.offers.filter((x) => x.playerId !== p.id);
  if (orig === league.userTeamId) {
    league.fa!.sheets.push(o);
    logFa(league, `${league.teams[o.teamId].abbr} signed your ${p.pos} ${p.first} ${p.last} to an offer sheet (${o.years} yr, ${fmtM(o.apy)}/yr). Match or decline.`, true);
    return;
  }
  const team = league.teams[orig];
  const c = buildContract(offerTerms(o, league.season));
  const keep = p.ovr >= 74 && p.age <= 29 && canAfford(league, team, c);
  answerSheet(league, o, keep);
}

/** Match (keep the player on the sheet's terms) or decline (he leaves; compensation picks come back). */
export function answerSheet(league: League, o: FaOffer, match: boolean) {
  const p = league.players[o.playerId];
  if (!p || p.teamId === null) return;
  const orig = p.teamId;
  if (league.fa) league.fa.sheets = league.fa.sheets.filter((x) => x !== o && !(x.playerId === o.playerId && x.teamId === o.teamId));
  const terms = offerTerms(o, league.season);
  if (match) {
    p.contract = buildContract(terms);
    logFa(league, `${league.teams[orig].abbr} match the offer sheet for ${p.pos} ${p.first} ${p.last}.`, orig === league.userTeamId || o.teamId === league.userTeamId);
    return;
  }
  const comp = sheetCompensation(league, p, o.teamId) ?? [];
  for (const id of comp) {
    const pk = league.picks.find((x) => x.id === id);
    if (pk) pk.owner = orig;
  }
  for (const pos of Object.keys(league.teams[orig].depth) as Pos[]) league.teams[orig].depth[pos] = league.teams[orig].depth[pos]!.filter((id) => id !== p.id);
  signWith(league, p, o.teamId, terms);
  logFa(league, `${league.teams[orig].abbr} decline to match: ${p.pos} ${p.first} ${p.last} joins ${league.teams[o.teamId].abbr}${comp.length ? ` (${comp.length} pick${comp.length > 1 ? 's' : ''} as compensation)` : ''}.`, true);
}

// ---------------------------------------------------------------------------
// The three days of free agency
// ---------------------------------------------------------------------------

export function startFreeAgency(league: League) {
  league.fa = { day: 1, hour: 0, offers: [], sheets: [], log: [] };
}

export function frenzyOver(league: League): boolean {
  return !!league.fa && league.fa.hour >= CONFIG.freeAgency.frenzyHours;
}

/** One hour of the Day 1 Frenzy. */
export function frenzyHour(league: League, rng: Rng) {
  const fa = league.fa!;
  if (fa.day !== 1 || fa.hour >= CONFIG.freeAgency.frenzyHours) return;
  fa.hour++;
  cpuMakeOffers(league, rng, CONFIG.freeAgency.cpuOffersPerHour);
  if (fa.hour <= 3) cpuOfferSheets(league, rng);
  // Stars sign early; role players take longer to decide. Per-hour chance from the Day 1 share.
  const d = CONFIG.freeAgency.dayOne;
  decide(league, rng, (p) => 1 - Math.pow(1 - Math.max(d.min, Math.min(d.max, d.base + d.perOvr * (p.ovr - 70))), 1 / CONFIG.freeAgency.frenzyHours));
}

/** Plays out the rest of the current day (all remaining Frenzy hours on Day 1). */
export function finishFaDay(league: League, rng: Rng) {
  const fa = league.fa!;
  if (fa.day === 1) {
    while (fa.hour < CONFIG.freeAgency.frenzyHours) frenzyHour(league, rng);
    return;
  }
  cpuMakeOffers(league, rng, CONFIG.freeAgency.cpuOffersPerHour * 2);
  if (fa.day === 2) cpuOfferSheets(league, rng);
  decide(league, rng, () => CONFIG.freeAgency.dayDecide[fa.day - 2] ?? 0.6);
}

/** Moves to the next free agency day. Returns false after Day 3 (free agency is over). */
export function nextFaDay(league: League, rng: Rng): boolean {
  const fa = league.fa!;
  finishFaDay(league, rng);
  // Offers lapse at the end of each day; teams re-bid at the new (lower) asks.
  fa.offers = fa.offers.filter((o) => o.teamId === league.userTeamId && league.players[o.playerId]?.teamId === null);
  if (fa.day >= CONFIG.freeAgency.days) return false;
  fa.day++;
  fa.hour = CONFIG.freeAgency.frenzyHours;
  return true;
}

/**
 * After free agency: good veterans still unsigned take one-year "prove it" deals with
 * CPU teams that have room and a spot where they'd play.
 */
export function cpuLateSignings(league: League, rng: Rng, minOvr = 68) {
  const ctx = faContext(league);
  const pool = Object.values(league.players)
    .filter((p) => p.teamId === null && !p.retired && p.yearsPro > 0 && p.ovr >= minOvr && p.age <= 33)
    .sort((a, b) => b.ovr - a.ovr);
  for (const p of pool) {
    const apy = Math.max(minSalary(p.yearsPro), Math.round((marketApy(p.pos, p.ovr, p.age, p.yearsPro) * 0.75) / 5) * 5);
    const teams = rng.shuffle(league.teams.filter((t) => t.id !== league.userTeamId)).filter((t) => {
      const roster = ctx.rosters.get(t.id)!;
      return roster.length < CONFIG.offseason.maxRoster && depthRank(league, t.id, p, roster) < STARTERS[p.pos] + 1 && ctx.space.get(t.id)! - cpuReserve(league, t.id) >= apy;
    });
    const team = teams[0];
    if (!team) continue;
    signWith(league, p, team.id, { startSeason: league.season, years: 1, apy, bonusPct: 0, gtdYears: 0 });
    ctx.rosters.get(team.id)!.push(p);
    ctx.space.set(team.id, ctx.space.get(team.id)! - apy);
    if (p.ovr >= 78) logFa(league, `${team.abbr} sign ${p.pos} ${p.first} ${p.last} (${p.ovr}) to a one-year deal.`, p.ovr >= 82);
  }
}

// ---------------------------------------------------------------------------
// Undrafted rookies
// ---------------------------------------------------------------------------

export function isUdfa(_league: League, p: Player): boolean {
  return p.teamId === null && p.yearsPro === 0 && p.draft === null && !p.retired;
}

export function udfaTerms(season: number, p: Player): ContractTerms {
  const bonus = p.ovr >= 62 ? 0.06 : p.ovr >= 56 ? 0.03 : 0;
  return { startSeason: season, years: 3, apy: minSalary(0) + (p.ovr >= 62 ? 30 : 0), bonusPct: bonus, gtdYears: 0 };
}

export function signUdfa(league: League, p: Player, teamId: number): OfferResult {
  if (!isUdfa(league, p)) return { ok: false, msg: 'Not available.' };
  const team = league.teams[teamId];
  const terms = udfaTerms(league.season, p);
  if (!canAfford(league, team, buildContract(terms))) return { ok: false, msg: 'Not enough cap space.' };
  if (teamPlayers(league, teamId).length >= CONFIG.offseason.maxRoster) return { ok: false, msg: 'Roster is full.' };
  signWith(league, p, teamId, terms);
  if (teamId === league.userTeamId) league.news.unshift({ season: league.season, week: league.week, text: `Signed undrafted rookie ${p.pos} ${p.first} ${p.last} (${p.college}).` });
  return { ok: true, msg: `Signed ${p.first} ${p.last}.` };
}

/** CPU teams sign undrafted rookies at positions where they are thin. */
export function cpuSignUdfas(league: League, rng: Rng) {
  const pool = Object.values(league.players).filter((p) => isUdfa(league, p));
  pool.sort((a, b) => b.ovr + b.pot - (a.ovr + a.pot));
  const teams = rng.shuffle(league.teams.filter((t) => t.id !== league.userTeamId));
  for (let round = 0; round < CONFIG.freeAgency.udfaPerTeam; round++) {
    for (const team of teams) {
      const roster = teamPlayers(league, team.id);
      if (roster.length >= CONFIG.offseason.cpuTargetRoster + 6) continue;
      const counts = Object.fromEntries(POSITIONS.map((pos) => [pos, roster.filter((p) => p.pos === pos).length])) as Record<Pos, number>;
      const pick = pool.find((p) => p.teamId === null && counts[p.pos] < ROSTER_TEMPLATE[p.pos] + (ROSTER_MINIMUMS[p.pos] ? 1 : 0)) ?? pool.find((p) => p.teamId === null);
      if (!pick) return;
      signUdfa(league, pick, team.id);
    }
  }
}
