import { useMemo, useState } from 'react';
import { rivalry, rivalryLevel } from '../../engine/rivalry';
import { useGame, useLeague } from '../store';
import { Chips, DataTable, Header, Segmented, TeamChip, type Column } from '../components';
import { computeRecords, conferenceSeeds, divisionStandings, fmtRecord, pct, recPct, type TeamRecord } from '../../engine/standings';
import type { Conference, Game, Player, StatKey } from '../../engine/types';
import { ResultText } from './Home';
import { statSeason } from '../../engine/season';
import { powerRankings, type PowerRow } from '../../engine/powerRankings';
import { teamSeasonStats, type TeamSeasonStats } from '../../engine/teamStats';

type LTab = 'schedule' | 'standings' | 'power' | 'leaders';

export function LeagueScreen({ tab }: { tab?: LTab }) {
  const [t, setT] = useState<LTab>(tab ?? 'schedule');
  return (
    <>
      <Header title="League" back={false} />
      <div className="content">
        <Segmented
          value={t}
          onChange={setT}
          options={[
            { value: 'schedule', label: 'Schedule' },
            { value: 'standings', label: 'Standings' },
            { value: 'power', label: 'Power' },
            { value: 'leaders', label: 'Leaders' },
          ]}
        />
        {t === 'schedule' && <Schedule />}
        {t === 'standings' && <Standings />}
        {t === 'power' && <Power />}
        {t === 'leaders' && <Leaders />}
      </div>
    </>
  );
}

