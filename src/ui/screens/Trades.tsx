import { useMemo, useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Chips, Header, Segmented, TeamChip } from '../components';
import { CONFIG } from '../../config';
import {
  askingPrice,
  capDelta,
  counterOffer,
  evaluateTrade,
  executeTrade,
  getOffers,
  isTradable,
  pickValueFor,
  playerValueFor,
  sideText,
  tradeContext,
  tradeWindowOpen,
  validateTrade,
  tradeCapImpact,
  tradeForNeed,
  findStarters,
  type TradeContext,
} from '../../engine/trade';
import { pickLabel, teamPicks } from '../../engine/picks';
import { capHit, teamCapSpace, teamPlayers, yearsLeft } from '../../engine/contracts';
import { withRng } from '../../engine/season';
import { POSITIONS, type League, type TradeOffer, type TradeSide } from '../../engine/types';
import { money, ovrClass, teamName } from '../format';
import { needMap } from '../../engine/draft';
import { needLevel } from '../TeamNeeds';
import { FitMark } from '../Schemes';
import type { Pos } from '../../engine/types';

type Seg = 'propose' | 'find' | 'offers' | 'block' | 'history';

const empty = (teamId: number): TradeSide => ({ teamId, players: [], picks: [] });

export function TradesScreen({ partner, give, get }: { partner?: number; give?: number; get?: number }) {
  const league = useLeague();
  const offers = league.offers.length;
  const [seg, setSeg] = useState<Seg>('propose');
  const userId = league.userTeamId;
  const firstPartner = partner ?? league.teams.find((t) => t.id !== userId)!.id;
  const [mine, setMine] = useState<TradeSide>(() => ({ ...empty(userId), players: give !== undefined ? [give] : [] }));
  const [theirs, setTheirs] = useState<TradeSide>(() => ({ ...empty(firstPartner), players: get !== undefined ? [get] : [] }));

  const load = (o: TradeOffer) => {
    setTheirs(structuredClone(o.from));
    setMine(structuredClone(o.to));
    setSeg('propose');
  };

  return (
    <>
      <Header title="Trade Center" subtitle={tradeWindowOpen(league).open ? (league.phase === 'regular' && league.settings.tradeDeadline !== false ? `Deadline: after Week ${CONFIG.trade.deadlineWeek}` : 'Trade window open') : 'Trade window closed'} back={false} />
      <div className="content">
        <Segmented<Seg>
          value={seg}
          onChange={setSeg}
          options={[
            { value: 'propose', label: 'Propose' },
            { value: 'find', label: 'Find' },
            { value: 'offers', label: offers ? `Offers (${offers})` : 'Offers' },
            { value: 'block', label: `Block (${league.tradeBlock.length})` },
            { value: 'history', label: 'History' },
          ]}
        />
        {seg === 'propose' && <Propose mine={mine} theirs={theirs} setMine={setMine} setTheirs={setTheirs} />}
        {seg === 'find' && (
          <Find
            onBuild={(cpu, me) => {
              setTheirs(cpu);
              setMine(me ?? empty(userId));
              setSeg('propose');
            }}
          />
        )}
        {seg === 'offers' && <Offers onLoad={load} />}
        {seg === 'block' && <Block onOffers={() => setSeg('offers')} />}
        {seg === 'history' && <History />}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Propose
// ---------------------------------------------------------------------------

const MODE_LABEL = { contend: 'Contending', rebuild: 'Rebuilding', neutral: 'Middle of the pack' };

function Propose({ mine, theirs, setMine, setTheirs }: { mine: TradeSide; theirs: TradeSide; setMine: (s: TradeSide) => void; setTheirs: (s: TradeSide) => void }) {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const mutate = useGame((s) => s.mutate);
  const [msg, setMsg] = useState<{ kind: 'good' | 'bad' | 'info'; text: string } | null>(null);
  const ctx = useMemo(() => tradeContext(league), [league, version]); // eslint-disable-line react-hooks/exhaustive-deps
  // Drop assets that moved (after a trade or a cut).
  const clean = (s: TradeSide): TradeSide => ({ ...s, players: s.players.filter((id) => league.players[id]?.teamId === s.teamId), picks: s.picks.filter((id) => league.picks.some((p) => p.id === id && p.owner === s.teamId)) });
  const m = clean(mine);
  const t = clean(theirs);
  const ev = evaluateTrade(league, t, m, ctx);
  const partner = league.teams[t.teamId];
  const window = tradeWindowOpen(league);
  const myCap = league.settings.salaryCap ? teamCapSpace(league, league.teams[league.userTeamId]) + capDelta(league, m, t) : null;
  const empty = !m.players.length && !m.picks.length && !t.players.length && !t.picks.length;

  const setPartner = (id: number) => {
    setTheirs({ teamId: id, players: [], picks: [] });
    setMsg(null);
  };

  const propose = () => {
    const errs = validateTrade(league, m, t);
    if (errs.length) return setMsg({ kind: 'bad', text: errs.join(' ') });
    if (!ev.accept) return setMsg({ kind: 'bad', text: `${partner.abbr} turned it down. Try a counter offer or "What would it take?".` });
    mutate((l) => executeTrade(l, m, t));
    setMine({ teamId: m.teamId, players: [], picks: [] });
    setTheirs({ teamId: t.teamId, players: [], picks: [] });
    setMsg({ kind: 'good', text: `Trade completed with ${teamName(partner)}.` });
  };

  const counter = () => {
    const res = counterOffer(league, t, m);
    if (!res) return setMsg({ kind: 'bad', text: `${partner.abbr} has no counter offer for this.` });
    setTheirs(res.cpu);
    setMine(res.other);
    setMsg({ kind: 'info', text: `${partner.abbr} counter: they give ${sideText(league, res.cpu)}; you give ${sideText(league, res.other)}. Propose to accept it.` });
  };

  const whatWouldItTake = () => {
    if (!t.players.length && !t.picks.length) return setMsg({ kind: 'bad', text: `Pick something from ${partner.abbr} first.` });
    const ask = askingPrice(league, t);
    if (!ask) return setMsg({ kind: 'bad', text: `${partner.abbr} won't move that for anything you have.` });
    setMine(ask);
    setMsg({ kind: 'info', text: `${partner.abbr} would take ${sideText(league, ask)}.` });
  };

  const shop = () => {
    if (!m.players.length && !m.picks.length) return setMsg({ kind: 'bad', text: 'Pick something of yours to shop first.' });
    let found = 0;
    mutate((l) =>
      withRng(l, (rng) => {
        const offers = getOffers(l, m, rng, 5);
        found = offers.length;
        l.offers.push(...offers);
      }),
    );
    setMsg(found ? { kind: 'good', text: `${found} offer${found > 1 ? 's' : ''} came in. See the Offers tab.` } : { kind: 'bad', text: 'No team made an offer for that package.' });
  };

  return (
    <>
      {!window.open && <div className="attn warn">{window.reason}</div>}
      <Card title="Trade partner">
        <select aria-label="Trade partner" value={t.teamId} onChange={(e) => setPartner(Number(e.target.value))}>
          {league.teams
            .filter((x) => x.id !== league.userTeamId)
            .sort((a, b) => a.abbr.localeCompare(b.abbr))
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.abbr} · {teamName(x)}
              </option>
            ))}
        </select>
        <div className="small muted" style={{ marginTop: 6 }}>
          {MODE_LABEL[ctx.mode.get(t.teamId) ?? 'neutral']}
          {ctx.mode.get(t.teamId) === 'contend' ? ': values proven veterans more and picks less.' : ctx.mode.get(t.teamId) === 'rebuild' ? ': values picks and young players more, older veterans less.' : '.'}
          {league.settings.salaryCap && ` Cap space ${money(teamCapSpace(league, partner))}.`}
        </div>
      </Card>

      <div className="two-col">
        <SideCard title="You give" side={m} setSide={setMine} ctx={ctx} viewer={t.teamId} />
        <SideCard title={`${partner.abbr} gives`} side={t} setSide={setTheirs} ctx={ctx} viewer={t.teamId} />
      </div>

      <Card title="Value meter">
        <div className="meter" aria-label="Trade value meter">
          <div className="mid" />
          <div className="needle" style={{ left: `${((empty ? -1 : ev.meter) + 1) * 50}%` }} />
        </div>
        <div className="spread small">
          <span className="muted">Not close</span>
          <b className={ev.accept ? 'good' : ev.meter > -0.25 && !empty ? 'warn' : 'bad'}>{empty ? 'Add assets' : ev.accept ? 'They would accept' : ev.meter > -0.25 ? 'Close' : 'Not enough'}</b>
          <span className="muted">Accept</span>
        </div>
        <div className="small muted" style={{ marginTop: 6 }}>
          {partner.abbr} values what they get at {ev.gets} and what they give at {ev.gives} (difficulty asks +{Math.round(ev.required)}).
        </div>

        {ev.errors.length > 0 && !empty && <div className="small bad" style={{ marginTop: 4 }}>{ev.errors.join(' ')}</div>}
        {msg && <div className={`attn ${msg.kind === 'good' ? 'info' : msg.kind === 'bad' ? 'block' : 'warn'}`} style={{ marginTop: 8 }}>{msg.text}</div>}
        <div className="btn-col" style={{ marginTop: 8 }}>
          <button className="btn primary" disabled={!window.open || empty} onClick={propose}>
            Propose trade
          </button>
          <div className="grid2">
            <button className="btn small" disabled={!window.open || empty} onClick={counter}>
              Ask for a counter
            </button>
            <button className="btn small" disabled={!window.open} onClick={whatWouldItTake}>
              What would it take?
            </button>
          </div>
          <button className="btn small" disabled={!window.open} onClick={shop}>
            Get offers for what I give
          </button>
        </div>
      </Card>
      {myCap !== null && !empty && <CapImpact mine={m} theirs={t} />}
    </>
  );
}

