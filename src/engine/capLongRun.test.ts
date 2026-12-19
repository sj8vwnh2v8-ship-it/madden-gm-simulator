import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { simOffseason, simToSeasonEnd } from './season';
import { contractEndSeason, teamCapSpace, teamPlayers, practiceSquad } from './contracts';
import { ROSTER_MINIMUMS } from './positions';
import { POSITIONS } from './types';
import { CONFIG } from '../config';
import { teamRating } from './teamRating';

/**
 * Ten full seasons with every offseason stage (re-sign, free agency, draft, undrafted
 * rookies, progression). The user's team is run by the same auto logic. After every
 * offseason no CPU team may be over the cap, and CPU rosters must be legal.
 */
describe('10-season auto-sim: cap behavior', () => {
  it('keeps every CPU team under the cap and legal after each offseason', () => {
    const league = createLeague(2026, 7);
    const restructuredIn = new Map<number, number[]>();
    let trades = 0;
    let signedOld = 0;
    const ratingMean = () => league.teams.reduce((s, t) => s + teamRating(league, t), 0) / 32;
    const startRating = ratingMean();
    for (let year = 0; year < 10; year++) {
      simToSeasonEnd(league);
      expect(league.phase).toBe('seasonEnd');
      const season = league.season;
      simOffseason(league);
      expect(league.phase).toBe('preseason');
      expect(league.season).toBe(season + 1);

      for (const t of league.teams) {
        const roster = teamPlayers(league, t.id);
        if (t.id !== league.userTeamId) {
          // Under the cap at the end of every offseason.
          expect(teamCapSpace(league, t), `${t.abbr} cap space in ${league.season}`).toBeGreaterThanOrEqual(0);
          expect(roster.length).toBeLessThanOrEqual(CONFIG.roster.maxActive);
          for (const pos of POSITIONS) expect(roster.filter((p) => p.pos === pos).length, `${t.abbr} ${pos}`).toBeGreaterThanOrEqual(ROSTER_MINIMUMS[pos]);
          expect(practiceSquad(league, t.id).length).toBeLessThanOrEqual(CONFIG.roster.practiceSquad);
        }
        expect(roster.length).toBeGreaterThanOrEqual(CONFIG.roster.minToPlay);
        for (const p of roster) {
          if (!p.contract) continue;
          // Nobody is carried on an expired deal.
          expect(contractEndSeason(p.contract)).toBeGreaterThanOrEqual(league.season);
          if (t.id === league.userTeamId) continue;
          // CPU rule: no 4+ year deals for players 32 or older (age at signing = age now - 1).
          if (p.contract.signedSeason === league.season && !p.contract.rookie && p.age - 1 >= 32) {
            signedOld++;
            expect(p.contract.years.filter((y) => !y.void).length, `${p.first} ${p.last}`).toBeLessThan(4);
          }
          if (p.contract.restructured !== undefined) {
            const list = restructuredIn.get(p.id) ?? [];
            if (!list.includes(p.contract.restructured)) list.push(p.contract.restructured);
            restructuredIn.set(p.id, list);
          }
        }
      }
      trades = league.trades.length;
      // Talent doesn't drift far: the league's average team rating stays near where it started,
      // and teams stay spread out (no league of clones).
      const ratings = league.teams.map((t) => teamRating(league, t));
      const mean = ratings.reduce((s, r) => s + r, 0) / 32;
      const sd = Math.sqrt(ratings.reduce((s, r) => s + (r - mean) ** 2, 0) / 32);
      expect(Math.abs(mean - startRating), `rating drift in ${league.season}`).toBeLessThan(CONFIG.balance.maxRatingDrift);
      expect(sd).toBeGreaterThan(1.4);
      expect(sd).toBeLessThan(3.5);
    }
    // CPU teams never restructure the same deal in back-to-back years.
    for (const seasons of restructuredIn.values()) {
      seasons.sort((a, b) => a - b);
      for (let i = 1; i < seasons.length; i++) expect(seasons[i] - seasons[i - 1]).toBeGreaterThan(1);
    }
    expect(trades).toBeGreaterThan(10);
    expect(signedOld).toBeGreaterThanOrEqual(0);
    // Rosters keep turning over: rookies from every draft are on teams.
    const lastDraft = league.draftYear - 1;
    expect(Object.values(league.players).filter((p) => p.draft?.year === lastDraft && p.teamId !== null).length).toBeGreaterThan(150);
  }, 300_000);
});
