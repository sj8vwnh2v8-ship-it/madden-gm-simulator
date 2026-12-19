# Applies EA Madden ratings (overall, attributes, archetype, dev trait, jersey, college)
# to the bundled roster CSVs in src/data/rosters/.
#
# Input: a JSON list of players as embedded in the EA ratings pages
# (www.ea.com/games/madden-nfl/ratings?iteration=...&page=N, __NEXT_DATA__ ->
# props.pageProps.ratingDetails.items). Run from the repo root:
#   python3 -I src/dev/applyEaRatings.py path/to/ratings.json
#
# Matching is by team and name (punctuation and suffixes ignored), then by name alone
# when exactly one EA player has it. The roster file stays authoritative for team,
# position, age, status and contract.
import csv, io, json, re, sys, collections

TEAMS = {
    'Arizona Cardinals': 'ARI', 'Atlanta Falcons': 'ATL', 'Baltimore Ravens': 'BAL', 'Buffalo Bills': 'BUF',
    'Carolina Panthers': 'CAR', 'Chicago Bears': 'CHI', 'Cincinnati Bengals': 'CIN', 'Cleveland Browns': 'CLE',
    'Dallas Cowboys': 'DAL', 'Denver Broncos': 'DEN', 'Detroit Lions': 'DET', 'Green Bay Packers': 'GB',
    'Houston Texans': 'HOU', 'Indianapolis Colts': 'IND', 'Jacksonville Jaguars': 'JAX', 'Kansas City Chiefs': 'KC',
    'Las Vegas Raiders': 'LV', 'Los Angeles Chargers': 'LAC', 'Los Angeles Rams': 'LAR', 'Miami Dolphins': 'MIA',
    'Minnesota Vikings': 'MIN', 'New England Patriots': 'NE', 'New Orleans Saints': 'NO', 'NY Giants': 'NYG',
    'NY Jets': 'NYJ', 'Philadelphia Eagles': 'PHI', 'Pittsburgh Steelers': 'PIT', 'San Francisco 49ers': 'SF',
    'Seattle Seahawks': 'SEA', 'Tampa Bay Buccaneers': 'TB', 'Tennessee Titans': 'TEN', 'Washington Commanders': 'WAS',
}

# Game attribute -> EA stat key. ELU has no EA equivalent and is derived below.
ATTR_MAP = [
    ('spd', 'speed'), ('acc', 'acceleration'), ('agi', 'agility'), ('cod', 'changeOfDirection'), ('str', 'strength'),
    ('jmp', 'jumping'), ('awr', 'awareness'), ('sta', 'stamina'), ('inj', 'injury'), ('tgh', 'toughness'),
    ('thp', 'throwPower'), ('sac', 'throwAccuracyShort'), ('mac', 'throwAccuracyMid'), ('dac', 'throwAccuracyDeep'),
    ('run', 'throwOnTheRun'), ('tup', 'throwUnderPressure'), ('pac', 'playAction'), ('car', 'carrying'),
    ('bcv', 'bCVision'), ('trk', 'trucking'), ('elu', None), ('sfa', 'stiffArm'), ('spm', 'spinMove'), ('jkm', 'jukeMove'),
    ('cth', 'catching'), ('cit', 'catchInTraffic'), ('spc', 'spectacularCatch'), ('srr', 'shortRouteRunning'),
    ('mrr', 'mediumRouteRunning'), ('drr', 'deepRouteRunning'), ('rls', 'release'), ('pbk', 'passBlock'),
    ('rbk', 'runBlock'), ('ibl', 'impactBlocking'), ('tak', 'tackle'), ('htp', 'hitPower'), ('pur', 'pursuit'),
    ('prc', 'playRecognition'), ('bsh', 'blockShedding'), ('pmv', 'powerMoves'), ('fmv', 'finesseMoves'),
    ('mcv', 'manCoverage'), ('zcv', 'zoneCoverage'), ('prs', 'press'), ('kpw', 'kickPower'), ('kac', 'kickAccuracy'),
    ('ret', 'kickReturn'),
]
ATTR_COLS = [a for a, _ in ATTR_MAP]
EXTRA_COLS = ['archetype', 'jersey', 'college'] + ATTR_COLS