/** Cap space before and after for both teams, and what each player costs and leaves behind. */
function CapImpact({ mine, theirs }: { mine: TradeSide; theirs: TradeSide }) {
  const league = useLeague();
  const imp = tradeCapImpact(league, mine, theirs);
  const name = (id: number) => {
    const p = league.players[id];
    return `${p.pos} ${p.first[0]}. ${p.last}`;
  };
  return (
    <Card title="Cap impact">
      {imp.teams.map((x) => (
        <div key={x.teamId} className="small" style={{ padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
          <div className="spread">
            <b>{x.teamId === league.userTeamId ? 'You' : league.teams[x.teamId].abbr}</b>
            <span>
              {league.season}: {money(x.now)} → <b className={x.after < 0 ? 'bad' : x.after > x.now ? 'good' : ''}>{money(x.after)}</b>
            </span>
          </div>
          <div className="spread muted">
            <span>{x.dead > 0 ? `${money(x.dead)} dead money left behind` : 'No dead money'}</span>
            <span>
              {league.season + 1}: {money(x.nextNow)} → {money(x.nextAfter)}
            </span>
          </div>
        </div>
      ))}
      {imp.players.map((x) => (
        <div key={x.playerId} className="small spread" style={{ minHeight: 30 }}>
          <span>
            {name(x.playerId)} <span className="muted">→ {league.teams[x.to].abbr}</span>
          </span>
          <span className="muted">
            {money(x.base)} this year · {x.yearsLeft} yr{x.yearsLeft === 1 ? '' : 's'}, {money(x.remaining)} left
          </span>
        </div>
      ))}
      <div className="small muted" style={{ marginTop: 6 }}>
        The new team takes the base salaries. The old team keeps the remaining signing bonus as dead money this season.
      </div>
    </Card>
  );
}

function SideCard({ title, side, setSide, ctx, viewer }: { title: string; side: TradeSide; setSide: (s: TradeSide) => void; ctx: TradeContext; viewer: number }) {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const [adding, setAdding] = useState(false);
  const team = league.teams[side.teamId];
  const count = side.players.length + side.picks.length;
  const full = count >= CONFIG.trade.maxAssets;
  return (
    <Card title={title} right={<TeamChip team={team} small />}>
      {side.players.map((id) => {
        const p = league.players[id];
        return (
          <div key={`p${id}`} className="asset">
            <span className={ovrClass(p.ovr)}>{p.ovr}</span>
            <button className="link nm" style={{ textAlign: 'left', minHeight: 36, padding: 0 }} onClick={() => navigate({ name: 'player', id })}>
              {p.pos} {p.first} {p.last}
            </button>
            <span className="small muted">{p.age}y</span>
            <span className="small num">{Math.round(playerValueFor(ctx, p, viewer))}</span>
            <button className="btn small" aria-label="Remove" onClick={() => setSide({ ...side, players: side.players.filter((x) => x !== id) })}>
              ✕
            </button>
          </div>
        );
      })}
      {side.picks.map((id) => {
        const pk = league.picks.find((p) => p.id === id)!;
        return (
          <div key={`k${id}`} className="asset">
            <span className="tag">PICK</span>
            <span className="nm">{pickLabel(league, pk)}</span>
            <span className="small num">{pickValueFor(ctx, pk, viewer)}</span>
            <button className="btn small" aria-label="Remove" onClick={() => setSide({ ...side, picks: side.picks.filter((x) => x !== id) })}>
              ✕
            </button>
          </div>
        );
      })}
      {count === 0 && <div className="small muted">Nothing yet.</div>}
      <button className="btn small block" style={{ marginTop: 8 }} onClick={() => setAdding(!adding)}>
        {adding ? 'Done adding' : `Add players or picks (${count}/${CONFIG.trade.maxAssets})`}
      </button>
      {adding && <AssetPicker side={side} setSide={setSide} ctx={ctx} viewer={viewer} full={full} />}
    </Card>
  );
}

function AssetPicker({ side, setSide, ctx, viewer, full }: { side: TradeSide; setSide: (s: TradeSide) => void; ctx: TradeContext; viewer: number; full: boolean }) {
  const league = useLeague();
  const [kind, setKind] = useState<'players' | 'picks'>('players');
  const [pos, setPos] = useState<string>('All');
  const roster = teamPlayers(league, side.teamId)
    .filter((p) => isTradable(league, p) && (pos === 'All' || p.pos === pos))
    .sort((a, b) => b.ovr - a.ovr);
  const picks = teamPicks(league, side.teamId).filter((pk) => !league.draft?.slots.some((s) => s.pickId === pk.id && s.playerId !== undefined));
  const playersFull = side.players.length >= CONFIG.trade.maxPlayers;
  return (
    <div style={{ marginTop: 8 }}>
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: 'players', label: 'Players' },
          { value: 'picks', label: 'Picks' },
        ]}
      />
      {kind === 'players' && <Chips value={pos} options={['All', ...POSITIONS]} onChange={setPos} />}
      <div style={{ maxHeight: 320, overflowY: 'auto' }}>
        {kind === 'players' &&
          roster.map((p) => {
            const on = side.players.includes(p.id);
            return (
              <label key={p.id} className="asset">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!on && (full || playersFull)}
                  onChange={() => setSide({ ...side, players: on ? side.players.filter((x) => x !== p.id) : [...side.players, p.id] })}
                />
                <span className={ovrClass(p.ovr)}>{p.ovr}</span>
                <span className="nm">
                  {p.pos} {p.first} {p.last}
                  <span className="small muted">
                    {' '}
                    · {p.age}y · {money(capHit(p, league.season))} · {yearsLeft(p.contract!, league.season)}y left
                  </span>
                </span>
                <span className="small num">{Math.round(playerValueFor(ctx, p, viewer))}</span>
              </label>
            );
          })}
        {kind === 'picks' &&
          picks.map((pk) => {
            const on = side.picks.includes(pk.id);
            return (
              <label key={pk.id} className="asset">
                <input type="checkbox" checked={on} disabled={!on && full} onChange={() => setSide({ ...side, picks: on ? side.picks.filter((x) => x !== pk.id) : [...side.picks, pk.id] })} />
                <span className="nm">{pickLabel(league, pk)}</span>
                <span className="small num">{pickValueFor(ctx, pk, viewer)}</span>
              </label>
            );
          })}
        {kind === 'players' && roster.length === 0 && <div className="small muted">No tradable players here.</div>}
      </div>
      <div className="small muted" style={{ marginTop: 4 }}>
        Numbers are trade value as the other team sees them (draft-chart points; the 1st overall pick is 1000).
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Offers, block, history
// ---------------------------------------------------------------------------

