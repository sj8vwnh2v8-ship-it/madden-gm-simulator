import { useMemo, useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Chips, DataTable, Header, TeamChip, type Column } from '../components';
import { draftDone, makePick, needMap, onTheClock, simDraft, userAutoChoice, userOnClock, userTradeDownOffers } from '../../engine/draft';
import { scoutedBoard, scoutedPotential } from '../../engine/scouting';
import { executeTrade, sideText, validateTrade } from '../../engine/trade';
import { pickLabel, teamPicks } from '../../engine/picks';
import { stageLabel, withRng } from '../../engine/season';
import { POSITIONS, type Pos } from '../../engine/types';
import { teamPlayers } from '../../engine/contracts';
import { STARTERS, ROSTER_TEMPLATE } from '../../engine/positions';
import { gradeClass } from '../format';
import { rangeText } from './Scouting';

export function DraftRoomScreen() {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const mutate = useGame((s) => s.mutate);
  const runBusy = useGame((s) => s.runBusy);
  const navigate = useGame((s) => s.navigate);
  const [pos, setPos] = useState('All');
  const [msg, setMsg] = useState<string | null>(null);
  const live = league.phase === 'draft' && !!league.draft;
  const now = live ? onTheClock(league) : null;
  const mine = live && userOnClock(league);
  const done = live && draftDone(league);
  const board = useMemo(() => scoutedBoard(league), [league, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = board.map((p, i) => ({ p, rank: i + 1 })).filter((r) => pos === 'All' || r.p.pos === pos).slice(0, 200);
  type Row = (typeof rows)[number];
  const suggestion = mine ? userAutoChoice(league) : null;
  const myNeed = useMemo(() => needMap(league, league.userTeamId), [league, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const cols: Column<Row>[] = [
    { key: 'rank', label: '#', align: 'right', render: (r) => r.rank, sort: (r) => r.rank },
    { key: 'name', label: 'Prospect', sticky: true, render: (r) => `${r.p.first[0]}. ${r.p.last}`, sort: (r) => r.p.last },
    { key: 'pos', label: 'Pos', render: (r) => r.p.pos, sort: (r) => POSITIONS.indexOf(r.p.pos) },
    { key: 'ovr', label: 'OVR est.', align: 'center', render: (r) => rangeText(r.p) },
    {
      key: 'pot',
      label: 'Pot',
      align: 'center',
      render: (r) => {
        const g = scoutedPotential(r.p).grade;
        return <span className={gradeClass(g)}>{g}</span>;
      },
      sort: (r) => scoutedPotential(r.p).est,
    },
    {
      key: 'need',
      label: 'Your need',
      render: (r) => {
        const lv = needLevel(myNeed[r.p.pos]);
        return lv ? <span className={`pill ${lv === 'High' ? 'bad' : lv === 'Medium' ? 'warn' : ''}`}>{lv}</span> : <span className="muted">-</span>;
      },
      sort: (r) => myNeed[r.p.pos],
    },
    { key: 'col', label: 'College', render: (r) => <span className="muted">{r.p.college ?? '-'}</span> },
    ...(mine
      ? [
          {
            key: 'pick',
            label: '',
            render: (r: Row) => (
              <button
                className="btn small primary"
                onClick={(e) => {
                  e.stopPropagation();
                  if (confirm(`Draft ${r.p.pos} ${r.p.first} ${r.p.last}?`)) mutate((l) => makePick(l, r.p.id));
                }}
              >
                Draft
              </button>
            ),
          },
        ]
      : []),
  ];

  const myPicks = teamPicks(league, league.userTeamId).filter((pk) => pk.season === league.draftYear);
  const offers = live ? league.draft!.offers : [];

  return (
    <>
      <Header title="Draft Room" subtitle={stageLabel(league) || `${league.draftYear} draft`} />
      <div className="content">
        {!live && (
          <Card title="The draft hasn't started">
            <p className="small">The {league.draftYear} draft is offseason stage 6, after free agency and the combine. Set up your board in Scouting until then.</p>
            <button className="btn small" onClick={() => navigate({ name: 'scouting' })}>
              Scouting ›
            </button>
          </Card>
        )}
        {live && now && (
          <Card title={`Round ${now.slot.round} · Pick ${now.slot.overall}`} right={<TeamChip team={league.teams[now.teamId]} small />}>
            {mine ? (
              <>
                <div className="attn info">You're on the clock!{suggestion && ` Your staff likes ${suggestion.pos} ${suggestion.first} ${suggestion.last}.`}</div>
                <div className="grid2">
                  <button className="btn small primary" disabled={!suggestion} onClick={() => suggestion && mutate((l) => makePick(l, suggestion.id))}>
                    Take staff pick
                  </button>
                  <button
                    className="btn small"
                    onClick={() =>
                      mutate((l) =>
                        withRng(l, (rng) => {
                          l.draft!.offers = userTradeDownOffers(l, rng);
                        }),
                      )
                    }
                  >
                    Listen to trade offers
                  </button>
                </div>
              </>
            ) : (
              <div className="small muted">{league.teams[now.teamId].city} {league.teams[now.teamId].name} are on the clock.</div>
            )}
            <div className="grid2" style={{ marginTop: 8 }}>
              <button className="btn small" disabled={mine} onClick={() => runBusy('Drafting…', (l) => withRng(l, (rng) => simDraft(l, rng)))}>
                Sim to my pick
              </button>
              <button
                className="btn small"
                onClick={() => {
                  if (confirm('Auto-pick for you (from your board) through the rest of the draft?')) runBusy('Drafting…', (l) => withRng(l, (rng) => simDraft(l, rng, true)));
                }}
              >
                Sim rest of draft
              </button>
            </div>
          </Card>
        )}
        <TeamNeeds defaultTeam={now && !mine ? now.teamId : league.userTeamId} />
        {done && <div className="attn info">The draft is complete. Advance from Home to sign undrafted rookies.</div>}
        {msg && <div className="attn info">{msg}</div>}
        {mine && offers.length > 0 && (
          <Card title="Trade-down offers">
            {offers.map((o) => {
              const errs = validateTrade(league, o.from, o.to);
              return (
                <div key={o.id} className="offer">
                  <div className="small">{o.note}</div>
                  <div className="small muted">
                    You get {sideText(league, o.from)} for {sideText(league, o.to)}.
                  </div>
                  <button
                    className="btn small primary"
                    style={{ marginTop: 6 }}
                    disabled={errs.length > 0}
                    onClick={() => {
                      mutate((l) => executeTrade(l, o.from, o.to));
                      setMsg(`Traded down with ${league.teams[o.from.teamId].abbr}.`);
                    }}
                  >
                    Accept
                  </button>
                </div>
              );
            })}
          </Card>
        )}
        <div className="two-col">
          <Card title={`Your ${league.draftYear} picks`}>
            {myPicks.length === 0 && <div className="small muted">No picks left this year.</div>}
            {myPicks.map((pk) => {
              const slot = league.draft?.slots.find((s) => s.pickId === pk.id);
              const who = slot?.playerId !== undefined ? league.players[slot.playerId] : null;
              return (
                <div key={pk.id} className="small spread" style={{ minHeight: 30 }}>
                  <span>{pickLabel(league, pk)}</span>
                  <span className="muted">{who ? `${who.pos} ${who.first} ${who.last}` : ''}</span>
                </div>
              );
            })}
          </Card>
          {live && (
            <Card title="Draft log">
              <div style={{ maxHeight: 260, overflowY: 'auto' }}>
                {[...league.draft!.log].reverse().map((l, i) => (
                  <div key={i} className="small" style={{ padding: '3px 0', borderBottom: '1px solid var(--line)' }}>
                    {l}
                  </div>
                ))}
                {league.draft!.log.length === 0 && <div className="small muted">No picks yet.</div>}
              </div>
            </Card>
          )}
        </div>
        {!done && (
          <>
            <Chips value={pos} options={['All', ...POSITIONS]} onChange={setPos} />
            <DataTable rows={rows} columns={cols} rowKey={(r) => r.p.id} initialSort="rank" initialDir="asc" maxHeight="60vh" onRowClick={(r) => navigate({ name: 'player', id: r.p.id })} />
          </>
        )}
      </div>
    </>
  );
}

/** Need level labels (same scale the CPU drafts by: 0..2). */
function needLevel(n: number): 'High' | 'Medium' | 'Low' | null {
  return n >= 1.2 ? 'High' : n >= 0.6 ? 'Medium' : n >= 0.25 ? 'Low' : null;
}

/** A team's biggest needs: the positions CPU teams weigh when they pick. */
function TeamNeeds({ defaultTeam }: { defaultTeam: number }) {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const [picked, setPicked] = useState<number | null>(null);
  const teamId = picked ?? defaultTeam;
  const team = league.teams[teamId];
  const needs = useMemo(() => {
    const need = needMap(league, teamId);
    const roster = teamPlayers(league, teamId);
    return (POSITIONS as readonly Pos[])
      .map((pos) => {
        const at = roster.filter((p) => p.pos === pos).sort((a, b) => b.ovr - a.ovr);
        return { pos, n: need[pos], level: needLevel(need[pos]), starter: at[STARTERS[pos] - 1]?.ovr, count: at.length, want: ROSTER_TEMPLATE[pos] };
      })
      .filter((x) => x.level)
      .sort((a, b) => b.n - a.n);
  }, [league, version, teamId]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card
      title="Team needs"
      right={
        <select aria-label="Team" value={teamId} onChange={(e) => setPicked(Number(e.target.value))} style={{ minHeight: 36 }}>
          {league.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.abbr}
              {t.id === league.userTeamId ? ' (you)' : ''}
            </option>
          ))}
        </select>
      }
    >
      <div className="small muted" style={{ marginBottom: 6 }}>
        <TeamChip team={team} small /> {team.city} {team.name}: weak starters and thin spots. CPU teams weigh these with best available.
      </div>
      {needs.length === 0 && <div className="small">No real needs: they can take the best player available.</div>}
      {needs.map((x) => (
        <div key={x.pos} className="spread" style={{ minHeight: 32 }}>
          <span>
            <b>{x.pos}</b>{' '}
            <span className="small muted">
              starter {x.starter ?? 'none'} · {x.count} of {x.want}
            </span>
          </span>
          <span className={`pill ${x.level === 'High' ? 'bad' : x.level === 'Medium' ? 'warn' : ''}`}>{x.level}</span>
        </div>
      ))}
    </Card>
  );
}
