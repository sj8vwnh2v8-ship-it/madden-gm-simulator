import { useGame, useLeague } from '../store';
import { Card, Header, Segmented } from '../components';
import type { Settings } from '../../engine/types';

export function SettingsScreen() {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const s = league.settings;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => mutate((l) => void (l.settings[k] = v));

  return (
    <>
      <Header title="Settings" />
      <div className="content">
        <Card title="Simulation">
          <div className="switch-row">
            <span>Injuries</span>
            <input type="checkbox" checked={s.injuries} onChange={(e) => set('injuries', e.target.checked)} />
          </div>
          <div className="switch-row">
            <span>
              Injury rate
              <div className="small muted">{Math.round(s.injuryRate * 100)}% of normal</div>
            </span>
            <input type="range" min={0.25} max={2} step={0.25} value={s.injuryRate} disabled={!s.injuries} onChange={(e) => set('injuryRate', Number(e.target.value))} />
          </div>
          <div className="switch-row">
            <span>
              Sim randomness
              <div className="small muted">{Math.round(s.simRandomness * 100)}%: higher means more upsets</div>
            </span>
            <input type="range" min={0.5} max={1.5} step={0.1} value={s.simRandomness} onChange={(e) => set('simRandomness', Number(e.target.value))} />
          </div>
          <div className="switch-row">
            <span>
              Progression speed
              <div className="small muted">{Math.round(s.progressionSpeed * 100)}% of normal offseason growth</div>
            </span>
            <input type="range" min={0.5} max={2} step={0.25} value={s.progressionSpeed} onChange={(e) => set('progressionSpeed', Number(e.target.value))} />
          </div>
        </Card>
        <Card title="Rules">
          <div className="switch-row">
            <span>
              Salary cap
              <div className="small muted">Off: no cap limits on signings or the season</div>
            </span>
            <input type="checkbox" checked={s.salaryCap} onChange={(e) => set('salaryCap', e.target.checked)} />
          </div>
          <div style={{ marginTop: 10 }}>
            <div className="small muted" style={{ marginBottom: 6 }}>Trade difficulty (used when trades arrive in Phase 2)</div>
            <Segmented value={s.tradeDifficulty} onChange={(v) => set('tradeDifficulty', v)} options={(['Easy', 'Normal', 'Hard'] as const).map((v) => ({ value: v, label: v }))} />
          </div>
        </Card>
        <Card title="Coming later">
          <p className="small muted">Trade deadline toggle, draft class strength, fantasy draft start and CSV roster import arrive in later phases (see the roadmap).</p>
        </Card>
      </div>
    </>
  );
}
