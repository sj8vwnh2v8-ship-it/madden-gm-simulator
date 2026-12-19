import { useState } from 'react';
import { useGame, useLeague } from './store';
import { Card } from './components';
import { characterReport, interviewProspect, interviewed, interviewsLeft, medicalKnown, tradeUpQuote } from '../engine/draftDepth';
import { pickLabel, pickSlot, pickValue } from '../engine/picks';
import { executeTrade, usedPick, validateTrade } from '../engine/trade';
import type { Player } from '../engine/types';
import { CONFIG } from '../config';

/** Small red tag for a known medical red flag. */
export function MedicalTag({ p }: { p: Player }) {
  if (!medicalKnown(p)) return null;
  return (
    <span className="tag inj" title={p.medical!.desc}>
      {p.medical!.risk === 2 ? 'Medical 🚩' : 'Medical'}
    </span>
  );
}

/** On a prospect's card: interview him (personality and character) and see any medical flag. */
export function ProspectIntel({ p }: { p: Player }) {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const showToast = useGame((s) => s.showToast);
  const done = interviewed(league, p);
  const left = interviewsLeft(league);
  return (
    <Card title="Interview and medical">
      {done ? (
        <div className="small">
          <b>{p.personality}.</b> {characterReport(p)}
        </div>
      ) : (
        <>
          <div className="small muted">Personality unknown. A formal interview tells you his personality and character, and adds scouting progress.</div>
          <button
            className="btn"
            style={{ marginTop: 8 }}
            disabled={left <= 0}
            onClick={() => {
              let r = { ok: false, msg: '' };
              mutate((l) => {
                r = interviewProspect(l, p.id);
              });
              showToast(r.ok, r.msg);
            }}
          >
            Interview ({left} of {CONFIG.draftDepth.interviews} left)
          </button>
        </>
      )}
      <div className="small" style={{ marginTop: 10 }}>
        {medicalKnown(p) ? (
          <span>
            <span className="bad-text">Medical red flag:</span> {p.medical!.desc}
            {p.medical!.risk === 2 ? ' (serious: teams have dropped him on their boards)' : ' (minor)'}
          </span>
        ) : p.combine ? (
          <span className="muted">Medical: clean at the combine.</span>
        ) : (
          <span className="muted">Medical: team doctors examine every prospect at the combine.</span>
        )}
      </div>
    </Card>
  );
}

/** Draft Room: pick a target and see the cheapest package of your picks the other team accepts. */
export function TradeUpCard() {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const showToast = useGame((s) => s.showToast);
  const me = league.userTeamId;
  const targets = league.picks
    .filter((p) => p.season === league.draftYear && p.owner !== me && !usedPick(league, p))
    .sort((a, b) => pickSlot(league, a) - pickSlot(league, b))
    .slice(0, 48);
  const [target, setTarget] = useState<number | null>(targets[0]?.id ?? null);
  if (!targets.length) return null;
  const q = target !== null ? tradeUpQuote(league, target) : null;
  const errs = q?.accept ? validateTrade(league, { teamId: me, players: [], picks: q.give.map((p) => p.id) }, { teamId: q.target.owner, players: [], picks: [q.target.id] }) : [];
  return (
    <Card title="Trade-up calculator">
      <div className="small muted" style={{ marginBottom: 6 }}>
        Pick a spot to move up to. The calculator finds the cheapest mix of your picks (this draft and the next two) the other team accepts, by the draft value chart and your
        difficulty setting.
      </div>
      <select value={target ?? ''} onChange={(e) => setTarget(Number(e.target.value))} style={{ width: '100%' }} aria-label="Target pick">
        {targets.map((p) => (
          <option key={p.id} value={p.id}>
            #{pickSlot(league, p)} · {pickLabel(league, p)} · {league.teams[p.owner].abbr} ({pickValue(league, p)} pts)
          </option>
        ))}
      </select>
      {q && (
        <div style={{ marginTop: 8 }}>
          <div className={`small ${q.accept ? '' : 'warn-text'}`}>{q.text}</div>
          {q.accept && (
            <div className="small muted" style={{ marginTop: 2 }}>
              Chart value: you give {q.value} pts for {q.targetValue} pts.
            </div>
          )}
          {errs.length > 0 && <div className="small warn-text">{errs[0]}</div>}
          <button
            className="btn primary"
            style={{ marginTop: 8 }}
            disabled={!q.accept || errs.length > 0}
            onClick={() => {
              mutate((l) => executeTrade(l, { teamId: me, players: [], picks: q.give.map((p) => p.id) }, { teamId: q.target.owner, players: [], picks: [q.target.id] }));
              showToast(true, `Moved up: ${q.text}`);
            }}
          >
            Make the trade
          </button>
        </div>
      )}
    </Card>
  );
}
