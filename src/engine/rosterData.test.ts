import { describe, expect, it } from 'vitest';
import { TEAM_ROSTER_CSV } from '../data/rosters';
import { DRAFT_CLASS_CSV } from '../data/draft';
import { TEAMS } from '../data/teams';
import { parseCsv, toCsv } from './csv';
import { exportRosterCsv, importRosterCsv, parseRosterCsv } from './rosterCsv';
import { createLeague } from './league';
import { allTeamPlayers, capHit, practiceSquad, restructureContract, teamCapLimit, teamCapUsed, teamPlayers } from './contracts';
import { buildDraftClass, draftOrder, exportDraftClass, importDraftClass, parseDraftCsv, runDraft } from './draft';
import { applyPlayerEdit, editFromPlayer, shiftAttrsToOvr } from './editPlayer';
import { advance, simOffseason, canMoveToPracticeSquad, moveToPracticeSquad, promoteFromPracticeSquad } from './season';
import { computeOvr } from './ratings';
import { Rng } from './rng';
import { CONFIG } from '../config';

describe('roster data files', () => {
  it('has one valid file per team with mostly real players and no duplicates', () => {
    expect(Object.keys(TEAM_ROSTER_CSV).sort()).toEqual(TEAMS.map((t) => t.abbr).sort());
    for (const t of TEAMS) {
      const { rows, errors } = parseRosterCsv(TEAM_ROSTER_CSV[t.abbr], t.abbr);
      expect(errors, t.abbr).toEqual([]);
      expect(rows.length, t.abbr).toBeGreaterThanOrEqual(40);
      // Reserve lists don't count; real data can list a few extra practice squad players (trimmed at league creation).
      expect(rows.filter((r) => !r.reserve).length, t.abbr).toBeLessThanOrEqual(CONFIG.roster.maxActive + CONFIG.roster.practiceSquad + 6);
      const names = rows.map((r) => `${r.first} ${r.last}`);
      expect(new Set(names).size, `${t.abbr} duplicate names`).toBe(names.length);
      for (const r of rows) {
        expect(r.age, `${t.abbr} ${r.last}`).toBeGreaterThanOrEqual(20);
        expect(r.age, `${t.abbr} ${r.last}`).toBeLessThanOrEqual(45);
        expect(r.ovr, `${t.abbr} ${r.last}`).toBeGreaterThanOrEqual(40);
      }
    }
  });

  it('the 2027 draft class file parses', () => {
    const { rows, errors } = parseDraftCsv(DRAFT_CLASS_CSV[2027]);
    expect(errors).toEqual([]);
    expect(rows.length).toBeGreaterThan(25);
  });

  it('bundled rosters follow the 2026 data: moved players and reserve lists', () => {
    const l = createLeague(3, 0);
    const find = (first: string, last: string) => Object.values(l.players).find((p) => p.first === first && p.last === last)!;
    expect(l.teams[find('DJ', 'Moore').teamId!].abbr).toBe('BUF');
    expect(l.teams[find('Marvin', 'Harrison Jr.').teamId!].abbr).toBe('HOU'); // traded during the 2026 season
    expect(l.teams[find('Quenton', 'Nelson').teamId!].abbr).toBe('SEA');
    // About half of each December reserve list is still out at camp: on the team (and its cap), off the 53.
    const onIr = Object.values(l.players).filter((p) => p.ir && p.teamId !== null);
    expect(onIr.length).toBeGreaterThan(120);
    expect(onIr.length).toBeLessThan(260);
    for (const p of onIr) expect(teamPlayers(l, p.teamId!).includes(p)).toBe(false);
  });

  it('a new league has 53 + 16 per team, real players, and every team under its cap', () => {
    const l = createLeague(3, 0);
    for (const t of l.teams) {
      expect(teamPlayers(l, t.id).length).toBe(CONFIG.roster.maxActive);
      expect(practiceSquad(l, t.id).length).toBe(CONFIG.roster.practiceSquad);
      expect(teamPlayers(l, t.id).filter((p) => p.real).length).toBeGreaterThanOrEqual(38);
      expect(teamCapUsed(l, t, l.season)).toBeLessThanOrEqual(teamCapLimit(l, t, l.season));
    }
    expect(l.draftClass.length).toBe(CONFIG.draft.classSize);
    expect(l.draftClass.filter((p) => p.real).length).toBeGreaterThan(25);
  });
});

