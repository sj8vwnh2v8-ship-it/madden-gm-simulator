import { useMemo, useState } from 'react';
import { MedicalTag, TradeUpCard } from '../DraftTools';
import { characterReport, interviewsLeft } from '../../engine/draftDepth';
import { CONFIG } from '../../config';
import type { Player } from '../../engine/types';
import { useGame, useLeague } from '../store';
import { Card, Chips, DataTable, Header, TeamChip, type Column } from '../components';
import { draftClassGrades, draftDone, makePick, mockDraft, needMap, onTheClock, simDraft, userAutoChoice, userOnClock, userTradeDownOffers } from '../../engine/draft';
import { scoutedBoard, scoutedPotential } from '../../engine/scouting';
import { executeTrade, sideText, validateTrade } from '../../engine/trade';
import { pickLabel, teamPicks } from '../../engine/picks';
import { stageLabel, withRng } from '../../engine/season';
import { POSITIONS } from '../../engine/types';
import { gradeClass } from '../format';
import { rangeText } from './Scouting';
import { needLevel, TeamNeeds } from '../TeamNeeds';
import { FitMark, fitSort } from '../Schemes';

export function DraftRoomScreen() {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const mutate = useGame((s) => s.mutate);
  const runBusy = useGame((s) => s.runBusy);
  const navigate = useGame((s) => s.navigate);
  const [pos, setPos] = useState('All');
  const [view, setView] = useState<'Board' | 'Interviewed'>('Board');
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
    { key: 'name', label: 'Prospect', sticky: true, render: (r) => <span>{r.p.first[0]}. {r.p.last} {r.p.generational && <span className="tag dev-X">Generational</span>} <MedicalTag p={r.p} /></span>, sort: (r) => r.p.last },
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
    { key: 'fit', label: 'Fit', align: 'center', render: (r) => <FitMark p={r.p} />, sort: (r) => fitSort(league, r.p) },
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
        {!done && <MockDraftCard />}
        {!done && <TradeUpCard />}
        {league.draft && draftDone(league) && <DraftGrades />}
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
        <Chips value={view} options={['Board', `Interviewed`]} onChange={(v) => setView(v as 'Board' | 'Interviewed')} />
        {view === 'Interviewed' && <InterviewedTable board={board} />}
        {view === 'Board' && !done && (
          <>
            <Chips value={pos} options={['All', ...POSITIONS]} onChange={setPos} />
            <DataTable rows={rows} columns={cols} rowKey={(r) => r.p.id} initialSort="rank" initialDir="asc" maxHeight="60vh" onRowClick={(r) => navigate({ name: 'player', id: r.p.id })} />
          </>
        )}
      </div>
    </>
  );
}