function offerStillValid(league: League, o: TradeOffer): string[] {
  return validateTrade(league, o.from, o.to);
}

function Offers({ onLoad }: { onLoad: (o: TradeOffer) => void }) {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const [msg, setMsg] = useState<string | null>(null);
  const list = league.offers;
  return (
    <>
      {msg && <div className="attn info">{msg}</div>}
      {list.length === 0 && (
        <Card>
          <p className="muted">No offers right now. Put players on your trade block (from their player card or the Block tab) and teams will call, more often near the deadline. You can also shop a package from Propose.</p>
        </Card>
      )}
      {list.map((o) => {
        const errs = offerStillValid(league, o);
        const team = league.teams[o.from.teamId];
        return (
          <div key={o.id} className="offer">
            <div className="spread">
              <span className="row">
                <TeamChip team={team} small /> <b>{o.note}</b>
              </span>
            </div>
            <div className="small" style={{ marginTop: 6 }}>
              <div>
                <span className="muted">You get:</span> {sideText(league, o.from)}
              </div>
              <div>
                <span className="muted">You give:</span> {sideText(league, o.to)}
              </div>
            </div>
            {errs.length > 0 && <div className="small bad">{errs.join(' ')}</div>}
            <div className="row wrap" style={{ marginTop: 8 }}>
              <button
                className="btn small primary"
                disabled={errs.length > 0}
                onClick={() => {
                  mutate((l) => {
                    executeTrade(l, o.from, o.to);
                    l.offers = l.offers.filter((x) => x.id !== o.id);
                  });
                  setMsg(`Trade completed with ${teamName(team)}.`);
                }}
              >
                Accept
              </button>
              <button className="btn small" onClick={() => onLoad(o)}>
                Edit as proposal
              </button>
              <button className="btn small" onClick={() => mutate((l) => (l.offers = l.offers.filter((x) => x.id !== o.id)))}>
                Decline
              </button>
            </div>
          </div>
        );
      })}
      <div className="small muted">Offers expire when you advance.</div>
    </>
  );
}

