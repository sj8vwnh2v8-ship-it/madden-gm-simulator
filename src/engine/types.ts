import type { RngState } from './rng';

export const POSITIONS = [
  'QB', 'HB', 'FB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT',
  'LE', 'RE', 'DT', 'LOLB', 'MLB', 'ROLB', 'CB', 'FS', 'SS', 'K', 'P', 'LS',
] as const;
export type Pos = (typeof POSITIONS)[number];

export const ATTRS = [
  'SPD', 'ACC', 'AGI', 'COD', 'STR', 'JMP', // physical
  'AWR', 'STA', 'INJ', 'TGH', // general
  'THP', 'SAC', 'MAC', 'DAC', 'RUN', 'TUP', 'PAC', // passing
  'CAR', 'BCV', 'TRK', 'ELU', 'SFA', 'SPM', 'JKM', // ball carrier
  'CTH', 'CIT', 'SPC', 'SRR', 'MRR', 'DRR', 'RLS', // receiving
  'PBK', 'RBK', 'IBL', // blocking
  'TAK', 'HTP', 'PUR', 'PRC', 'BSH', 'PMV', 'FMV', 'MCV', 'ZCV', 'PRS', // defense
  'KPW', 'KAC', 'RET', // kicking
] as const;
export type Attr = (typeof ATTRS)[number];
export const ATTR_INDEX: Record<Attr, number> = Object.fromEntries(ATTRS.map((a, i) => [a, i])) as Record<Attr, number>;

export const DEV_TRAITS = ['Normal', 'Star', 'Superstar', 'X-Factor'] as const;
export type DevTrait = (typeof DEV_TRAITS)[number];

export const PERSONALITIES = ['Team Player', 'Leader', 'Competitor', 'Steady', 'Mercenary', 'Diva'] as const;
export type Personality = (typeof PERSONALITIES)[number];

export type Conference = 'AFC' | 'NFC';
export type Division = 'East' | 'North' | 'South' | 'West';

export interface ContractYear {
  season: number;
  base: number; // $K
  proration: number; // $K of signing bonus charged this season
  gtd: number; // $K of this season's base that is guaranteed
}

export interface Contract {
  signedSeason: number;
  years: ContractYear[]; // every season of the deal, including past ones
  signingBonus: number;
  restructured?: number; // last season this deal was restructured
}

export interface Injury {
  weeks: number; // games/weeks still to miss
  desc: string;
  fresh?: boolean; // happened this week: do not count this week toward recovery
}

/** Sparse stat line: only the keys a player recorded are stored. */
export type StatLine = Partial<Record<StatKey, number>>;
export const STAT_KEYS = [
  'gp', 'gs',
  'pa', 'pc', 'py', 'ptd', 'pint', 'sk', 'sky', 'plng',
  'ra', 'ry', 'rtd', 'rlng', 'fum',
  'tg', 'rec', 'recy', 'rectd', 'reclng',
  'tk', 'sacks', 'dint', 'pd', 'ff', 'fr', 'dtd',
  'fgm', 'fga', 'fglng', 'xpm', 'xpa', 'pun', 'puny',
] as const;
export type StatKey = (typeof STAT_KEYS)[number];

export interface Player {
  id: number;
  first: string;
  last: string;
  pos: Pos;
  archetype: string;
  age: number;
  yearsPro: number;
  jersey: number;
  attrs: number[]; // indexed by ATTR_INDEX
  ovr: number;
  pot: number; // hidden ceiling OVR
  potNoise: number; // fixed scouting error (standard normal) for the displayed estimate
  dev: DevTrait;
  personality: Personality;
  morale: number; // 0-100
  teamId: number | null; // null = free agent
  contract: Contract | null;
  injury: Injury | null;
  stats: Record<number, StatLine>; // by season (regular season)
  preStats?: Record<number, StatLine>; // preseason games, current season only
  real: boolean; // from seed data (approximate)
  retired?: boolean;
  ps?: boolean; // on the practice squad (not the 53-man roster)
  college?: string;
  draft?: DraftInfo | null; // null = undrafted
}

export interface DraftInfo {
  year: number;
  round: number;
  pick: number; // overall pick number
  teamId?: number;
}

export type DepthChart = Partial<Record<Pos, number[]>>;

export interface Team {
  id: number;
  abbr: string;
  city: string;
  name: string;
  conf: Conference;
  div: Division;
  colors: [string, string];
  depth: DepthChart;
  depthAuto: boolean; // rebuilt automatically each week
  deadMoney: Record<number, number>; // season -> $K
  rollover: Record<number, number>; // season -> $K carried into that season
}

export interface Game {
  id: number;
  season: number;
  week: number; // 1-18 regular season, 19-22 playoffs
  home: number;
  away: number;
  hs?: number;
  as?: number;
  played: boolean;
  ot?: boolean;
  round?: PlayoffRound;
  neutral?: boolean;
  preseason?: boolean; // week is 1-3 of the preseason; never counts in standings
}

export type PlayoffRound = 'Wild Card' | 'Divisional' | 'Conference' | 'Super Bowl';

export interface TeamGameStats {
  firstDowns: number;
  plays: number;
  yards: number;
  passYds: number;
  rushYds: number;
  rushAtt: number;
  passAtt: number;
  passCmp: number;
  sacked: number;
  turnovers: number;
  penalties: number;
  thirdAtt: number;
  thirdConv: number;
  top: number; // seconds of possession
}

export interface BoxScore {
  gameId: number;
  quarters: { home: number[]; away: number[] };
  team: { home: TeamGameStats; away: TeamGameStats };
  players: Record<number, StatLine>;
  awayIds: number[]; // which player lines belong to the away team
  scoring: string[];
  injuries: string[];
  pbp?: string[]; // only kept for the user's games
}

export interface Settings {
  injuries: boolean;
  injuryRate: number; // multiplier
  salaryCap: boolean;
  simRandomness: number; // multiplier
  progressionSpeed: number;
  tradeDifficulty: 'Easy' | 'Normal' | 'Hard';
}

export type Phase = 'preseason' | 'regular' | 'playoffs' | 'seasonEnd';

export interface SeasonSummary {
  season: number;
  champion: number | null;
  runnerUp: number | null;
  records: Record<number, [number, number, number]>; // teamId -> W L T
  userTeamId: number;
}

export interface League {
  version: number;
  name: string;
  seed: number;
  rng: RngState;
  season: number;
  phase: Phase;
  week: number; // next week to play: preseason 1-3 (4 = preseason over), regular 1-18, playoffs 19-22
  userTeamId: number;
  teams: Team[];
  players: Record<number, Player>;
  nextPlayerId: number;
  nextGameId: number;
  games: Game[]; // current season only (regular season and playoffs)
  preGames: Game[]; // current season's preseason games
  boxScores: Record<number, BoxScore>; // current season only
  playoffSeeds: Record<Conference, number[]> | null;
  history: SeasonSummary[];
  news: { season: number; week: number; text: string }[];
  settings: Settings;
  prevDivRank: Record<number, number>; // teamId -> 0-3 finish in division last season
  draftClass: Player[]; // prospects for the next draft (held outside players until drafted)
  draftYear: number; // year of the next draft
}
