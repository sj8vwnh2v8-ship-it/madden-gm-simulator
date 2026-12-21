import { CONFIG } from '../config';
import { rollTendencies } from './strategy';
import { rivalRecord } from './rivalry';
import { scoreOwnerGoals } from './goals';
import { postNews } from './news';
import { HEAD_COACHES } from '../data/coaches';
import { FIRST_NAMES, LAST_NAMES } from '../data/names';
import { Rng } from './rng';
import { computeRecords } from './standings';
import { teamRating } from './teamRating';
import { teamCapSpace } from './contracts';
import type { Coach, CoachArchetype, CoachRole, League, Player, Pos } from './types';

// ---------------------------------------------------------------------------
// Abilities
// ---------------------------------------------------------------------------

/** Sim units a coach can boost (the keys of the game sim's unit ratings). */
export type CoachUnit = 'qbAcc' | 'qbAwr' | 'passBlock' | 'runBlock' | 'back' | 'passRush' | 'runDef' | 'coverage';
const OFF_UNITS: CoachUnit[] = ['qbAcc', 'qbAwr', 'passBlock', 'runBlock', 'back'];
const DEF_UNITS: CoachUnit[] = ['passRush', 'runDef', 'coverage'];

export interface AbilityInfo {
  roles: CoachRole[];
  text: string;
  units?: CoachUnit[];
}

export const ABILITIES: Record<string, AbilityInfo> = {
  'Air Raid': { roles: ['HC', 'OC'], text: 'Passing game: QB accuracy and pass protection.', units: ['qbAcc', 'passBlock'] },
  'Ground Game': { roles: ['HC', 'OC'], text: 'Run game: run blocking and the ball carrier.', units: ['runBlock', 'back'] },
  'Trench Master': { roles: ['HC', 'OC'], text: 'Offensive line: pass and run blocking.', units: ['passBlock', 'runBlock'] },
  'QB Whisperer': { roles: ['HC', 'OC'], text: 'QB decisions in games, and QBs develop faster.', units: ['qbAwr'] },
  'Pass Rush Guru': { roles: ['HC', 'DC'], text: 'Pass rush.', units: ['passRush'] },
  'Ball Hawk': { roles: ['HC', 'DC'], text: 'Coverage and takeaways.', units: ['coverage'] },
  'Run Stuffer': { roles: ['HC', 'DC'], text: 'Run defense.', units: ['runDef'] },
  'Iron Man': { roles: ['HC'], text: 'Fewer injuries.' },
  "Players' Coach": { roles: ['HC'], text: 'Higher morale across the roster.' },
  'Talent Evaluator': { roles: ['HC'], text: 'Better scouting of draft prospects.' },
  'Youth Movement': { roles: ['HC'], text: 'Players 25 and under develop faster.' },
};

const ROLE_ARCH: Record<CoachRole, CoachArchetype[]> = {
  HC: ['Offensive Guru', 'Defensive Genius', 'Development Wizard'],
  OC: ['Offensive Guru', 'Development Wizard'],
  DC: ['Defensive Genius', 'Development Wizard'],
};

export const ROLE_NAME: Record<CoachRole, string> = { HC: 'Head Coach', OC: 'Offensive Coordinator', DC: 'Defensive Coordinator' };

const ARCH_CODE: Record<string, CoachArchetype> = { O: 'Offensive Guru', D: 'Defensive Genius', W: 'Development Wizard' };

// ---------------------------------------------------------------------------
// Creating coaches
// ---------------------------------------------------------------------------

export function coachName(c: Coach): string {
  return `${c.first} ${c.last}`;
}

function newCoach(league: League, c: Omit<Coach, 'id'>): Coach {
  const coach: Coach = { id: league.nextCoachId++, ...c };
  league.coaches[coach.id] = coach;
  return coach;
}

