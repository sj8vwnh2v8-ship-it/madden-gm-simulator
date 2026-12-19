import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { simToEndOfRegularSeason } from './season';
import { simulateGame } from './sim';
import { Rng } from './rng';
import type { Game } from './types';

describe('game sim targets', () => {
  const league = createLeague(2026, 0);
  league.settings.injuries = true;
  const t0 = performance.now();
  simToEndOfRegularSeason(league);
  const seasonMs = performance.now() - t0;
  const games = league.games.filter((g) => g.played && !g.round);
  const boxes = games.map((g) => league.boxScores[g.id]);
  const sides = boxes.flatMap((b) => [b.team.home, b.team.away]);
  const mean = (f: (t: (typeof sides)[number]) => number) => sides.reduce((s, t) => s + f(t), 0) / sides.length;

  it('plays all 272 regular season games', () => {
    expect(games.length).toBe(272);
  });

  it('averages about 21-24 points per team per game', () => {
    const ppg = games.reduce((s, g) => s + g.hs! + g.as!, 0) / (games.length * 2);
    expect(ppg).toBeGreaterThanOrEqual(20.5);
    expect(ppg).toBeLessThanOrEqual(24.5);
  });

  it('averages about 330 total yards with a realistic pass/run split', () => {
    const yds = mean((t) => t.yards);
    expect(yds).toBeGreaterThan(300);
    expect(yds).toBeLessThan(365);
    const passShare = mean((t) => t.passAtt + t.sacked) / mean((t) => t.passAtt + t.sacked + t.rushAtt);
    expect(passShare).toBeGreaterThan(0.52);
    expect(passShare).toBeLessThan(0.64);
    const cmp = mean((t) => t.passCmp) / mean((t) => t.passAtt);
    expect(cmp).toBeGreaterThan(0.6);
    expect(cmp).toBeLessThan(0.69);
  });

  it('produces sacks, turnovers and injuries at NFL-like rates', () => {
    const sacks = mean((t) => t.sacked);
    expect(sacks).toBeGreaterThan(1.8);
    expect(sacks).toBeLessThan(3.4);
    const to = mean((t) => t.turnovers);
    expect(to).toBeGreaterThan(0.9);
    expect(to).toBeLessThan(1.7);
    const inj = boxes.reduce((s, b) => s + b.injuries.length, 0) / boxes.length;
    expect(inj).toBeGreaterThan(2);
    expect(inj).toBeLessThan(9);
  });

  it('box score player lines add up to team totals', () => {
    for (const g of games.slice(0, 30)) {
      const b = league.boxScores[g.id];
      let pts = 0;
      const away = new Set(b.awayIds);
      for (const [pid, line] of Object.entries(b.players)) {
        // Lines belong to the side the player was on that day (he may have been traded since).
        if (away.has(Number(pid))) continue;
        pts += 6 * ((line.rtd ?? 0) + (line.rectd ?? 0) + (line.dtd ?? 0)) + 3 * (line.fgm ?? 0) + (line.xpm ?? 0);
      }
      // Two-point tries, safeties and return TDs are not on player lines, so allow a small gap.
      expect(Math.abs(pts - g.hs!)).toBeLessThanOrEqual(10);
    }
  });

  it('sims a full season in a few seconds', () => {
    expect(seasonMs).toBeLessThan(5000);
  });
});

describe('roster strength', () => {
  it('home teams win a bit more than half between even teams', () => {
    const league = createLeague(100, 0);
    league.settings.injuries = false;
    const rng = Rng.fromSeed(9);
    let homeWins = 0;
    const n = 1500;
    for (let i = 0; i < n; i++) {
      const g: Game = { id: 300000 + i, season: 2026, week: 1, home: i % 2 ? 4 : 5, away: i % 2 ? 5 : 4, played: false };
      simulateGame(league, g, rng);
      homeWins += g.hs! > g.as! ? 1 : g.hs === g.as ? 0.5 : 0;
    }
    expect(homeWins / n).toBeGreaterThan(0.48);
    expect(homeWins / n).toBeLessThan(0.62);
  });
});
