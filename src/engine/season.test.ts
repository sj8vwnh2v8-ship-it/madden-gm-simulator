import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { advance, simOffseason, simToEndOfRegularSeason, superBowlNumeral, canAdvance } from './season';
import { teamCapSpace, teamPlayers } from './contracts';
import { ROSTER_MINIMUMS } from './positions';
import { POSITIONS } from './types';
import { CONFIG } from '../config';

describe('season loop', () => {
  it('runs preseason -> 18 weeks -> playoffs -> next season, three times', () => {
    const league = createLeague(11, 5);
    for (let year = 0; year < 3; year++) {
      const season = league.season;
      expect(league.phase).toBe('preseason');
      simToEndOfRegularSeason(league);
      expect(league.phase).toBe('playoffs');
      expect(league.games.filter((g) => !g.round).every((g) => g.played)).toBe(true);
      // 12 seeded teams play on Wild Card weekend; the 1 seeds rest.
      expect(league.games.filter((g) => g.round === 'Wild Card').length).toBe(6);
      while (league.phase === 'playoffs') advance(league);
      expect(league.games.filter((g) => g.round === 'Divisional').length).toBe(4);
      expect(league.games.filter((g) => g.round === 'Conference').length).toBe(2);
      const sb = league.games.find((g) => g.round === 'Super Bowl')!;
      expect(sb.played).toBe(true);
      expect(league.teams[sb.home].conf).not.toBe(league.teams[sb.away].conf);
      expect(league.history.at(-1)!.season).toBe(season);
      expect(league.history.at(-1)!.champion).toBe(sb.hs! > sb.as! ? sb.home : sb.away);
      expect(league.phase).toBe('seasonEnd');
      simOffseason(league);
      expect(league.phase).toBe('preseason');
      expect(league.season).toBe(season + 1);
      expect(league.games.length).toBe(272);
      expect(league.preGames.length).toBe(48);

      // CPU teams are legal: 53 or fewer after the next preseason, minimums kept, under the cap.
      for (const t of league.teams) {
        if (t.id === league.userTeamId) continue;
        const roster = teamPlayers(league, t.id);
        expect(roster.length).toBeGreaterThanOrEqual(CONFIG.roster.minToPlay);
        for (const pos of POSITIONS) expect(roster.filter((p) => p.pos === pos).length).toBeGreaterThanOrEqual(ROSTER_MINIMUMS[pos]);
        expect(teamCapSpace(league, t)).toBeGreaterThanOrEqual(0);
      }
      expect(canAdvance(league) || teamPlayers(league, league.userTeamId).length > 53).toBe(true);
      for (const p of Object.values(league.players)) expect(p.injury).toBeNull();
    }
  });

  it('ages players and seats new rookies each offseason', () => {
    const league = createLeague(12, 0);
    const someone = Object.values(league.players).find((p) => p.teamId === 3 && p.age < 28)!;
    const age = someone.age;
    simToEndOfRegularSeason(league);
    while (league.phase !== 'seasonEnd') advance(league);
    simOffseason(league);
    if (!league.players[someone.id]?.retired) expect(league.players[someone.id].age).toBe(age + 1);
    const rookies = Object.values(league.players).filter((p) => p.yearsPro === 0 && p.teamId !== null);
    expect(rookies.length).toBeGreaterThan(32 * 5);
  });

  it('is deterministic from the seed', () => {
    const a = createLeague(77, 0);
    const b = createLeague(77, 0);
    for (let i = 0; i < 7; i++) advance(a), advance(b);
    expect(a.preGames.map((g) => [g.hs, g.as])).toEqual(b.preGames.map((g) => [g.hs, g.as]));
    expect(a.games.map((g) => [g.hs, g.as])).toEqual(b.games.map((g) => [g.hs, g.as]));
  });

  it('names the Super Bowl', () => {
    expect(superBowlNumeral(2025)).toBe('LX');
    expect(superBowlNumeral(2026)).toBe('LXI');
  });
});