/** A generated coach. Level ranges 1-10; coordinators tend to be younger than head coaches. */
export function generateCoach(league: League, rng: Rng, role: CoachRole, level = rng.int(2, 7), teamId: number | null = null): Coach {
  const archetype = rng.pick(ROLE_ARCH[role]);
  const pool = Object.entries(ABILITIES).filter(([, a]) => a.roles.includes(role));
  const n = level >= 8 ? 2 : level >= 4 ? 1 : rng.chance(0.4) ? 1 : 0;
  const abilities = rng.shuffle(pool.map(([k]) => k)).slice(0, n);
  const c = newCoach(league, {
    first: rng.pick(FIRST_NAMES),
    last: rng.pick(LAST_NAMES),
    role,
    archetype,
    level,
    age: role === 'HC' ? rng.int(40, 62) : rng.int(33, 58),
    teamId,
    abilities,
    w: 0,
    l: 0,
    t: 0,
    playoffW: 0,
    titles: 0,
    since: league.season,
  });
  if (role === 'HC' || role === 'OC' || role === 'DC') c.tend = rollTendencies(rng, archetype);
  return c;
}

/** Real head coaches from the data file, generated coordinators, and a pool of available coaches. */
export function seedCoaches(league: League, rng: Rng) {
  league.coaches = {};
  league.nextCoachId = 1;
  const byAbbr = new Map(league.teams.map((t) => [t.abbr, t]));
  for (const [abbr, first, last, arch, level, age, abilities, w, l, pw, titles, since] of HEAD_COACHES) {
    const team = byAbbr.get(abbr);
    if (!team) continue;
    const c = newCoach(league, { first, last, role: 'HC', archetype: ARCH_CODE[arch], level, age, teamId: team.id, abilities, w, l, t: 0, playoffW: pw, titles, since });
    c.real = true;
    team.hc = c.id;
  }
  for (const team of league.teams) {
    if (!team.hc) team.hc = generateCoach(league, rng, 'HC', rng.int(3, 7), team.id).id;
    const hc = league.coaches[team.hc];
    // A head coach's own side gets a coordinator who fits his scheme (a little lower level).
    team.oc = generateCoach(league, rng, 'OC', rng.int(3, 8), team.id).id;
    team.dc = generateCoach(league, rng, 'DC', rng.int(3, 8), team.id).id;
    if (hc.archetype === 'Offensive Guru') league.coaches[team.oc].level = Math.max(2, league.coaches[team.oc].level - 1);
    if (hc.archetype === 'Defensive Genius') league.coaches[team.dc].level = Math.max(2, league.coaches[team.dc].level - 1);
  }
  refillPool(league, rng);
}

function refillPool(league: League, rng: Rng) {
  const avail = availableCoaches(league);
  const want = CONFIG.coaches.poolSize;
  const roles: CoachRole[] = ['HC', 'OC', 'DC'];
  for (let i = avail.length; i < want; i++) generateCoach(league, rng, roles[i % 3], rng.int(2, 7));
}

export function availableCoaches(league: League, role?: CoachRole): Coach[] {
  return Object.values(league.coaches).filter((c) => c.teamId === null && !c.retired && (!role || c.role === role));
}

export function staff(league: League, teamId: number): Record<CoachRole, Coach | null> {
  const t = league.teams[teamId];
  const get = (id: number | null | undefined) => (id ? league.coaches[id] ?? null : null);
  return { HC: get(t.hc), OC: get(t.oc), DC: get(t.dc) };
}

function hasAbility(league: League, teamId: number, ability: string): boolean {
  const s = staff(league, teamId);
  return [s.HC, s.OC, s.DC].some((c) => c?.abilities.includes(ability));
}

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------

