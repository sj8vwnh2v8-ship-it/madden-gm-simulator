import { describe, expect, it } from 'vitest';
import { createLeague } from './league';
import { advance, simOptions, simToWeek, withRng } from './season';
import { teamPlayers } from './contracts';
import { evaluateTrade, executeTrade, tradeContext, playerValueFor, validateTrade, counterOffer } from './trade';
import { teamPicks } from './picks';
import { offseasonStage } from './offseason';
import { applyTag, canTag, expiringPlayers, tagAmount } from './offseason';
import { frenzyHour } from './freeAgency';
import { CONFIG } from '../config';

describe('Sim menu', () => {
  it('offers Week 6, Week 12, Playoffs and Offseason in the preseason, and Sim to Offseason lands on Re-Sign Players', () => {
    const league = createLeague(11, 3);
    const keys = simOptions(league).map((o) => o.label);
    expect(keys).toEqual(expect.arrayContaining(['Sim to Week 6', 'Sim to Week 12', 'Sim to Playoffs', 'Sim to Offseason']));
    simToWeek(league, 6);
    expect(league.phase).toBe('regular');
    expect(league.week).toBe(6);
    expect(simOptions(league).map((o) => o.label)).not.toContain('Sim to Week 6');
    simOptions(league).find((o) => o.label === 'Sim to Offseason')!.run(league);
    expect(league.phase).toBe('resign');
    expect(offseasonStage(league)).toBe(1);
    // Offseason jumps.
    simOptions(league).find((o) => o.label === 'Sim to the Draft')!.run(league);
    expect(league.phase).toBe('draft');
    expect(offseasonStage(league)).toBe(6);
  });
});

describe('Trades', () => {
  it('values stars above backups and rejects lopsided deals, accepts overpays', () => {
    const league = createLeague(12, 0);
    const ctx = tradeContext(league);
    const cpu = 5;
    const theirs = teamPlayers(league, cpu).sort((a, b) => b.ovr - a.ovr);
    const star = theirs.find((p) => p.pos !== 'QB')!;
    const backup = theirs.filter((p) => !['K', 'P', 'LS'].includes(p.pos)).at(-1)!; // specialists can't go below the minimum
    expect(playerValueFor(ctx, star, 0)).toBeGreaterThan(playerValueFor(ctx, backup, 0));
    const mineBackup = teamPlayers(league, 0).sort((a, b) => a.ovr - b.ovr)[0];
    const lopsided = evaluateTrade(league, { teamId: cpu, players: [star.id], picks: [] }, { teamId: 0, players: [mineBackup.id], picks: [] });
    expect(lopsided.accept).toBe(false);
    // Everything of value for a backup: accepted.
    const picks = teamPicks(league, 0).filter((p) => p.round <= 2).slice(0, 5).map((p) => p.id);
    const overpay = evaluateTrade(league, { teamId: cpu, players: [backup.id], picks: [] }, { teamId: 0, players: [], picks });
    expect(overpay.accept).toBe(true);
    expect(validateTrade(league, { teamId: cpu, players: [backup.id], picks: [] }, { teamId: 0, players: [], picks })).toEqual([]);
    executeTrade(league, { teamId: cpu, players: [backup.id], picks: [] }, { teamId: 0, players: [], picks });
    expect(league.players[backup.id].teamId).toBe(0);
    expect(league.picks.find((p) => p.id === picks[0])!.owner).toBe(cpu);
    expect(league.trades.length).toBe(1);
  });

  it('a counter offer is acceptable to the CPU', () => {
    const league = createLeague(13, 0);
    const star = teamPlayers(league, 9).sort((a, b) => b.ovr - a.ovr).find((p) => p.pos !== 'QB')!;
    const res = counterOffer(league, { teamId: 9, players: [star.id], picks: [] }, { teamId: 0, players: [], picks: [] });
    if (res) expect(evaluateTrade(league, res.cpu, res.other).accept).toBe(true);
  });

  it('closes the window after the deadline', () => {
    const league = createLeague(14, 0);
    simToWeek(league, CONFIG.trade.deadlineWeek + 1);
    const a = teamPlayers(league, 0)[0];
    expect(validateTrade(league, { teamId: 0, players: [a.id], picks: [] }, { teamId: 1, players: [], picks: [] }).join(' ')).toMatch(/deadline/);
  });
});

describe('Re-sign stage and free agency', () => {
  it('one tag per team, and the Frenzy advances hour by hour', () => {
    const league = createLeague(15, 0);
    simOptions(league).find((o) => o.label === 'Sim to Offseason')!.run(league);
    const exp = expiringPlayers(league, 0).filter((p) => p.yearsPro >= 4).sort((a, b) => b.ovr - a.ovr);
    expect(exp.length).toBeGreaterThan(1);
    expect(canTag(league, exp[0])).toBe(true);
    league.teams[0].deadMoney = {};
    const amt = tagAmount(league, exp[0], 'franchise');
    expect(amt).toBeGreaterThan(0);
    const r = applyTag(league, exp[0], 'franchise');
    if (r.ok) {
      expect(exp[0].contract!.tag).toBe('franchise');
      expect(canTag(league, exp[1])).toBe(false);
    }
    advance(league); // to Free Agency Day 1
    expect(league.phase).toBe('freeAgency');
    expect(league.fa!.day).toBe(1);
    withRng(league, (rng) => frenzyHour(league, rng));
    expect(league.fa!.hour).toBe(1);
    advance(league);
    expect(league.fa!.day).toBe(2);
  });
});
