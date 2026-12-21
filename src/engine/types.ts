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
  void?: boolean; // void year: no salary, only carries bonus proration; the deal ends before it
}

/** One-year deals from the re-sign stage. */
export type TagKind = 'exclusive' | 'franchise' | 'transition';
export type TenderKind = '1st' | '2nd' | 'original' | 'rofr' | 'erfa';

export interface Contract {
  signedSeason: number;
  years: ContractYear[]; // every season of the deal, including past ones
  signingBonus: number;
  restructured?: number; // last season this deal was restructured
  tag?: TagKind; // franchise / transition tag (one-year deal)
  tender?: TenderKind; // RFA / ERFA tender (one-year deal)
  rookie?: boolean; // rookie-scale deal (first-rounders get a 5th-year option)
  option?: 'exercised' | 'declined';
}

export interface Injury {
  weeks: number; // games/weeks still to miss (hidden: the team sees the lo-hi range)
  desc: string;
  fresh?: boolean; // happened this week: do not count this week toward recovery
  lo?: number; // expected recovery range shown to the team, in weeks
  hi?: number;
}

/** Injured reserve: off the 53-man roster (still paid, still on the cap). */
export interface InjuredReserve {
  season: number;
  week: number; // week placed (regular season week, 0 = before Week 1)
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
  statTeams?: Record<number, number[]>; // season -> teams he played for that season, in order
  preStats?: Record<number, StatLine>; // preseason games, current season only
  real: boolean; // from seed data (approximate)
  retired?: boolean;
  ps?: boolean; // on the practice squad (not the 53-man roster)
  college?: string;
  draft?: DraftInfo | null; // null = undrafted
  xp?: number; // in-season experience toward the next small rating bump
  scout?: number; // draft prospects: the user's scouting progress, 0-100
  combine?: boolean; // draft prospects: combine measurables are known
  devHistory?: number; // last season the dev trait changed
  // Phase 3
  ir?: InjuredReserve | null; // on injured reserve
  retiredSeason?: number; // last season he played
  peakOvr?: number; // best overall at any league year start
  legacy?: number;
  medical?: { desc: string; risk: 1 | 2 }; // medical history from college (known after the combine)
  gem?: number; // hidden extra ceiling (a breakout waiting to happen); nobody can see it
  generational?: boolean; // once-in-a-generation prospect
  breakout?: number; // season he broke out // career legacy points for the Hall of Fame (seasons well above average)
  wear?: number; // 0-100 wear and tear this season: raises injury risk, dulls speed
  holdout?: number; // season he is holding out (unhappy with his contract)
  demand?: number; // season he asked to be traded
  awards?: string[]; // e.g. "2027 MVP", "2027 All-Pro"
  potw?: Record<number, number>; // season -> Player of the Week honors
}

export type CoachRole = 'HC' | 'OC' | 'DC';
export const COACH_ARCHETYPES = ['Offensive Guru', 'Defensive Genius', 'Development Wizard'] as const;
export type CoachArchetype = (typeof COACH_ARCHETYPES)[number];

export interface Coach {
  id: number;
  first: string;
  last: string;
  role: CoachRole;
  archetype: CoachArchetype;
  level: number; // 1-10
  age: number;
  teamId: number | null; // null = available
  abilities: string[];
  w: number; // career record as a head coach (or with his units, for coordinators)
  l: number;
  t: number;
  playoffW: number;
  titles: number;
  since: number; // season hired by the current team
  real?: boolean;
  retired?: boolean;
  tend?: import('../data/coachTendencies').CoachTendencies; // generated head coaches (real ones come from the data file)
}

export type NewsKind = 'story' | 'trade' | 'signing' | 'release' | 'injury' | 'coach' | 'award' | 'record' | 'draft' | 'contract' | 'morale' | 'game' | 'general';

export interface NewsItem {
  season: number;
  week: number;
  text: string;
  kind?: NewsKind;
  team?: number; // the team it is mostly about
}

export interface AwardWinner {
  award: string; // MVP, OPOY, DPOY, OROY, DROY, COY
  playerId?: number;
  coachId?: number;
  name: string;
  pos?: string;
  teamId: number;
  line: string; // stat line or record
}

export interface AllProPick {
  slot: string; // QB, RB, WR, TE, T, G, C, EDGE, DT, LB, CB, S, K, P
  playerId: number;
  name: string;
  teamId: number;
}

export interface RecordEntry {
  value: number;
  playerId?: number;
  teamId?: number;
  name: string;
  season: number; // season set (for career records: the season it was last updated)
}