function Block({ onOffers }: { onOffers: () => void }) {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const navigate = useGame((s) => s.navigate);
  const [msg, setMsg] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const block = league.tradeBlock.map((id) => league.players[id]).filter((p) => p && p.teamId === league.userTeamId);
  const others = teamPlayers(league, league.userTeamId)
    .filter((p) => !league.tradeBlock.includes(p.id) && isTradable(league, p))
    .sort((a, b) => b.ovr - a.ovr);
  const window = tradeWindowOpen(league);
  return (
    <>
      <Card title="Your trade block">
        {block.length === 0 && <div className="small muted">Nobody is on the block.</div>}
        {block.map((p) => (
          <div key={p.id} className="asset">
            <span className={ovrClass(p.ovr)}>{p.ovr}</span>
            <button className="link nm" style={{ textAlign: 'left', minHeight: 36, padding: 0 }} onClick={() => navigate({ name: 'player', id: p.id })}>
              {p.pos} {p.first} {p.last} <span className="small muted">· {p.age}y</span>
            </button>
            <button className="btn small" onClick={() => mutate((l) => (l.tradeBlock = l.tradeBlock.filter((x) => x !== p.id)))}>
              Remove
            </button>
          </div>
        ))}
        <button className="btn small block" style={{ marginTop: 8 }} onClick={() => setAdding(!adding)}>
          {adding ? 'Done' : 'Add players'}
        </button>
        {adding && (
          <div style={{ maxHeight: 300, overflowY: 'auto', marginTop: 8 }}>
            {others.map((p) => (
              <button key={p.id} className="asset list-btn" onClick={() => mutate((l) => l.tradeBlock.push(p.id))}>
                <span className={ovrClass(p.ovr)}>{p.ovr}</span>
                <span className="nm">
                  {p.pos} {p.first} {p.last}
                </span>
                <span className="small muted">+ Add</span>
              </button>
            ))}
          </div>
        )}
      </Card>
      {msg && <div className="attn info">{msg}</div>}
      <button
        className="btn primary block"
        disabled={!block.length || !window.open}
        onClick={() => {
          let n = 0;
          mutate((l) =>
            withRng(l, (rng) => {
              for (const p of block.slice(0, 6)) {
                const offers = getOffers(l, { teamId: l.userTeamId, players: [p.id], picks: [] }, rng, 2);
                for (const o of offers) o.note = `${l.teams[o.from.teamId].abbr} want ${p.pos} ${p.first} ${p.last}`;
                n += offers.length;
                l.offers.push(...offers);
              }
            }),
          );
          if (n) onOffers();
          else setMsg('No offers came in for your block players.');
        }}
      >
        Get offers
      </button>
      {!window.open && <div className="small muted" style={{ marginTop: 6 }}>{window.reason}</div>}
    </>
  );
}

