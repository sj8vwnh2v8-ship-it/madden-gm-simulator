import type { Attr } from '../engine/types';
import type { League, Player, StatLine, Team } from '../engine/types';

/** $K -> "$12.5M" / "$885K" */
export function money(k: number, digits = 1): string {
  const neg = k < 0;
  const v = Math.abs(k);
  const s = v >= 1000 ? `$${(v / 1000).toFixed(digits)}M` : `$${Math.round(v)}K`;
  return neg ? `-${s}` : s;
}

export const fullName = (p: Player) => `${p.first} ${p.last}`;
export const shortName = (p: Player) => `${p.first[0]}. ${p.last}`;
export const teamName = (t: Team) => `${t.city} ${t.name}`;

export function ovrClass(ovr: number): string {
  if (ovr >= 90) return 'ovr ovr-elite';
  if (ovr >= 80) return 'ovr ovr-good';
  if (ovr >= 70) return 'ovr ovr-ok';
  return 'ovr ovr-low';
}

export const DEV_SHORT: Record<string, string> = { Normal: 'N', Star: 'S', Superstar: 'SS', 'X-Factor': 'X' };

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function lighten(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * amt));
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** A team color that reads well on the dark background. */
export function accentColor(team: Team): string {
  const [a, b] = team.colors;
  const pick = luminance(a) >= 0.08 ? a : luminance(b) >= 0.08 && luminance(b) < 0.85 ? b : a;
  let c = pick;
  for (let i = 0; i < 6 && luminance(c) < 0.12; i++) c = lighten(c, 0.2);
  return c;
}

export function seasonLine(p: Player, season: number): StatLine {
  return p.stats[season] ?? {};
}

export function statSummary(p: Player, s: StatLine): string {
  if (!s.gp) return '';
  if (p.pos === 'QB') return `${s.pc ?? 0}/${s.pa ?? 0}, ${s.py ?? 0} yds, ${s.ptd ?? 0} TD, ${s.pint ?? 0} INT`;
  if (s.ra && (s.ra ?? 0) >= (s.rec ?? 0)) return `${s.ra} car, ${s.ry ?? 0} yds, ${s.rtd ?? 0} TD`;
  if (s.rec) return `${s.rec} rec, ${s.recy ?? 0} yds, ${s.rectd ?? 0} TD`;
  if (p.pos === 'K') return `FG ${s.fgm ?? 0}/${s.fga ?? 0}, XP ${s.xpm ?? 0}/${s.xpa ?? 0}`;
  if (p.pos === 'P') return `${s.pun ?? 0} punts, ${s.pun ? ((s.puny ?? 0) / s.pun).toFixed(1) : 0} avg`;
  if (s.tk || s.sacks || s.dint) return `${s.tk ?? 0} tkl, ${s.sacks ?? 0} sk, ${s.dint ?? 0} INT`;
  return `${s.gp} GP`;
}

export function phaseLabel(league: League): string {
  switch (league.phase) {
    case 'preseason':
      return league.week <= 3 && (league.preGames ?? []).some((g) => !g.played) ? `${league.season} Preseason Week ${league.week}` : `${league.season} Cutdown to 53`;
    case 'regular':
      return `${league.season} Week ${Math.min(league.week, 18)}`;
    case 'playoffs':
      return `${league.season} Playoffs`;
    case 'seasonEnd':
      return `${league.season} Season Complete`;
    case 'resign':
      return `${league.season} Offseason: Re-Sign Players`;
    case 'freeAgency':
      return `${league.season} Free Agency Day ${league.fa?.day ?? 1}${league.fa?.day === 1 ? ' (Frenzy)' : ''}`;
    case 'draftPrep':
      return `${league.season} Draft Prep and Combine`;
    case 'draft':
      return `${league.season} NFL Draft`;
    case 'udfa':
      return `${league.season} Undrafted Rookies`;
  }
}

export const CONF_SHORT: Record<string, string> = { Low: 'L', Medium: 'M', High: 'H', Exact: '' };

/** CSS class for a potential letter grade. */
export function gradeClass(grade: string): string {
  if (grade.startsWith('A')) return 'grade grade-a';
  if (grade.startsWith('B')) return 'grade grade-b';
  if (grade.startsWith('C')) return 'grade grade-c';
  return 'grade grade-d';
}

export const ATTR_GROUPS: { label: string; attrs: Attr[] }[] = [
  { label: 'Physical', attrs: ['SPD', 'ACC', 'AGI', 'COD', 'STR', 'JMP'] },
  { label: 'General', attrs: ['AWR', 'STA', 'INJ', 'TGH'] },
  { label: 'Passing', attrs: ['THP', 'SAC', 'MAC', 'DAC', 'RUN', 'TUP', 'PAC'] },
  { label: 'Ball Carrier', attrs: ['CAR', 'BCV', 'TRK', 'ELU', 'SFA', 'SPM', 'JKM'] },
  { label: 'Receiving', attrs: ['CTH', 'CIT', 'SPC', 'SRR', 'MRR', 'DRR', 'RLS'] },
  { label: 'Blocking', attrs: ['PBK', 'RBK', 'IBL'] },
  { label: 'Defense', attrs: ['TAK', 'HTP', 'PUR', 'PRC', 'BSH', 'PMV', 'FMV', 'MCV', 'ZCV', 'PRS'] },
  { label: 'Kicking', attrs: ['KPW', 'KAC', 'RET'] },
];