/** A media mock of the next 32 picks (consensus board plus need, no surprises). */
function MockDraftCard() {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const navigate = useGame((s) => s.navigate);
  const [open, setOpen] = useState(false);
  const mock = useMemo(() => (open ? mockDraft(league, 32) : []), [league, version, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = !!league.draft && !draftDone(league);
  return (
    <Card title={live ? 'Mock draft · next 32 picks' : `${league.draftYear} mock draft · Round 1`} right={<button className="btn small" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>}>
      {!open && <div className="small muted">How the league's consensus board and team needs project the picks{league.draftOrder || live ? '' : ' (order from the current standings)'}.</div>}
      {open &&
        mock.map((m) => {
          const p = league.draftClass.find((x) => x.id === m.playerId)!;
          const mineRow = m.teamId === league.userTeamId;
          return (
            <button key={m.overall} className={`list-btn spread ${mineRow ? 'user-row' : ''}`} style={{ width: '100%', minHeight: 40 }} onClick={() => navigate({ name: 'player', id: p.id })}>
              <span className="row small">
                <span className="muted" style={{ width: 24 }}>{m.overall}</span>
                <TeamChip team={league.teams[m.teamId]} small />
              </span>
              <span className="small">
                {p.pos} {p.first} {p.last} <span className="muted">{p.college}</span>
              </span>
            </button>
          );
        })}
    </Card>
  );
}

/** Class grades for every team once the draft is over. */
function DraftGrades() {
  const league = useLeague();
  const grades = useMemo(() => draftClassGrades(league), [league]);
  if (!grades.length) return null;
  const mine = grades.find((g) => g.teamId === league.userTeamId);
  return (
    <Card title="Draft grades">
      {mine && (
        <div className="attn info" style={{ marginBottom: 8 }}>
          Your class: <b>{mine.grade}</b> ({mine.picks} picks, #{grades.indexOf(mine) + 1} of {grades.length})
        </div>
      )}
      <div className="grid2">
        {grades.map((g) => (
          <div key={g.teamId} className={`small spread ${g.teamId === league.userTeamId ? 'user-row' : ''}`} style={{ minHeight: 30 }}>
            <TeamChip team={league.teams[g.teamId]} small />
            <b className={g.gpa >= 3.3 ? 'good' : g.gpa < 2.3 ? 'bad' : ''}>{g.grade}</b>
          </div>
        ))}
      </div>
      <div className="small muted" style={{ marginTop: 6 }}>
        Each pick is graded on value (where the consensus board had the player vs. where he went) plus need. The log shows every pick's grade.
      </div>
    </Card>
  );
}

/** Draft Room > Interviewed: the prospects I interviewed, what I learned, and where they went. */
function InterviewedTable({ board }: { board: Player[] }) {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const ids = league.scouting.interviews ?? [];
  const rank = new Map(board.map((p, i) => [p.id, i + 1]));
  const rows = ids
    .map((id) => league.draftClass.find((x) => x.id === id) ?? league.players[id])
    .filter((p): p is Player => !!p)
    .map((p) => ({ p, rank: rank.get(p.id) }));
  type R = (typeof rows)[number];
  const status = (p: Player) => {
    if (p.draft && p.draft.year === league.draftYear && p.draft.teamId !== undefined && p.draft.teamId !== null)
      return (
        <span className="small">
          <TeamChip team={league.teams[p.draft.teamId]} small /> R{p.draft.round} #{p.draft.pick}
          {p.draft.teamId === league.userTeamId ? ' (you)' : ''}
        </span>
      );
    if (league.draftClass.includes(p)) return <span className="small good">Available</span>;
    return <span className="small muted">{p.teamId !== null ? `Signed (${league.teams[p.teamId].abbr})` : 'Undrafted'}</span>;
  };
  const cols: Column<R>[] = [
    { key: 'rank', label: 'Board #', align: 'right', render: (r) => r.rank ?? '-', sort: (r) => r.rank ?? 999 },
    { key: 'name', label: 'Prospect', sticky: true, render: (r) => <span>{r.p.first[0]}. {r.p.last} <MedicalTag p={r.p} /></span>, sort: (r) => r.p.last },
    { key: 'pos', label: 'Pos', render: (r) => r.p.pos, sort: (r) => POSITIONS.indexOf(r.p.pos) },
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
    { key: 'pers', label: 'Personality', render: (r) => <b>{r.p.personality}</b>, sort: (r) => r.p.personality },
    { key: 'char', label: 'Interview notes', render: (r) => <span className="small" style={{ display: 'inline-block', minWidth: 220, whiteSpace: 'normal' }}>{characterReport(r.p)}</span> },
    { key: 'status', label: 'Status', render: (r) => status(r.p), sort: (r) => (r.p.draft?.year === league.draftYear ? r.p.draft.pick : league.draftClass.includes(r.p) ? 0 : 999) },
  ];
  const left = interviewsLeft(league);
  return (
    <>
      <div className="small muted" style={{ margin: '6px 0' }}>
        {ids.length} of {CONFIG.draftDepth.interviews} interviews used{left > 0 ? ` · ${left} left: interview from a prospect's card (tap a player on the Board)` : ''}.
      </div>
      {rows.length === 0 ? (
        <div className="card small muted">You haven't interviewed anyone in this class yet. Tap a prospect on the Board, then Interview on his card.</div>
      ) : (
        <DataTable rows={rows} columns={cols} rowKey={(r) => r.p.id} initialSort="rank" initialDir="asc" maxHeight="60vh" onRowClick={(r) => navigate({ name: 'player', id: r.p.id })} />
      )}
    </>
  );
}
