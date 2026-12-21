import { useMemo, useState } from 'react';
import { FitMark, fitSort } from '../Schemes';
import { useGame, useLeague } from '../store';
import { Card, Chips, DataTable, Header, TeamChip, type Column } from '../components';
import { ContractForm } from '../ContractForm';
import { Comparables } from '../Negotiation';
import { CONFIG } from '../../config';
import {
  answerSheet,
  askApy,
  faContext,
  faStatus,
  frenzyHour,
  frenzyOver,
  interest,
  isRestricted,
  isUdfa,
  makeOffer,
  motivationFit,
  motivations,
  preferredYears,
  sheetCompensation,
  signFreeAgent,
  signUdfa,
  udfaTerms,
  withdrawOffer,
  type FaContext,
  type OfferResult,
} from '../../engine/freeAgency';
import { buildContract, capHit, defaultTerms, teamCapSpace, teamPlayers } from '../../engine/contracts';
import type { Rng } from '../../engine/rng';
import { stageLabel, withRng } from '../../engine/season';
import { pickLabel } from '../../engine/picks';
import { POSITIONS, type FaOffer, type Player } from '../../engine/types';

function firstYearHit(season: number, o: FaOffer): number {
  const y = buildContract({ startSeason: season, years: o.years, apy: o.apy, bonusPct: o.bonusPct, gtdYears: o.gtdYears }).years[0];
  return y.base + y.proration;
}
import { money, ovrClass } from '../format';
import { needLevel, TeamNeeds } from '../TeamNeeds';
import { needMap } from '../../engine/draft';