function Schedule() {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const user = league.userTeamId;
  const [view, setView] = useState<string>(league.phase === 'preseason' ? 'Pre' : 'Mine');
  const weeks = ['Pre', 'Mine', ...Array.from({ length: 18 }, (_, i) => String(i + 1)), 'Playoffs'];

  const games = useMemo(() => {
    if (view === 'Pre') return [...(league.preGames ?? [])].sort((a, b) => a.week - b.week || Number(b.home === user || b.away === user) - Number(a.home === user || a.away === user));
    if (view === 'Mine') return league.games.filter((g) => g.home === user || g.away === user).sort((a, b) => a.week - b.week);
    if (view === 'Playoffs') return league.games.filter((g) => g.round).sort((a, b) => a.week - b.week);
    return league.games.filter((g) => g.week === Number(view));
  }, [league, view, user, league.games.length, league.week]);

  const recs = useMemo(() => computeRecords(league), [league, league.week, league.phase]);

  if (view === 'Mine') {
    const byWeek = new Map(games.map((g) => [g.week, g]));
    const rows = Array.from({ length: 18 }, (_, i) => i + 1).map((w) => ({ w, g: byWeek.get(w) }));
    const playoff = games.filter((g) => g.round);
    return (
      <>
        <Chips value={view} options={weeks} onChange={setView} />
        <div className="card">
          {rows.map(({ w, g }) =>
            g ? (
              <MyGameRow key={w} g={g} label={`W${w}`} recs={recs} />
            ) : (
              <div key={w} className="game-row" style={{ cursor: 'default' }}>
                <span className="wk">W{w}</span>
                <span className="opp muted">BYE</span>
              </div>
            ),
          )}
          {playoff.map((g) => (
            <MyGameRow key={g.id} g={g} label={g.round!.split(' ').map((s) => s[0]).join('')} recs={recs} />
          ))}
        </div>
      </>
    );
  }

  return (
    <>
      <Chips value={view} options={weeks} onChange={setView} />
      <div className="card">
        {games.length === 0 && <div className="muted">{view === 'Pre' ? 'No preseason games this year.' : 'No games yet.'}</div>}
        {view === 'Pre' && games.length > 0 && <div className="small muted" style={{ marginBottom: 6 }}>Preseason games don't count in the standings. Starters play about one quarter.</div>}
        {games.map((g) => {
          const h = league.teams[g.home];
          const a = league.teams[g.away];
          const mine = g.home === user || g.away === user;
          return (
            <button key={g.id} className="game-row" onClick={() => g.played && navigate({ name: 'box', gameId: g.id })} style={mine ? { background: '#1c2533' } : undefined}>
              <span className="opp">
                {g.round && <span className="small muted">{g.round}</span>}
                {g.preseason && <span className="small muted">P{g.week}</span>}
                <TeamChip team={a} small />
                <b className="num" style={{ width: 24, textAlign: 'right' }}>{g.played ? g.as : ''}</b>
                <span className="muted small">@</span>
                <TeamChip team={h} small />
                <b className="num" style={{ width: 24 }}>{g.played ? g.hs : ''}</b>
                {g.ot && <span className="small muted">OT</span>}
                {!g.preseason && rivalryLevel(rivalry(league, g.home, g.away)?.heat ?? 0) >= 2 && <span className="small" title="Rivalry game">🔥</span>}
              </span>
              <span className="muted small">{g.played ? 'Final ›' : 'Upcoming'}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

function MyGameRow({ g, label, recs }: { g: Game; label: string; recs: Map<number, TeamRecord> }) {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const user = league.userTeamId;
  const opp = league.teams[g.home === user ? g.away : g.home];
  return (
    <button className="game-row" onClick={() => g.played && navigate({ name: 'box', gameId: g.id })}>
      <span className="wk">{label}</span>
      <span className="opp">
        <span className="muted" style={{ width: 18 }}>{g.home === user ? 'vs' : '@'}</span>
        <TeamChip team={opp} small />
        <span className="small">{opp.name}</span>
        <span className="small muted">{fmtRecord(recs.get(opp.id)!)}</span>
      </span>
      {g.played ? <ResultText g={g} teamId={user} /> : <span className="muted small">—</span>}
    </button>
  );
}

function Standings() {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const [mode, setMode] = useState<'division' | 'conference'>('division');
  const [conf, setConf] = useState<Conference>(league.teams[league.userTeamId].conf);
  const recs = useMemo(() => computeRecords(league), [league, league.week, league.phase]);
  const divs = useMemo(() => divisionStandings(league, recs), [league, recs]);
  const seeds = useMemo(() => conferenceSeeds(league, conf, recs), [league, recs, conf]);

  const columns = (seeded: boolean): Column<TeamRecord>[] => [
    {
      key: 'team',
      label: 'Team',
      sticky: true,
      render: (r) => (
        <span className="row">
          {seeded && <span className="muted small" style={{ width: 16 }}>{seeds.indexOf(r.teamId) < 7 ? seeds.indexOf(r.teamId) + 1 : ''}</span>}
          <TeamChip team={league.teams[r.teamId]} small />
        </span>
      ),
    },
    { key: 'wlt', label: 'W-L-T', align: 'right', render: (r) => `${r.w}-${r.l}-${r.t}` },
    { key: 'pct', label: 'PCT', align: 'right', render: (r) => recPct(r).toFixed(3).replace(/^0/, '') },
    { key: 'div', label: 'DIV', align: 'right', render: (r) => fmtRecord({ w: r.divW, l: r.divL, t: r.divT }) },
    { key: 'conf', label: 'CONF', align: 'right', render: (r) => fmtRecord({ w: r.confW, l: r.confL, t: r.confT }) },
    { key: 'pf', label: 'PF', align: 'right', render: (r) => r.pf },
    { key: 'pa', label: 'PA', align: 'right', render: (r) => r.pa },
    { key: 'net', label: 'NET', align: 'right', render: (r) => <span className={r.pf - r.pa > 0 ? 'good' : r.pf - r.pa < 0 ? 'bad' : ''}>{r.pf - r.pa > 0 ? '+' : ''}{r.pf - r.pa}</span> },
    { key: 'strk', label: 'STRK', align: 'right', render: (r) => r.streak || '-' },
  ];

  return (
    <>
      <Segmented value={mode} onChange={setMode} options={[{ value: 'division', label: 'Division' }, { value: 'conference', label: 'Conference' }]} />
      <Segmented value={conf} onChange={setConf} options={[{ value: 'AFC', label: 'AFC' }, { value: 'NFC', label: 'NFC' }]} />
      {mode === 'division' &&
        Object.entries(divs)
          .filter(([k]) => k.startsWith(conf))
          .map(([k, ids]) => (
            <div key={k} style={{ marginBottom: 12 }}>
              <div className="small muted" style={{ fontWeight: 700, margin: '4px 0' }}>{k}</div>
              <DataTable rows={ids.map((id) => recs.get(id)!)} columns={columns(false)} rowKey={(r) => r.teamId} maxHeight="none" onRowClick={(r) => navigate({ name: 'roster', teamId: r.teamId })} rowClass={(r) => (r.teamId === league.userTeamId ? 'user-row' : '')} />
            </div>
          ))}
      {mode === 'conference' && (
        <>
          <DataTable rows={seeds.map((id) => recs.get(id)!)} columns={columns(true)} rowKey={(r) => r.teamId} maxHeight="none" onRowClick={(r) => navigate({ name: 'roster', teamId: r.teamId })} rowClass={(r) => `${r.teamId === league.userTeamId ? 'user-row' : ''} ${seeds.indexOf(r.teamId) === 6 ? 'cut-line' : ''}`} />
          <p className="small muted">Seeds 1-4 are division winners; 5-7 are wild cards. The line marks the playoff cut. The 1 seed gets a bye. Ties are broken with NFL procedures (head-to-head, division/conference record, common games, strength of victory and schedule).</p>
        </>
      )}
      <p className="small muted">Win pct counts ties as half a win: {pct(1, 0, 1).toFixed(3)} for 1-0-1.</p>
    </>
  );
}

function Power() {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const rows = useMemo(() => powerRankings(league), [league, league.week, league.phase]);
  const played = rows.some((r) => r.rec.w + r.rec.l + r.rec.t > 0);
  const columns: Column<PowerRow>[] = [
    { key: 'rank', label: '#', sort: (r) => r.rank, render: (r) => <b>{r.rank}</b> },
    {
      key: 'chg',
      label: '±',
      align: 'right',
      sort: (r) => (r.prev ?? r.rank) - r.rank,
      render: (r) => {
        const d = (r.prev ?? r.rank) - r.rank;
        return <span className={d > 0 ? 'good' : d < 0 ? 'bad' : 'muted'}>{d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : '–'}</span>;
      },
    },
    { key: 'team', label: 'Team', sticky: true, render: (r) => <TeamChip team={league.teams[r.teamId]} small /> },
    { key: 'rec', label: 'W-L-T', align: 'right', sort: (r) => recPct(r.rec), render: (r) => `${r.rec.w}-${r.rec.l}-${r.rec.t}` },
    { key: 'ovr', label: 'OVR', align: 'right', sort: (r) => r.ratings.overall, render: (r) => r.ratings.overall.toFixed(1) },
    { key: 'off', label: 'OFF', align: 'right', sort: (r) => r.ratings.offense, render: (r) => Math.round(r.ratings.offense) },
    { key: 'def', label: 'DEF', align: 'right', sort: (r) => r.ratings.defense, render: (r) => Math.round(r.ratings.defense) },
    {
      key: 'net',
      label: 'NET',
      align: 'right',
      sort: (r) => r.rec.pf - r.rec.pa,
      render: (r) => {
        const n = r.rec.pf - r.rec.pa;
        return <span className={n > 0 ? 'good' : n < 0 ? 'bad' : ''}>{n > 0 ? '+' : ''}{n}</span>;
      },
    },
    {
      key: 'last',
      label: 'Last 5',
      render: (r) => (
        <span className="num small">
          {r.last.length ? r.last.map((x, i) => <span key={i} className={x === 'W' ? 'good' : x === 'L' ? 'bad' : 'muted'}>{x}</span>) : '—'}
        </span>
      ),
    },
  ];
  return (
    <>
      <DataTable rows={rows} columns={columns} rowKey={(r) => r.teamId} initialSort="rank" initialDir="asc" maxHeight="none" onRowClick={(r) => navigate({ name: 'roster', teamId: r.teamId })} rowClass={(r) => (r.teamId === league.userTeamId ? 'user-row' : '')} />
      <p className="small muted">
        {played
          ? 'Ranked by results (record, point differential, last 4 games) blended with roster strength. Results count for more as the season goes on. ± is the change since last week.'
          : 'No games yet: ranked by roster strength (starting lineup OVR). Results take over as the season is played.'}
      </p>
    </>
  );
}

const LEADER_CATS: { label: string; key: StatKey; min?: (league: number) => number; fmt?: (v: number) => string }[] = [
  { label: 'Pass Yds', key: 'py' },
  { label: 'Pass TD', key: 'ptd' },
  { label: 'INT Thrown', key: 'pint' },
  { label: 'Rush Yds', key: 'ry' },
  { label: 'Rush TD', key: 'rtd' },
  { label: 'Receptions', key: 'rec' },
  { label: 'Rec Yds', key: 'recy' },
  { label: 'Rec TD', key: 'rectd' },
  { label: 'Tackles', key: 'tk' },
  { label: 'Sacks', key: 'sacks' },
  { label: 'Interceptions', key: 'dint' },
  { label: 'FG Made', key: 'fgm' },
];

function Leaders() {
  const league = useLeague();
  const [who, setWho] = useState<'players' | 'teams'>('players');
  return (
    <>
      <Segmented value={who} onChange={setWho} options={[{ value: 'players', label: 'Players' }, { value: 'teams', label: 'Team stats' }]} />
      {who === 'players' ? <PlayerLeaders /> : <TeamStatsTable key={league.season} />}
    </>
  );
}

function TeamStatsTable() {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const rows = useMemo(() => teamSeasonStats(league).filter((r) => r.gp > 0), [league, league.week, league.phase]);
  const pg = (n: number, r: TeamSeasonStats) => n / r.gp;
  const num = (key: string, label: string, f: (r: TeamSeasonStats) => number, digits = 1, lowGood = false): Column<TeamSeasonStats> => ({
    key,
    label,
    align: 'right',
    sort: (r) => (lowGood ? -f(r) : f(r)),
    render: (r) => {
      const rank = [...rows].sort((a, b) => (lowGood ? f(a) - f(b) : f(b) - f(a))).indexOf(r) + 1;
      return <span className={rank <= 5 ? 'good' : rank > rows.length - 5 ? 'bad' : ''}>{f(r).toFixed(digits)}</span>;
    },
  });
  const columns: Column<TeamSeasonStats>[] = [
    { key: 'team', label: 'Team', sticky: true, render: (r) => <TeamChip team={league.teams[r.teamId]} small /> },
    num('ppg', 'PPG', (r) => pg(r.pf, r)),
    num('oppg', 'Opp PPG', (r) => pg(r.pa, r), 1, true),
    num('ypg', 'YPG', (r) => pg(r.yards, r)),
    num('oypg', 'Opp YPG', (r) => pg(r.oppYards, r), 1, true),
    num('pass', 'Pass YPG', (r) => pg(r.passYds, r)),
    num('rush', 'Rush YPG', (r) => pg(r.rushYds, r)),
    num('ypp', 'Yds/Play', (r) => r.yards / Math.max(1, r.plays), 2),
    num('oypp', 'Opp Y/P', (r) => r.oppYards / Math.max(1, r.oppPlays), 2, true),
    num('third', '3rd %', (r) => (100 * r.thirdConv) / Math.max(1, r.thirdAtt)),
    num('fourth', '4th att', (r) => r.fourthAtt, 0),
    num('fourthPct', '4th %', (r) => (100 * r.fourthConv) / Math.max(1, r.fourthAtt)),
    num('aggr', '4th aggr', (r) => r.fourthGo / Math.max(1, r.fourthExp), 2),
    num('to', 'TO', (r) => r.turnovers, 0, true),
    num('take', 'Takeaways', (r) => r.takeaways, 0),
    num('sacks', 'Sacks', (r) => r.sacks, 0),
    num('sacked', 'Sacked', (r) => r.sacked, 0, true),
  ];
  if (!rows.length) return <p className="small muted">Team stats appear once regular-season games are played.</p>;
  return (
    <>
      <DataTable rows={rows} columns={columns} rowKey={(r) => r.teamId} initialSort="ppg" maxHeight="none" onRowClick={(r) => navigate({ name: 'roster', teamId: r.teamId })} rowClass={(r) => (r.teamId === league.userTeamId ? 'user-row' : '')} />
      <p className="small muted">{league.season} regular season. Green = top 5 in the league, red = bottom 5. Tap a column to sort.</p>
    </>
  );
}

function PlayerLeaders() {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const [cat, setCat] = useState(LEADER_CATS[0].label);
  const [kind, setKind] = useState<'regular' | 'preseason'>(league.phase === 'preseason' ? 'preseason' : 'regular');
  const c = LEADER_CATS.find((x) => x.label === cat)!;
  const rows = useMemo(() => {
    const out: { p: Player; v: number; gp: number }[] = [];
    for (const p of Object.values(league.players)) {
      const s = kind === 'preseason' ? p.preStats?.[statSeason(league)] : p.stats[statSeason(league)];
      if (!s || !s[c.key]) continue;
      out.push({ p, v: s[c.key]!, gp: s.gp ?? 0 });
    }
    return out.sort((a, b) => b.v - a.v).slice(0, 30);
  }, [league, league.week, c.key, kind]);

  const columns: Column<{ p: Player; v: number; gp: number }>[] = [
    { key: 'rank', label: '#', render: (r) => rows.indexOf(r) + 1 },
    { key: 'name', label: 'Player', sticky: true, render: (r) => `${r.p.first[0]}. ${r.p.last}` },
    { key: 'team', label: 'Team', render: (r) => (r.p.teamId !== null ? <TeamChip team={league.teams[r.p.teamId]} small /> : 'FA') },
    { key: 'pos', label: 'Pos', render: (r) => r.p.pos },
    { key: 'v', label: cat, align: 'right', render: (r) => <b>{r.v}</b> },
    { key: 'gp', label: 'GP', align: 'right', render: (r) => r.gp },
    { key: 'pg', label: 'Per G', align: 'right', render: (r) => (r.gp ? (r.v / r.gp).toFixed(1) : '-') },
  ];

  return (
    <>
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: 'regular', label: 'Regular Season' },
          { value: 'preseason', label: 'Preseason' },
        ]}
      />
      <Chips value={cat} options={LEADER_CATS.map((x) => x.label)} onChange={setCat} />
      <div className="small muted" style={{ marginBottom: 6 }}>
        {statSeason(league)} {kind === 'preseason' ? 'preseason (does not count toward season stats)' : 'regular season'}
      </div>
      <DataTable rows={rows} columns={columns} rowKey={(r) => r.p.id} onRowClick={(r) => navigate({ name: 'player', id: r.p.id })} rowClass={(r) => (r.p.teamId === league.userTeamId ? 'user-row' : '')} />
    </>
  );
}