export interface LeagueRecords {
  single: Partial<Record<string, RecordEntry>>; // stat key -> single-season record
  career: Partial<Record<string, RecordEntry>>;
  team: Partial<Record<string, RecordEntry>>; // 'wins', 'points', 'fewestAllowed'
}

/** Contract talks for one player in one league year. */
export interface Negotiation {
  season: number;
  patience: number; // 0-100: each offer below his ask uses some up; at 0 he stops talking
  offers: number;
  walked: boolean;
  last?: string; // his last response
  counter?: { years: number; apy: number; bonusPct: number; gtdYears: number }; // his agent's counter offer
}

export interface FantasyDraft {
  order: number[]; // team ids, round 1 order (snake)
  pick: number; // overall pick index, 0-based
  rounds: number;
  log: string[];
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
  strategy?: import('./strategy').Strategy; // my game management overrides (Coaches screen)
  deadMoney: Record<number, number>; // season -> $K
  rollover: Record<number, number>; // season -> $K carried into that season
  hc?: number | null; // coach ids
  oc?: number | null;
  dc?: number | null;
  scheme?: import('./schemes').TeamScheme;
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
  fourthAtt?: number;
  fourthConv?: number;
  twoAtt?: number;
  fourthExp?: number; // tries an average coach would have made in the same spots (aggressiveness = fourthAtt / this)
  fourthGo?: number; // tries made in those same (non-desperation) spots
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
  weather?: string;
  plans?: { home: string; away: string }; // game plans used, e.g. "Run Heavy / Blitz"
}

/** Jobs my staff handles for me when I Advance (Settings > Auto-manage). */
export interface AutoManage {
  resign: boolean; // re-sign, tag and option the way a CPU team would when leaving Re-Sign Players
  ir: boolean; // move long-term injured to IR (signing a replacement) and activate them when healthy
  fill: boolean; // sign free agents when the roster falls below position minimums or the 46 needed to play
  cutdown: boolean; // cut to 53 before Week 1
}

export interface Settings {
  injuries: boolean;
  injuryRate: number; // multiplier
  salaryCap: boolean;
  simRandomness: number; // multiplier
  progressionSpeed: number;
  tradeDifficulty: 'Easy' | 'Normal' | 'Hard';
  tradeDeadline: boolean;
  draftClassStrength: number; // shifts generated prospect ratings (+/- OVR points)
  gmCanBeFired: boolean;
  holdouts: boolean; // holdouts and trade demands
  wearAndTear: boolean;
}

/**
 * The year loop. After the Super Bowl ('seasonEnd') the new league year starts with the
 * offseason stages, one per Advance (like Madden's Franchise offseason):
 *   1 Re-Sign Players (tags, tenders, 5th-year options)  'resign'
 *   2-4 Free Agency Day 1 (the 12-hour Frenzy), Day 2, Day 3  'freeAgency'
 *   5 Draft Prep and Combine  'draftPrep'
 *   6 The Draft  'draft'
 *   7 Undrafted Rookies  'udfa'
 * Progression and aging run when training camp opens ('preseason').
 */
export type Phase = 'preseason' | 'regular' | 'playoffs' | 'seasonEnd' | 'resign' | 'freeAgency' | 'draftPrep' | 'draft' | 'udfa';

/** A tradable draft pick. `season` is the draft year. */
export interface PickAsset {
  id: number;
  season: number;
  round: number;
  orig: number; // team whose record sets the slot
  owner: number;
}

export interface TradeSide {
  teamId: number;
  players: number[];
  picks: number[]; // PickAsset ids
}

export interface TradeRecord {
  season: number;
  week: number;
  phase: Phase;
  sides: [TradeSide, TradeSide];
  text: string;
}

/** A trade a CPU team has offered the user. */
export interface TradeOffer {
  id: number;
  from: TradeSide; // what the CPU team gives
  to: TradeSide; // what the user gives
  note: string;
  expires: string; // phase/week key after which the offer lapses
}

export interface FaOffer {
  playerId: number;
  teamId: number;
  years: number;
  apy: number; // $K
  bonusPct: number;
  gtdYears: number;
  hour: number; // when it was made: (day - 1) * 12 + hour
  sheet?: boolean; // offer sheet to a restricted / tagged player
}

