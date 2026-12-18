import { useRef, useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Header, Segmented } from '../components';
import type { Settings } from '../../engine/types';
import { exportRosterCsv, importRosterCsv } from '../../engine/rosterCsv';
import { exportDraftClass, importDraftClass } from '../../engine/draft';
import { withRng } from '../../engine/season';
import { downloadText } from '../storage';
import { CONFIG } from '../../config';

export function SettingsScreen() {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const s = league.settings;
  const navigate = useGame((s) => s.navigate);
  const rosterFile = useRef<HTMLInputElement>(null);
  const draftFile = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ text: string; errors: string[] } | null>(null);
  const user = league.teams[league.userTeamId];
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
        <Card title="Roster data">
          <p className="small muted" style={{ marginTop: 0 }}>
            Export rosters as a CSV spreadsheet, fix names, ratings or contracts, and import it back. Every team in the file gets exactly the players listed: existing players are matched by name and keep their stats; players
            left out become free agents. Ratings are approximate.
          </p>
          <div className="btn-col">
            <button className="btn block" onClick={() => navigate({ name: 'editPlayers' })}>
              Edit a player
            </button>
            <button className="btn block" onClick={() => downloadText(`rosters-${league.season}.csv`, exportRosterCsv(league))}>
              Export all rosters (.csv)
            </button>
            <button className="btn block" onClick={() => downloadText(`roster-${user.abbr}-${league.season}.csv`, exportRosterCsv(league, [user.id]))}>
              Export {user.abbr} roster (.csv)
            </button>
            <input
              ref={rosterFile}
              type="file"
              accept=".csv,text/csv,text/plain"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const text = await f.text();
                if (!confirm(`Import rosters from ${f.name}? Every team in the file gets exactly the players listed.`)) return;
                let out: ReturnType<typeof importRosterCsv> | null = null;
                mutate((l) => {
                  out = withRng(l, (rng) => importRosterCsv(l, text, rng));
                });
                const r = out as ReturnType<typeof importRosterCsv> | null;
                if (r) setMsg({ text: r.teams.length ? `${r.teams.length} team(s): ${r.teams.join(', ')}. Updated ${r.updated} players (stats kept), added ${r.added} new, moved ${r.removed} to free agency.` : 'No valid rows found.', errors: r.errors });
              }}
            />
            <button className="btn block" onClick={() => rosterFile.current?.click()}>
              Import rosters (.csv)
            </button>
          </div>
        </Card>
        <Card title={`Draft class (${league.draftYear})`}>
          <p className="small muted" style={{ marginTop: 0 }}>
            Columns: name, pos, college, age, ovr, pot, dev. Imported classes are filled out to {CONFIG.draft.classSize} with generated prospects. Later classes are generated.
          </p>
          <div className="btn-col">
            <button className="btn block" onClick={() => navigate({ name: 'draftClass' })}>
              View draft class
            </button>
            <button className="btn block" onClick={() => downloadText(`draft-class-${league.draftYear}.csv`, exportDraftClass(league))}>
              Export draft class (.csv)
            </button>
            <input
              ref={draftFile}
              type="file"
              accept=".csv,text/csv,text/plain"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const text = await f.text();
                if (!confirm(`Replace the ${league.draftYear} draft class with ${f.name}?`)) return;
                let out: ReturnType<typeof importDraftClass> | null = null;
                mutate((l) => {
                  out = withRng(l, (rng) => importDraftClass(l, rng, text));
                });
                const r = out as ReturnType<typeof importDraftClass> | null;
                if (r) setMsg({ text: `Loaded ${r.count} prospects from the file and ${r.generated} generated ones.`, errors: r.errors });
              }}
            />
            <button className="btn block" onClick={() => draftFile.current?.click()}>
              Import draft class (.csv)
            </button>
          </div>
        </Card>
        {msg && (
          <Card title="Import result">
            <p className="small" style={{ marginTop: 0 }}>
              {msg.text}
            </p>
            {msg.errors.length > 0 && (
              <ul className="small bad" style={{ paddingLeft: 18 }}>
                {msg.errors.slice(0, 20).map((er, i) => (
                  <li key={i}>{er}</li>
                ))}
                {msg.errors.length > 20 && <li>…and {msg.errors.length - 20} more</li>}
              </ul>
            )}
          </Card>
        )}
        <Card title="Coming later">
          <p className="small muted">Trade deadline toggle, draft class strength and a fantasy draft start arrive in later phases (see the roadmap).</p>
        </Card>
      </div>
    </>
  );
}
