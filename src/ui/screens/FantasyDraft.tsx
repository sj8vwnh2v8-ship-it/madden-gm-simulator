import { useMemo, useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Chips, DataTable, Header, TeamChip, type Column } from '../components';
import { fantasyOnClock, fantasyPick, fantasyPool, simFantasy, suggestFantasyPick } from '../../engine/fantasy';
import { allTeamPlayers, capHit } from '../../engine/contracts';
import { withRng } from '../../engine/season';
import { POSITIONS, type Player } from '../../engine/types';
import { money, ovrClass } from '../format';

export function FantasyDraftScreen() {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const mutate = useGame((s) => s.mutate);
  const runBusy = useGame((s) => s.runBusy);
  const navigate = useGame((s) => s.navigate);
  const [pos, setPos] = useState('All');
  const f = league.fantasy;
  const pool = useMemo(() => (f ? fantasyPool(league).sort((a, b) => b.ovr - a.ovr) : []), [league, version, f]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) {
    return (
      <>
        <Header title="Fantasy Draft" />
        <div className="content">
          <Card>
            <p>The fantasy draft is complete.</p>
            <button className="btn primary block" onClick={() => navigate({ name: 'roster' })}>
              See your roster
            </button>
          </Card>
        </div>
      </>
    );
  }
  const onClock = fantasyOnClock(league);
  const mine = onClock === league.userTeamId;
  const round = Math.floor(f.pick / f.order.length) + 1;
  const myRoster = allTeamPlayers(league, league.userTeamId);
  const counts = POSITIONS.map((p) => [p, myRoster.filter((x) => x.pos === p).length] as const);
  const rows = pool.filter((p) => pos === 'All' || p.pos === pos).slice(0, 300);
  const suggestion = mine ? suggestFantasyPick(league) : null;

  const cols: Column<Player>[] = [
    { key: 'name', label: 'Player', sticky: true, render: (p) => `${p.first[0]}. ${p.last}`, sort: (p) => p.last },
    { key: 'pos', label: 'Pos', render: (p) => p.pos, sort: (p) => POSITIONS.indexOf(p.pos) },
    { key: 'ovr', label: 'OVR', align: 'center', render: (p) => <span className={ovrClass(p.ovr)}>{p.ovr}</span>, sort: (p) => p.ovr },
    { key: 'age', label: 'Age', align: 'center', render: (p) => p.age, sort: (p) => p.age },
    { key: 'cap', label: 'Cap hit', align: 'right', render: (p) => money(capHit(p, league.season)), sort: (p) => capHit(p, league.season) },
    {
      key: 'pick',
      label: '',
      render: (p) => (
        <button className="btn small primary" disabled={!mine} onClick={(e) => (e.stopPropagation(), mutate((l) => withRng(l, (rng) => (fantasyPick(l, p.id), simFantasy(l, rng)))))}>
          Draft
        </button>
      ),
    },
  ];

  return (
    <>
      <Header title="Fantasy Draft" subtitle={`Round ${round} of ${f.rounds} · pick ${f.pick + 1}`} />
      <div className="content">
        <Card title={mine ? "You're on the clock" : 'On the clock'}>
          <div className="row wrap" style={{ gap: 8 }}>
            {onClock !== null && <TeamChip team={league.teams[onClock]} />}
            {mine && suggestion && (
              <button className="btn small primary" onClick={() => mutate((l) => withRng(l, (rng) => (fantasyPick(l, suggestion.id), simFantasy(l, rng))))}>
                Auto-pick: {suggestion.pos} {suggestion.last} ({suggestion.ovr})
              </button>
            )}
            {!mine && (
              <button className="btn small" onClick={() => mutate((l) => withRng(l, (rng) => simFantasy(l, rng)))}>
                Sim to my pick
              </button>
            )}
            <button
              className="btn small"
              onClick={() => {
                if (confirm('Let your staff make the rest of your picks?')) runBusy('Drafting…', (l) => withRng(l, (rng) => simFantasy(l, rng, true)));
              }}
            >
              Auto-draft the rest
            </button>
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>
            Your roster ({myRoster.length}/53): {counts.filter(([, n]) => n > 0).map(([p, n]) => `${p} ${n}`).join(' · ') || 'empty'}
          </div>
        </Card>
        <Chips value={pos} options={['All', ...POSITIONS]} onChange={setPos} />
        <DataTable rows={rows} columns={cols} rowKey={(p) => p.id} onRowClick={(p) => navigate({ name: 'player', id: p.id })} initialSort="ovr" />
        <Card title="Recent picks">
          {f.log.slice(0, 20).map((l, i) => (
            <div key={i} className="small">
              {l}
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}
