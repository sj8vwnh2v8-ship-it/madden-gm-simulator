import { useEffect, useRef, useState } from 'react';
import { TEAMS, CONFERENCES, DIVISIONS } from '../../data/teams';
import { useGame } from '../store';
import { deleteSave, listSaves, parseLeague, type SaveMeta } from '../storage';
import { Card, Segmented } from '../components';

export function StartScreen() {
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const [mode, setMode] = useState<'menu' | 'new'>('menu');
  const [error, setError] = useState<string | null>(null);
  const loadSlot = useGame((s) => s.loadSlot);
  const setLeague = useGame((s) => s.setLeague);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listSaves().then((s) => {
      setSaves(s);
      if (s.length === 0) setMode('new');
    });
  }, []);

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      setLeague(parseLeague(await f.text()));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (mode === 'new') return <NewGame onCancel={saves && saves.length ? () => setMode('menu') : undefined} />;

  return (
    <div className="app">
      <header className="topbar">
        <span className="icon-spacer" />
        <div className="topbar-title">
          <div className="title">GM Simulator</div>
        </div>
        <span className="icon-spacer" />
      </header>
      <div className="content">
        <button className="advance" onClick={() => setMode('new')}>
          New Franchise
        </button>
        <div style={{ height: 12 }} />
        <Card title="Continue">
          {saves === null && <div className="muted">Loading…</div>}
          <ul className="list">
            {saves?.map((s) => (
              <li key={s.slot} className="spread">
                <button className="list-btn" onClick={() => void loadSlot(s.slot)}>
                  <span>
                    <b>{s.name}</b>
                    <div className="small muted">
                      {TEAMS[s.teamId].city} {TEAMS[s.teamId].name} · {s.season} {s.phase === 'regular' ? `Week ${s.week}` : s.phase} · {new Date(s.savedAt).toLocaleDateString()}
                    </div>
                  </span>
                  <span className="chev">›</span>
                </button>
                <button
                  className="btn small danger"
                  onClick={async () => {
                    if (!confirm(`Delete save "${s.name}"? This cannot be undone.`)) return;
                    await deleteSave(s.slot);
                    setSaves(await listSaves());
                  }}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Import">
          <p className="small muted">Load a save file you exported earlier (.json).</p>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void onImport(e.target.files?.[0])} />
          <button className="btn block" onClick={() => fileRef.current?.click()}>
            Import Save File
          </button>
          {error && <p className="bad small">{error}</p>}
        </Card>
      </div>
    </div>
  );
}

function NewGame({ onCancel }: { onCancel?: () => void }) {
  const [teamId, setTeamId] = useState<number | null>(null);
  const [name, setName] = useState('My Franchise');
  const newGame = useGame((s) => s.newGame);
  const [starting, setStarting] = useState(false);
  const [start, setStart] = useState<'real' | 'fantasy'>('real');
  const [csv, setCsv] = useState<{ name: string; text: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const csvRef = useRef<HTMLInputElement>(null);

  return (
    <div className="app">
      <header className="topbar">
        {onCancel ? (
          <button className="icon-btn" onClick={onCancel} aria-label="Back">
            ‹
          </button>
        ) : (
          <span className="icon-spacer" />
        )}
        <div className="topbar-title">
          <div className="title">New Franchise</div>
          <div className="subtitle">Pick your team</div>
        </div>
        <span className="icon-spacer" />
      </header>
      <div className="content">
        <label className="field">
          <span>Franchise name</span>
          <input type="text" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} style={{ width: '100%' }} />
        </label>
        {CONFERENCES.map((conf) =>
          DIVISIONS.map((div) => (
            <div key={conf + div} style={{ marginBottom: 12 }}>
              <div className="small muted" style={{ margin: '4px 0 6px', fontWeight: 700 }}>
                {conf} {div}
              </div>
              <div className="team-grid">
                {TEAMS.map((t, id) => ({ t, id }))
                  .filter(({ t }) => t.conf === conf && t.div === div)
                  .map(({ t, id }) => (
                    <button key={id} className={teamId === id ? 'team-btn selected' : 'team-btn'} onClick={() => setTeamId(id)}>
                      <span className="team-chip" style={{ background: t.colors[0], color: '#fff', borderColor: t.colors[1] }}>
                        {t.abbr}
                      </span>
                      <span className="nm">
                        {t.city}
                        <br />
                        <b>{t.name}</b>
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          )),
        )}
        <Card title="League setup">
          <Segmented
            value={start}
            onChange={setStart}
            options={[
              { value: 'real', label: 'Real rosters' },
              { value: 'fantasy', label: 'Fantasy draft' },
            ]}
          />
          <p className="small muted" style={{ marginTop: 8 }}>
            {start === 'real'
              ? 'Every team starts with its 2026 roster (approximate ratings and contracts).'
              : 'Every player goes into one pool and all 32 teams draft new 53-man rosters in a snake draft. Players keep their contracts.'}
          </p>
          <input
            ref={csvRef}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) setCsv({ name: file.name, text: await file.text() });
              e.target.value = '';
            }}
          />
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn small" onClick={() => csvRef.current?.click()}>
              {csv ? 'Change roster file' : 'Use my roster file (CSV)'}
            </button>
            {csv && (
              <button className="btn small" onClick={() => setCsv(null)}>
                Remove {csv.name}
              </button>
            )}
          </div>
          <p className="small muted">Optional: a roster CSV (this game's export format or an nflverse roster file) replaces the bundled rosters for the teams it lists.</p>
          {err && <p className="bad small">{err}</p>}
        </Card>
        <div style={{ position: 'sticky', bottom: 12 }}>
          <button
            className="advance"
            disabled={teamId === null || starting}
            onClick={() => {
              setStarting(true);
              setErr(null);
              setTimeout(() => {
                const e = newGame(teamId!, name.trim() || 'My Franchise', { fantasy: start === 'fantasy', rosterCsv: csv?.text });
                if (e) {
                  setErr(e);
                  setStarting(false);
                }
              }, 20);
            }}
          >
            {starting ? 'Building league…' : teamId === null ? 'Select a team' : `Start as ${TEAMS[teamId].abbr}`}
          </button>
        </div>
      </div>
    </div>
  );
}
