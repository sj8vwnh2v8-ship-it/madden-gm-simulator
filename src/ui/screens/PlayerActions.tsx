import { useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card } from '../components';
import { CONFIG } from '../../config';
import { canRestructure, restructureContract, restructureSavings } from '../../engine/contracts';
import { canExtend, isExpiring, optionEligible } from '../../engine/offseason';
import { isTradable, tradeWindowOpen } from '../../engine/trade';
import { isRestricted } from '../../engine/freeAgency';
import { prospectRegion, scoutedAttr, scoutedOvr, scoutedPotential, toggleFocus } from '../../engine/scouting';
import { OVR_WEIGHTS } from '../../engine/ratings';
import { ATTR_GROUPS, gradeClass, money } from '../format';
import type { Attr } from '../../engine/types';
import { activateBlocker, activateFromIr, canPlaceOnIr, injuryText, placeOnIr } from '../../engine/injury';

/** Trade block, restructure, extension and signing shortcuts on the player card. */
export function PlayerActions({ id }: { id: number }) {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const navigate = useGame((s) => s.navigate);
  const [voidYears, setVoidYears] = useState(0);
  const [done, setDone] = useState<string | null>(null);
  const p = league.players[id];
  if (!p || p.retired) return null;
  const mine = p.teamId === league.userTeamId;
  const fa = p.teamId === null;
  const window = tradeWindowOpen(league);
  const onBlock = league.tradeBlock.includes(id);
  const restructurable = mine && canRestructure(p, league.season);
  const restructuredThisYear = p.contract?.restructured === league.season;

  if (!mine && !fa) {
    if (!isTradable(league, p) && !isRestricted(league, p)) return null;
    return (
      <Card title="Actions">
        <div className="btn-col">
          {isTradable(league, p) && (
            <button className="btn" disabled={!window.open} onClick={() => navigate({ name: 'trades', with: p.teamId!, get: id })}>
              Trade for him
            </button>
          )}
          {isRestricted(league, p) && (
            <button className="btn" onClick={() => navigate({ name: 'freeAgency', id })}>
              Make an offer sheet
            </button>
          )}
        </div>
        {!window.open && <div className="small muted">{window.reason}</div>}
      </Card>
    );
  }

  if (fa) {
    return (
      <Card title="Free agent">
        <button className="btn primary block" onClick={() => navigate({ name: 'freeAgency', id })}>
          {league.phase === 'freeAgency' ? 'Make an offer' : 'Sign him'}
        </button>
      </Card>
    );
  }

  return (
    <Card title="Actions">
      {done && <div className="attn info">{done}</div>}
      <div className="btn-col">
        {isExpiring(league, p) && (
          <button className="btn primary" onClick={() => navigate({ name: 'resign', id })}>
            Re-sign, tag or tender
          </button>
        )}
        {(canExtend(league, p) || optionEligible(league, p)) && (
          <button className="btn" onClick={() => navigate(optionEligible(league, p) ? { name: 'resign', id } : { name: 'negotiate', id })}>
            {optionEligible(league, p) ? '5th-year option / extend' : p.holdout ? 'Negotiate (holding out)' : 'Extend contract'}
          </button>
        )}
        {canPlaceOnIr(league, p) && (
          <button className="btn" onClick={() => mutate((l) => placeOnIr(l, l.players[id]))}>
            Place on IR (frees a 53-man spot; out at least {CONFIG.injury.irMinGames} games)
          </button>
        )}
        {p.ir && (
          <>
            <div className="small muted">
              On {p.injury?.desc === 'Suspended' ? 'the suspended list' : p.injury?.desc === 'PUP list' ? 'the PUP list' : 'injured reserve'}
              {p.injury ? ` · ${injuryText(p.injury)}` : ' · healthy'}. Still on your team and your cap, off the 53.
            </div>
            <button className="btn" disabled={!!activateBlocker(league, p)} onClick={() => mutate((l) => activateFromIr(l, l.players[id]))}>
              Activate from IR{activateBlocker(league, p) ? ` (${activateBlocker(league, p)})` : ''}
            </button>
          </>
        )}
        {isTradable(league, p) && (
          <div className="grid2">
            <button className="btn small" onClick={() => mutate((l) => (l.tradeBlock = onBlock ? l.tradeBlock.filter((x) => x !== id) : [...l.tradeBlock, id]))}>
              {onBlock ? 'Remove from block' : 'Put on trade block'}
            </button>
            <button className="btn small" disabled={!window.open} onClick={() => navigate({ name: 'trades', give: id })}>
              Shop him
            </button>
          </div>
        )}
      </div>
      {restructurable && (
        <div style={{ marginTop: 12 }}>
          <div className="small" style={{ fontWeight: 700 }}>
            Restructure
          </div>
          <div className="small muted" style={{ marginBottom: 6 }}>
            Turns this year's base salary (above the minimum) into a signing bonus spread over the rest of the deal. Saves cap now, costs more later. Void years stretch it further but leave dead money when they void.
            {restructuredThisYear && ' He was already restructured this year.'}
          </div>
          <div className="row">
            <select aria-label="Void years" value={voidYears} onChange={(e) => setVoidYears(Number(e.target.value))} style={{ flex: 1 }}>
              {Array.from({ length: CONFIG.offseason.maxVoidYears + 1 }, (_, i) => (
                <option key={i} value={i}>
                  {i === 0 ? 'No void years' : `${i} void year${i > 1 ? 's' : ''}`}
                </option>
              ))}
            </select>
            <button
              className="btn small primary"
              onClick={() => {
                const save = restructureSavings(p, league.season, voidYears);
                if (!confirm(`Restructure ${p.first} ${p.last}? Saves ${money(save)} on the ${league.season} cap.`)) return;
                mutate((l) => restructureContract(l.players[id], l.season, voidYears));
                setDone(`Restructured: ${money(save)} saved this season.`);
              }}
            >
              Save {money(restructureSavings(p, league.season, voidYears))}
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

/** Fog-of-war view of a draft prospect: ranges that narrow with scouting, exact measurables after the combine. */
export function ScoutingReport({ id }: { id: number }) {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const p = league.draftClass.find((x) => x.id === id);
  if (!p) return null;
  const o = scoutedOvr(p);
  const pot = scoutedPotential(p);
  const focus = league.scouting.focus.includes(id);
  const weighted = new Set(Object.keys(OVR_WEIGHTS[p.pos]));
  return (
    <Card title="Scouting report" right={<span className="small muted">{p.scout ?? 0}% scouted</span>}>
      <div className="spread">
        <div>
          <div className="small muted">Projected OVR</div>
          <b style={{ fontSize: 20 }}>{o.hi - o.lo <= 1 ? o.est : `${o.lo}-${o.hi}`}</b>
        </div>
        <div className="right">
          <div className="small muted">Ceiling</div>
          <span className={gradeClass(pot.grade)} style={{ fontSize: 18, padding: '3px 9px' }}>
            {pot.grade}
          </span>
        </div>
      </div>
      <div className="bar" style={{ marginTop: 8 }}>
        <div style={{ width: `${p.scout ?? 0}%` }} />
      </div>
      <div className="small muted" style={{ marginTop: 4 }}>
        Region: {prospectRegion(p)}. {p.combine ? 'Combine done: measurables are exact.' : 'Measurables firm up at the combine.'}
      </div>
      {!league.scouting.focusDone && (
        <button className="btn small block" style={{ marginTop: 8 }} disabled={!focus && league.scouting.focus.length >= 3} onClick={() => mutate((l) => toggleFocus(l, id))}>
          {focus ? '★ Focus prospect (tap to remove)' : '☆ Make a focus prospect'}
        </button>
      )}
      {ATTR_GROUPS.map((g) => {
        const attrs = g.attrs.filter((a) => weighted.has(a) || ['SPD', 'ACC', 'STR', 'AGI', 'JMP'].includes(a));
        if (!attrs.length) return null;
        return (
          <div key={g.label} style={{ marginTop: 10 }}>
            <div className="small muted" style={{ fontWeight: 700, marginBottom: 4 }}>
              {g.label}
            </div>
            <div className="ratings">
              {attrs.map((a: Attr) => {
                const r = scoutedAttr(p, a);
                return (
                  <div key={a} className="rating" title={r.grade} style={weighted.has(a) ? { outline: '1px solid var(--accent)' } : undefined}>
                    <span className="muted">{a}</span>
                    <b>{r.lo === r.hi ? r.lo : `${r.lo}-${r.hi}`}</b>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="small muted" style={{ marginTop: 6 }}>
        Ranges narrow as scouting progress grows. Outlined ratings feed this position's overall.
      </div>
    </Card>
  );
}
