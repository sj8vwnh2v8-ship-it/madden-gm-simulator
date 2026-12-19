import { useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Header } from '../components';
import { ARCHETYPES, computeOvr } from '../../engine/ratings';
import { applyPlayerEdit, editFromPlayer, shiftAttrsToOvr, type PlayerEdit } from '../../engine/editPlayer';
import { ATTR_INDEX, PERSONALITIES, POSITIONS, type DevTrait, type Personality, type Pos } from '../../engine/types';
import { ATTR_GROUPS, money } from '../format';

const DEVS: DevTrait[] = ['Normal', 'Star', 'Superstar', 'X-Factor'];

/** Player editor (Settings > Edit players, or Edit on a player card): fix names, ratings, contracts. */
export function EditPlayerScreen({ id }: { id: number }) {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const back = useGame((s) => s.back);
  const p = league.players[id];
  const [e, setE] = useState<PlayerEdit | null>(() => (p ? editFromPlayer(p) : null));
  const cur = p?.contract?.years.find((y) => y.season === league.season);
  const left = p?.contract ? p.contract.years.filter((y) => y.season >= league.season) : [];
  const [contract, setContract] = useState(() => ({
    edit: false,
    apy: left.length ? Math.round(left.reduce((s, y) => s + y.base + y.proration, 0) / left.length / 10) / 100 : 1,
    years: Math.max(1, left.length || 1),
    bonus: p?.contract ? Math.round(left.reduce((s, y) => s + y.proration, 0) / 10) / 100 : 0,
  }));
  if (!p || !e) {
    return (
      <>
        <Header title="Edit Player" />
        <div className="content muted">This player is no longer in the league.</div>
      </>
    );
  }
  const set = <K extends keyof PlayerEdit>(k: K, v: PlayerEdit[K]) => setE({ ...e, [k]: v });
  const ovr = computeOvr(e.pos, e.attrs);
  const num = (v: string) => (v === '' ? 0 : Number(v));

  const save = () => {
    mutate((l) => {
      applyPlayerEdit(l, id, { ...e, contract: contract.edit ? { apy: contract.apy * 1000, years: contract.years, bonus: contract.bonus * 1000 } : undefined });
    });
    back();
  };

  return (
    <>
      <Header title="Edit Player" subtitle={`${p.first} ${p.last}`} right={<button className="btn small primary" onClick={save}>Save</button>} />
      <div className="content">
        <Card title="Bio">
          <div className="form-grid">
            <label className="field">
              <span>First name</span>
              <input type="text" value={e.first} onChange={(x) => set('first', x.target.value)} />
            </label>
            <label className="field">
              <span>Last name</span>
              <input type="text" value={e.last} onChange={(x) => set('last', x.target.value)} />
            </label>
            <label className="field">
              <span>Position</span>
              <select
                value={e.pos}
                onChange={(x) => {
                  const pos = x.target.value as Pos;
                  setE({ ...e, pos, archetype: ARCHETYPES[pos][e.archetype] ? e.archetype : Object.keys(ARCHETYPES[pos])[0] });
                }}
              >
                {POSITIONS.map((pos) => (
                  <option key={pos}>{pos}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Archetype</span>
              <select value={e.archetype} onChange={(x) => set('archetype', x.target.value)}>
                {Object.keys(ARCHETYPES[e.pos]).map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Age</span>
              <input type="number" inputMode="numeric" value={e.age} onChange={(x) => set('age', num(x.target.value))} />
            </label>
            <label className="field">
              <span>Years pro</span>
              <input type="number" inputMode="numeric" value={e.yearsPro} onChange={(x) => set('yearsPro', num(x.target.value))} />
            </label>
            <label className="field">
              <span>Jersey</span>
              <input type="number" inputMode="numeric" value={e.jersey} onChange={(x) => set('jersey', num(x.target.value))} />
            </label>
            <label className="field">
              <span>Dev trait</span>
              <select value={e.dev} onChange={(x) => set('dev', x.target.value as DevTrait)}>
                {DEVS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Personality</span>
              <select value={e.personality} onChange={(x) => set('personality', x.target.value as Personality)}>
                {PERSONALITIES.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Team</span>
              <select value={e.teamId ?? ''} onChange={(x) => set('teamId', x.target.value === '' ? null : Number(x.target.value))}>
                <option value="">Free agent</option>
                {league.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.abbr}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Roster spot</span>
              <select value={e.ps ? 'ps' : '53'} disabled={e.teamId === null} onChange={(x) => set('ps', x.target.value === 'ps')}>
                <option value="53">53-man roster</option>
                <option value="ps">Practice squad</option>
              </select>
            </label>
          </div>
        </Card>

        <Card
          title="Ratings"
          right={
            <span className="small">
              OVR <b>{ovr}</b>
            </span>
          }
        >
          <div className="row" style={{ marginBottom: 10 }}>
            <span className="small muted">Set overall:</span>
            <button className="btn small" onClick={() => set('attrs', shiftAttrsToOvr(e.pos, e.attrs, Math.max(30, ovr - 1)))} aria-label="Lower overall by 1">
              −1
            </button>
            <button className="btn small" onClick={() => set('attrs', shiftAttrsToOvr(e.pos, e.attrs, Math.min(99, ovr + 1)))} aria-label="Raise overall by 1">
              +1
            </button>
            <button
              className="btn small"
              onClick={() => {
                const v = Number(prompt('Target overall (40-99):', String(ovr)));
                if (v >= 40 && v <= 99) set('attrs', shiftAttrsToOvr(e.pos, e.attrs, Math.round(v)));
              }}
            >
              Set…
            </button>
          </div>
          <div className="small muted" style={{ marginBottom: 8 }}>
            Changing the overall moves the ratings that feed this position. Or edit any rating directly below.
          </div>
          {ATTR_GROUPS.map((g) => (
            <div key={g.label} style={{ marginBottom: 10 }}>
              <div className="small muted" style={{ fontWeight: 700, marginBottom: 4 }}>
                {g.label}
              </div>
              <div className="attr-grid">
                {g.attrs.map((a) => (
                  <label key={a}>
                    <span className="muted">{a}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={99}
                      value={e.attrs[ATTR_INDEX[a]]}
                      onChange={(x) => {
                        const attrs = [...e.attrs];
                        attrs[ATTR_INDEX[a]] = Math.max(0, Math.min(99, num(x.target.value)));
                        set('attrs', attrs);
                      }}
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
          <label className="field">
            <span>Potential (hidden ceiling OVR; never below the overall)</span>
            <input type="number" inputMode="numeric" value={e.pot} onChange={(x) => set('pot', num(x.target.value))} />
          </label>
        </Card>

        <Card title="Contract">
          <div className="small muted" style={{ marginBottom: 8 }}>
            Current: {cur ? `${money(cur.base + cur.proration)} cap hit this season, ${left.length} season(s) left` : 'none'}.
          </div>
          <div className="switch-row">
            <span>Replace with a new contract from {league.season}</span>
            <input type="checkbox" checked={contract.edit} disabled={e.teamId === null} onChange={(x) => setContract({ ...contract, edit: x.target.checked })} />
          </div>
          {contract.edit && (
            <div className="form-grid" style={{ marginTop: 10 }}>
              <label className="field">
                <span>Salary per year ($M)</span>
                <input type="number" inputMode="decimal" step={0.1} value={contract.apy} onChange={(x) => setContract({ ...contract, apy: num(x.target.value) })} />
              </label>
              <label className="field">
                <span>Years (1-7)</span>
                <input type="number" inputMode="numeric" min={1} max={7} value={contract.years} onChange={(x) => setContract({ ...contract, years: num(x.target.value) })} />
              </label>
              <label className="field">
                <span>Signing bonus ($M total)</span>
                <input type="number" inputMode="decimal" step={0.1} value={contract.bonus} onChange={(x) => setContract({ ...contract, bonus: num(x.target.value) })} />
              </label>
            </div>
          )}
          <div className="small muted">The signing bonus counts toward the total and is prorated over up to 5 years.</div>
        </Card>

        <button className="btn primary block" onClick={save}>
          Save changes
        </button>
      </div>
    </>
  );
}
