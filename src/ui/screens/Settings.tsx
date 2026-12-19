import { useRef, useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Header, Segmented } from '../components';
import type { AutoManage, Settings } from '../../engine/types';
import { autoDepth } from '../../engine/depth';
import { exportRosterCsv, importRosterCsv } from '../../engine/rosterCsv';
import { exportDraftClass, importDraftClass } from '../../engine/draft';
import { withRng } from '../../engine/season';
import { downloadText } from '../storage';
import { CONFIG } from '../../config';

const AUTO_ROWS: [keyof AutoManage, string, string][] = [
  ['resign', 'Re-sign players', 'Leaving Re-Sign Players: keep, tag and option players the way a smart CPU team would'],
  ['ir', 'Injured reserve', 'Move long-term injuries to IR (signing a replacement) and activate players when they heal'],
  ['fill', 'Fill the roster', 'Sign free agents when you fall below position minimums or the 46 needed to play, and sign undrafted rookies'],
  ['cutdown', 'Cut to 53', 'Make the final cuts before Week 1, keeping your best players'],
];

export function SettingsScreen() {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const s = league.settings;
  const navigate = useGame((s) => s.navigate);
  const rosterFile = useRef<HTMLInputElement>(null);
  const draftFile = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ text: string; errors: string[] } | null>(null);
  const user = league.teams[league.userTeamId];
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) =>
    mutate((l) => {
      l.settings[k] = v;
      // Turning holdouts off ends the ones in progress.
      if (k === 'holdouts' && !v) for (const p of Object.values(l.players)) (p.holdout = undefined), (p.demand = undefined);
      if (k === 'wearAndTear' && !v) for (const p of Object.values(l.players)) p.wear = 0;
    });

  return (
    <>
      <Header title="Settings" />
      <div className="content">
        <Card title="Auto-manage">
          <div className="small muted" style={{ marginBottom: 6 }}>Jobs your staff handles for you each time you Advance. Everything stays editable by hand.</div>
          <div className="switch-row">
            <span>
              Depth chart
              <div className="small muted">Rebuilt every week from health and ratings</div>
            </span>
            <input
              type="checkbox"
              checked={user.depthAuto}
              onChange={(e) =>
                mutate((l) => {
                  const t = l.teams[l.userTeamId];
                  t.depthAuto = e.target.checked;
                  if (t.depthAuto) autoDepth(l, t);
                })
              }
            />
          </div>
          {AUTO_ROWS.map(([k, label, help]) => (
            <div className="switch-row" key={k}>
              <span>
                {label}
                <div className="small muted">{help}</div>
              </span>
              <input
                type="checkbox"
                checked={!!league.auto?.[k]}
                onChange={(e) =>
                  mutate((l) => {
                    l.auto = { resign: false, ir: false, fill: false, cutdown: false, ...l.auto, [k]: e.target.checked };
                  })
                }
              />
            </div>
          ))}
        </Card>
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
            <div className="small muted" style={{ marginBottom: 6 }}>Trade difficulty: how much extra value CPU teams want from you</div>
            <Segmented value={s.tradeDifficulty} onChange={(v) => set('tradeDifficulty', v)} options={(['Easy', 'Normal', 'Hard'] as const).map((v) => ({ value: v, label: v }))} />
          </div>
          <div className="switch-row">
            <span>
              Trade deadline
              <div className="small muted">On: no trades after Week {CONFIG.trade.deadlineWeek - 1}'s games until the new league year</div>
            </span>
            <input type="checkbox" checked={s.tradeDeadline !== false} onChange={(e) => set('tradeDeadline', e.target.checked)} />
          </div>
          <div className="switch-row">
            <span>
              You can be fired
              <div className="small muted">On: a low owner approval after your first two seasons costs you the job</div>
            </span>
            <input type="checkbox" checked={s.gmCanBeFired !== false} onChange={(e) => set('gmCanBeFired', e.target.checked)} />
          </div>
          <div className="switch-row">
            <span>
              Holdouts and trade demands
              <div className="small muted">On: underpaid stars can hold out of camp and unhappy players can ask for a trade</div>
            </span>
            <input type="checkbox" checked={s.holdouts !== false} onChange={(e) => set('holdouts', e.target.checked)} />
          </div>
          <div className="switch-row">
            <span>
              Wear and tear
              <div className="small muted">On: heavy workloads wear players down (slower, more injury-prone) until they rest</div>
            </span>
            <input type="checkbox" checked={s.wearAndTear !== false} onChange={(e) => set('wearAndTear', e.target.checked)} />
          </div>
          <div className="switch-row">
            <span>
              Draft class strength
              <div className="small muted">{s.draftClassStrength > 0 ? `Strong (+${s.draftClassStrength})` : s.draftClassStrength < 0 ? `Weak (${s.draftClassStrength})` : 'Normal'}: applies to generated classes</div>
            </span>
            <input type="range" min={-4} max={4} step={1} value={s.draftClassStrength ?? 0} onChange={(e) => set('draftClassStrength', Number(e.target.value))} />
          </div>
        </Card>
        <Card title="Roster data">
          <p className="small muted" style={{ marginTop: 0 }}>
            Accepts this game's roster CSV or an nflverse roster file (e.g. roster_2026.csv). Export rosters as a CSV spreadsheet, fix names, ratings or contracts, and import it back. Every team in the file gets exactly the players listed: existing players are matched by name and keep their stats; players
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
                if (r) setMsg({ text: r.teams.length ? `${r.teams.length} team(s): ${r.teams.join(', ')}. Updated ${r.updated} players (stats kept), added ${r.added} new, moved ${r.removed} to free agency.${r.skipped ? ` Skipped ${r.skipped} rows for released, retired or inactive players.` : ''}${r.reserve ? ` Left ${r.reserve} injured-reserve players off full 53-man rosters.` : ''}` : 'No valid rows found.', errors: r.errors });
              }}
            />
            <button className="btn block" onClick={() => rosterFile.current?.click()}>
              Import rosters (.csv)
            </button>
          </div>
        </Card>
        <Card title="Next Year's Draft Class">
          <p className="small muted" style={{ marginTop: 0 }}>
            The next draft is the {league.draftYear} class. Import a CSV for whichever class is next (2027, 2028, and so on): it replaces the upcoming class. Columns: name, pos, college, age, ovr, pot, dev. Imported classes are filled out to {CONFIG.draft.classSize} with generated prospects. Classes you don't import are generated.
          </p>
          <div className="btn-col">
            <button className="btn block" onClick={() => navigate({ name: 'draftClass' })}>
              View next year's draft class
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
                if (!confirm(`Replace next year's draft class (${league.draftYear}) with ${f.name}?`)) return;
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
        <Card title="New franchise options">
          <p className="small muted">A fantasy draft and a roster file at the start are options when you create a new franchise.</p>
        </Card>
      </div>
    </>
  );
}
