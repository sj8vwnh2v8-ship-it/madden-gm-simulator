import { useEffect, useRef, useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Header } from '../components';
import { deleteSave, downloadJson, exportFileName, listSaves, newSlotId, parseLeague, writeSave, type SaveMeta } from '../storage';
import { TEAMS } from '../../data/teams';

export function SavesScreen() {
  const league = useLeague();
  const slot = useGame((s) => s.slot);
  const saveNow = useGame((s) => s.saveNow);
  const loadSlot = useGame((s) => s.loadSlot);
  const setLeague = useGame((s) => s.setLeague);
  const saveError = useGame((s) => s.saveError);
  const [saves, setSaves] = useState<SaveMeta[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = async () => setSaves(await listSaves());
  useEffect(() => {
    void refresh();
  }, []);

  const size = (JSON.stringify(league).length / 1024).toFixed(0);

  return (
    <>
      <Header title="Save / Load" />
      <div className="content">
        <Card title="This franchise">
          <div className="small muted" style={{ marginBottom: 8 }}>
            {league.name} · autosaves after every action · {size} KB
          </div>
          <div className="stack">
            <button
              className="btn block"
              onClick={async () => {
                await saveNow();
                await refresh();
                setMsg('Saved.');
              }}
            >
              Save now
            </button>
            <button
              className="btn block"
              onClick={async () => {
                const name = prompt('Name for the copy:', `${league.name} (copy)`);
                if (!name) return;
                const copy = JSON.parse(JSON.stringify(league));
                copy.name = name;
                await writeSave(newSlotId(), copy);
                await writeSave(slot!, league);
                await refresh();
                setMsg(`Saved a copy as "${name}".`);
              }}
            >
              Save as new slot
            </button>
            <button className="btn block" onClick={() => downloadJson(exportFileName(league), JSON.stringify(league))}>
              Export save file (.json)
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const l = parseLeague(await f.text());
                  if (!confirm(`Import "${l.name}" (${l.season}) as a new save slot and open it?`)) return;
                  await saveNow();
                  setLeague(l);
                } catch (err) {
                  setMsg(err instanceof Error ? err.message : String(err));
                }
              }}
            />
            <button className="btn block" onClick={() => fileRef.current?.click()}>
              Import save file
            </button>
          </div>
          {msg && <p className="small">{msg}</p>}
          {saveError && <p className="small bad">Autosave failed: {saveError}</p>}
        </Card>

        <Card title="Save slots">
          <ul className="list">
            {saves.map((s) => (
              <li key={s.slot} className="spread">
                <button
                  className="list-btn"
                  disabled={s.slot === slot}
                  onClick={async () => {
                    await saveNow();
                    await loadSlot(s.slot);
                  }}
                >
                  <span>
                    <b>{s.name}</b> {s.slot === slot && <span className="tag">current</span>}
                    <div className="small muted">
                      {TEAMS[s.teamId].abbr} · {s.season} {s.phase === 'regular' ? `Week ${s.week}` : s.phase} · {new Date(s.savedAt).toLocaleString()}
                    </div>
                  </span>
                  {s.slot !== slot && <span className="chev">›</span>}
                </button>
                {s.slot !== slot && (
                  <button
                    className="btn small danger"
                    onClick={async () => {
                      if (!confirm(`Delete "${s.name}"?`)) return;
                      await deleteSave(s.slot);
                      await refresh();
                    }}
                  >
                    Delete
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