describe('CSV', () => {
  it('round-trips quoted fields and skips comments', () => {
    const text = toCsv(['a', 'b'], [['x, y', 'say "hi"'], [1, '']], ['a comment']);
    expect(parseCsv(text)).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['1', ''],
    ]);
  });

  it('exports and re-imports a roster unchanged', () => {
    const l = createLeague(4, 0);
    const team = l.teams[5];
    const before = allTeamPlayers(l, team.id)
      .map((p) => `${p.first} ${p.last}|${p.pos}|${p.ovr}|${p.age}|${p.dev}|${!!p.ps}|${capHit(p, l.season)}`)
      .sort();
    const csv = exportRosterCsv(l, [team.id]);
    const out = importRosterCsv(l, csv, new Rng(l.rng));
    expect(out.errors).toEqual([]);
    expect(out.teams).toEqual([team.abbr]);
    expect(out.updated).toBe(before.length);
    expect(out.added).toBe(0);
    const after = allTeamPlayers(l, team.id)
      .map((p) => `${p.first} ${p.last}|${p.pos}|${p.ovr}|${p.age}|${p.dev}|${!!p.ps}|${capHit(p, l.season)}`)
      .sort();
    expect(after).toEqual(before);
  });

  it('an edited ovr column moves the ratings even when attribute columns are present', () => {
    const l = createLeague(4, 0);
    const p = teamPlayers(l, 1).find((x) => x.real && x.ovr < 90)!;
    const lines = exportRosterCsv(l, [1]).split('\n');
    const i = lines.findIndex((ln) => ln.includes(`${p.first} ${p.last}`));
    const cells = lines[i].split(',');
    cells[6] = String(p.ovr + 5);
    lines[i] = cells.join(',');
    const stats = p.stats;
    importRosterCsv(l, lines.join('\n'), new Rng(l.rng));
    expect(Math.abs(p.ovr - (Number(cells[6])))).toBeLessThanOrEqual(1);
    expect(l.players[p.id].stats).toBe(stats);
  });

  it('imports a hand-written file, replacing that team and reporting bad rows', () => {
    const l = createLeague(5, 0);
    const text = [
      'team,status,pos,name,age,exp,ovr,dev,apy,len,signed,bonus',
      'BUF,53,QB,Test Passer,27,5,88,SS,40,4,2026,60',
      'BUF,PS,WR,Practice Guy,23,1,60,,,,,',
      'BUF,53,XX,Bad Position,25,2,70,,,,,',
    ].join('\n');
    const out = importRosterCsv(l, text, new Rng(l.rng));
    expect(out.teams).toEqual(['BUF']);
    expect(out.errors.length).toBe(1);
    const buf = l.teams.find((t) => t.abbr === 'BUF')!;
    const qb = Object.values(l.players).find((p) => p.last === 'Passer')!;
    expect(qb.teamId).toBe(buf.id);
    expect(qb.dev).toBe('Superstar');
    expect(Math.abs(qb.ovr - 88)).toBeLessThanOrEqual(1);
    expect(capHit(qb, l.season)).toBeGreaterThan(30_000);
    expect(Object.values(l.players).find((p) => p.last === 'Guy')!.ps).toBe(true);
  });
});

