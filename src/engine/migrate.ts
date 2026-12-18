import { CONFIG } from '../config';
import { Rng } from './rng';
import { initialPotential } from './progression';
import { buildDraftClass } from './draft';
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
  league.version = CONFIG.saveVersion;
  return league;
}