function History() {
  const league = useLeague();
  const [mineOnly, setMineOnly] = useState(false);
  const list = league.trades.filter((t) => !mineOnly || t.sides.some((s) => s.teamId === league.userTeamId));
  return (
    <Card title="Trades" right={<Chips value={mineOnly ? 'Mine' : 'All'} options={['All', 'Mine']} onChange={(v) => setMineOnly(v === 'Mine')} />}>
      {list.length === 0 && <div className="small muted">No trades yet.</div>}
      {list.map((t, i) => (
        <div key={i} className="small" style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
          <span className="muted">
            {t.season} {t.phase === 'regular' ? `Wk ${t.week}` : t.phase === 'draft' ? 'Draft' : t.phase === 'preseason' ? 'Preseason' : 'Offseason'}:
          </span>{' '}
          {t.text}
        </div>
      ))}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Find a starter
// ---------------------------------------------------------------------------

/** Players around the league who would start for me at a position, with a need-based package for each. */
function Find({ onBuild }: { onBuild: (cpu: TradeSide, me: TradeSide | null) => void }) {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const navigate = useGame((s) => s.navigate);
  const need = useMemo(() => needMap(league, league.userTeamId), [league, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const order = useMemo(() => (POSITIONS as readonly Pos[]).filter((p) => !['K', 'P', 'LS', 'FB'].includes(p)).sort((a, b) => need[b] - need[a]), [need]);
  const [pos, setPos] = useState<Pos>(order[0]);
  const [note, setNote] = useState<string | null>(null);
  const list = useMemo(() => findStarters(league, pos), [league, version, pos]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = teamPlayers(league, league.userTeamId).filter((p) => p.pos === pos && !p.ps).sort((a, b) => b.ovr - a.ovr);
  const ctx = useMemo(() => tradeContext(league), [league, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const window = tradeWindowOpen(league);
  return (
    <>
      <Card title="Find a starter">
        <div className="small muted" style={{ marginBottom: 6 }}>
          Players on other teams who would start for you. Positions are ordered by your need. "Build trade" makes an offer they'd accept without taking a starter you can't replace (it uses depth, surplus and picks).
        </div>
        <Chips value={pos} options={order} onChange={(v) => { setPos(v as Pos); setNote(null); }} />
        <div className="small" style={{ marginTop: 4 }}>
          Your {pos}s: {mine.slice(0, 3).map((p) => `${p.first[0]}. ${p.last} (${p.ovr})`).join(', ') || 'none'}
          {needLevel(need[pos]) && <span className={`pill ${needLevel(need[pos]) === 'High' ? 'bad' : needLevel(need[pos]) === 'Medium' ? 'warn' : ''}`} style={{ marginLeft: 6 }}>{needLevel(need[pos])} need</span>}
        </div>
      </Card>
      {!window.open && <div className="attn warn">{window.reason}</div>}
      {note && <div className="attn warn">{note}</div>}
      {list.length === 0 && <div className="small muted">Nobody available would start over your {pos}s.</div>}
      {list.map((p) => {
        const c = p.contract;
        return (
          <div key={p.id} className="offer">
            <div className="spread">
              <button className="link" style={{ minHeight: 0, padding: 0, textAlign: 'left' }} onClick={() => navigate({ name: 'player', id: p.id })}>
                <b className={ovrClass(p.ovr)}>{p.ovr}</b> {p.first} {p.last} <span className="muted small">{p.archetype}</span> <FitMark p={p} />
              </button>
              <TeamChip team={league.teams[p.teamId!]} small />
            </div>
            <div className="small muted">
              Age {p.age} · {c ? `${money(capHit(p, league.season))} this year, ${yearsLeft(c, league.season)} yr left` : 'no contract'} · their value {Math.round(playerValueFor(ctx, p, p.teamId!))}
            </div>
            <div className="grid2" style={{ marginTop: 6 }}>
              <button
                className="btn small primary"
                disabled={!window.open}
                onClick={() => {
                  const cpu = { teamId: p.teamId!, players: [p.id], picks: [] };
                  const me = tradeForNeed(league, cpu);
                  if (!me) setNote(`No package fits for ${p.first} ${p.last} without giving up a starter you need. Try building one yourself.`);
                  else onBuild(cpu, me);
                }}
              >
                Build trade
              </button>
              <button className="btn small" onClick={() => navigate({ name: 'compare', a: mine[0]?.id ?? p.id, b: p.id })}>
                Compare with your starter
              </button>
            </div>
          </div>
        );
      })}
    </>
  );
}
