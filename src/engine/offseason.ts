import { CONFIG, capForSeason } from '../config';
import { offseasonBreakouts } from './breakout';
import { coolRivalries } from './rivalry';
import { addLegacyAll, hallOfFameVote } from './legacy';
import { askMultiplier } from './contractMarket';
import { startHoldouts } from './morale';
import { coachDevMult } from './coaches';
import type { Rng } from './rng';
import {
  buildContract,
  canAfford,
  capHit,
  capSavingsIfCut,
  contractApy,
  contractEndSeason,
  defaultTerms,
  marketApy,
  minSalary,
  practiceSquadContract,
  releasePlayer,
  remainingProration,
  teamCapLimit,
  teamCapSpace,
  teamCapUsed,
  teamPlayers,
  type ContractTerms,
} from './contracts';
import { autoDepth, syncDepth } from './depth';
import { draftOrder, draftDone, finishDraft, simDraft, startDraft } from './draft';
import { cpuLateSignings, cpuSignUdfas, faStatus, nextFaDay, preferredYears, startFreeAgency } from './freeAgency';
import { ensurePicks } from './picks';
import { pickBestSchemes } from './schemes';
import { devTraitChange, progressPlayer, retirementChance, updateArchetype } from './progression';
import { countByPos, cpuGetUnderCap, cutToMax, fillCost, getUnderCap, keepScore, makeRoom, refillRoster } from './roster';
import { runCombine } from './scouting';
import { buildPreseason, buildSchedule } from './schedule';
import { divisionRanks } from './standings';
import { weeklyTrades } from './trade';
import { ROSTER_MINIMUMS, STARTERS } from './positions';
import { teamRating } from './teamRating';
import type { Contract, League, Player, TagKind, Team, TenderKind } from './types';

export const OFFSEASON_STAGES: { phase: League['phase']; day?: number; name: string }[] = [
  { phase: 'resign', name: 'Re-Sign Players' },
  { phase: 'freeAgency', day: 1, name: 'Free Agency: Day 1 (Frenzy)' },
  { phase: 'freeAgency', day: 2, name: 'Free Agency: Day 2' },
  { phase: 'freeAgency', day: 3, name: 'Free Agency: Day 3' },
  { phase: 'draftPrep', name: 'Draft Prep and Combine' },
  { phase: 'draft', name: 'NFL Draft' },
  { phase: 'udfa', name: 'Undrafted Rookies' },
];

/** 1-based offseason stage, or 0 outside the offseason. */
export function offseasonStage(league: League): number {
  const i = OFFSEASON_STAGES.findIndex((s) => s.phase === league.phase && (s.day === undefined || s.day === league.fa?.day));
  return i + 1;
}

function news(league: League, text: string) {
  league.news.unshift({ season: league.season, week: league.week, text });
  if (league.news.length > 200) league.news.length = 200;
}

const fmtM = (k: number) => `$${(k / 1000).toFixed(1)}M`;

// ---------------------------------------------------------------------------
// Expiring contracts
// ---------------------------------------------------------------------------

/** During the re-sign stage: players whose deal ran out with last season (the team still holds their rights). */
export function isExpiring(league: League, p: Player): boolean {
  return league.phase === 'resign' && p.teamId !== null && !p.ps && !!p.contract && contractEndSeason(p.contract) < league.season;
}

export function expiringPlayers(league: League, teamId: number): Player[] {
  return teamPlayers(league, teamId).filter((p) => isExpiring(league, p));
}

/** Players on the final year of a deal: they can be extended. */
export function canExtend(league: League, p: Player): boolean {
  if (p.teamId === null || p.ps || !p.contract || p.contract.tag || p.contract.tender) return false;
  if (league.phase === 'playoffs' || league.phase === 'seasonEnd') return false;
  const end = contractEndSeason(p.contract);
  return !isExpiring(league, p) && end >= league.season && (end <= league.season + 1 || !!p.holdout || !!p.demand);
}

/** Deterministic per player and season: does he want to test the market rather than re-sign? */
export function wantsToTestMarket(league: League, p: Player): boolean {
  return roll(p, league.season + league.seed * 31, 97) < testMarketChance(league, p);
}