describe('draft', () => {
  it('runs 7 rounds of 32 with rookie-scale contracts and keeps the leftovers as undrafted', () => {
    const l = createLeague(6, 0);
    const order = draftOrder(l, new Rng(l.rng));
    expect(new Set(order).size).toBe(32);
    const picks = runDraft(l, new Rng(l.rng), order);
    expect(picks.length).toBe(224);
    const first = l.players[picks[0].playerId];
    const last = l.players[picks[223].playerId];
    expect(first.draft).toMatchObject({ round: 1, pick: 1 });
    expect(capHit(first, l.draftYear)).toBeGreaterThan(capHit(last, l.draftYear));
    expect(l.draftClass.length).toBe(CONFIG.draft.classSize - 224);
    expect(l.draftClass.every((p) => p.teamId === null && p.draft === null)).toBe(true);
  });

  it('later classes are generated and imported classes are filled out', () => {
    const l = createLeague(8, 0);
    const later = buildDraftClass(l, new Rng(l.rng), 2031);
    expect(later.length).toBe(CONFIG.draft.classSize);
    expect(later.some((p) => p.real)).toBe(false);
    const out = importDraftClass(l, new Rng(l.rng), 'name,pos,college,age,ovr,pot,dev\nSome Prospect,QB,State,21,70,90,X\n');
    expect(out.count).toBe(1);
    expect(l.draftClass.length).toBe(CONFIG.draft.classSize);
    expect(exportDraftClass(l)).toContain('Some Prospect,QB,State,21,');
  });

  it('a season rollover drafts rookies onto every team', () => {
    const l = createLeague(9, 0);
    while (l.phase !== 'seasonEnd') advance(l);
    const year = l.draftYear;
    simOffseason(l);
    const rookies = Object.values(l.players).filter((p) => p.draft?.year === year && p.teamId !== null);
    expect(rookies.length).toBeGreaterThan(150); // most of the ~224 picks make a 53 or a practice squad
    expect(l.draftYear).toBe(year + 1);
    expect(l.draftClass.length).toBe(CONFIG.draft.classSize);
    for (const t of l.teams) expect(practiceSquad(l, t.id).length).toBeLessThanOrEqual(CONFIG.roster.practiceSquad);
  }, 60_000);
});

describe('practice squad, restructures and the player editor', () => {
  it('moves a young player to the practice squad and back', () => {
    const l = createLeague(10, 0);
    const p = teamPlayers(l, 0).find((x) => x.yearsPro <= 2)!;
    // Make room on the practice squad first.
    const ps = practiceSquad(l, 0);
    ps[0].teamId = null;
    ps[0].ps = false;
    expect(canMoveToPracticeSquad(l, p)).toBe(true);
    moveToPracticeSquad(l, p);
    expect(teamPlayers(l, 0).includes(p)).toBe(false);
    expect(practiceSquad(l, 0).includes(p)).toBe(true);
    promoteFromPracticeSquad(l, p);
    expect(p.ps).toBe(false);
    expect(teamPlayers(l, 0).includes(p)).toBe(true);
  });

  it('a restructure lowers this year’s cap hit and keeps the total', () => {
    const l = createLeague(11, 0);
    const p = teamPlayers(l, 3).filter((x) => x.contract && x.contract.years.filter((y) => y.season >= l.season).length >= 3).sort((a, b) => capHit(b, l.season) - capHit(a, l.season))[0];
    const total = (q: typeof p) => q.contract!.years.reduce((s, y) => s + y.base + y.proration, 0);
    const before = capHit(p, l.season);
    const sum = total(p);
    const saved = restructureContract(p, l.season);
    expect(saved).toBeGreaterThan(0);
    expect(capHit(p, l.season)).toBe(before - saved);
    expect(total(p)).toBe(sum);
  });

  it('edits name, position, ratings, team and contract', () => {
    const l = createLeague(12, 0);
    const p = teamPlayers(l, 2)[0];
    const e = editFromPlayer(p);
    e.first = 'Edited';
    e.attrs = shiftAttrsToOvr(e.pos, e.attrs, 90);
    e.teamId = 7;
    applyPlayerEdit(l, p.id, { ...e, contract: { apy: 10_000, years: 3, bonus: 6_000 } });
    expect(p.first).toBe('Edited');
    expect(p.ovr).toBe(computeOvr(p.pos, p.attrs));
    expect(Math.abs(p.ovr - 90)).toBeLessThanOrEqual(1);
    expect(p.pot).toBeGreaterThanOrEqual(p.ovr);
    expect(p.teamId).toBe(7);
    expect(l.teams[2].depth[p.pos]!.includes(p.id)).toBe(false);
    expect(l.teams[7].depth[p.pos]!.includes(p.id)).toBe(true);
    expect(p.contract!.years.length).toBe(3);
    expect(p.contract!.signingBonus).toBe(6_000);
    expect(p.contract!.years.reduce((s, y) => s + y.base + y.proration, 0)).toBe(30_000);
  });
});