/** Points added to a team's sim units by its staff (levels, archetypes and abilities). */
export function coachUnitBonus(league: League, teamId: number): Partial<Record<CoachUnit, number>> {
  const c = CONFIG.coaches;
  const out: Partial<Record<CoachUnit, number>> = {};
  const add = (units: CoachUnit[], v: number) => {
    for (const u of units) out[u] = (out[u] ?? 0) + v;
  };
  const s = staff(league, teamId);
  for (const [coach, side, share] of [
    [s.OC, OFF_UNITS, 1],
    [s.DC, DEF_UNITS, 1],
  ] as const) {
    if (!coach) continue;
    add(side, coach.level * (c.generalPerLevel + (coach.archetype !== 'Development Wizard' ? c.specialtyPerLevel : 0)) * share);
  }
  if (s.HC) {
    const hc = s.HC;
    add([...OFF_UNITS, ...DEF_UNITS], hc.level * c.generalPerLevel * c.hcShare);
    if (hc.archetype === 'Offensive Guru') add(OFF_UNITS, hc.level * c.specialtyPerLevel * c.hcShare);
    if (hc.archetype === 'Defensive Genius') add(DEF_UNITS, hc.level * c.specialtyPerLevel * c.hcShare);
  }
  for (const coach of [s.HC, s.OC, s.DC]) {
    for (const a of coach?.abilities ?? []) if (ABILITIES[a]?.units) add(ABILITIES[a].units!, c.abilityBonus);
  }
  return out;
}

const OFF_POS = new Set<Pos>(['QB', 'HB', 'FB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT']);

/** Growth multiplier from the staff (Development Wizards, QB Whisperer, Youth Movement). */
export function coachDevMult(league: League, p: Player): number {
  if (p.teamId === null) return 1;
  const c = CONFIG.coaches;
  const s = staff(league, p.teamId);
  let m = 1;
  if (s.HC?.archetype === 'Development Wizard') m += s.HC.level * c.devPerLevel;
  const coord = OFF_POS.has(p.pos) ? s.OC : ['K', 'P', 'LS'].includes(p.pos) ? null : s.DC;
  if (coord?.archetype === 'Development Wizard') m += coord.level * c.devPerLevel * 0.7;
  if (p.pos === 'QB' && hasAbility(league, p.teamId, 'QB Whisperer')) m += 0.15;
  if (p.age <= 25 && s.HC?.abilities.includes('Youth Movement')) m += 0.1;
  return m;
}

export function coachInjuryMult(league: League, teamId: number): number {
  return staff(league, teamId).HC?.abilities.includes('Iron Man') ? CONFIG.coaches.ironManInjury : 1;
}

export function coachMoraleBonus(league: League, teamId: number): number {
  return staff(league, teamId).HC?.abilities.includes("Players' Coach") ? CONFIG.coaches.playersCoachMorale : 0;
}

/** Scouting multiplier for the user's staff (Talent Evaluator). */
export function coachScoutMult(league: League): number {
  return hasAbility(league, league.userTeamId, 'Talent Evaluator') ? 1 + CONFIG.coaches.talentScout : 1;
}

// ---------------------------------------------------------------------------
// Approval (the user's job security)
// ---------------------------------------------------------------------------

/** Wins the owner expects from each roster: from team-rating rank, 13 for the best down to 4. */
export function setExpectations(league: League) {
  const ranked = [...league.teams].sort((a, b) => teamRating(league, b) - teamRating(league, a));
  league.expectedWins = {};
  ranked.forEach((t, i) => (league.expectedWins![t.id] = Math.round((13 - (9 * i) / (ranked.length - 1)) * 10) / 10));
}

export interface ApprovalChange {
  before: number;
  after: number;
  reasons: string[];
}

function seasonResults(league: League) {
  const regular = league.games.filter((g) => g.played && g.week <= 18 && !g.round);
  const recs = computeRecords(league, regular);
  const playoffWins = new Map<number, number>();
  for (const g of league.games) {
    if (!g.played || !g.round) continue;
    const w = g.hs! > g.as! ? g.home : g.away;
    playoffWins.set(w, (playoffWins.get(w) ?? 0) + 1);
  }
  const inPlayoffs = new Set(league.games.filter((g) => g.round).flatMap((g) => [g.home, g.away]));
  const champ = league.history.find((h) => h.season === league.season)?.champion;
  const pf = new Map<number, [number, number]>();
  for (const g of regular) {
    const h = pf.get(g.home) ?? [0, 0];
    const a = pf.get(g.away) ?? [0, 0];
    pf.set(g.home, [h[0] + g.hs!, h[1] + g.as!]);
    pf.set(g.away, [a[0] + g.as!, a[1] + g.hs!]);
  }
  return { recs, playoffWins, inPlayoffs, champ, pf };
}

