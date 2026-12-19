import { useMemo } from 'react';
import { useGame, useLeague } from './store';
import { gamePreview } from '../engine/sim';
import { DEF_PLANS, OFF_PLANS, PLAN_TEXT, injuryReport, type GamePlan } from '../engine/gameDay';
import type { Game } from '../engine/types';
import { CONFIG } from '../config';
import { RivalryNote } from './screens/Rivalries';

const WX_ICON: Record<string, string> = { Dome: '🏟️', Clear: '☀️', Rain: '🌧️', Wind: '💨', Snow: '❄️', Cold: '🥶' };

/** Under the next game: weather, home field, my game plan (with the suggested one) and both injury reports. */
export function GameDayPanel({ game }: { game: Game }) {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const navigate = useGame((s) => s.navigate);
  const me = league.userTeamId;
  const prev = useMemo(() => gamePreview(league, game), [league, game]);
  const mine = game.home === me ? 0 : 1;
  const opp = league.teams[mine === 0 ? game.away : game.home];
  const sug = prev.suggested[mine];
  const plan: GamePlan = league.gamePlan ?? { off: 'Auto', def: 'Auto' };
  const set = (p: Partial<GamePlan>) =>
    mutate((l) => {
      l.gamePlan = { ...(l.gamePlan ?? { off: 'Auto', def: 'Auto' }), ...p };
    });
  const offNow = plan.off === 'Auto' ? sug.off : plan.off;
  const defNow = plan.def === 'Auto' ? sug.def : plan.def;
  const loud = CONFIG.gameDay.loud.includes(league.teams[game.home].abbr);
  const homeText = game.neutral
    ? 'Neutral site: no home edge'
    : `${game.home === me ? 'Home' : 'Road'} game at ${league.teams[game.home].abbr}${loud ? ' (one of the loudest stadiums)' : ''}: +${prev.edge.toFixed(1)} to ${league.teams[game.home].abbr}`;
  const reports = [
    { team: league.teams[me], lines: injuryReport(league, me, 50) },
    { team: opp, lines: injuryReport(league, opp.id, 50) },
  ];
  return (
    <div style={{ marginTop: 10 }}>
      <RivalryNote home={game.home} away={game.away} />
      <div className="small" style={{ marginTop: 8 }}>
        {WX_ICON[prev.weather.kind]} {prev.weather.text}
        {prev.weather.kind !== 'Dome' && prev.weather.kind !== 'Clear' && <span className="muted"> · {wxEffect(prev.weather.kind)}</span>}
      </div>
      <div className="small muted" style={{ marginTop: 2 }}>
        {homeText}
      </div>
      {!game.preseason && (
        <>
          <div className="form-grid" style={{ marginTop: 10 }}>
            <label className="field">
              <span>Offense plan</span>
              <select value={plan.off} onChange={(e) => set({ off: e.target.value as GamePlan['off'] })}>
                <option value="Auto">Auto ★</option>
                {OFF_PLANS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                    {p === sug.off ? ' ★' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Defense plan</span>
              <select value={plan.def} onChange={(e) => set({ def: e.target.value as GamePlan['def'] })}>
                <option value="Auto">Auto ★</option>
                {DEF_PLANS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                    {p === sug.def ? ' ★' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="small muted" style={{ marginTop: 4 }}>
            ★ Suggested vs {opp.abbr} (Auto uses these): <b>{sug.off}</b> ({sug.why.off}) and <b>{sug.def}</b> ({sug.why.def})
          </div>
          <div className="small muted" style={{ marginTop: 2 }}>
            {offNow}: {PLAN_TEXT[offNow]} {defNow}: {PLAN_TEXT[defNow]}
          </div>
        </>
      )}
      <div className="small" style={{ marginTop: 10, fontWeight: 600 }}>
        Injury report
      </div>
      {reports.map(({ team, lines }) => (
        <div key={team.id} style={{ marginTop: 4 }}>
          <div className="small muted">{team.abbr}{lines.length === 0 ? ': nobody listed' : ''}</div>
          {lines.slice(0, 5).map((r) => (
            <button key={r.player.id} className="link-row small" onClick={() => navigate({ name: 'player', id: r.player.id })}>
              <span className={r.status === 'Questionable' ? 'warn-text' : 'bad-text'}>{r.status}</span> {r.player.pos} {r.player.first[0]}. {r.player.last} ({r.player.ovr}) <span className="muted">· {r.note}</span>
            </button>
          ))}
          {lines.length > 5 && <div className="small muted" style={{ marginTop: 4 }}>+{lines.length - 5} more ({lines.slice(5).map((r) => `${r.player.pos} ${r.player.last}`).join(', ')})</div>}
        </div>
      ))}
    </div>
  );
}

function wxEffect(kind: string): string {
  return (
    {
      Rain: 'slippery ball: more fumbles, a little less passing',
      Wind: 'shorter field goal range, tougher throws',
      Snow: 'more runs and fumbles, tough kicking',
      Cold: 'hard hands, slightly shorter kicks',
    } as Record<string, string>
  )[kind] ?? '';
}
