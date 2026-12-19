import { CONFIG } from '../config';
import { rollMedical } from './draftDepth';
import { rollGem, seedLeagueGems } from './breakout';
import { seedRivalries } from './rivalry';
import { seedCoaches } from './coaches';
import { Rng } from './rng';
import { initialPotential } from './progression';
import { buildDraftClass } from './draft';
import { ensurePicks } from './picks';
import { defaultScouting } from './scouting';
import { yearsLeft } from './contracts';
import { pickBestSchemes } from './schemes';
import type { League } from './types';

/**
 * Brings an older save up to the current format. Each step only fills in what that
 * version lacked, so saves from any earlier version load.
 */
export function migrateLeague(league: League): League {
  if ((league.version ?? 1) < 2) {
    // v2: hidden potential, preseason games and preseason stats.
    const rng = Rng.fromSeed((league.seed ^ 0x5eed) >>> 0);
    for (const p of Object.values(league.players)) {
      if (typeof p.pot !== 'number') p.pot = initialPotential(rng, p.ovr, p.age, p.dev);
      if (typeof p.potNoise !== 'number') p.potNoise = Math.max(-2, Math.min(2, rng.normal(0, 1)));
    }
    league.preGames ??= [];
  }
  if ((league.version ?? 1) < 3) {
    // v3: draft classes and the practice squad (older saves simply start with no practice squads).
    const rng = Rng.fromSeed((league.seed ^ 0xd4af7) >>> 0);
    league.draftYear ??= league.season + 1;
    if (!Array.isArray(league.draftClass)) league.draftClass = buildDraftClass(league, rng, league.draftYear);
  }
  if ((league.version ?? 1) < 4) {
    // v4: Phase 2 (trades, picks, re-signing, free agency, scouting, live draft).
    league.settings.tradeDeadline ??= true;
    league.settings.draftClassStrength ??= 0;
    league.picks ??= [];
    league.nextPickId ??= 1;
    league.draftOrder ??= null;
    league.draft ??= null;
    league.fa ??= null;
    league.scouting ??= defaultScouting(league.draftYear);
    league.trades ??= [];
    league.offers ??= [];
    league.nextOfferId ??= 1;
    league.tradeBlock ??= [];
    league.training ??= 'Balanced';
    league.tagged ??= {};
    ensurePicks(league);
  }
  if ((league.version ?? 1) < 5) {
    // v5: Phase 3 (IR, wear, coaches, morale, negotiations, awards, records, news kinds).
    league.settings.gmCanBeFired ??= true;
    league.settings.holdouts ??= true;
    league.settings.wearAndTear ??= true;
    league.coaches ??= {};
    league.nextCoachId ??= 1;
    league.approval ??= CONFIG.coaches.approval.start;
    league.hiredSeason ??= league.season;
    league.fired ??= null;
    league.records ??= { single: {}, career: {}, team: {} };
    league.negotiations ??= {};
    league.fantasy ??= null;
    if (!Object.keys(league.coaches).length) seedCoaches(league, Rng.fromSeed((league.seed ^ 0xc0ac4) >>> 0));
    for (const p of Object.values(league.players)) {
      p.ir ??= null;
      p.wear ??= 0;
    }
  }
  if ((league.version ?? 1) < 6) {
    // v6: holdouts only for 85+ stars near the end of a deal, and never by Team Players.
    const c = CONFIG.morale;
    for (const p of Object.values(league.players)) {
      if (!p.holdout) continue;
      const ok = p.contract && p.ovr >= c.holdoutMinOvr && yearsLeft(p.contract, league.season) <= c.holdoutMaxYearsLeft && p.contract.signedSeason < league.season - 1 && (c.holdoutChance[p.personality] ?? 0) > 0;
      if (!ok) {
        p.holdout = undefined;
        p.morale = Math.max(p.morale, 60);
      }
    }
  }
  if ((league.version ?? 1) < 7) {
    // v7: coaching schemes. Every team starts with the schemes its starters fit best.
    for (const team of league.teams) if (!team.scheme) pickBestSchemes(league, team);
  }
  if ((league.version ?? 1) < 8) {
    // v8: Hall of Fame. Players who retired before this version get the last season they played.
    for (const p of Object.values(league.players)) {
      if (!p.retired || p.retiredSeason !== undefined) continue;
      const played = Object.keys(p.stats).map(Number).filter((s) => (p.stats[s].gp ?? 0) > 0);
      p.retiredSeason = played.length ? Math.max(...played) : league.season - 1;
    }
  }
  if ((league.version ?? 1) < 9) {
    // v9: rivalries from real NFL history.
    if (!league.rivalries) seedRivalries(league);
  }
  if ((league.version ?? 1) < 10) {
    // v10: breakouts. Hidden gems for young players and the upcoming class (deterministic from the league seed).
    const rng = Rng.fromSeed((league.seed ^ 0xb7ea4) >>> 0);
    seedLeagueGems(league, rng);
    league.draftClass.forEach((p, i) => p.gem === undefined && rollGem(rng, p, i >= 100));
  }
  if ((league.version ?? 1) < 11) {
    // v11: medical red flags for the upcoming class.
    const rng = Rng.fromSeed((league.seed ^ 0x3ed1c) >>> 0);
    for (const p of league.draftClass) if (!p.medical) rollMedical(rng, p);
  }
  league.version = CONFIG.saveVersion;
  return league;
}
