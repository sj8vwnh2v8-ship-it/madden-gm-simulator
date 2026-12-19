import { CONFIG } from '../config';
import { collegeRegion, teamInfo } from '../data/teams';
import { contractApy, contractEndSeason } from './contracts';
import type { League, Player, Pos } from './types';

export type AgentStyle = 'Hardball' | 'Standard' | 'Friendly';

/** Deterministic 0..1 roll per player and purpose (no save field needed). */
function roll(id: number, salt: number): number {
  let h = Math.imul(id ^ 0x2545f491, 0x9e3779b1);
  h ^= Math.imul(salt | 0, 0x85ebca77);
  h ^= h >>> 15;
  h = Math.imul(h, 0xc2b2ae3d);
  h ^= h >>> 13;
  h = Math.imul(h, 0x27d4eb2f);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** His agent's negotiating style. Mercenaries and Divas hire hardball agents twice as often. */
export function agentStyle(p: Player): AgentStyle {
  const c = CONFIG.contractMarket;
  const w = { ...c.agentWeights };
  if (c.hardballPersonalities.includes(p.personality)) w.Hardball *= 2;
  const total = Object.values(w).reduce((s, x) => s + x, 0);
  let r = roll(p.id, 7) * total;
  for (const k of ['Hardball', 'Standard', 'Friendly'] as AgentStyle[]) {
    r -= w[k];
    if (r < 0) return k;
  }
  return 'Standard';
}

export const AGENT_TEXT: Record<AgentStyle, string> = {
  Hardball: 'asks more, counters high and runs out of patience fast',
  Standard: 'asks for market value',
  Friendly: 'asks a little less and gives you more chances',
};

/** Straight seasons with his current team (seasons played since the league started). */
export function seasonsWithTeam(league: League, p: Player): number {
  if (p.teamId === null || !p.statTeams) return 0;
  let n = 0;
  for (let s = league.season - 1; s >= league.season - 20; s--) {
    const t = p.statTeams[s];
    if (!t || t[t.length - 1] !== p.teamId) break;
    n++;
  }
  return n;
}

export interface AskFactor {
  label: string;
  mult: number;
}

/**
 * Re-sign factors beyond personality and morale: his agent, a hometown discount
 * (team near his college) and a loyalty discount after years with the team.
 */
export function askFactors(league: League, p: Player): AskFactor[] {
  const c = CONFIG.contractMarket;
  const out: AskFactor[] = [];
  const agent = agentStyle(p);
  if (agent !== 'Standard') out.push({ label: `${agent} agent`, mult: c.agentAsk[agent] });
  if (p.teamId !== null && p.personality !== 'Mercenary') {
    const team = league.teams[p.teamId];
    if (team && collegeRegion(p.college) === teamInfo(team.abbr).region && p.college)
      out.push({ label: `Hometown (${p.college})`, mult: 1 - c.homeRegionDiscount });
    if (['Team Player', 'Leader', 'Steady'].includes(p.personality) && seasonsWithTeam(league, p) >= c.loyaltySeasons)
      out.push({ label: `Loyal (${seasonsWithTeam(league, p)} seasons here)`, mult: 1 - c.loyaltyDiscount });
  }
  return out;
}

export function askMultiplier(league: League, p: Player): number {
  return askFactors(league, p).reduce((m, f) => m * f.mult, 1);
}

/** He won't discuss an extension during the regular season (unless he's holding out or demanding a deal). */
export function seasonFreeze(league: League, p: Player): boolean {
  if (league.phase !== 'regular' || p.holdout || p.demand) return false;
  return roll(p.id, league.season * 13 + 3) < (CONFIG.contractMarket.inSeasonFreeze[p.personality] ?? 0.2);
}

export interface Comparable {
  id: number;
  name: string;
  teamId: number;
  ovr: number;
  age: number;
  apy: number;
  years: number;
  signed: number;
}

/** Veteran deals (no rookie deals or tags) at a position, closest in overall to this player. */
export function comparableDeals(league: League, p: Player, n = CONFIG.contractMarket.comparables): Comparable[] {
  return veteranDeals(league, p.pos)
    .filter((x) => x.id !== p.id)
    .sort((a, b) => Math.abs(a.ovr - p.ovr) - Math.abs(b.ovr - p.ovr) || b.signed - a.signed)
    .slice(0, n)
    .sort((a, b) => b.apy - a.apy);
}

function veteranDeals(league: League, pos: Pos): Comparable[] {
  const out: Comparable[] = [];
  for (const x of Object.values(league.players)) {
    if (x.pos !== pos || x.teamId === null || x.ps || !x.contract || x.contract.tag || x.contract.tender) continue;
    // Rookie deals (flagged, or signed in his draft year) aren't market comparables.
    if (x.contract.rookie || x.contract.signedSeason <= league.season - x.yearsPro) continue;
    if (contractEndSeason(x.contract) < league.season) continue;
    out.push({
      id: x.id,
      name: `${x.first[0]}. ${x.last}`,
      teamId: x.teamId,
      ovr: x.ovr,
      age: x.age,
      apy: contractApy(x.contract),
      years: x.contract.years.filter((y) => !y.void).length,
      signed: x.contract.signedSeason,
    });
  }
  return out;
}

/** Where this per-year salary would rank at his position (1 = highest paid), out of how many veteran deals. */
export function marketRank(league: League, p: Player, apy: number): { rank: number; of: number } {
  const deals = veteranDeals(league, p.pos).filter((x) => x.id !== p.id);
  return { rank: deals.filter((x) => x.apy > apy).length + 1, of: deals.length + 1 };
}
