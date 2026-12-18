import type { Conference, Division } from '../engine/types';

export interface TeamSeed {
  abbr: string;
  city: string;
  name: string;
  conf: Conference;
  div: Division;
  colors: [string, string];
  /** Rough home location, used later for Close to Home / Warm Weather / tax motivations. */
  state: string;
}

// Team ids are the index in this array. Order: AFC East/North/South/West, then NFC.
export const TEAMS: TeamSeed[] = [
  { abbr: 'BUF', city: 'Buffalo', name: 'Bills', conf: 'AFC', div: 'East', colors: ['#00338D', '#C60C30'], state: 'NY' },
  { abbr: 'MIA', city: 'Miami', name: 'Dolphins', conf: 'AFC', div: 'East', colors: ['#008E97', '#FC4C02'], state: 'FL' },
  { abbr: 'NE', city: 'New England', name: 'Patriots', conf: 'AFC', div: 'East', colors: ['#002244', '#C60C30'], state: 'MA' },
  { abbr: 'NYJ', city: 'New York', name: 'Jets', conf: 'AFC', div: 'East', colors: ['#125740', '#FFFFFF'], state: 'NJ' },
  { abbr: 'BAL', city: 'Baltimore', name: 'Ravens', conf: 'AFC', div: 'North', colors: ['#241773', '#9E7C0C'], state: 'MD' },
  { abbr: 'CIN', city: 'Cincinnati', name: 'Bengals', conf: 'AFC', div: 'North', colors: ['#FB4F14', '#000000'], state: 'OH' },
  { abbr: 'CLE', city: 'Cleveland', name: 'Browns', conf: 'AFC', div: 'North', colors: ['#FF3C00', '#311D00'], state: 'OH' },
  { abbr: 'PIT', city: 'Pittsburgh', name: 'Steelers', conf: 'AFC', div: 'North', colors: ['#FFB612', '#101820'], state: 'PA' },
  { abbr: 'HOU', city: 'Houston', name: 'Texans', conf: 'AFC', div: 'South', colors: ['#A71930', '#03202F'], state: 'TX' },
  { abbr: 'IND', city: 'Indianapolis', name: 'Colts', conf: 'AFC', div: 'South', colors: ['#2E6FD6', '#A2AAAD'], state: 'IN' },
  { abbr: 'JAX', city: 'Jacksonville', name: 'Jaguars', conf: 'AFC', div: 'South', colors: ['#006778', '#D7A22A'], state: 'FL' },
  { abbr: 'TEN', city: 'Tennessee', name: 'Titans', conf: 'AFC', div: 'South', colors: ['#4B92DB', '#C8102E'], state: 'TN' },
  { abbr: 'DEN', city: 'Denver', name: 'Broncos', conf: 'AFC', div: 'West', colors: ['#FB4F14', '#002244'], state: 'CO' },
  { abbr: 'KC', city: 'Kansas City', name: 'Chiefs', conf: 'AFC', div: 'West', colors: ['#E31837', '#FFB81C'], state: 'MO' },
  { abbr: 'LV', city: 'Las Vegas', name: 'Raiders', conf: 'AFC', div: 'West', colors: ['#A5ACAF', '#000000'], state: 'NV' },
  { abbr: 'LAC', city: 'Los Angeles', name: 'Chargers', conf: 'AFC', div: 'West', colors: ['#0080C6', '#FFC20E'], state: 'CA' },
  { abbr: 'DAL', city: 'Dallas', name: 'Cowboys', conf: 'NFC', div: 'East', colors: ['#3A6FB0', '#869397'], state: 'TX' },
  { abbr: 'NYG', city: 'New York', name: 'Giants', conf: 'NFC', div: 'East', colors: ['#0B2265', '#A71930'], state: 'NJ' },
  { abbr: 'PHI', city: 'Philadelphia', name: 'Eagles', conf: 'NFC', div: 'East', colors: ['#004C54', '#A5ACAF'], state: 'PA' },
  { abbr: 'WAS', city: 'Washington', name: 'Commanders', conf: 'NFC', div: 'East', colors: ['#7A1E2E', '#FFB612'], state: 'MD' },
  { abbr: 'CHI', city: 'Chicago', name: 'Bears', conf: 'NFC', div: 'North', colors: ['#C83803', '#0B162A'], state: 'IL' },
  { abbr: 'DET', city: 'Detroit', name: 'Lions', conf: 'NFC', div: 'North', colors: ['#0076B6', '#B0B7BC'], state: 'MI' },
  { abbr: 'GB', city: 'Green Bay', name: 'Packers', conf: 'NFC', div: 'North', colors: ['#2F6B4F', '#FFB612'], state: 'WI' },
  { abbr: 'MIN', city: 'Minnesota', name: 'Vikings', conf: 'NFC', div: 'North', colors: ['#6F3FB5', '#FFC62F'], state: 'MN' },
  { abbr: 'ATL', city: 'Atlanta', name: 'Falcons', conf: 'NFC', div: 'South', colors: ['#A71930', '#000000'], state: 'GA' },
  { abbr: 'CAR', city: 'Carolina', name: 'Panthers', conf: 'NFC', div: 'South', colors: ['#0085CA', '#101820'], state: 'NC' },
  { abbr: 'NO', city: 'New Orleans', name: 'Saints', conf: 'NFC', div: 'South', colors: ['#D3BC8D', '#101820'], state: 'LA' },
  { abbr: 'TB', city: 'Tampa Bay', name: 'Buccaneers', conf: 'NFC', div: 'South', colors: ['#D50A0A', '#34302B'], state: 'FL' },
  { abbr: 'ARI', city: 'Arizona', name: 'Cardinals', conf: 'NFC', div: 'West', colors: ['#97233F', '#FFB612'], state: 'AZ' },
  { abbr: 'LAR', city: 'Los Angeles', name: 'Rams', conf: 'NFC', div: 'West', colors: ['#2E5BBA', '#FFA300'], state: 'CA' },
  { abbr: 'SF', city: 'San Francisco', name: '49ers', conf: 'NFC', div: 'West', colors: ['#AA0000', '#B3995D'], state: 'CA' },
  { abbr: 'SEA', city: 'Seattle', name: 'Seahawks', conf: 'NFC', div: 'West', colors: ['#3C8D2F', '#69BE28'], state: 'WA' },
];

export const DIVISIONS: Division[] = ['East', 'North', 'South', 'West'];
export const CONFERENCES: Conference[] = ['AFC', 'NFC'];

/** Team ids in a division, in the fixed order above. */
export function divisionTeamIds(conf: Conference, div: Division): number[] {
  return TEAMS.map((t, i) => ({ t, i })).filter(({ t }) => t.conf === conf && t.div === div).map(({ i }) => i);
}
