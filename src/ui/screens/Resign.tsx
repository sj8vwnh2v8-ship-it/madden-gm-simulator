import { useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Header } from '../components';
import { ContractForm } from '../ContractForm';
import {
  applyTag,
  applyTender,
  autoResignUser,
  canExtend,
  canTag,
  canTender,
  decideOption,
  expiringPlayers,
  extendPlayer,
  optionAmount,
  optionEligible,
  rescind,
  resignAsk,
  resignPlayer,
  tagAmount,
  tagUsed,
  tenderAmount,
  wantsToTestMarket,
  type Result,
} from '../../engine/offseason';
import { faStatus, motivations } from '../../engine/freeAgency';
import { contractApy, teamCapSpace, teamPlayers } from '../../engine/contracts';
import { stageLabel } from '../../engine/season';
import type { Player, TagKind, TenderKind } from '../../engine/types';
import { money, ovrClass } from '../format';

const TAG_LABEL: Record<TagKind, string> = {
  exclusive: 'Exclusive franchise tag',
  franchise: 'Non-exclusive franchise tag',
  transition: 'Transition tag',
};
const TAG_NOTE: Record<TagKind, string> = {
  exclusive: 'No other team can negotiate with him.',
  franchise: 'Others can sign him to an offer sheet; you can match or take two 1st-round picks.',
  transition: 'Others can sign him to an offer sheet; you get the right to match, no picks.',
};
const TENDER_LABEL: Record<TenderKind, string> = {
  '1st': '1st-round tender',
  '2nd': '2nd-round tender',
  original: 'Original-round tender',
  rofr: 'Right of first refusal',
  erfa: 'ERFA tender',
};

