import { useState } from 'react';
import { useGame, useLeague } from '../store';
import { Chips, Header } from '../components';
import { autoDepth, isHealthy } from '../../engine/depth';
import { STARTERS } from '../../engine/positions';
import { POSITIONS, type Pos } from '../../engine/types';
import { ovrClass } from '../format';

export function DepthScreen() {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const navigate = useGame((s) => s.navigate);
  const team = league.teams[league.userTeamId];
  const [pos, setPos] = useState<Pos>('QB');
  const ids = team.depth[pos] ?? [];

  const move = (i: number, d: number) =>
    mutate((l) => {
      const t = l.teams[l.userTeamId];
      const list = [...(t.depth[pos] ?? [])];
      const j = i + d;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      t.depth[pos] = list;
      t.depthAuto = false;
    });

  return (
    <>
      <Header title="Depth Chart" subtitle={team.depthAuto ? 'Auto (rebuilt weekly)' : 'Manual'} />
      <div className="content">
        <div className="switch-row" style={{ marginBottom: 8 }}>
          <span>
            Auto depth chart
            <div className="small muted">Best healthy players start. Turns off when you reorder.</div>
          </span>
          <input
            type="checkbox"
            checked={team.depthAuto}
            onChange={(e) =>
              mutate((l) => {
                const t = l.teams[l.userTeamId];
                t.depthAuto = e.target.checked;
                if (t.depthAuto) autoDepth(l, t);
              })
            }
          />
        </div>
        <Chips value={pos} options={[...POSITIONS]} onChange={setPos} />
        <div className="card">
          {ids.length === 0 && <div className="muted">No players at {pos}. Players from other positions fill in on game day.</div>}
          {ids.map((id, i) => {
            const p = league.players[id];
            if (!p) return null;
            return (
              <div key={id} className="depth-row">
                <span className="slot">{i < STARTERS[pos] ? `${i + 1}★` : i + 1}</span>
                <span className={ovrClass(p.ovr)}>{p.ovr}</span>
                <button className="nm link" style={{ textAlign: 'left', color: 'var(--text)' }} onClick={() => navigate({ name: 'player', id })}>
                  {p.first} {p.last} {!isHealthy(p) && <span className="tag inj">{p.holdout ? "HOLD" : p.ir ? "IR" : "INJ"}</span>}
                </button>
                <button className="mv" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                  ↑
                </button>
                <button className="mv" onClick={() => move(i, 1)} disabled={i === ids.length - 1} aria-label="Move down">
                  ↓
                </button>
              </div>
            );
          })}
        </div>
        <p className="small muted">★ = starter. Injured players are skipped automatically on game day.</p>
      </div>
    </>
  );
}