/** Season-end approval update for the user; may fire him. */
export function updateApproval(league: League, res = seasonResults(league)): ApprovalChange {
  const c = CONFIG.coaches.approval;
  const id = league.userTeamId;
  const r = res.recs.get(id);
  const before = league.approval;
  const reasons: string[] = [];
  let v = before;
  const expected = league.expectedWins?.[id] ?? 8.5;
  if (r) {
    const wins = r.w + r.t / 2;
    const d = (wins - expected) * c.perWinVsExpected;
    v += d;
    reasons.push(`${r.w}-${r.l}${r.t ? `-${r.t}` : ''} vs ${expected.toFixed(1)} expected wins (${d >= 0 ? '+' : ''}${d.toFixed(0)})`);
  }
  if (res.inPlayoffs.has(id)) {
    const pw = res.playoffWins.get(id) ?? 0;
    v += c.playoffBonus + pw * c.roundBonus;
    reasons.push(`Playoffs${pw ? `, ${pw} win${pw > 1 ? 's' : ''}` : ''} (+${c.playoffBonus + pw * c.roundBonus})`);
  }
  if (res.champ === id) {
    v += c.titleBonus;
    reasons.push(`Super Bowl title (+${c.titleBonus})`);
  }
  const rr = rivalRecord(league, id);
  if (rr.w + rr.l > 0) {
    const rc = CONFIG.rivalry;
    const d = Math.max(-rc.approvalCap, Math.min(rc.approvalCap, rr.w * rc.approvalPerWin - rr.l * rc.approvalPerLoss));
    v += d;
    reasons.push(`${rr.w}-${rr.l} vs rivals (${d >= 0 ? '+' : ''}${d.toFixed(1).replace(/\.0$/, '')})`);
  }
  const goals = scoreOwnerGoals(league);
  v += goals.delta;
  reasons.push(...goals.reasons);
  if (league.settings.salaryCap && teamCapSpace(league, league.teams[id]) < 0) {
    v -= c.capPenalty;
    reasons.push(`Over the cap (-${c.capPenalty})`);
  }
  v += (50 - v) * c.regress;
  league.approval = Math.round(Math.max(0, Math.min(100, v)));
  const tenure = league.season - league.hiredSeason + 1;
  if (league.settings.gmCanBeFired !== false && tenure > c.graceSeasons && league.approval < c.fireBelow) fireUser(league, res);
  return { before, after: league.approval, reasons };
}

function fireUser(league: League, res: ReturnType<typeof seasonResults>) {
  // Job offers come from the teams that just fired their head coach or had the worst seasons.
  const worst = [...league.teams]
    .filter((t) => t.id !== league.userTeamId)
    .sort((a, b) => (res.recs.get(a.id)?.w ?? 0) - (res.recs.get(b.id)?.w ?? 0))
    .slice(0, 3)
    .map((t) => t.id);
  league.fired = { season: league.season, offers: worst };
  postNews(league, { season: league.season, week: league.week, kind: 'coach', team: league.userTeamId, text: `The ${league.teams[league.userTeamId].name} fire their general manager (approval ${league.approval}).` });
}

/** The fired user takes a new job (or the old team keeps him if he was rehired by setting). */
export function acceptJob(league: League, teamId: number) {
  if (!league.fired || !league.fired.offers.includes(teamId)) return false;
  const t = league.teams[teamId];
  league.userTeamId = teamId;
  league.fired = null;
  league.approval = CONFIG.coaches.approval.start;
  league.hiredSeason = league.season + (league.phase === 'seasonEnd' ? 1 : 0);
  league.tradeBlock = [];
  league.offers = [];
  league.negotiations = {};
  postNews(league, { season: league.season, week: league.week, kind: 'coach', team: teamId, text: `The ${t.city} ${t.name} hire you as general manager.` });
  return true;
}