export function FreeAgencyScreen({ focusId }: { focusId?: number }) {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const mutate = useGame((s) => s.mutate);
  const [pos, setPos] = useState('All');
  const [show, setShow] = useState<'All' | 'Rookies' | 'My offers' | 'Tagged (offer sheets)' | 'Signed'>(league.phase === 'udfa' ? 'Rookies' : 'All');
  const [sel, setSel] = useState<number | null>(focusId ?? null);
  const [msg, setMsg] = useState<OfferResult | null>(null);
  const showToast = useGame((s) => s.showToast);
  const team = league.teams[league.userTeamId];
  const inFa = league.phase === 'freeAgency' && !!league.fa;
  const fa = league.fa;

  const ctx = useMemo(() => faContext(league), [league, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const pool = useMemo(() => {
    const list = Object.values(league.players).filter((p) => !p.retired && (p.teamId === null || (inFa && p.teamId !== league.userTeamId && isRestricted(league, p))));
    return list.filter((p) => p.yearsPro > 0 || p.draft === null).sort((a, b) => b.ovr - a.ovr);
  }, [league, version, inFa]); // eslint-disable-line react-hooks/exhaustive-deps

  const myNeed = useMemo(() => needMap(league, team.id), [league, version, team.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const needPos = new Set(POSITIONS.filter((x) => myNeed[x] >= 0.6));
  const myOffers = new Set((fa?.offers ?? []).filter((o) => o.teamId === team.id).map((o) => o.playerId));
  const rows = pool
    .filter((p) => pos === 'All' || (pos === 'My needs' ? needPos.has(p.pos) : p.pos === pos))
    // Tagged/tendered players belong to their team: they only show under their own filter (or once you've sent a sheet).
    .filter((p) =>
      show === 'Rookies' ? isUdfa(league, p) : show === 'My offers' ? myOffers.has(p.id) : show === 'Tagged (offer sheets)' ? p.teamId !== null : p.teamId === null,
    )
    .slice(0, 250);
  const selected = sel !== null ? league.players[sel] : null;

  const offersFor = (id: number) => (fa?.offers ?? []).filter((o) => o.playerId === id).length;

  const cols: Column<Player>[] = [
    { key: 'name', label: 'Player', sticky: true, render: (p) => `${p.first[0]}. ${p.last}`, sort: (p) => p.last },
    { key: 'pos', label: 'Pos', render: (p) => p.pos, sort: (p) => p.pos },
    { key: 'ovr', label: 'OVR', align: 'center', render: (p) => <span className={ovrClass(p.ovr)}>{p.ovr}</span>, sort: (p) => p.ovr },
    { key: 'age', label: 'Age', align: 'right', render: (p) => p.age, sort: (p) => p.age },
    {
      key: 'need',
      label: 'Need',
      align: 'center',
      render: (p) => {
        const lv = needLevel(myNeed[p.pos]);
        return lv ? <span className={`pill ${lv === 'High' ? 'bad' : lv === 'Medium' ? 'warn' : ''}`}>{lv}</span> : <span className="muted">-</span>;
      },
      sort: (p) => myNeed[p.pos],
    },
    { key: 'fit', label: 'Fit', align: 'center', render: (p) => <FitMark p={p} />, sort: (p) => fitSort(league, p) },
    { key: 'st', label: 'Type', render: (p) => (p.teamId !== null ? <span className="pill warn">Tagged · {league.teams[p.teamId].abbr}</span> : isUdfa(league, p) ? 'Rookie' : faStatus(p)), sort: (p) => (p.teamId !== null ? 'Sheet' : faStatus(p)) },
    { key: 'ask', label: 'Ask/yr', align: 'right', render: (p) => money(isUdfa(league, p) ? udfaTerms(league.season, p).apy : askApy(league, p)), sort: (p) => askApy(league, p) },
    {
      key: 'int',
      label: 'Interest',
      render: (p) => {
        const v = interest(league, p, team.id, ctx);
        return (
          <span className="interest" title={`${v}`}>
            <div style={{ width: `${v}%`, background: v >= 60 ? 'var(--good)' : v >= 40 ? 'var(--warn)' : 'var(--bad)' }} />
          </span>
        );
      },
    },
    ...(inFa ? [{ key: 'offers', label: 'Offers', align: 'right' as const, render: (p: Player) => (myOffers.has(p.id) ? <b className="accent">{offersFor(p.id)} ★</b> : offersFor(p.id) || ''), sort: (p: Player) => offersFor(p.id) }] : []),
  ];

  const step = (fn: (rng: Rng) => void) => mutate((l) => withRng(l, fn));

  return (
    <>
      <Header title={league.phase === 'udfa' ? 'Undrafted Rookies' : 'Free Agents'} subtitle={stageLabel(league) || `Cap space ${money(teamCapSpace(league, team))}`} />
      <div className="content">
        {inFa && fa && (
          <Card title={fa.day === 1 ? `Free Agent Frenzy · Hour ${fa.hour} of ${CONFIG.freeAgency.frenzyHours}` : `Open market · Day ${fa.day} of ${CONFIG.freeAgency.days}`}>
            <div className="small muted" style={{ marginBottom: 8 }}>
              {fa.day === 1
                ? 'Make offers, then advance hour by hour. Stars decide first; role players take longer. Advance from Home to finish the day.'
                : fa.day === 2
                  ? 'Day 2: a few good players remain and asks are lower. Advance from Home for Day 3.'
                  : 'Day 3: the last of the market. Bargains are possible. After today, the Draft Prep stage begins.'}
            </div>
            <div className="grid2">
              <div>
                <div className="small muted">Cap space</div>
                <b className={teamCapSpace(league, team) < 0 ? 'bad' : ''}>{money(teamCapSpace(league, team))}</b>
              </div>
              <div>
                <div className="small muted">Roster</div>
                <b>{teamPlayers(league, team.id).length}</b> / {CONFIG.offseason.maxRoster}
              </div>
            </div>
            {fa.day === 1 && !frenzyOver(league) && (
              <div className="grid2" style={{ marginTop: 8 }}>
                <button className="btn small primary" onClick={() => step((rng) => frenzyHour(league, rng))}>
                  Next hour ›
                </button>
                <button
                  className="btn small"
                  onClick={() =>
                    step((rng) => {
                      for (let i = 0; i < 3; i++) frenzyHour(league, rng);
                    })
                  }
                >
                  +3 hours ››
                </button>
              </div>
            )}
          </Card>
        )}

        {inFa && fa && fa.sheets.length > 0 && (
          <Card title="Offer sheets to answer">
            {fa.sheets.map((o) => {
              const p = league.players[o.playerId];
              const comp = sheetCompensation(league, p, o.teamId) ?? [];
              return (
                <div key={`${o.playerId}-${o.teamId}`} className="offer">
                  <div>
                    <TeamChip team={league.teams[o.teamId]} small /> signed your <b>{p.pos} {p.first} {p.last}</b> ({p.ovr}) to {o.years} yr, {money(o.apy)}/yr.
                  </div>
                  <div className="small muted">
                    If you decline you get: {comp.length ? comp.map((id) => pickLabel(league, league.picks.find((x) => x.id === id)!)).join(', ') : 'no compensation'}.
                  </div>
                  <div className="row" style={{ marginTop: 6 }}>
                    <button
                      className="btn small primary"
                      disabled={league.settings.salaryCap && teamCapSpace(league, team) + capHit(p, league.season) < firstYearHit(league.season, o)}
                      onClick={() => mutate((l) => answerSheet(l, o, true))}
                    >
                      Match
                    </button>
                    <button className="btn small" onClick={() => mutate((l) => answerSheet(l, o, false))}>
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </Card>
        )}

        {msg && msg.msg && <div className={`attn ${msg.ok ? 'info' : 'block'}`}>{msg.msg}</div>}
        {selected && <PlayerOffer p={selected} ctx={ctx} onResult={(r) => { setMsg(r); if (r?.msg) showToast(r.ok, r.msg); }} onClose={() => setSel(null)} />}

        <TeamNeeds defaultTeam={league.userTeamId} note="Tap a position to see its free agents." onPick={(x) => setPos(x)} />
        <Chips value={show} options={inFa ? ['All', 'Rookies', 'My offers', 'Tagged (offer sheets)', 'Signed'] : ['All', 'Rookies', 'Signed']} onChange={setShow} />
        <Chips value={pos} options={['All', 'My needs', ...POSITIONS]} onChange={setPos} />
        {show === 'Signed' ? (
          <SignedTable pos={pos} needPos={needPos} />
        ) : (
          <>
            <DataTable rows={rows} columns={cols} rowKey={(p) => p.id} onRowClick={(p) => setSel(p.id)} initialSort="ovr" maxHeight="60vh" rowClass={(p) => (p.id === sel ? 'user-row' : '')} />
            <div className="small muted" style={{ marginTop: 6 }}>
              {pool.filter((p) => p.teamId === null).length} free agents. Tap a player to make an offer. Interest is how your offer (or a market offer) stacks up against his ask and other teams.
            </div>
          </>
        )}
      </div>
    </>
  );
}

function PlayerOffer({ p, ctx, onResult, onClose }: { p: Player; ctx: FaContext; onResult: (r: OfferResult) => void; onClose: () => void }) {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const navigate = useGame((s) => s.navigate);
  const team = league.teams[league.userTeamId];
  const inFa = league.phase === 'freeAgency';
  const udfa = isUdfa(league, p);
  const mine = league.fa?.offers.find((o) => o.playerId === p.id && o.teamId === team.id);
  const initial = mine ? { years: mine.years, apy: mine.apy, bonusPct: mine.bonusPct, gtdYears: mine.gtdYears } : { ...defaultTerms(p, league.season), apy: askApy(league, p) };
  const comp = p.teamId !== null ? sheetCompensation(league, p, team.id) : null;
  const run = (fn: () => OfferResult) => {
    let r: OfferResult = { ok: false, msg: '' };
    mutate(() => {
      r = fn();
    });
    onResult(r);
    if (r.ok && !inFa) onClose();
  };
  if (p.teamId === league.userTeamId && !inFa) return null;
  return (
    <Card
      title={`${p.pos} ${p.first} ${p.last}`}
      right={
        <button className="btn small" onClick={onClose} aria-label="Close">
          ✕
        </button>
      }
    >
      <div className="small" style={{ marginBottom: 6 }}>
        <span className={ovrClass(p.ovr)}>{p.ovr}</span> {p.age}y · {p.yearsPro} yrs pro · {p.personality} · wants {preferredYears(p)} yr{preferredYears(p) > 1 ? 's' : ''} ·{' '}
        <button className="link" style={{ minHeight: 0, padding: 0 }} onClick={() => navigate({ name: 'player', id: p.id })}>
          Player card
        </button>
      </div>
      {!udfa && (
        <div className="small" style={{ marginBottom: 8 }}>
          {motivations(p).map((m) => {
            const fit = motivationFit(ctx, p, team.id, m);
            return (
              <div key={m} className="spread">
                <span>{m}</span>
                <span className={fit >= 0.66 ? 'good' : fit >= 0.33 ? 'warn' : 'bad'}>{fit >= 0.66 ? 'Strong fit' : fit >= 0.33 ? 'OK fit' : 'Poor fit'}</span>
              </div>
            );
          })}
          <div className="spread" style={{ marginTop: 4 }}>
            <span className="muted">Interest in you</span>
            <b>{interest(league, p, team.id, ctx)}/100</b>
          </div>
        </div>
      )}
      {p.teamId !== null && (
        <div className="attn warn">
          Not a free agent: {league.teams[p.teamId].abbr} tagged or tendered him, so he stays there unless you send an offer sheet they don't match.{' '}
          {comp === null ? "You don't own the compensation picks." : comp.length ? `If they don't, you send ${comp.map((id) => pickLabel(league, league.picks.find((x) => x.id === id)!)).join(' and ')}.` : 'No pick compensation.'}
        </div>
      )}
      {udfa && (
        <>
          <div className="small muted">Undrafted rookie: 3 years at the minimum{udfaTerms(league.season, p).bonusPct ? ', small signing bonus' : ''}.</div>
          <button className="btn primary block" style={{ marginTop: 8 }} onClick={() => run(() => signUdfa(league, p, team.id))}>
            Sign undrafted rookie
          </button>
        </>
      )}
      {!udfa && (
        <ContractForm
          key={p.id}
          initial={initial}
          startSeason={league.season}
          submitLabel={inFa ? (mine ? 'Update offer' : p.teamId !== null ? 'Submit offer sheet' : 'Make offer') : 'Sign'}
          onSubmit={(t) => run(() => (inFa ? makeOffer(league, { ...t, playerId: p.id, teamId: team.id }) : signFreeAgent(league, p, team.id, t)))}
          extra={
            <div className="small muted" style={{ marginTop: 4 }}>
              <Comparables p={p} apy={askApy(league, p)} />
              He asks about {money(askApy(league, p))}/yr.{inFa ? ' He answers right away: signs, says no, or thinks it over while other teams bid (he decides as the clock moves).' : ' He signs now if the offer meets his ask.'}
            </div>
          }
        />
      )}
      {mine && (
        <button className="btn small block" style={{ marginTop: 6 }} onClick={() => mutate((l) => withdrawOffer(l, p.id, team.id))}>
          Withdraw offer
        </button>
      )}
    </Card>
  );
}

/** Free Agents > Signed: every free-agent signing this league year, newest first. */
function SignedTable({ pos, needPos }: { pos: string; needPos: Set<string> }) {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const [team, setTeam] = useState<number | 'all'>('all');
  const year = league.season;
  const all = (league.signings ?? []).filter((s) => s.season === year);
  const rows = all
    .map((s, i) => ({ s, p: league.players[s.playerId], i }))
    .filter((r) => r.p)
    .filter((r) => team === 'all' || r.s.teamId === team)
    .filter((r) => pos === 'All' || (pos === 'My needs' ? needPos.has(r.p.pos) : r.p.pos === pos));
  type R = (typeof rows)[number];
  const tm = (id: number | null) => (id === null ? <span className="muted">-</span> : <TeamChip team={league.teams[id]} small />);
  const cols: Column<R>[] = [
    { key: 'name', label: 'Player', sticky: true, render: (r) => `${r.p.first[0]}. ${r.p.last}`, sort: (r) => r.p.last },
    { key: 'pos', label: 'Pos', render: (r) => r.p.pos, sort: (r) => r.p.pos },
    { key: 'ovr', label: 'OVR', align: 'center', render: (r) => <span className={ovrClass(r.s.ovr)}>{r.s.ovr}</span>, sort: (r) => r.s.ovr },
    { key: 'age', label: 'Age', align: 'right', render: (r) => r.s.age, sort: (r) => r.s.age },
    { key: 'to', label: 'Signed with', render: (r) => tm(r.s.teamId), sort: (r) => league.teams[r.s.teamId].abbr },
    { key: 'from', label: 'From', render: (r) => (r.s.from === r.s.teamId ? <span className="small muted">re-signed</span> : tm(r.s.from)), sort: (r) => (r.s.from === null ? '' : league.teams[r.s.from].abbr) },
    { key: 'yrs', label: 'Yrs', align: 'right', render: (r) => r.s.years, sort: (r) => r.s.years },
    { key: 'apy', label: '$/yr', align: 'right', render: (r) => money(r.s.apy), sort: (r) => r.s.apy },
    { key: 'total', label: 'Total', align: 'right', render: (r) => money(r.s.total), sort: (r) => r.s.total },
    { key: 'gtd', label: 'Gtd', align: 'right', render: (r) => money(r.s.gtd), sort: (r) => r.s.gtd },
    { key: 'when', label: 'When', render: (r) => <span className="small">{r.s.when}</span>, sort: (r) => -r.i },
  ];
  const mine = all.filter((s) => s.teamId === league.userTeamId).length;
  return (
    <>
      <div className="spread" style={{ margin: '6px 0', gap: 8 }}>
        <span className="small muted">
          {all.length} signings in {year}
          {mine ? ` · ${mine} by you` : ''}
        </span>
        <select aria-label="Team" value={team} onChange={(e) => setTeam(e.target.value === 'all' ? 'all' : Number(e.target.value))} style={{ minHeight: 40 }}>
          <option value="all">All teams</option>
          {league.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.abbr}
              {t.id === league.userTeamId ? ' (you)' : ''}
            </option>
          ))}
        </select>
      </div>
      {rows.length === 0 ? (
        <div className="card small muted">{all.length ? 'No signings match these filters.' : 'No one has signed yet. Signings show up here as the Frenzy goes on.'}</div>
      ) : (
        <DataTable rows={rows} columns={cols} rowKey={(r) => `${r.s.playerId}-${r.i}`} onRowClick={(r) => navigate({ name: 'player', id: r.p.id })} initialSort="ovr" maxHeight="60vh" rowClass={(r) => (r.s.teamId === league.userTeamId ? 'user-row' : '')} />
      )}
    </>
  );
}