describe('nflverse roster files', () => {
  const header = 'season,team,position,depth_chart_position,jersey_number,status,full_name,first_name,last_name,birth_date,college,years_exp,entry_year,rookie_year,draft_club,draft_number';
  const sample = [
    header,
    '2026,KC,RB,RB,9,ACT,Kenneth Walker III,Kenneth,Walker,2000-10-20,Michigan State,4,2022,2022,SEA,41',
    '2026,LA,OL,T,77,ACT,Brand New Tackle,Brand,Tackle,2003-01-15,Iowa; Iowa State,0,2026,2026,LA,20',
    '2026,KC,OL,G,70,ACT,Brand New Guard,Brand,Guard,2001-05-01,Texas,2,2024,2024,,',
    '2026,KC,WR,WR,10,CUT,Released Guy,Released,Guy,1998-01-01,Ohio,5,2021,2021,,',
    '2026,KC,DB,CB,25,RES,Hurt Corner,Hurt,Corner,1999-01-01,Utah,4,2022,2022,KC,100',
  ].join('\n');

  it('parses status, positions, age, draft slot and estimates ratings', () => {
    const { rows, errors, skipped } = parseRosterCsv(sample);
    expect(errors).toEqual([]);
    expect(skipped).toBe(1);
    const walker = rows.find((r) => r.last === 'Walker III')!;
    expect(walker.pos).toBe('HB');
    expect(walker.age).toBe(25);
    expect(walker.ovrSet).toBe(false);
    expect(walker.draft).toEqual({ year: 2022, round: 2, pick: 41 });
    const t = rows.find((r) => r.last.endsWith('Tackle'))!;
    expect(t.team).toBe('LAR');
    expect(['LT', 'RT']).toContain(t.pos);
    expect(t.college).toBe('Iowa');
    expect(rows.find((r) => r.last.endsWith('Guard'))!.draft).toBeNull();
    expect(rows.find((r) => r.last === 'Corner')!.reserve).toBe('IR');
  });

  it('moves existing players by name (suffixes ignored), keeps their ratings and stats', () => {
    const l = createLeague(41, 0);
    const walker = Object.values(l.players).find((p) => p.first === 'Kenneth' && p.last.startsWith('Walker'))!;
    walker.stats[2025] = { gp: 17, ry: 1200 };
    const ovr = walker.ovr;
    const kc = l.teams.find((t) => t.abbr === 'KC')!;
    const r = importRosterCsv(l, sample, new Rng(l.rng));
    expect(r.errors).toEqual([]);
    expect(walker.teamId).toBe(kc.id);
    expect(walker.ovr).toBe(ovr);
    expect(walker.stats[2025].ry).toBe(1200);
    // Reserve-list players stay on the team, on IR: off the 53 but not dropped.
    const corner = Object.values(l.players).find((p) => p.last === 'Corner' && p.teamId === kc.id)!;
    expect(corner.ir).toBeTruthy();
    expect(corner.injury!.weeks).toBeGreaterThanOrEqual(4);
    expect(teamPlayers(l, kc.id).includes(corner)).toBe(false);
    expect(r.reserve).toBe(1);
  });
});