export function ResignScreen({ focusId }: { focusId?: number }) {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const [open, setOpen] = useState<number | null>(focusId ?? null);
  const [msg, setMsg] = useState<Result | null>(null);
  const team = league.teams[league.userTeamId];
  const roster = teamPlayers(league, team.id);
  const resignStage = league.phase === 'resign';
  const expiring = resignStage ? expiringPlayers(league, team.id).sort((a, b) => b.ovr - a.ovr) : [];
  const kept = roster.filter((p) => p.contract && (p.contract.tag || p.contract.tender) && p.contract.signedSeason === league.season);
  const options = roster.filter((p) => optionEligible(league, p));
  const extendable = roster.filter((p) => canExtend(league, p)).sort((a, b) => b.ovr - a.ovr);

  const act = (fn: () => Result) => {
    let r: Result = { ok: false, msg: '' };
    mutate(() => {
      r = fn();
    });
    setMsg(r);
  };

  return (
    <>
      <Header title="Re-Sign and Extend" subtitle={stageLabel(league) || `Cap space ${money(teamCapSpace(league, team))}`} />
      <div className="content">
        <Card title="Cap">
          <div className="grid2">
            <div>
              <div className="small muted">{league.season} cap space</div>
              <b className={teamCapSpace(league, team) < 0 ? 'bad' : ''}>{money(teamCapSpace(league, team))}</b>
            </div>
            <div>
              <div className="small muted">Tag</div>
              <b>{tagUsed(league, team.id) ? 'Used this year' : 'Available'}</b>
            </div>
          </div>
        </Card>
        {msg && msg.msg && <div className={`attn ${msg.ok ? 'info' : 'block'}`}>{msg.msg}</div>}

        {resignStage && (
          <Card
            title={`Expiring contracts (${expiring.length})`}
            right={
              expiring.length > 0 && (
                <button
                  className="btn small"
                  onClick={() => {
                    if (confirm('Let your front office handle every expiring deal the way a CPU team would (tags, tenders and re-signings within the cap)?')) mutate((l) => autoResignUser(l));
                  }}
                >
                  Auto re-sign
                </button>
              )
            }
          >
            {expiring.length === 0 && <div className="small muted">No undecided expiring contracts.</div>}
            <div className="small muted" style={{ marginBottom: 6 }}>
              Anyone you don't re-sign, tag or tender becomes a free agent when you advance.
            </div>
            {expiring.map((p) => (
              <ExpiringRow key={p.id} p={p} open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)} act={act} />
            ))}
          </Card>
        )}

        {kept.length > 0 && (
          <Card title="Tagged and tendered">
            {kept.map((p) => (
              <div key={p.id} className="asset">
                <span className={ovrClass(p.ovr)}>{p.ovr}</span>
                <span className="nm">
                  {p.pos} {p.first} {p.last}
                  <span className="small muted">
                    {' '}
                    · {p.contract!.tag ? TAG_LABEL[p.contract!.tag] : TENDER_LABEL[p.contract!.tender!]} · {money(contractApy(p.contract!))}
                  </span>
                </span>
                {resignStage && (
                  <button className="btn small" onClick={() => mutate((l) => rescind(l, p))}>
                    Rescind
                  </button>
                )}
              </div>
            ))}
          </Card>
        )}

        {options.length > 0 && (
          <Card title="5th-year options">
            <div className="small muted" style={{ marginBottom: 6 }}>
              First-round picks entering the final year of their rookie deal. The option adds a fully guaranteed {league.season + 1} season.
            </div>
            {options.map((p) => (
              <div key={p.id} className="asset">
                <span className={ovrClass(p.ovr)}>{p.ovr}</span>
                <span className="nm">
                  {p.pos} {p.first} {p.last} <span className="small muted">· {money(optionAmount(league, p))}</span>
                </span>
                <button className="btn small primary" onClick={() => act(() => decideOption(league, p, true))}>
                  Exercise
                </button>
                <button className="btn small" onClick={() => act(() => decideOption(league, p, false))}>
                  Decline
                </button>
              </div>
            ))}
          </Card>
        )}

        <Card title={`Extensions (${extendable.length})`}>
          <div className="small muted" style={{ marginBottom: 6 }}>
            Players in the final year of their deal. New years start in {league.season + 1}.
          </div>
          {extendable.length === 0 && <div className="small muted">Nobody is in the last year of a deal right now.</div>}
          {extendable.map((p) => (
            <div key={p.id}>
              <button className="asset list-btn" onClick={() => setOpen(open === p.id ? null : p.id)}>
                <span className={ovrClass(p.ovr)}>{p.ovr}</span>
                <span className="nm">
                  {p.pos} {p.first} {p.last} <span className="small muted">· {p.age}y · asks {money(resignAsk(league, p).apy)}/yr</span>
                </span>
                <span className="chev">{open === p.id ? '▾' : '›'}</span>
              </button>
              {open === p.id && (
                <div style={{ padding: '8px 0 12px' }}>
                  <ContractForm initial={resignAsk(league, p)} startSeason={league.season + 1} submitLabel="Offer extension" onSubmit={(t) => act(() => extendPlayer(league, p, t))} />
                </div>
              )}
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}

function ExpiringRow({ p, open, onToggle, act }: { p: Player; open: boolean; onToggle: () => void; act: (fn: () => Result) => void }) {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const ask = resignAsk(league, p);
  const testing = wantsToTestMarket(league, p);
  const status = faStatus(p);
  const tenders = canTender(league, p);
  return (
    <div>
      <button className="asset list-btn" onClick={onToggle}>
        <span className={ovrClass(p.ovr)}>{p.ovr}</span>
        <span className="nm">
          {p.pos} {p.first} {p.last}
          <span className="small muted">
            {' '}
            · {p.age}y · {status} · asks {money(ask.apy)} × {ask.years}
          </span>
          {testing && <span className="pill warn" style={{ marginLeft: 6 }}>Wants to test FA</span>}
        </span>
        <span className="chev">{open ? '▾' : '›'}</span>
      </button>
      {open && (
        <div style={{ padding: '8px 0 14px' }}>
          <div className="small muted" style={{ marginBottom: 6 }}>
            {p.personality} · morale {p.morale} · motivations: {motivations(p).join(', ')} ·{' '}
            <button className="link" style={{ minHeight: 0, padding: 0 }} onClick={() => navigate({ name: 'player', id: p.id })}>
              Player card
            </button>
          </div>
          {testing && <div className="attn warn">He wants to see what's out there. A new deal won't work, but a tag or tender keeps his rights.</div>}
          <ContractForm initial={ask} startSeason={league.season} submitLabel="Offer contract" disabled={testing} onSubmit={(t) => act(() => resignPlayer(league, p, t))} />
          {canTag(league, p) && status === 'UFA' && (
            <div className="btn-col" style={{ marginTop: 10 }}>
              {(['exclusive', 'franchise', 'transition'] as TagKind[]).map((k) => (
                <button key={k} className="btn small" title={TAG_NOTE[k]} onClick={() => act(() => applyTag(league, p, k))}>
                  {TAG_LABEL[k]} · {money(tagAmount(league, p, k))}
                </button>
              ))}
              <div className="small muted">Exclusive: nobody else can bid. Non-exclusive: two 1sts if you don't match. Transition: right to match only.</div>
            </div>
          )}
          {tenders.length > 0 && (
            <div className="btn-col" style={{ marginTop: 10 }}>
              {tenders.map((k) => (
                <button key={k} className="btn small" onClick={() => act(() => applyTender(league, p, k))}>
                  {TENDER_LABEL[k]}
                  {k === 'original' && p.draft?.round ? ` (round ${p.draft.round})` : ''} · {money(tenderAmount(league, p, k))}
                </button>
              ))}
              <div className="small muted">{status === 'ERFA' ? 'An ERFA tender keeps him: he can only sign with you.' : 'Other teams can sign him to an offer sheet. You can match, or take the tender round pick as compensation.'}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
