import { CONFIG } from '../config';
import { postNews } from './news';
import { Rng } from './rng';
import { capHit, marketApy, teamPlayers, yearsLeft } from './contracts';
import { STARTERS } from './positions';
import { computeRecords } from './standings';
import { coachMoraleBonus } from './coaches';
import { canExtend, extendPlayer, resignAsk } from './offseason';
import type { League, Player } from './types';

// ---------------------------------------------------------------------------
// Morale: winning, playing time, pay, the head coach and personality
// ---------------------------------------------------------------------------

const VOLATILITY: Record<string, number> = { 'Team Player': 0.6, Leader: 0.7, Steady: 0.5, Competitor: 1.1, Mercenary: 1, Diva: 1.4 };

function isStarter(league: League, p: Player): boolean {
  const t = league.teams[p.teamId!];
  const slot = (t.depth[p.pos] ?? []).indexOf(p.id);
  return slot >= 0 && slot < Math.max(1, STARTERS[p.pos]);
}

/** Is he paid well below what he's worth? (cap hit under a share of his market value) */
export function isUnderpaid(league: League, p: Player): boolean {
  if (!p.contract) return false;
  const market = marketApy(p.pos, p.ovr, p.age, p.yearsPro);
  return capHit(p, league.season) < market * CONFIG.morale.holdoutPayShare;
}

/** The morale a player is drifting toward right now. */
export function moraleTarget(league: League, p: Player, winPct: number): number {
  const c = CONFIG.morale;
  const vol = VOLATILITY[p.personality] ?? 1;
  let t = c.base + c.winWeight * (winPct - 0.5) * (p.personality === 'Competitor' ? 1.4 : 1);
  const starter = isStarter(league, p);
  if (starter) t += c.starterBonus;
  else if (p.ovr >= 75 && p.age >= 24) t -= c.benchPenalty * vol;
  if (p.yearsPro >= 3 && p.ovr >= 78 && isUnderpaid(league, p)) t -= c.underpaidPenalty * (p.personality === 'Mercenary' || p.personality === 'Diva' ? 1.4 : 1);
  t += coachMoraleBonus(league, p.teamId!);
  if (p.personality === 'Team Player' || p.personality === 'Leader') t += 6;
  return Math.max(5, Math.min(99, t));
}

/** Weekly morale update for every rostered player, then trade demands and holdout resolution. */
export function weeklyMorale(league: League, rng: Rng) {
  const c = CONFIG.morale;
  const recs = computeRecords(league);
  for (const team of league.teams) {
    const r = recs.get(team.id);
    const gp = r ? r.w + r.l + r.t : 0;
    const winPct = gp ? (r!.w + r!.t / 2) / gp : 0.5;
    for (const p of teamPlayers(league, team.id)) {
      const target = moraleTarget(league, p, winPct);
      p.morale = Math.round(Math.max(0, Math.min(100, p.morale + (target - p.morale) * c.drift + rng.normal(0, 1.5))));
      if (p.demand && p.morale >= 45) {
        p.demand = undefined;
        if (team.id === league.userTeamId) postNews(league, { season: league.season, week: league.week, kind: 'morale', team: team.id, text: `${p.pos} ${p.first} ${p.last} rescinds his trade request.` });
      }
      if (league.settings.holdouts === false || p.demand || league.phase !== 'regular' || league.week > 9) continue;
      if (p.morale < c.demandBelow && p.ovr >= c.demandMinOvr && rng.chance((c.demandChance[p.personality] ?? 0.05) * 0.5)) {
        p.demand = league.season;
        postNews(league, { season: league.season, week: league.week, kind: 'morale', team: team.id, text: `${team.abbr} ${p.pos} ${p.first} ${p.last} (${p.ovr}) requests a trade (morale ${p.morale}).` });
      }
    }
  }
  resolveHoldouts(league, rng);
}

// ---------------------------------------------------------------------------
// Holdouts: underpaid stars who skip camp until they get a new deal (or give up)
// ---------------------------------------------------------------------------

/** At the start of training camp, underpaid veterans may hold out. */
export function startHoldouts(league: League, rng: Rng) {
  if (league.settings.holdouts === false) return;
  const c = CONFIG.morale;
  for (const team of league.teams) {
    for (const p of teamPlayers(league, team.id)) {
      if (p.ovr < c.holdoutMinOvr || p.yearsPro < 3 || !p.contract || p.contract.tag || !isUnderpaid(league, p)) continue;
      // Players hold out for a new deal near the end of the current one, not right after signing it.
      if (yearsLeft(p.contract, league.season) > c.holdoutMaxYearsLeft || p.contract.signedSeason >= league.season - 1) continue;
      const chance = (c.holdoutChance[p.personality] ?? 0.1) * (p.morale < 50 ? 1.5 : 1);
      if (!rng.chance(chance)) continue;
      p.holdout = league.season;
      p.morale = Math.min(p.morale, 40);
      postNews(league, { season: league.season, week: 0, kind: 'contract', team: team.id, text: `${team.abbr} ${p.pos} ${p.first} ${p.last} holds out of training camp, looking for a new contract.` });
    }
  }
}

/** Each week a holdout may report; CPU teams often settle with an extension. */
function resolveHoldouts(league: League, rng: Rng) {
  const c = CONFIG.morale;
  for (const p of Object.values(league.players)) {
    if (!p.holdout || p.teamId === null) continue;
    const team = league.teams[p.teamId];
    if (team.id !== league.userTeamId && rng.chance(0.35) && canExtend(league, p)) {
      const ask = resignAsk(league, p);
      if (extendPlayer(league, p, ask).ok) {
        postNews(league, { season: league.season, week: league.week, kind: 'contract', team: team.id, text: `${team.abbr} end ${p.first} ${p.last}'s holdout with an extension.` });
        continue;
      }
    }
    const chance = c.reportChance * (league.phase === 'regular' ? 1.3 : 0.8) * (p.personality === 'Diva' ? 0.6 : 1);
    if (rng.chance(chance)) {
      p.holdout = undefined;
      p.morale = Math.max(5, p.morale - 8);
      postNews(league, { season: league.season, week: league.week, kind: 'contract', team: team.id, text: `${team.abbr} ${p.pos} ${p.first} ${p.last} ends his holdout and reports.` });
    }
  }
}

export function moraleLabel(m: number): string {
  return m >= 80 ? 'Happy' : m >= 60 ? 'Content' : m >= 40 ? 'Uneasy' : m >= 22 ? 'Unhappy' : 'Miserable';
}