/** A free-agent signing (Free Agents > Signed). */
export interface Signing {
  season: number;
  playerId: number;
  teamId: number;
  from: number | null; // last team he played for (null: none, e.g. an undrafted rookie)
  years: number;
  apy: number; // $K a year
  total: number; // $K over the whole deal
  gtd: number; // $K guaranteed (signing bonus + guaranteed base)
  when: string; // "Frenzy hour 3", "Day 2", "Undrafted", ...
  ovr: number; // at signing
  age: number;
}

export interface FaState {
  day: number; // 1 = Frenzy day, 2-3 = open market
  hour: number; // Day 1 Frenzy hours played so far (0-12)
  offers: FaOffer[];
  /** Offer sheets the user must answer: a CPU team signed one of the user's restricted players. */
  sheets: FaOffer[];
  log: string[];
}

export interface DraftSlot {
  overall: number;
  round: number;
  pickId: number;
  playerId?: number;
  grade?: string; // pick grade: value at the slot vs where the consensus board had him, plus need
}

export interface DraftState {
  year: number;
  slots: DraftSlot[];
  next: number; // index into slots of the pick on the clock
  /** CPU offers to move up into the user's slot while the user is on the clock. */
  offers: TradeOffer[];
  log: string[];
  rank?: Record<number, number>; // prospect id -> consensus board rank when the draft started
}

export type ScoutRegion = 'National' | 'West' | 'Central' | 'Northeast' | 'Southeast';

export interface Scout {
  name: string;
  tier: 1 | 2 | 3;
  region: ScoutRegion;
}

export interface ScoutingState {
  year: number; // draft year being scouted
  scouts: Scout[];
  regional: boolean; // Week 3 pass done
  national: boolean; // Week 8 pass done
  focus: number[]; // up to 3 prospect ids for the Week 11 focus pass
  focusDone: boolean;
  combine: boolean;
  interviews?: number[]; // prospects the user interviewed (personality known)
}

export type TrainingFocus = 'Balanced' | 'Offense' | 'Defense' | 'Young Players' | 'Rest';

export interface SeasonSummary {
  season: number;
  champion: number | null;
  runnerUp: number | null;
  records: Record<number, [number, number, number]>; // teamId -> W L T
  userTeamId: number;
  awards?: AwardWinner[];
  allPro?: AllProPick[];
  points?: Record<number, [number, number]>; // teamId -> points for, against
  playoffs?: Record<number, string>; // teamId -> how its playoff run ended ('Won Super Bowl', 'Lost Divisional', ...)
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
  h2h?: Record<string, [number, number, number]>; // 'a-b' (a < b) -> a wins, b wins, ties since 2026 (regular season and playoffs)
  news: NewsItem[];
  settings: Settings;
  prevDivRank: Record<number, number>; // teamId -> 0-3 finish in division last season
  draftClass: Player[]; // prospects for the next draft (held outside players until drafted)
  draftYear: number; // year of the next draft
  // Phase 2
  picks: PickAsset[];
  nextPickId: number;
  draftOrder: number[] | null; // team ids in first-round order, set when the league year starts
  draft: DraftState | null;
  fa: FaState | null;
  scouting: ScoutingState;
  trades: TradeRecord[];
  offers: TradeOffer[]; // incoming CPU offers to the user
  nextOfferId: number;
  tradeBlock: number[]; // the user's players on the block
  training: TrainingFocus;
  tagged: Record<number, number>; // teamId -> season a franchise/transition tag was used
  // Phase 3
  coaches: Record<number, Coach>;
  nextCoachId: number;
  approval: number; // the user's (GM) approval rating, 0-100
  hiredSeason: number; // season the user took over the current team
  fired: { season: number; offers: number[] } | null; // the user was fired; team ids offering a job
  records: LeagueRecords;
  negotiations: Record<number, Negotiation>;
  fantasy: FantasyDraft | null;
  expectedWins?: Record<number, number>; // owner's expectation this season, set at Week 1
  hallOfFame?: import('./legacy').HofEntry[];
  auto?: AutoManage;
  signings?: Signing[]; // free-agent signings, this league year and last
  inboxRead?: number; // newsCount when the inbox was last opened
  newsCount?: number; // every news item ever posted (for unread counts)
  stories?: { season: number; flags: string[]; tradeIdx: number; gs?: Record<number, number>; started?: number[] }; // storylines already told this season
  rivalries?: Record<string, import('./rivalry').RivalryState>; // 'a-b' (a < b) team ids
  gamePlan?: import('./gameDay').GamePlan; // my game plan (Auto = the suggested one)
  ownerGoals?: { season: number; teamId: number; goals: import('./goals').OwnerGoal[] }; // the owner's goals for this season, set at Week 1
}
