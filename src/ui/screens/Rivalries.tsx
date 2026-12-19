import { useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Header, Segmented, TeamChip } from '../components';
import { listRivalries, rivalryInfo, type RivalryInfo } from '../../engine/rivalry';
import { headToHead } from '../../engine/teamStats';

const FLAMES = ['', '🔥', '🔥🔥', '🔥🔥🔥'];

/** One rivalry: teams, label, why it started, big moments, series since 2026. */
export function RivalryBlock({ r, from, compact }: { r: RivalryInfo; from?: number; compact?: boolean }) {
  const league = useLeague();
  const me = from ?? r.a;
  const other = me === r.a ? r.b : r.a;
  const [w, l, t] = headToHead(league, me, other);
  const moments = compact ? r.moments.slice(-2) : r.moments;
  return (
    <div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <TeamChip team={league.teams[me]} small />
        <span className="small muted">vs</span>
        <TeamChip team={league.teams[other]} small />
        <b className="small">{r.name}</b>
        <span className="small" title={r.label}>
          {FLAMES[r.level]} <span className="muted">{r.label}</span>
        </span>
      </div>
      {r.seed && <div className="small" style={{ marginTop: 4 }}>{r.seed.origin}</div>}
      {!r.seed && r.division && <div className="small muted" style={{ marginTop: 4 }}>Division rivals: two games every season.</div>}
      {!r.seed && !r.division && <div className="small muted" style={{ marginTop: 4 }}>Born from big games in this league.</div>}
      {moments.length > 0 && (
        <ul className="small muted" style={{ margin: '4px 0 0 18px', padding: 0 }}>
          {moments.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
      {w + l + t > 0 && (
        <div className="small muted" style={{ marginTop: 4 }}>
          Series since 2026: {league.teams[me].abbr} {w}-{l}
          {t ? `-${t}` : ''}
        </div>
      )}
    </div>
  );
}

/** Shown above a game when the teams are rivals. */
export function RivalryNote({ home, away }: { home: number; away: number }) {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const r = rivalryInfo(league, home, away);
  if (!r) return null;
  const me = home === league.userTeamId || away === league.userTeamId ? league.userTeamId : home;
  return (
    <div className="attn info" style={{ marginTop: 8 }}>
      <RivalryBlock r={r} from={me} compact />
      <button className="btn small" style={{ marginTop: 6 }} onClick={() => navigate({ name: 'rivalries' })}>
        All rivalries ›
      </button>
    </div>
  );
}

export function RivalriesScreen() {
  const league = useLeague();
  const [tab, setTab] = useState<'mine' | 'league'>('mine');
  const me = league.userTeamId;
  const list = tab === 'mine' ? listRivalries(league, me) : listRivalries(league).filter((r) => r.level >= 2 || r.seed);
  return (
    <>
      <Header title="Rivalries" />
      <div className="content">
        <Segmented
          value={tab}
          options={[
            { value: 'mine', label: `${league.teams[me].abbr} rivals` },
            { value: 'league', label: 'Around the league' },
          ]}
          onChange={setTab}
        />
        <Card>
          <div className="small muted">
            Every division game is a rivalry. Real rivalries start from NFL history (the fiercest division feuds and the big playoff rivalries of the last 50 years, like Chiefs–Bills and
            Patriots–Colts). Playoff meetings and close games heat a rivalry up, it cools a little every year, and new ones are born in your league. Rivalry games are less predictable,
            and the owner and fans care about beating heated rivals.
          </div>
        </Card>
        {list.map((r) => (
          <Card key={r.key}>
            <RivalryBlock r={r} from={tab === 'mine' ? me : undefined} />
          </Card>
        ))}
      </div>
    </>
  );
}