# EA archetype id -> game archetype name, by game position group.
ARCH = {
    'QB_FieldGeneral': 'Field General', 'QB_StrongArm': 'Strong Arm', 'QB_Improviser': 'Improviser', 'QB_Scrambler': 'Scrambler',
    'HB_PowerBack': 'Power Back', 'HB_ElusiveBack': 'Elusive Back', 'HB_ReceivingBack': 'Receiving Back',
    'FB_Blocking': 'Blocking', 'FB_Utility': 'Utility',
    'WR_DeepThreat': 'Deep Threat', 'WR_Slot': 'Slot', 'WR_Physical': 'Physical', 'WR_Playmaker': 'Playmaker',
    'TE_VerticalThreat': 'Vertical Threat', 'TE_Blocking': 'Blocking', 'TE_Possession': 'Possession',
    'OT_PassProtector': 'Pass Protector', 'OT_Power': 'Power', 'OT_Agile': 'Agile',
    'G_PassProtector': 'Pass Protector', 'G_Power': 'Power', 'G_Agile': 'Agile',
    'C_PassProtector': 'Pass Protector', 'C_Power': 'Power', 'C_Agile': 'Agile',
    'DE_SmallerSpeedRusher': 'Speed Rusher', 'DE_SpeedRusher': 'Speed Rusher', 'DE_PowerRusher': 'Power Rusher', 'DE_RunStopper': 'Run Stopper',
    'DT_PowerRusher': 'Power Rusher', 'DT_SpeedRusher': 'Speed Rusher', 'DT_RunStopper': 'Run Stopper',
    'OLB_RunStopper': 'Run Stopper', 'OLB_PassCoverage': 'Pass Coverage', 'OLB_PassRusher': 'Pass Rusher',
    'MLB_FieldGeneral': 'Field', 'MLB_RunStopper': 'Run Stopper', 'MLB_PassCoverage': 'Pass Coverage',
    'CB_MantoMan': 'Man to Man', 'CB_Zone': 'Zone', 'CB_Slot': 'Slot',
    'S_Zone': 'Zone', 'S_Hybrid': 'Hybrid', 'S_RunSupport': 'Run Support',
    'KP_Accurate': 'Accurate', 'KP_Power': 'Power',
}
VALID = {
    'QB': {'Field General', 'Strong Arm', 'Improviser', 'Scrambler'}, 'HB': {'Power Back', 'Elusive Back', 'Receiving Back'},
    'FB': {'Blocking', 'Utility'}, 'WR': {'Deep Threat', 'Slot', 'Physical', 'Playmaker'},
    'TE': {'Vertical Threat', 'Blocking', 'Possession'},
    **{p: {'Pass Protector', 'Power', 'Agile'} for p in ['LT', 'LG', 'C', 'RG', 'RT']},
    **{p: {'Speed Rusher', 'Power Rusher', 'Run Stopper'} for p in ['LE', 'RE', 'DT']},
    **{p: {'Run Stopper', 'Pass Coverage', 'Pass Rusher'} for p in ['LOLB', 'ROLB']},
    'MLB': {'Field', 'Run Stopper', 'Pass Coverage'}, 'CB': {'Man to Man', 'Zone', 'Slot'},
    'FS': {'Zone', 'Hybrid', 'Run Support'}, 'SS': {'Zone', 'Hybrid', 'Run Support'},
    'K': {'Accurate', 'Power'}, 'P': {'Accurate', 'Power'}, 'LS': {'Snapper', 'Blocker'},
}


def key(s):
    s = re.sub(r"[^a-z0-9 ]", '', s.lower().replace('-', ' '))
    s = re.sub(r'\s+(jr|sr|ii|iii|iv|v)$', '', s.strip())
    return re.sub(r'\s+', ' ', s)


def qb_profiles():
    """QB archetypes from src/data/qbProfiles.ts: they set running style, so they win over EA's label."""
    out = {}
    for m in re.finditer(r"'([^']+)':\s*\{\s*archetype:\s*'([^']+)'", open('src/data/qbProfiles.ts').read()):
        out[key(m.group(1))] = m.group(2)
    return out


