import { CONFIG } from '../config';
import { postNews } from './news';
import type { ContractTerms } from './contracts';
import { acceptsResign, extendPlayer, isExpiring, resignAsk, resignGap, resignPlayer, securityMult, wantsToTestMarket, type Result } from './offseason';
import { agentStyle, seasonFreeze } from './contractMarket';
import { preferredYears } from './freeAgency';
import type { League, Negotiation, Player } from './types';

type Terms = Omit<ContractTerms, 'startSeason'>;

/**
 * Contract talks with the user's players. Each player starts with Patience (by personality and
 * morale). Every offer below what he needs costs Patience; insulting offers cost double. At zero
 * he stops talking for the season: an expiring player heads to free agency.
 */
export function negotiation(league: League, p: Player): Negotiation {
  const n = league.negotiations[p.id];
  if (n && n.season === league.season) return n;
  const c = CONFIG.negotiation;
  const agent = CONFIG.contractMarket.agentPatience[agentStyle(p)] ?? 0;
  const start = Math.round(Math.max(20, Math.min(100, (c.patience[p.personality] ?? 80) + agent + (p.morale - 50) * c.moraleSwing)));
  return { season: league.season, patience: start, offers: 0, walked: false };
}

/** 0-100: how close an offer is to what he needs (97+ = he signs). */
export function interest(league: League, p: Player, terms: Terms): number {
  const { need, value } = resignGap(league, p, terms);
  if (need <= 0) return 100;
  const ratio = value / need;
  // 75% of his number reads as 0 interest, his number (minus the 3% give) as 97.
  return Math.round(Math.max(0, Math.min(100, ((ratio - CONFIG.negotiation.lowball) / (0.97 - CONFIG.negotiation.lowball)) * 97)));
}

/** Patience an offer would cost if he says no. */
export function patienceCost(league: League, p: Player, terms: Terms): number {
  const c = CONFIG.negotiation;
  const { need, value } = resignGap(league, p, terms);
  const short = Math.max(0, 1 - value / need);
  const cost = c.costBase + c.costPerGap * short;
  return Math.round(value / need < c.lowball ? cost * 2 : cost);
}

const RESPONSES = {
  close: ['We\'re close. Just a little more.', 'That\'s almost there.'],
  gap: ['That\'s not what I\'m worth.', 'We\'re still apart on money.', 'My agent says no.'],
  insult: ['Is this a joke?', 'That offer is insulting.', 'Don\'t waste my time.'],
};

/** Makes an offer: a re-sign for an expiring player, otherwise an extension. */
/** answer: 'accept' = signed; 'decline' = he said no; 'blocked' = a rule stopped it (cap, talks over, wants free agency). */
export function makeOffer(league: League, p: Player, terms: Terms): Result & { negotiation: Negotiation; answer: 'accept' | 'decline' | 'blocked' } {
  const n = negotiation(league, p);
  league.negotiations[p.id] = n;
  if (n.walked) return { ok: false, msg: `${p.first} ${p.last} has stopped negotiating until next season.`, negotiation: n, answer: 'blocked' };
  const expiring = isExpiring(league, p);
  if (!expiring && seasonFreeze(league, p)) return { ok: false, msg: `${p.first} ${p.last} won't talk about a new deal during the season. Try again after the season.`, negotiation: n, answer: 'blocked' };
  if (expiring && wantsToTestMarket(league, p)) return { ok: false, msg: `${p.first} ${p.last} wants to test free agency. Tag him to keep him.`, negotiation: n, answer: 'blocked' };
  const check = acceptsResign(league, p, { ...terms, startSeason: league.season });
  n.offers++;
  if (check.ok) {
    const r = expiring ? resignPlayer(league, p, terms) : extendPlayer(league, p, terms);
    if (r.ok) {
      delete league.negotiations[p.id];
      p.morale = Math.min(100, p.morale + 5);
    }
    return { ...r, negotiation: n, answer: r.ok ? 'accept' : 'blocked' };
  }
  const i = interest(league, p, terms);
  const cost = patienceCost(league, p, terms);
  n.patience = Math.max(0, n.patience - cost);
  const pool = i >= 80 ? RESPONSES.close : i > 0 ? RESPONSES.gap : RESPONSES.insult;
  n.last = pool[n.offers % pool.length];
  if (i <= 0) p.morale = Math.max(0, p.morale - 4);
  n.counter = i > 0 ? counterOffer(league, p, terms) : undefined;
  if (n.patience <= 0) {
    n.walked = true;
    p.morale = Math.max(0, p.morale - 8);
    n.last = expiring ? 'We\'re done. I\'ll see what the market says.' : 'We\'re done talking this year.';
    postNews(league, { season: league.season, week: league.week, kind: 'contract', team: p.teamId ?? undefined, text: `${p.pos} ${p.first} ${p.last} breaks off contract talks.` });
  }
  return { ok: false, msg: `${check.msg} (${n.last})`, negotiation: n, answer: 'decline' };
}

/**
 * His agent's counter: his preferred length with the bonus and guarantees you offered,
 * priced at his number (hardball agents a bit above, friendly ones a bit below; always one he signs).
 */
export function counterOffer(league: League, p: Player, offered: Terms): NonNullable<Negotiation['counter']> {
  const ask = resignAsk(league, p);
  const years = preferredYears(p);
  const base = { years, bonusPct: offered.bonusPct, gtdYears: Math.min(offered.gtdYears, years) };
  const target = ask.apy * (CONFIG.contractMarket.agentCounter[agentStyle(p)] ?? 1);
  let apy = Math.ceil(target / securityMult(ask, { ...base, apy: 0 }) / 5) * 5;
  // Never counter below what he'd actually accept.
  while (resignGap(league, p, { ...base, apy }).value < resignGap(league, p, { ...base, apy }).need * 0.97) apy += 5;
  return { ...base, apy };
}
