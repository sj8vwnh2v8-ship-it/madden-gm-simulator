import { useMemo, useState } from 'react';
import { MedicalTag } from '../DraftTools';
import { useGame, useLeague } from '../store';
import { Chips, DataTable, Header, type Column } from '../components';
import { bigBoard, projectedRound, prospectGrade } from '../../engine/draft';
import { potentialConfidence } from '../../engine/progression';
import { POSITIONS, type Player } from '../../engine/types';
import { CONF_SHORT, gradeClass } from '../format';

const FILTERS = ['All', ...POSITIONS] as const;
type Filter = (typeof FILTERS)[number];

/** The upcoming draft class ranked by the consensus big board. */
export function DraftClassScreen() {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const navigate = useGame((s) => s.navigate);
  const [filter, setFilter] = useState<Filter>('All');
  const board = useMemo(
    () => bigBoard(league).map((p, i) => ({ p, rank: i + 1 })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [league, version],
  );
  const rows = filter === 'All' ? board : board.filter((r) => r.p.pos === filter);
  type Row = (typeof board)[number];
  const columns: Column<Row>[] = [
    { key: 'rank', label: '#', align: 'right', render: (r) => r.rank, sort: (r) => r.rank },
    { key: 'name', label: 'Prospect', sticky: true, render: (r) => <span>{r.p.first[0]}. {r.p.last} {r.p.real && <span className="tag">Real</span>} {r.p.generational && <span className="tag dev-X">Generational</span>} <MedicalTag p={r.p} /></span>, sort: (r) => r.p.last },
    { key: 'pos', label: 'Pos', render: (r) => r.p.pos, sort: (r) => POSITIONS.indexOf(r.p.pos) },
    { key: 'college', label: 'College', render: (r) => <span className="muted">{r.p.college ?? '-'}</span>, sort: (r) => r.p.college ?? '' },
    { key: 'age', label: 'Age', align: 'right', render: (r) => r.p.age, sort: (r) => r.p.age },
    { key: 'proj', label: 'Proj', align: 'center', render: (r) => projectedRound(r.rank), sort: (r) => r.rank },
    {
      key: 'pot',
      label: 'Pot',
      align: 'center',
      render: (r) => {
        const g = prospectGrade(r.p);
        const c = potentialConfidence(r.p).level;
        return (
          <span>
            <span className={gradeClass(g)}>{g}</span>
            {CONF_SHORT[c] && <span className="conf">{CONF_SHORT[c]}</span>}
          </span>
        );
      },
      sort: (r) => -r.rank,
    },
  ];
  const real = league.draftClass.filter((p: Player) => p.real).length;
  return (
    <>
      <Header title={`Next Year's Draft Class (${league.draftYear})`} subtitle={`${league.draftClass.length} prospects · ${real} real`} />
      <div className="content">
        <Chips value={filter} options={[...FILTERS]} onChange={setFilter} />
        <div className="small muted" style={{ marginBottom: 6 }}>
          Consensus big board around the league. Ratings stay hidden until a prospect is drafted. Your own scouted board is in Scouting, and you pick live in the Draft Room (offseason stage 6). Load a different class in Settings.
        </div>
        <DataTable rows={rows} columns={columns} rowKey={(r) => r.p.id} initialSort="rank" initialDir="asc" onRowClick={(r) => navigate({ name: 'player', id: r.p.id })} />
      </div>
    </>
  );
}