// ---------------------------------------------------------------------------
// Season end: records, levels, Black Monday, hiring
// ---------------------------------------------------------------------------

/** Updates coach records and levels, the user's approval, and fires CPU coaches. Called once after the Super Bowl. */
export function seasonEndCoaching(league: League, rng: Rng): ApprovalChange {
  const c = CONFIG.coaches;
  const res = seasonResults(league);
  const n = league.teams.length;
  const offRank = new Map([...league.teams].sort((a, b) => (res.pf.get(b.id)?.[0] ?? 0) - (res.pf.get(a.id)?.[0] ?? 0)).map((t, i) => [t.id, i]));
  const defRank = new Map([...league.teams].sort((a, b) => (res.pf.get(a.id)?.[1] ?? 0) - (res.pf.get(b.id)?.[1] ?? 0)).map((t, i) => [t.id, i]));
  for (const team of league.teams) {
    const r = res.recs.get(team.id);
    const s = staff(league, team.id);
    for (const coach of [s.HC, s.OC, s.DC]) {
      if (!coach || !r) continue;
      coach.w += r.w;
      coach.l += r.l;
      coach.t += r.t;
      coach.playoffW += res.playoffWins.get(team.id) ?? 0;
      if (res.champ === team.id) coach.titles++;
    }
    const pct = r ? (r.w + r.t / 2) / Math.max(1, r.w + r.l + r.t) : 0.5;
    if (s.HC) {
      if (pct >= c.levelUpWinPct || res.champ === team.id) s.HC.level = Math.min(10, s.HC.level + 1);
      else if (pct < 0.35 && rng.chance(0.5)) s.HC.level = Math.max(1, s.HC.level - 1);
    }
    const unit = (coach: Coach | null, rank: number) => {
      if (!coach) return;
      if (rank < 8) coach.level = Math.min(10, coach.level + 1);
      else if (rank >= n - 8 && rng.chance(0.5)) coach.level = Math.max(1, coach.level - 1);
    };
    unit(s.OC, offRank.get(team.id)!);
    unit(s.DC, defRank.get(team.id)!);
    // Learn a new ability on reaching a level milestone.
    for (const coach of [s.HC, s.OC, s.DC]) {
      if (!coach || coach.abilities.length >= Math.min(3, Math.floor(coach.level / 3.5) + 1)) continue;
      const opts = Object.keys(ABILITIES).filter((a) => ABILITIES[a].roles.includes(coach.role) && !coach.abilities.includes(a));
      if (opts.length) coach.abilities.push(rng.pick(opts));
    }
  }
  const approval = updateApproval(league, res);

  // Black Monday: CPU teams fire head coaches after bad seasons, and coordinators of bad units.
  for (const team of league.teams) {
    if (team.id === league.userTeamId) continue;
    const r = res.recs.get(team.id);
    const s = staff(league, team.id);
    const pct = r ? (r.w + r.t / 2) / Math.max(1, r.w + r.l + r.t) : 0.5;
    if (s.HC) {
      const tenure = league.season - s.HC.since + 1;
      const fire = (tenure >= c.hcMinTenure && pct < c.hcFireWinPct && rng.chance(c.hcFireChance)) || (pct < 0.2 && tenure >= 2 && rng.chance(0.9));
      if (fire) releaseCoach(league, s.HC, `The ${team.city} ${team.name} fire head coach ${coachName(s.HC)} after a ${r ? `${r.w}-${r.l}` : 'losing'} season.`);
    }
    if (s.OC && offRank.get(team.id)! >= n - 6 && rng.chance(c.coordFireChance)) releaseCoach(league, s.OC, `The ${team.name} fire offensive coordinator ${coachName(s.OC)}.`);
    if (s.DC && defRank.get(team.id)! >= n - 6 && rng.chance(c.coordFireChance)) releaseCoach(league, s.DC, `The ${team.name} fire defensive coordinator ${coachName(s.DC)}.`);
  }
  // Aging and retirements (a retiring coach leaves his job open).
  for (const coach of Object.values(league.coaches)) {
    if (coach.retired) continue;
    coach.age++;
    if (coach.age >= c.retireAge || (coach.age >= 64 && rng.chance(0.15))) {
      if (coach.teamId !== null) {
        const t = league.teams[coach.teamId];
        postNews(league, { season: league.season, week: league.week, kind: 'coach', team: t.id, text: `${ROLE_NAME[coach.role]} ${coachName(coach)} (${t.abbr}) retires.` });
      }
      vacate(league, coach);
      coach.retired = true;
    }
  }
  return approval;
}