def main(path):
    ea = json.load(open(path))
    by_team = {}
    by_name = collections.defaultdict(list)
    for p in ea:
        team = TEAMS.get((p.get('team') or {}).get('label'))
        name = key(f"{p['firstName']} {p['lastName']}")
        by_team[(team, name)] = p
        by_name[name].append(p)
    qbs = qb_profiles()
    used = set()
    changed = []
    stats = collections.Counter()
    for t in sorted(set(TEAMS.values())):
        f = f'src/data/rosters/{t}.csv'
        lines = open(f).read().split('\n')
        team_lasts = [key(next(csv.reader([ln]))[2]).partition(' ')[2] for ln in lines if ln and not ln.startswith('#') and not ln.startswith('status')]
        out = []
        header = None
        for line in lines:
            if not line or line.startswith('#'):
                out.append(line)
                continue
            r = next(csv.reader([line]))
            if header is None:
                header = r[:12]
                out.append(','.join(header + EXTRA_COLS))
                continue
            old_extra = (r[12:] + [''] * len(EXTRA_COLS))[:len(EXTRA_COLS)]
            r = r[:12]
            row = dict(zip(header, r))
            name = key(row['name'])
            p = by_team.get((t, name))
            if p is None and len(by_name.get(name, [])) == 1:
                p = by_name[name][0]
                stats['matched by name only'] += 1
            if p is None:
                # Nicknames (Cam / Cameron, Dax / Daxton): same team, same last name, one first name starts the other.
                first, _, last = name.partition(' ')
                cands = [q for (tm, n), q in by_team.items() if tm == t and n.partition(' ')[2] == last
                         and (n.partition(' ')[0].startswith(first[:3]) or first.startswith(n.partition(' ')[0][:3]))]
                if len(cands) != 1:
                    # Mike / Michael, JT / Jaylahn: the only player with that last name on both rosters.
                    cands = [q for (tm, n), q in by_team.items() if tm == t and n.partition(' ')[2] == last]
                    if sum(1 for n2 in team_lasts if n2 == last) != 1:
                        cands = []
                if len(cands) == 1 and id(cands[0]) not in used:
                    p = cands[0]
                    stats['matched by nickname'] += 1
            extra = old_extra  # unmatched rows keep what they had (e.g. from an earlier ratings file)
            if p is not None and id(p) not in used:
                used.add(id(p))
                stats['matched'] += 1
                s = p['stats']
                vals = {}
                for col, k in ATTR_MAP:
                    if k:
                        vals[col] = int(s[k]['value'])
                vals['elu'] = round(0.4 * vals['jkm'] + 0.3 * vals['spm'] + 0.3 * vals['agi'])
                ovr = int(p['overallRating'])
                if str(ovr) != row['ovr']:
                    changed.append((t, row['name'], row['ovr'], ovr))
                row['ovr'] = str(ovr)
                # Dev trait: EA gives X-Factor and Superstar abilities only to those dev tiers.
                kinds = {a['type']['id'] for a in (p.get('playerAbilities') or [])}
                if 'xFactor' in kinds:
                    row['dev'] = 'X'
                elif 'superstarAbility' in kinds:
                    row['dev'] = 'SS'
                elif row['dev'] in ('X', 'SS'):
                    row['dev'] = 'S'
                pos = row['pos']
                arch = ARCH.get((p.get('archetype') or {}).get('id'), '')
                if pos == 'QB' and name in qbs:
                    arch = qbs[name]
                if arch not in VALID.get(pos, set()):
                    arch = ''
                jersey = str(p.get('jerseyNum') or '')
                extra = [arch, jersey, p.get('college') or ''] + [str(vals[c]) for c in ATTR_COLS]
            else:
                stats['not in EA data'] += 1
            r = [row.get(h, '') for h in header]
            b = io.StringIO()
            csv.writer(b, lineterminator='').writerow(r + extra)
            out.append(b.getvalue())
        open(f, 'w').write('\n'.join(out))
    unused = [p for p in ea if id(p) not in used]
    print(dict(stats), 'EA players not on any roster:', len(unused))
    big = sorted(changed, key=lambda c: -abs(int(c[2] or 0) - c[3]))
    print('OVR changes:', len(changed))
    for c in big[:40]:
        print('  ', *c)
    for p in sorted(unused, key=lambda p: -int(p['overallRating']))[:25]:
        print('  unmatched EA:', p['firstName'], p['lastName'], p['overallRating'], (p.get('team') or {}).get('label'))


main(sys.argv[1])
