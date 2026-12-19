import { useState } from 'react';
import { useGame, useLeague } from './store';
import { ContractForm, type Terms } from './ContractForm';
import { interest, makeOffer, negotiation, patienceCost } from '../engine/negotiation';
import { contractEndSeason } from '../engine/contracts';
import { isExpiring, resignAsk, wantsToTestMarket } from '../engine/offseason';
import { moraleLabel } from '../engine/morale';
import { money } from './format';
import { AGENT_TEXT, agentStyle, askFactors, comparableDeals, marketRank, seasonFreeze } from '../engine/contractMarket';
import type { Player } from '../engine/types';

/** Closest veteran deals at his position, and where an offer would rank. */
export function Comparables({ p, apy }: { p: Player; apy: number }) {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const deals = comparableDeals(league, p);
  if (!deals.length) return null;
  const r = marketRank(league, p, apy);
  return (
    <div style={{ margin: '8px 0' }}>
      <div className="small muted" style={{ marginBottom: 4 }}>
        Comparable {p.pos} deals · {money(apy)}/yr would rank #{r.rank} of {r.of}
      </div>
      <table className="mini-table" style={{ width: '100%' }}>
        <tbody>
          {deals.map((d) => (
            <tr key={d.id} onClick={() => navigate({ name: 'player', id: d.id })} style={{ cursor: 'pointer' }}>
              <td className="small">{d.name}</td>
              <td className="small muted">{league.teams[d.teamId].abbr}</td>
              <td className="small">{d.ovr}</td>
              <td className="small muted">{d.age}y</td>
              <td className="small" style={{ textAlign: 'right' }}>
                {money(d.apy)}/yr · {d.years} yr
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Bar({ label, value, color, hint }: { label: string; value: number; color: string; hint?: string }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="small">{label}</span>
        <span className="small muted">
          {value}
          {hint ? ` · ${hint}` : ''}
        </span>
      </div>
      <div className="bar" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
      </div>
    </div>
  );
}

/** Contract talks with Patience and Interest meters (re-sign for expiring players, extension otherwise). */
export function NegotiationPanel({ id }: { id: number }) {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const showToast = useGame((s) => s.showToast);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const p = league.players[id];
  const [terms, setTerms] = useState<Terms | null>(null);
  if (!p || !p.contract) return null;
  const ask = resignAsk(league, p);
  const expiring = isExpiring(league, p);
  const n = negotiation(league, p);
  const testing = expiring && wantsToTestMarket(league, p);
  const i = interest(league, p, terms ?? ask);
  const cost = patienceCost(league, p, terms ?? ask);
  const start = expiring ? league.season : contractEndSeason(p.contract) + 1;
  const frozen = !expiring && seasonFreeze(league, p);
  const agent = agentStyle(p);
  const factors = askFactors(league, p).filter((f) => !f.label.endsWith('agent'));
  const offer = (t: Terms) => {
    let out: ReturnType<typeof makeOffer> | null = null;
    mutate((l) => {
      out = makeOffer(l, l.players[id], t);
    });
    // Answer right away: a pop-up (stays even if his row leaves the list) and a line under the button.
    const r = out as ReturnType<typeof makeOffer> | null;
    if (!r) return;
    const who = `${p.first} ${p.last}`;
    const deal = `${t.years} yr, ${money(t.apy)}/yr`;
    const text =
      r.answer === 'accept'
        ? `✓ ${who} accepts: ${deal}${expiring ? '' : ` (extension from ${start})`}.`
        : r.answer === 'decline'
          ? `✗ ${who} turns it down. ${r.msg}`
          : `Not signed: ${r.msg}`;
    setMsg({ ok: r.ok, text });
    showToast(r.ok, text);
  };
  return (
    <div>
      <div className="small muted" style={{ marginBottom: 6 }}>
        {p.personality} · morale {p.morale} ({moraleLabel(p.morale)}) · asks about {money(ask.apy)}/yr for {ask.years} yr
        {!expiring && ` · new years start in ${start}`}
      </div>
      <div className="small muted" style={{ marginBottom: 6 }}>
        Agent: <b>{agent}</b> ({AGENT_TEXT[agent]})
        {factors.map((f) => ` · ${f.label} −${Math.round((1 - f.mult) * 100)}%`)}
      </div>
      {frozen && <div className="attn warn">He won't talk about an extension during the season. Try again in the offseason.</div>}
      {p.holdout && <div className="attn warn">Holding out. A new deal ends it; otherwise he may report on his own.</div>}
      {testing && <div className="attn warn">He wants to test free agency. A new deal won't work, but a tag or tender keeps his rights.</div>}
      <Bar label="Patience" value={n.patience} color={n.patience > 50 ? 'var(--good)' : n.patience > 25 ? 'var(--warn)' : 'var(--bad)'} hint={n.walked ? 'talks over' : i >= 97 ? 'he accepts' : `a no costs ~${cost}`} />
      <Bar label="Interest in this offer" value={i} color={i >= 97 ? 'var(--good)' : i >= 70 ? 'var(--warn)' : 'var(--bad)'} hint={i >= 97 ? 'he signs' : i >= 80 ? 'close' : i > 0 ? 'short' : 'insulting'} />
      {n.last && <div className="small" style={{ marginBottom: 6 }}>“{n.last}”</div>}
      {n.counter && !n.walked && !frozen && (
        <div className="attn info" style={{ marginBottom: 8 }}>
          <div className="small">
            His agent counters: <b>{n.counter.years} yr, {money(n.counter.apy)}/yr</b>, {Math.round(n.counter.bonusPct * 100)}% bonus, {n.counter.gtdYears} guaranteed yr.
          </div>
          <button className="btn primary" style={{ marginTop: 6 }} onClick={() => offer(n.counter!)}>
            Accept counter
          </button>
        </div>
      )}
      <Comparables p={p} apy={(terms ?? ask).apy} />
      <ContractForm
        initial={ask}
        startSeason={start}
        onChange={setTerms}
        submitLabel={expiring ? 'Offer contract' : 'Offer extension'}
        disabled={n.walked || testing || frozen}
        onSubmit={offer}
      />
      {msg && <div className={`attn ${msg.ok ? 'info' : 'warn'}`} style={{ marginTop: 8 }} role="status">{msg.text}</div>}
    </div>
  );
}
