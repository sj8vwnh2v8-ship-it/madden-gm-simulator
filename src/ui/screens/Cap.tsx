import { useMemo } from 'react';
import { useGame, useLeague } from '../store';
import { Card, DataTable, Header, type Column } from '../components';
import { capHit, teamCapLimit, teamPlayers } from '../../engine/contracts';
import { capForSeason } from '../../config';
import { money } from '../format';
import type { Player } from '../../engine/types';

export function CapScreen() {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const version = useGame((s) => s.version);
  const team = league.teams[league.userTeamId];
  const years = Array.from({ length: 5 }, (_, i) => league.season + i);

  const { rows, totals } = useMemo(() => {
    const rows = teamPlayers(league, team.id).sort((a, b) => capHit(b, league.season) - capHit(a, league.season));
    const totals = years.map((y) => {
      const payroll = rows.reduce((s, p) => s + capHit(p, y), 0);
      const dead = team.deadMoney[y] ?? 0;
      // Future caps use the configured growth rate; rollover is only known for the current season.
      const limit = y === league.season ? teamCapLimit(league, team, y) : capForSeason(y);
      const committed = rows.filter((p) => capHit(p, y) > 0).length;
      return { y, payroll, dead, limit, space: limit - payroll - dead, committed };
    });
    return { rows, totals };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [league, version]);

  const now = totals[0];
  const usedPct = Math.min(100, ((now.payroll + now.dead) / now.limit) * 100);
  const columns: Column<Player>[] = [
    { key: 'n', label: 'Player', sticky: true, render: (p) => `${p.first[0]}. ${p.last}`, sort: (p) => p.last },
    { key: 'pos', label: 'Pos', render: (p) => p.pos },
    ...years.map(
      (y): Column<Player> => ({
        key: String(y),
        label: String(y),
        align: 'right',
        render: (p) => {
          const v = capHit(p, y);
          return v ? money(v) : <span className="muted">—</span>;
        },
        sort: (p) => capHit(p, y),
      }),
    ),
  ];

  return (
    <>
      <Header title="Cap Sheet" subtitle={`${team.city} ${team.name}`} />
      <div className="content">
        <Card title={`${league.season} cap`}>
          <div className="spread">
            <span>Space</span>
            <b className={now.space < 0 ? 'bad' : 'good'} style={{ fontSize: 20 }}>{money(now.space)}</b>
          </div>
          <div className="bar" style={{ margin: '8px 0' }}>
            <div className={now.space < 0 ? 'over' : ''} style={{ width: `${usedPct}%` }} />
          </div>
          <div className="grid2 small">
            <div>Cap: <b>{money(capForSeason(league.season))}</b></div>
            <div>Rollover: <b>{money(team.rollover[league.season] ?? 0)}</b></div>
            <div>Payroll: <b>{money(now.payroll)}</b></div>
            <div>Dead money: <b className={now.dead ? 'bad' : ''}>{money(now.dead)}</b></div>
          </div>
        </Card>

        <Card title="Five-year outlook">
          <div className="table-wrap" style={{ maxHeight: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th className="sticky-col"> </th>
                  {totals.map((t) => (
                    <th key={t.y} className="align-right">{t.y}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr><td className="sticky-col">Cap</td>{totals.map((t) => <td key={t.y} className="align-right">{money(t.limit)}</td>)}</tr>
                <tr><td className="sticky-col">Payroll</td>{totals.map((t) => <td key={t.y} className="align-right">{money(t.payroll)}</td>)}</tr>
                <tr><td className="sticky-col">Dead</td>{totals.map((t) => <td key={t.y} className="align-right">{money(t.dead)}</td>)}</tr>
                <tr><td className="sticky-col">Space</td>{totals.map((t) => <td key={t.y} className={`align-right ${t.space < 0 ? 'bad' : 'good'}`}><b>{money(t.space)}</b></td>)}</tr>
                <tr><td className="sticky-col">Players</td>{totals.map((t) => <td key={t.y} className="align-right">{t.committed}</td>)}</tr>
              </tbody>
            </table>
          </div>
          <p className="small muted">Future caps grow {Math.round((capForSeason(league.season + 1) / capForSeason(league.season) - 1) * 100)}% a year. Unused cap rolls over into next season.</p>
        </Card>

        <DataTable rows={rows} columns={columns} rowKey={(p) => p.id} initialSort={String(league.season)} onRowClick={(p) => navigate({ name: 'player', id: p.id })} />
      </div>
    </>
  );
}
