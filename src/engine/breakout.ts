import { CONFIG } from '../config';
import { computeOvr } from './ratings';
import { shiftAttrsToOvr } from './editPlayer';
import { postNews } from './news';
import type { Rng } from './rng';
import type { League, Player, Pos, StatLine } from './types';

const TIERS: Player['dev'][] = ['Normal', 'Star', 'Superstar', 'X-Factor'];

/**
 * Hidden gems: a few prospects (more often the ones nobody rates) carry extra ceiling that no
 * scout or team can see. Nearly every prospect stays as rated; a few become Tom Brady.
 */
export function rollGem(rng: Rng, p: Player, lateRound: boolean, mult = 1) {
  const c = CONFIG.breakout;
  const chance = c.gemChance * (lateRound ? c.lateRoundGemMult : 1) * mult;
  if (!rng.chance(chance)) return;
  p.gem = rng.chance(c.goatShare) ? rng.int(c.goatGem[0], c.goatGem[1]) : rng.int(c.gem[0], c.gem[1]);
}

/** Young players already in the league can be late bloomers too. */
export function seedLeagueGems(league: League, rng: Rng) {
  for (const p of Object.values(league.players))
    if (!p.retired && p.yearsPro <= 3 && p.age <= 25 && p.gem === undefined && p.breakout === undefined) rollGem(rng, p, p.ovr < 70, CONFIG.breakout.existingGemShare);
}

/** Rare once-in-a-generation prospect: everyone can see it coming. */
export function makeGenerational(rng: Rng, p: Player) {
  const c = CONFIG.breakout;
  p.generational = true;
  p.dev = 'X-Factor';
  p.pot = rng.int(c.generationalPot[0], c.generationalPot[1]);
  const ovr = Math.max(p.ovr, rng.int(c.generationalOvr[0], c.generationalOvr[1]));
  p.attrs = shiftAttrsToOvr(p.pos, p.attrs, ovr);
  p.ovr = computeOvr(p.pos, p.attrs);
}

/** How productive a season line is for his position (rough, for ranking players against each other). */
export function production(pos: Pos, l: StatLine | undefined): number {
  if (!l) return 0;
  const g = (k: keyof StatLine) => l[k] ?? 0;
  switch (pos) {
    case 'QB':
      return g('py') + 20 * g('ptd') - 45 * g('pint') + g('ry') + 20 * g('rtd');
    case 'HB':
    case 'FB':
      return g('ry') + g('recy') + 60 * (g('rtd') + g('rectd'));
    case 'WR':
    case 'TE':
      return g('recy') + 60 * g('rectd') + 3 * g('rec');
    case 'LE':
    case 'RE':
    case 'DT':
    case 'LOLB':
    case 'ROLB':
    case 'MLB':
      return 70 * g('sacks') + 6 * g('tk') + 40 * g('ff');
    case 'CB':
    case 'FS':
    case 'SS':
      return 80 * g('dint') + 20 * g('pd') + 4 * g('tk');
    default:
      return 0; // linemen and specialists are judged by rating
  }
}

/**
 * Players clearly outplaying their rating: top 10% at the position in production this season
 * while rated outside the top third (the JSN case).
 */
export function outplaying(league: League, season: number): Set<number> {
  const c = CONFIG.breakout;
  const out = new Set<number>();
  const byPos = new Map<Pos, Player[]>();
  for (const p of Object.values(league.players)) {
    if (p.retired || p.teamId === null || p.ps || (p.stats[season]?.gs ?? 0) < c.minStarts) continue;
    if (!byPos.has(p.pos)) byPos.set(p.pos, []);
    byPos.get(p.pos)!.push(p);
  }
  for (const [pos, ps] of byPos) {
    if (ps.length < 8 || ps.every((p) => production(pos, p.stats[season]) === 0)) continue;
    const byProd = [...ps].sort((a, b) => production(pos, b.stats[season]) - production(pos, a.stats[season]));
    const byOvr = [...ps].sort((a, b) => b.ovr - a.ovr);
    const topProd = new Set(byProd.slice(0, Math.max(1, Math.round(ps.length * c.topProductionShare))).map((p) => p.id));
    const ovrRank = new Map(byOvr.map((p, i) => [p.id, i / ps.length]));
    for (const id of topProd) if ((ovrRank.get(id) ?? 0) >= c.ratedOutsideShare) out.add(id);
  }
  return out;
}