/** Deterministic 0..1 roll per player, season (mixed with the league seed) and purpose, so a decision doesn't change on reload but differs between leagues. */
function roll(p: Player, season: number, salt: number): number {
  let h = Math.imul(p.id ^ 0x9e3779b9, 0x85ebca6b);
  h ^= Math.imul((season * 7919 + salt) | 0, 0xc2b2ae35);
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Last season's win share for a team (0.5 when unknown). */
function lastWinPct(league: League, teamId: number): number {
  const r = league.history.at(-1)?.records[teamId];
  return r ? (r[0] + r[2] / 2) / Math.max(1, r[0] + r[1] + r[2]) : 0.5;
}

/**
 * Chance a player would rather hit free agency than re-sign: personality, plus ring
 * chasing. Good veterans on losing teams want to go somewhere that wins.
 */
export function testMarketChance(league: League, p: Player): number {
  const c = CONFIG.freeAgency;
  let chance = (c.testMarketChance[p.personality] ?? 0.2) * (p.ovr >= 88 ? 0.75 : 1);
  if (p.teamId !== null && p.ovr >= 78 && p.age >= 26) {
    const losing = Math.max(0, 0.5 - lastWinPct(league, p.teamId)) * 2; // 0 at .500, 1 winless
    chance += losing * (p.personality === 'Competitor' ? c.ringChase * 1.5 : p.personality === 'Team Player' ? c.ringChase * 0.4 : c.ringChase);
  }
  return Math.min(0.85, chance);
}

/** Why a CPU team lets a good player walk (or null to try to keep him). */
export function teamMovesOn(league: League, p: Player, roster: Player[], rebuilding: boolean): string | null {
  const ask = resignAsk(league, p).apy;
  const r = roll(p, league.season + league.seed * 31, 131);
  const younger = roster.find((x) => x.id !== p.id && x.pos === p.pos && !isExpiring(league, x) && x.age <= p.age - 3 && x.ovr >= p.ovr - 4);
  if (younger) return 'has a younger starter ready';
  if (rebuilding && p.age >= 29 && r < 0.65) return 'is rebuilding';
  if (p.pos === 'HB' && p.age >= 26 && ask > 8_000 && r < 0.55) return "won't pay a running back";
  if (p.age >= 30 && ask > 15_000 && r < 0.4) return 'balked at the price';
  return null;
}

/** What it takes to keep him: his ask, with discounts for loyal personalities, his agent, hometown and tenure. */
export function resignAsk(league: League, p: Player): ContractTerms {
  const base = defaultTerms(p, league.season);
  let apy = marketApy(p.pos, p.ovr, p.age, p.yearsPro) * (CONFIG.freeAgency.personalityAsk[p.personality] ?? 1);
  if (p.personality === 'Team Player' || p.personality === 'Leader') apy *= 1 - CONFIG.freeAgency.homeDiscount;
  if (p.morale < 40) apy *= 1.08;
  apy *= askMultiplier(league, p);
  return { ...base, apy: Math.max(minSalary(p.yearsPro), Math.round(apy / 5) * 5) };
}

export interface Result {
  ok: boolean;
  msg: string;
}

/** Does the player accept these re-sign (or extension) terms? */
export function acceptsResign(league: League, p: Player, terms: ContractTerms): Result {
  if (isExpiring(league, p) && wantsToTestMarket(league, p)) return { ok: false, msg: `${p.first} ${p.last} wants to test free agency. Tag him to keep him.` };
  const { need, value, pref } = resignGap(league, p, terms);
  if (value < need * 0.97) return { ok: false, msg: `He wants about ${fmtM(Math.round(need))} a year over ${pref} year${pref > 1 ? 's' : ''}.` };
  return { ok: true, msg: '' };
}

/** How much more an offer is worth to him for extra bonus and guaranteed years (vs. his ask). */
export function securityMult(ask: Omit<ContractTerms, 'startSeason'>, terms: Omit<ContractTerms, 'startSeason'>): number {
  return 1 + 0.15 * (terms.bonusPct - ask.bonusPct) + 0.05 * (terms.gtdYears - ask.gtdYears);
}

/** What an offer is worth to him (per-year money adjusted for bonus and guarantees) against what he needs. */
export function resignGap(league: League, p: Player, terms: Omit<ContractTerms, 'startSeason'>): { need: number; value: number; pref: number } {
  const ask = resignAsk(league, p);
  const pref = preferredYears(p);
  const yearsOff = Math.abs(terms.years - pref);
  const need = ask.apy * (1 + 0.03 * yearsOff);
  return { need, value: terms.apy * securityMult(ask, terms), pref };
}

/** Re-signs an expiring player (new deal from this season). */
export function resignPlayer(league: League, p: Player, terms: Omit<ContractTerms, 'startSeason'>): Result {
  if (!isExpiring(league, p)) return { ok: false, msg: 'Not an expiring contract.' };
  const full = { ...terms, startSeason: league.season };
  const team = league.teams[p.teamId!];
  const c = buildContract(full);
  if (!canAfford(league, team, c)) return { ok: false, msg: 'Not enough cap space.' };
  const a = acceptsResign(league, p, full);
  if (!a.ok) return a;
  p.contract = c;
  if (p.teamId === league.userTeamId) news(league, `Re-signed ${p.pos} ${p.first} ${p.last}: ${terms.years} yr, ${fmtM(terms.apy)}/yr.`);
  else if (p.ovr >= 80 && p.teamId !== null) news(league, `${league.teams[p.teamId].abbr} re-sign ${p.pos} ${p.first} ${p.last} (${p.ovr}): ${terms.years} yr, ${fmtM(terms.apy)}/yr.`);
  return { ok: true, msg: `Re-signed ${p.first} ${p.last}.` };
}

/** Extends a player in the last year of his deal: new seasons are added after this one. */
export function extendPlayer(league: League, p: Player, terms: Omit<ContractTerms, 'startSeason'>): Result {
  if (!canExtend(league, p)) return { ok: false, msg: 'Only players in the last two years of a deal (or holding out) can be extended.' };
  const full = { ...terms, startSeason: contractEndSeason(p.contract!) + 1 };
  const a = acceptsResign(league, p, full);
  if (!a.ok) return a;
  const next = buildContract(full);
  // The new seasons must fit under that year's cap.
  const team = league.teams[p.teamId!];
  if (league.settings.salaryCap && teamCapSpace(league, team, full.startSeason) < next.years[0].base + next.years[0].proration)
    return { ok: false, msg: `Doesn't fit under next season's cap.` };
  const old = p.contract!;
  p.contract = { ...old, years: [...old.years.filter((y) => !y.void), ...next.years], signingBonus: old.signingBonus + next.signingBonus, tag: undefined, tender: undefined, rookie: undefined };
  p.holdout = undefined;
  p.demand = undefined;
  p.morale = Math.max(p.morale, 75);
  if (p.teamId === league.userTeamId) news(league, `Extended ${p.pos} ${p.first} ${p.last}: ${terms.years} more yr, ${fmtM(terms.apy)}/yr.`);
  return { ok: true, msg: `Extended ${p.first} ${p.last}.` };
}

// ---------------------------------------------------------------------------
// Tags, tenders, options
// ---------------------------------------------------------------------------

/** Salary measure for tag math: the average yearly value of a player's deal. */
function salaryOf(p: Player): number {
  return p.contract ? contractApy(p.contract) : 0;
}

export function tagAmount(league: League, p: Player, kind: TagKind): number {
  const t = CONFIG.tags;
  const top = Object.values(league.players)
    .filter((x) => x.pos === p.pos && x.teamId !== null && !x.retired && x.contract && !x.ps)
    .map(salaryOf)
    .sort((a, b) => b - a);
  const n = kind === 'transition' ? t.transitionTop : t.franchiseTop;
  const avg = top.slice(0, n).reduce((s, v) => s + v, 0) / Math.max(1, Math.min(n, top.length));
  const scaled = kind === 'franchise' ? avg * t.nonExclusiveFactor : avg;
  const prior = p.contract ? (p.contract.years.find((y) => y.season === league.season - 1)?.base ?? 0) + (p.contract.years.find((y) => y.season === league.season - 1)?.proration ?? 0) : 0;
  return Math.round(Math.max(scaled, prior * t.priorRaise, minSalary(p.yearsPro)) / 5) * 5;
}

export function tenderAmount(league: League, p: Player, kind: TenderKind): number {
  if (kind === 'erfa') return minSalary(p.yearsPro);
  const growth = capForSeason(league.season) / capForSeason(CONFIG.startSeason);
  return Math.round((CONFIG.tags.tender[kind] * growth) / 5) * 5;
}

export function tagUsed(league: League, teamId: number): boolean {
  return league.tagged[teamId] === league.season;
}

function oneYear(league: League, apy: number, extra: Partial<Contract>): Contract {
  return { ...buildContract({ startSeason: league.season, years: 1, apy, bonusPct: 0, gtdYears: 1 }), ...extra };
}

export function canTag(league: League, p: Player): boolean {
  return isExpiring(league, p) && !tagUsed(league, p.teamId!);
}

export function applyTag(league: League, p: Player, kind: TagKind): Result {
  if (!canTag(league, p)) return { ok: false, msg: tagUsed(league, p.teamId ?? -1) ? 'One tag per team per year.' : 'Only expiring players can be tagged.' };
  const amt = tagAmount(league, p, kind);
  const c = oneYear(league, amt, { tag: kind });
  if (!canAfford(league, league.teams[p.teamId!], c)) return { ok: false, msg: 'Not enough cap space for the tag.' };
  p.contract = c;
  league.tagged[p.teamId!] = league.season;
  const label = kind === 'exclusive' ? 'exclusive franchise' : kind === 'franchise' ? 'non-exclusive franchise' : 'transition';
  news(league, `${league.teams[p.teamId!].abbr} use the ${label} tag on ${p.pos} ${p.first} ${p.last} (${fmtM(amt)}).`);
  return { ok: true, msg: `Tagged ${p.first} ${p.last}.` };
}

export function canTender(league: League, p: Player): TenderKind[] {
  if (!isExpiring(league, p)) return [];
  const s = faStatus(p);
  if (s === 'ERFA') return ['erfa'];
  if (s === 'RFA') return p.draft?.round ? ['1st', '2nd', 'original', 'rofr'] : ['1st', '2nd', 'rofr'];
  return [];
}

export function applyTender(league: League, p: Player, kind: TenderKind): Result {
  if (!canTender(league, p).includes(kind)) return { ok: false, msg: 'That tender is not available for him.' };
  const amt = tenderAmount(league, p, kind);
  const c = oneYear(league, amt, { tender: kind });
  if (!canAfford(league, league.teams[p.teamId!], c)) return { ok: false, msg: 'Not enough cap space for the tender.' };
  p.contract = c;
  if (p.teamId === league.userTeamId) news(league, `Tendered ${p.pos} ${p.first} ${p.last} (${kind === 'erfa' ? 'ERFA' : `${kind} round`}, ${fmtM(amt)}).`);
  return { ok: true, msg: `Tendered ${p.first} ${p.last}.` };
}

/** Undoes a tag or tender in the re-sign stage: the player is expiring again. */
export function rescind(league: League, p: Player) {
  const c = p.contract;
  if (!c || (!c.tag && !c.tender) || c.signedSeason !== league.season || league.phase !== 'resign') return;
  if (c.tag) delete league.tagged[p.teamId!];
  p.contract = { signedSeason: league.season - 1, years: [{ season: league.season - 1, base: 0, proration: 0, gtd: 0 }], signingBonus: 0 };
}

/** First-rounders entering year 4 of their rookie deal: the team may add a fully guaranteed 5th year. */
export function optionEligible(league: League, p: Player): boolean {
  const c = p.contract;
  return (
    (league.phase === 'resign' || league.phase === 'freeAgency' || league.phase === 'draftPrep' || league.phase === 'draft' || league.phase === 'udfa') &&
    !!c && !!c.rookie && !c.option && p.draft?.round === 1 && contractEndSeason(c) === league.season && p.teamId !== null
  );
}

export function optionAmount(league: League, p: Player): number {
  const share = (p.draft?.pick ?? 32) <= 10 ? CONFIG.tags.optionTopPick : CONFIG.tags.optionOther;
  return Math.round((tagAmount(league, p, 'transition') * share) / 5) * 5;
}

export function decideOption(league: League, p: Player, exercise: boolean): Result {
  if (!optionEligible(league, p)) return { ok: false, msg: 'No option to decide.' };
  const c = p.contract!;
  c.option = exercise ? 'exercised' : 'declined';
  if (exercise) {
    const amt = optionAmount(league, p);
    c.years.push({ season: league.season + 1, base: amt, proration: 0, gtd: amt });
    if (p.teamId === league.userTeamId) news(league, `Exercised the 5th-year option on ${p.pos} ${p.first} ${p.last} (${fmtM(amt)} in ${league.season + 1}).`);
  }
  return { ok: true, msg: exercise ? 'Option exercised.' : 'Option declined.' };
}

// ---------------------------------------------------------------------------
// CPU (and auto) decisions
// ---------------------------------------------------------------------------

/** Whether a team should keep a player: a starter or rotation piece worth his ask. */
function worthKeeping(league: League, p: Player, roster: Player[]): 'starter' | 'depth' | null {
  const better = roster.filter((x) => x.pos === p.pos && x.id !== p.id && x.ovr > p.ovr && !isExpiring(league, x)).length;
  const starter = better < STARTERS[p.pos];
  if (p.age >= 35 && p.ovr < 85) return null;
  if (starter && p.ovr >= 64) return 'starter';
  if (better < STARTERS[p.pos] + 1 && p.ovr >= 68 && p.age <= 31) return 'depth';
  return null;
}

/** CPU re-sign stage: options, tags, tenders and new deals, inside the cap (also used for the user's Auto Re-sign). */
const PREMIUM_TAG = new Set(['QB', 'LT', 'LE', 'RE', 'DT', 'WR', 'CB', 'ROLB', 'LOLB']);

export function autoResign(league: League, team: Team, rebuilding = false) {
  const cpu = team.id !== league.userTeamId;
  const roster = teamPlayers(league, team.id);
  const reserve = league.picks.filter((p) => p.owner === team.id && p.season === league.draftYear).length * CONFIG.offseason.rookieReservePerPick;
  const room = () => teamCapSpace(league, team) - reserve - CONFIG.offseason.cpuCapBuffer;
  // 5th-year options on good first-rounders.
  for (const p of roster.filter((x) => optionEligible(league, x))) {
    // Stars always get the option: clear room for it if needed.
    if (cpu && p.ovr >= CONFIG.tags.cpuOptionMustOvr && room() < optionAmount(league, p)) makeRoom(league, team, optionAmount(league, p) + reserve + CONFIG.offseason.cpuCapBuffer, new Set([p.id]));
    decideOption(league, p, p.ovr >= 76 && room() > (p.ovr >= CONFIG.tags.cpuOptionMustOvr ? optionAmount(league, p) : 0));
  }
  const starTag = (p: Player) =>
    (p.ovr >= CONFIG.tags.cpuStarTagOvr && p.age <= CONFIG.tags.cpuStarTagMaxAge) || (p.ovr >= CONFIG.tags.cpuEliteOvr && p.age <= CONFIG.tags.cpuEliteMaxAge);
  /** Tag a young star rather than lose him for nothing; for 88+ stars, clear the room first. */
  const tagStar = (p: Player): boolean => {
    if (!cpu || !canTag(league, p)) return false;
    const premium = p.ovr >= 82 && p.age <= 29 && PREMIUM_TAG.has(p.pos);
    if (!premium && !starTag(p)) return false;
    const amt = tagAmount(league, p, 'franchise');
    if (room() < amt && starTag(p)) makeRoom(league, team, amt + reserve + CONFIG.offseason.cpuCapBuffer, new Set([p.id]));
    if (room() < amt) return false;
    applyTag(league, p, 'franchise');
    return true;
  };
  const expiring = roster.filter((p) => isExpiring(league, p)).sort((a, b) => b.ovr - a.ovr);
  // Clear room for the core first: expiring starters rated 78+.
  const walk = new Map<number, string>();
  if (cpu) for (const p of expiring) {
    const why = p.ovr >= 74 && faStatus(p) === 'UFA' && !starTag(p) ? teamMovesOn(league, p, roster, rebuilding) : null;
    if (why) walk.set(p.id, why);
  }
  const core = expiring.filter((p) => p.ovr >= 78 && !walk.has(p.id) && worthKeeping(league, p, roster) === 'starter');
  const coreCost = core.reduce((s, p) => s + resignAsk(league, p).apy, 0);
  if (coreCost > room()) makeRoom(league, team, coreCost + reserve + CONFIG.offseason.cpuCapBuffer, new Set(core.map((p) => p.id)));
  for (const p of expiring) {
    const role = worthKeeping(league, p, roster);
    const tenders = canTender(league, p);
    if (tenders.length && faStatus(p) !== 'UFA') {
      if (!role && p.ovr < 62) continue;
      const kind: TenderKind = tenders[0] === 'erfa' ? 'erfa' : p.ovr >= 80 ? '1st' : p.ovr >= 74 ? '2nd' : tenders.includes('original') && p.ovr >= 68 ? 'original' : 'rofr';
      if (room() > tenderAmount(league, p, kind)) applyTender(league, p, kind);
      continue;
    }
    if (!role) continue;
    if (walk.has(p.id)) {
      if (p.ovr >= 82) news(league, `${team.abbr} let ${p.pos} ${p.first} ${p.last} (${p.ovr}) hit free agency: the team ${walk.get(p.id)}.`);
      continue;
    }
    const ask = resignAsk(league, p);
    let years = ask.years;
    if (p.age >= 32) years = Math.min(years, 2);
    if (role === 'depth') years = Math.min(years, 2);
    const terms = { years, apy: ask.apy, bonusPct: role === 'depth' ? Math.min(0.1, ask.bonusPct) : ask.bonusPct, gtdYears: role === 'depth' ? 0 : Math.min(ask.gtdYears, years) };
    const hit = buildContract({ ...terms, startSeason: league.season }).years[0];
    const tagIt = () => {
      // Tags go to young stars (premium positions from 82, any position from 88), with room made for the best.
      if (tagStar(p)) return;
      if (p.ovr >= 82 && cpu) news(league, `${p.pos} ${p.first} ${p.last} (${p.ovr}) is headed to free agency: ${team.abbr} couldn't fit him under the cap.`);
    };
    if (hit.base + hit.proration > room() && cpu && starTag(p)) makeRoom(league, team, hit.base + hit.proration + reserve + CONFIG.offseason.cpuCapBuffer, new Set([p.id]));
    if (hit.base + hit.proration > room()) {
      if (p.ovr >= 80) tagIt();
      continue;
    }
    const r = resignPlayer(league, p, terms);
    if (!r.ok && wantsToTestMarket(league, p)) {
      if (tagStar(p)) {
        // tagged
      } else if (p.ovr >= 82 && cpu) news(league, `${p.pos} ${p.first} ${p.last} (${p.ovr}) won't re-sign with ${team.abbr}: he wants ${lastWinPct(league, team.id) < 0.5 ? 'to play for a winner' : 'to test the market'}.`);
    }
  }
}

/** Releases bad contracts: well-paid players who no longer play like it. */
export function cpuCutOverpaid(league: League, team: Team) {
  const roster = teamPlayers(league, team.id);
  const counts = countByPos(roster);
  const cands = roster
    .filter((p) => {
      if (!p.contract || p.ovr >= 82) return false;
      const hit = capHit(p, league.season);
      const fair = marketApy(p.pos, p.ovr, p.age, p.yearsPro);
      return hit - fair > Math.max(4_000, 0.4 * hit) && capSavingsIfCut(p, league.season) > 2_000;
    })
    .sort((a, b) => keepScore(league, a) - keepScore(league, b));
  for (const p of cands.slice(0, 3)) {
    if (counts[p.pos] <= ROSTER_MINIMUMS[p.pos]) continue;
    counts[p.pos]--;
    const save = capSavingsIfCut(p, league.season);
    releasePlayer(league, p);
    if (p.ovr >= 78) news(league, `${team.abbr} release ${p.pos} ${p.first} ${p.last} to save ${fmtM(save)}.`);
  }
}

// ---------------------------------------------------------------------------
// Stage transitions
// ---------------------------------------------------------------------------

/** Season over: the new league year starts with the Re-Sign Players stage. */
export function beginLeagueYear(league: League, rng: Rng) {
  const old = league.season;
  league.prevDivRank = divisionRanks(league);
  league.draftOrder = draftOrder(league, rng);
  for (const team of league.teams) {
    const unused = teamCapLimit(league, team, old) - teamCapUsed(league, team, old);
    team.rollover[old + 1] = league.settings.salaryCap ? Math.max(0, Math.round(unused)) : 0;
    for (const s of Object.keys(team.deadMoney)) if (Number(s) < old) delete team.deadMoney[Number(s)];
    for (const s of Object.keys(team.rollover)) if (Number(s) < old) delete team.rollover[Number(s)];
  }
  league.season = old + 1;
  league.week = 0;
  league.phase = 'resign';
  league.offers = [];
  const season = league.season;
  const user = league.userTeamId;

  addLegacyAll(league, season - 1);
  for (const p of Object.values(league.players)) {
    if (p.retired) continue;
    p.yearsPro++;
    p.injury = null;
    p.ir = null;
    p.wear = 0;
    p.xp = 0;
    if (p.preStats) for (const k of Object.keys(p.preStats)) if (Number(k) < season) delete p.preStats[Number(k)];
    // Retirement (judged at next season's age).
    if (rng.chance(retirementChance({ ...p, age: p.age + 1 }))) {
      if (p.teamId !== null && (p.teamId === user || p.ovr >= 85)) news(league, `${league.teams[p.teamId].abbr} ${p.pos} ${p.first} ${p.last} retires after ${p.yearsPro} seasons.`);
      if (p.teamId !== null) releasePlayer(league, p);
      p.retired = true;
      p.retiredSeason = season - 1;
      continue;
    }
    if (p.teamId === null || !p.contract) continue;
    const ended = contractEndSeason(p.contract) < season;
    if (!ended) continue;
    const team = league.teams[p.teamId];
    // Void years accelerate when the deal ends.
    const dead = remainingProration(p.contract, season);
    if (dead > 0) {
      team.deadMoney[season] = (team.deadMoney[season] ?? 0) + dead;
      p.contract.years = p.contract.years.filter((y) => !y.void);
    }
    if (p.ps) {
      // Practice squad deals run one season; teams keep most still-eligible players.
      if (p.yearsPro <= CONFIG.roster.psMaxYearsPro && (p.teamId === user || rng.chance(0.6))) p.contract = practiceSquadContract(season);
      else releasePlayer(league, p);
    }
  }
  for (const team of league.teams) if (team.id !== user) cpuCutOverpaid(league, team);
  ensurePicks(league);
  hallOfFameVote(league);
  coolRivalries(league);
  news(league, `The ${season} league year begins. Re-sign your players, use a tag or tender, and decide 5th-year options.`);
}

/** Re-sign stage over: CPU teams decide, the user's unsigned players hit the market, free agency opens. */
export function endResignStage(league: League, rng: Rng) {
  const rated = league.teams.map((t) => ({ id: t.id, r: teamRating(league, t) })).sort((a, b) => b.r - a.r);
  const rebuilding = new Set(rated.slice(22).map((x) => x.id));
  for (const team of league.teams) if (team.id !== league.userTeamId) autoResign(league, team, rebuilding.has(team.id));
  let lost = 0;
  for (const p of Object.values(league.players)) {
    if (!isExpiring(league, p)) continue;
    if (p.teamId === league.userTeamId) lost++;
    releasePlayer(league, p);
  }
  for (const p of teamPlayers(league, league.userTeamId)) if (optionEligible(league, p)) decideOption(league, p, false);
  for (const team of league.teams) if (team.id !== league.userTeamId) cpuGetUnderCap(league, team);
  league.phase = 'freeAgency';
  startFreeAgency(league);
  if (lost) news(league, `${lost} of your expiring players are now free agents.`);
  news(league, `Free agency is open. Day 1 is the 12-hour Frenzy: the best players sign fast.`);
  weeklyTrades(league, rng);
}

/** Advances free agency by one day; after Day 3 the Draft Prep and Combine stage starts. */
export function advanceFreeAgency(league: League, rng: Rng) {
  if (nextFaDay(league, rng)) {
    news(league, `Free agency Day ${league.fa!.day}: the open market. Asks are coming down.`);
    return;
  }
  league.fa!.offers = [];
  cpuLateSignings(league, rng, 72);
  league.phase = 'draftPrep';
  runCombine(league);
  for (const team of league.teams) if (team.id !== league.userTeamId) cpuGetUnderCap(league, team);
  weeklyTrades(league, rng);
  news(league, `The ${league.draftYear} Combine is done: measurables are in. Set your board.`);
}

export function startDraftStage(league: League) {
  league.phase = 'draft';
  startDraft(league);
  news(league, `The ${league.draftYear} NFL Draft is underway.`);
}

/** Draft finished: undrafted rookies become free agents. */
export function endDraftStage(league: League, rng: Rng) {
  if (!draftDone(league)) simDraft(league, rng, true);
  const mine = league.draft!.slots.filter((s) => s.playerId !== undefined && league.players[s.playerId!]?.teamId === league.userTeamId).length;
  finishDraft(league, rng);
  league.phase = 'udfa';
  news(league, `The draft is over${mine ? ` (you made ${mine} pick${mine > 1 ? 's' : ''})` : ''}. Sign undrafted rookies before camp.`);
}

/**
 * Training camp opens: CPU teams sign undrafted rookies, offseason progression and aging
 * run, CPU rosters are made legal and under the cap, and the new schedule is built.
 */
export function finishOffseason(league: League, rng: Rng) {
  const season = league.season;
  const user = league.userTeamId;
  cpuSignUdfas(league, rng);
  cpuLateSignings(league, rng);
  league.draft = null;
  league.fa = null;

  // Breakouts first (judged on last season), then progression and aging for everyone who played (rookies start fresh).
  offseasonBreakouts(league, rng, season - 1);
  for (const p of Object.values(league.players)) {
    if (p.retired || p.yearsPro === 0) continue;
    devTraitChange(p, season - 1, rng);
    const delta = progressPlayer(p, rng, league.settings.progressionSpeed * CONFIG.progression.speed * (p.age < CONFIG.progression.peakAge[p.pos] ? coachDevMult(league, p) : 1), season - 1);
    p.age++;
    const oldArch = updateArchetype(p);
    if (oldArch && p.teamId === user) news(league, `${p.pos} ${p.first} ${p.last} is now a ${p.archetype} (was ${oldArch}).`);
    if (p.teamId === user && Math.abs(delta) >= 4) news(league, `${p.pos} ${p.first} ${p.last} ${delta > 0 ? 'improved' : 'declined'} to ${p.ovr} OVR (${delta > 0 ? '+' : ''}${delta}).`);
  }

  const freeAgents = Object.values(league.players).filter((p) => p.teamId === null && !p.retired).sort((a, b) => b.ovr - a.ovr);
  for (const team of league.teams) cpuGetUnderCap(league, team);
  for (const team of rng.shuffle([...league.teams])) refillRoster(league, rng, team, freeAgents);
  for (const team of league.teams) {
    if (team.id !== user) {
      cutToMax(league, team);
      // Alternate cap cuts and minimum-salary refills until the roster is legal and under the cap.
      for (let i = 0; i < 6; i++) {
        getUnderCap(league, team, fillCost(league, team));
        refillRoster(league, rng, team, freeAgents);
        if (teamCapSpace(league, team) >= 0 || !league.settings.salaryCap) break;
      }
      team.depthAuto = true;
    }
    syncDepth(league, team);
    // CPU staffs install the schemes their new rosters fit best.
    if (team.id !== user) pickBestSchemes(league, team);
    else team.scheme ??= { off: 'Balanced', def: 'Balanced' };
  }

  // Keep saves small: forget unsigned free agents beyond the best 150 and retired nobodies.
  const pool = Object.values(league.players).filter((p) => p.teamId === null && !p.retired).sort((a, b) => b.ovr - a.ovr);
  for (const p of pool.slice(150)) delete league.players[p.id];
  for (const p of Object.values(league.players)) {
    if (p.teamId === null && !p.retired && p.age >= 34) (p.retired = true), (p.retiredSeason = season - 1);
    if (!p.retired) continue;
    const gp = Object.values(p.stats).reduce((s, l) => s + (l.gp ?? 0), 0);
    if (!p.real && gp < 48) delete league.players[p.id];
  }
  league.tradeBlock = league.tradeBlock.filter((id) => league.players[id]?.teamId === user);

  league.games = buildSchedule(season, league.prevDivRank, rng, league.nextGameId);
  league.nextGameId += league.games.length;
  league.preGames = buildPreseason(season, rng, league.nextGameId, 3);
  league.nextGameId += league.preGames.length;
  league.boxScores = {};
  league.playoffSeeds = null;
  league.draftOrder = null;
  league.phase = 'preseason';
  league.week = 1;
  for (const team of league.teams) if (team.depthAuto) autoDepth(league, team);
  news(league, `Welcome to ${season} training camp. Rookies have reported.`);
  startHoldouts(league, rng);
  for (const team of league.teams) syncDepth(league, team);
}

/** The user's expiring players handled the way a CPU team would (for Auto Re-sign and simming). */
export function autoResignUser(league: League) {
  autoResign(league, league.teams[league.userTeamId]);
}