function vacate(league: League, coach: Coach) {
  if (coach.teamId === null) return;
  const t = league.teams[coach.teamId];
  if (t.hc === coach.id) t.hc = null;
  if (t.oc === coach.id) t.oc = null;
  if (t.dc === coach.id) t.dc = null;
  coach.teamId = null;
}

function releaseCoach(league: League, coach: Coach, text: string) {
  const team = coach.teamId;
  vacate(league, coach);
  coach.level = Math.max(1, coach.level - 1);
  postNews(league, { season: league.season, week: league.week, kind: 'coach', team: team ?? undefined, text });
}

/** Candidates for a job: available coaches of that role, plus coordinators ready for a head job. */
export function candidates(league: League, role: CoachRole): Coach[] {
  const out = availableCoaches(league, role);
  if (role === 'HC') out.push(...availableCoaches(league).filter((c) => c.role !== 'HC' && c.level >= 6));
  return out.sort((a, b) => b.level - a.level || a.age - b.age);
}

export function hireCoach(league: League, teamId: number, coachId: number, role: CoachRole): boolean {
  const coach = league.coaches[coachId];
  if (!coach || coach.teamId !== null || coach.retired) return false;
  const t = league.teams[teamId];
  const key = role === 'HC' ? 'hc' : role === 'OC' ? 'oc' : 'dc';
  if (t[key]) return false;
  if (coach.role !== role) {
    // A coordinator promoted to head coach keeps his specialty as his archetype.
    coach.role = role;
    coach.abilities = coach.abilities.filter((a) => ABILITIES[a].roles.includes(role));
  }
  coach.teamId = teamId;
  coach.since = league.phase === 'seasonEnd' ? league.season + 1 : league.season;
  t[key] = coach.id;
  postNews(league, { season: league.season, week: league.week, kind: 'coach', team: teamId, text: `The ${t.city} ${t.name} hire ${coachName(coach)} as ${ROLE_NAME[role].toLowerCase()} (level ${coach.level} ${coach.archetype}).` });
  return true;
}

/** The user fires one of his coaches (only in the coaching-changes stage). */
export function fireCoach(league: League, role: CoachRole): boolean {
  if (league.phase !== 'seasonEnd') return false;
  const coach = staff(league, league.userTeamId)[role];
  if (!coach) return false;
  releaseCoach(league, coach, `You fire ${ROLE_NAME[role].toLowerCase()} ${coachName(coach)}.`);
  return true;
}

/** Fills every open job: CPU teams pick from the best available; the user's open jobs too if `includeUser`. */
export function fillVacancies(league: League, rng: Rng, includeUser = true) {
  for (const team of rng.shuffle([...league.teams])) {
    if (team.id === league.userTeamId && !includeUser) continue;
    for (const role of ['HC', 'OC', 'DC'] as CoachRole[]) {
      const key = role === 'HC' ? 'hc' : role === 'OC' ? 'oc' : 'dc';
      if (team[key]) continue;
      const pool = candidates(league, role);
      const pick = pool.length ? pool[Math.min(pool.length - 1, rng.int(0, 2))] : generateCoach(league, rng, role);
      hireCoach(league, team.id, pick.id, role);
    }
  }
  refillPool(league, rng);
}

export function openJobs(league: League, teamId: number): CoachRole[] {
  const s = staff(league, teamId);
  return (['HC', 'OC', 'DC'] as CoachRole[]).filter((r) => !s[r]);
}
