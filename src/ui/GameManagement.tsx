import { useMemo } from 'react';
import { useGame, useLeague } from './store';
import { Card } from './components';
import { CONFIG } from '../config';
import {
  DL_CALLS,
  FOURTH_CALLS,
  RB_CALLS,
  TEMPO_CALLS,
  TWO_PT_CALLS,
  coachTendencies,
  fourthLabel,
  rbLabel,
  teamHc,
  twoPtLabel,
  type Strategy,
} from '../engine/strategy';
import { teamSeasonStats } from '../engine/teamStats';
import { coachName } from '../engine/coaches';

type Row = {
  key: keyof Strategy;
  label: string;
  help: string;
  options: readonly string[];
  coach?: string; // the head coach's own call, when the setting follows him
};

/** Game management: 4th downs, two-point tries, RB and D-line rotation, tempo. */
export function GameManagementCard() {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const mutate = useGame((s) => s.mutate);
  const team = league.teams[league.userTeamId];
  const hc = teamHc(league, team);
  const t = coachTendencies(hc);
  const st = team.strategy ?? {};
  const season = useMemo(() => {
    const all = teamSeasonStats(league);
    const me = all[team.id];
    const lg = all.reduce((a, s) => ({ go: a.go + s.fourthGo, exp: a.exp + s.fourthExp }), { go: 0, exp: 0 });
    return { me, lg };
  }, [league, version, team.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows: Row[] = [
    {
      key: 'fourth',
      label: '4th down',
      help: 'How often you go for it instead of punting or kicking. NFL teams go for it on about half of 4th-and-1-to-4 plays outside their own 30.',
      options: FOURTH_CALLS,
      coach: `${fourthLabel(t.fourth)}, ${t.fourth.toFixed(2)}x the league`,
    },
    {
      key: 'twoPt',
      label: 'Two-point tries',
      help: 'Late-game chart situations always go for two; this sets how often you try it otherwise. League: about 9% of tries.',
      options: TWO_PT_CALLS,
      coach: `${twoPtLabel(t.twoPt)}, ${(t.twoPt * 100).toFixed(0)}% of tries`,
    },
    {
      key: 'rb',
      label: 'RB rotation',
      help: 'Bell cow: the lead back gets most carries (more yards, more wear). Committee: carries are split, keeping backs fresh.',
      options: RB_CALLS,
      coach: `${rbLabel(t.rbShare)}, lead back ${(t.rbShare * 100).toFixed(0)}% of RB carries`,
    },
    {
      key: 'dl',
      label: 'D-line rotation',
      help: 'Heavy: linemen rotate in waves, wear down slower, a slightly weaker rush each snap. Light: starters play more snaps.',
      options: DL_CALLS,
    },
    {
      key: 'tempo',
      label: 'Tempo',
      help: 'Hurry-up runs more plays (more chances for a better offense); Slow shortens the game (helps an underdog).',
      options: TEMPO_CALLS,
    },
  ];

  const set = (k: keyof Strategy, v: string) =>
    mutate((l) => {
      const tm = l.teams[l.userTeamId];
      const next = { ...(tm.strategy ?? {}) } as Record<string, string | undefined>;
      if (v === '') delete next[k];
      else next[k] = v;
      tm.strategy = next as Strategy;
    });

  const me = season.me;
  const lgIdx = season.lg.exp ? season.lg.go / season.lg.exp : 1;
  return (
    <Card title="Game Management">
      <div className="small muted" style={{ marginBottom: 6 }}>
        Your play-calling tendencies. "Coach's call" follows {hc ? coachName(hc) : 'your head coach'}
        {hc && hc.real ? ' (real tendencies from 2025-26 play-by-play)' : ''}.
      </div>
      {rows.map((r) => (
        <div key={r.key} style={{ padding: '8px 0', borderTop: '1px solid var(--line)' }}>
          <div className="spread" style={{ gap: 8, flexWrap: 'wrap' }}>
            <b>{r.label}</b>
            <select aria-label={r.label} value={st[r.key] ?? ''} onChange={(e) => set(r.key, e.target.value)} style={{ minHeight: 44, flex: '1 1 200px', maxWidth: 280 }}>
              <option value="">{r.coach ? `${r.coach.split(',')[0]} (coach's call)` : 'Normal'}</option>
            {r.options.filter((o) => r.coach || o !== 'Normal').map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
            </select>
          </div>
          <div className="small muted" style={{ marginTop: 4 }}>{r.help}</div>
        </div>
      ))}
      <div className="small muted" style={{ marginTop: 6 }}>
        Coach's tendencies: 4th down {rows[0].coach}; two-point {rows[1].coach}; {rows[2].coach}.
      </div>
      {me && me.gp > 0 && (
        <div className="small" style={{ marginTop: 6 }}>
          This season: {me.fourthConv}/{me.fourthAtt} on 4th down
          {me.fourthExp >= 3 ? `, aggressiveness ${(me.fourthGo / me.fourthExp).toFixed(2)}x an average coach (league ${lgIdx.toFixed(2)})` : ''}.
        </div>
      )}
      <div className="small muted" style={{ marginTop: 4 }}>
        Wear from a heavy D-line rotation: {Math.round(CONFIG.strategy.dl.Heavy[1] * 100)}% of normal.
      </div>
    </Card>
  );
}
