import { useMemo, useState } from 'react';
import { useGame, useLeague } from '../store';
import { Chips, DataTable, Header, type Column } from '../components';
import { headToHead, seriesText } from '../../engine/teamStats';
import { FitMark, fitSort } from '../Schemes';
import { capHit, practiceSquad, teamPlayers, yearsLeft } from '../../engine/contracts';
import { injuredReserve, injuryText, wearLabel } from '../../engine/injury';
import { CONF_SHORT, DEV_SHORT, gradeClass, money, ovrClass } from '../format';
import { estimatedPotential, potentialConfidence, potentialGrade, projectedOvr } from '../../engine/progression';
import { POSITION_GROUPS } from '../../engine/positions';
import { POSITIONS, type Player } from '../../engine/types';
import { CONFIG } from '../../config';

const FILTERS = ['All', 'OFF', 'DEF', 'ST', 'PS', 'IR', ...POSITIONS, 'Injured'] as const;
type Filter = (typeof FILTERS)[number];

export function RosterScreen({ teamId }: { teamId?: number }) {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const navigate = useGame((s) => s.navigate);
  const [viewTeam, setViewTeam] = useState(teamId ?? league.userTeamId);
  const [filter, setFilter] = useState<Filter>('All');
  const team = league.teams[viewTeam];
  const isUser = viewTeam === league.userTeamId;

  const rows = useMemo(() => {
    if (filter === 'PS') return practiceSquad(league, viewTeam);
    if (filter === 'IR') return injuredReserve(league, viewTeam);
    const all = teamPlayers(league, viewTeam);
    const groups: Record<string, string[]> = { OFF: POSITION_GROUPS[0].positions, DEF: POSITION_GROUPS[1].positions, ST: POSITION_GROUPS[2].positions };
    return all.filter((p) => {
      if (filter === 'All') return true;
      if (filter === 'Injured') return !!p.injury;
      if (groups[filter]) return groups[filter].includes(p.pos);
      return p.pos === filter;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [league, viewTeam, filter, version]);

  const posOrder = (p: Player) => POSITIONS.indexOf(p.pos);
  const columns: Column<Player>[] = [
    {
      key: 'name',
      label: 'Player',
      sticky: true,
      render: (p) => (
        <span>
          {p.first[0]}. {p.last} {p.ps && <span className="tag">PS</span>} {p.ir && <span className="tag inj">IR</span>} {p.holdout && <span className="tag inj">HOLD</span>} {p.demand && <span className="tag inj" title="Wants a trade">TRADE</span>} {p.injury && !p.ir && <span className="tag inj" title={injuryText(p.injury)}>INJ</span>}
        </span>
      ),
      sort: (p) => p.last,
    },
    { key: 'pos', label: 'Pos', render: (p) => p.pos, sort: posOrder },
    { key: 'ovr', label: 'OVR', align: 'center', render: (p) => <span className={ovrClass(p.ovr)}>{p.ovr}</span>, sort: (p) => p.ovr },
    {
      key: 'pot',
      label: 'Pot',
      align: 'center',
      render: (p) => {
        const g = potentialGrade(estimatedPotential(p));
        const c = potentialConfidence(p).level;
        return (
          <span title={`Potential ${g}, ${c} confidence`}>
            <span className={gradeClass(g)}>{g}</span>
            {CONF_SHORT[c] && <span className="conf">{CONF_SHORT[c]}</span>}
          </span>
        );
      },
      sort: (p) => estimatedPotential(p),
    },
    {
      key: 'proj',
      label: 'Proj',
      align: 'center',
      render: (p) => {
        const n = projectedOvr(p, league.season, league.settings.progressionSpeed);
        const d = n - p.ovr;
        return (
          <span>
            {n} <span className={`small ${d > 0 ? 'good' : d < 0 ? 'bad' : 'muted'}`}>{d > 0 ? `+${d}` : d < 0 ? d : '·'}</span>
          </span>
        );
      },
      sort: (p) => projectedOvr(p, league.season, league.settings.progressionSpeed) - p.ovr,
    },
    { key: 'age', label: 'Age', align: 'right', render: (p) => p.age, sort: (p) => p.age },
    { key: 'dev', label: 'Dev', align: 'center', render: (p) => (p.dev === 'Normal' ? <span className="muted">N</span> : <span className={`tag dev-${DEV_SHORT[p.dev]}`}>{DEV_SHORT[p.dev]}</span>), sort: (p) => ['Normal', 'Star', 'Superstar', 'X-Factor'].indexOf(p.dev) },
    { key: 'cap', label: 'Cap Hit', align: 'right', render: (p) => money(capHit(p, league.season)), sort: (p) => capHit(p, league.season) },
    { key: 'yrs', label: 'Yrs', align: 'right', render: (p) => (p.contract ? yearsLeft(p.contract, league.season) : '-'), sort: (p) => (p.contract ? yearsLeft(p.contract, league.season) : 0) },
    { key: 'arch', label: 'Archetype', render: (p) => <span className="muted">{p.archetype}</span>, sort: (p) => p.archetype },
    { key: 'fit', label: 'Fit', align: 'center', render: (p) => <FitMark p={p} />, sort: (p) => fitSort(league, p) },
    { key: 'inj', label: 'Status', render: (p) => (p.injury ? <span className="bad">{p.ir ? 'IR · ' : ''}{p.injury.desc} ({injuryText(p.injury)})</span> : <span className="muted">{p.ir ? 'IR · healthy' : (p.wear ?? 0) >= 15 ? wearLabel(p.wear) : 'Healthy'}</span>), sort: (p) => p.injury?.weeks ?? 0 },
  ];

  const size = teamPlayers(league, viewTeam).length;
  const psSize = practiceSquad(league, viewTeam).length;
  const irSize = injuredReserve(league, viewTeam).length;
  return (
    <>
      <Header
        title={`${team.city} ${team.name}`}
        subtitle={`${size} players + ${psSize} PS${irSize ? ` + ${irSize} IR` : ''}${isUser && size > CONFIG.roster.maxActive ? ` · cut ${size - CONFIG.roster.maxActive}` : ''}`}
        back={!!teamId}
        right={isUser ? <button className="btn small" onClick={() => navigate({ name: 'depth' })}>Depth</button> : undefined}
      />
      <div className="content">
        <select value={viewTeam} onChange={(e) => setViewTeam(Number(e.target.value))} style={{ width: '100%', marginBottom: 8 }} aria-label="Team">
          {league.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.abbr} · {t.city} {t.name}
              {t.id === league.userTeamId ? ' (you)' : ''}
            </option>
          ))}
        </select>
        {!isUser && seriesText(league, league.userTeamId, viewTeam) && (
          <div className="small" style={{ marginBottom: 6 }}>
            Head-to-head vs you (since 2026): {headToHead(league, league.userTeamId, viewTeam).filter((x, i) => i < 2 || x).join('-')} · {seriesText(league, league.userTeamId, viewTeam)}
          </div>
        )}
        <Chips value={filter} options={[...FILTERS]} onChange={setFilter} />
        <div className="small muted" style={{ marginBottom: 6 }}>
          PS = practice squad (not on the 53). Pot = scouted ceiling (L/M/H = low/medium/high confidence; no letter = exact). Proj = expected OVR next season.
        </div>
        <DataTable rows={rows} columns={columns} rowKey={(p) => p.id} initialSort="ovr" onRowClick={(p) => navigate({ name: 'player', id: p.id })} />
      </div>
    </>
  );
}