function eligible(p: Player): boolean {
  const c = CONFIG.breakout;
  return !p.retired && p.teamId !== null && p.breakout === undefined && (p.ovr >= c.minOvr || !!p.gem) && p.age <= c.maxAge && p.yearsPro <= c.maxYearsPro && !['K', 'P', 'LS'].includes(p.pos);
}

/** Chance he breaks out over a full year (offseason roll); in-season weeks share a slice of it. */
export function breakoutChance(p: Player, outplay: boolean): number {
  const c = CONFIG.breakout;
  if (!eligible(p)) return 0;
  let chance = c.baseChance;
  if (p.gem && p.yearsPro >= 1) chance += c.gemChance1;
  if (outplay) chance += c.outplayChance;
  return Math.min(0.9, chance);
}

/** The jump: a big rise now, a higher ceiling, and a better dev trait. */
export function breakOut(league: League, p: Player, rng: Rng, season: number, inSeason: boolean) {
  const c = CONFIG.breakout;
  const before = p.ovr;
  const gem = p.gem ?? 0;
  const jump = gem ? Math.round(gem * c.gemJumpShare) + rng.int(0, 2) : rng.int(c.jump[0], c.jump[1]);
  const target = Math.min(99, before + jump);
  p.attrs = shiftAttrsToOvr(p.pos, p.attrs, target);
  p.ovr = computeOvr(p.pos, p.attrs);
  p.pot = Math.min(99, Math.max(p.pot + gem, p.ovr + rng.int(c.extraCeiling[0], c.extraCeiling[1])));
  const tiers = gem >= c.goatGem[0] ? 2 : 1;
  p.dev = TIERS[Math.min(3, TIERS.indexOf(p.dev) + tiers)];
  p.devHistory = season;
  p.gem = undefined;
  p.breakout = season;
  p.morale = Math.min(100, p.morale + 10);
  const team = p.teamId !== null ? league.teams[p.teamId] : null;
  const how = p.draft ? `${p.draft.round === 1 ? 'a first-round pick' : `a round ${p.draft.round} pick`}` : 'undrafted';
  postNews(league, {
    season,
    week: league.week,
    kind: 'general',
    team: p.teamId ?? undefined,
    text: `Breakout${inSeason ? '' : ' offseason'}: ${team ? `${team.abbr} ` : ''}${p.pos} ${p.first} ${p.last} (${how}) jumps from ${before} to ${p.ovr} OVR and is now a ${p.dev}${gem >= c.goatGem[0] ? '. Nobody saw this coming.' : '.'}`,
  });
}

/** Offseason: each eligible player gets one roll for the year (call before aging). */
export function offseasonBreakouts(league: League, rng: Rng, season: number): Player[] {
  const out: Player[] = [];
  const hot = outplaying(league, season);
  for (const p of Object.values(league.players)) {
    const chance = breakoutChance(p, hot.has(p.id)) * (1 - CONFIG.breakout.inSeasonShare);
    if (chance > 0 && rng.chance(chance)) {
      breakOut(league, p, rng, league.season, false);
      out.push(p);
    }
  }
  return out;
}

/** During the season (Weeks 6-15): starters who are outplaying their rating, or hidden gems getting their shot. */
export function weeklyBreakouts(league: League, rng: Rng, week: number): Player[] {
  const c = CONFIG.breakout;
  if (week < c.inSeasonWeeks[0] || week > c.inSeasonWeeks[1]) return [];
  const span = c.inSeasonWeeks[1] - c.inSeasonWeeks[0] + 1;
  const hot = outplaying(league, league.season);
  const out: Player[] = [];
  for (const p of Object.values(league.players)) {
    if ((p.stats[league.season]?.gs ?? 0) < c.minStarts) continue;
    const chance = (breakoutChance(p, hot.has(p.id)) * c.inSeasonShare) / span;
    if (chance > 0 && rng.chance(chance)) {
      breakOut(league, p, rng, league.season, true);
      out.push(p);
    }
  }
  return out;
}
