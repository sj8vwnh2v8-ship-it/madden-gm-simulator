import { useMemo } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Header, TeamChip } from '../components';
import { superBowlNumeral } from '../../engine/season';
import type { Player, StatKey } from '../../engine/types';
import { SeasonAwards } from './More';

const CATS: { key: StatKey; label: string }[] = [
  { key: 'py', label: 'Passing yards' },
  { key: 'ptd', label: 'Passing TD' },
  { key: 'ry', label: 'Rushing yards' },
  { key: 'recy', label: 'Receiving yards' },
  { key: 'rec', label: 'Receptions' },
  { key: 'sacks', label: 'Sacks' },
  { key: 'dint', label: 'Interceptions' },
  { key: 'tk', label: 'Tackles' },
];

/** One season at a glance: the champion, my season, awards, leaders and Players of the Week. */
export function RecapScreen({ season }: { season?: number }) {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const h = league.history.find((x) => x.season === season) ?? league.history.at(-1);
  const data = useMemo(() => {
    if (!h) return null;
    const ps = Object.values(league.players).filter((p) => p.stats[h.season]);
    const val = (p: Player, k: StatKey) => p.stats[h.season]?.[k] ?? 0;
    const leaders = CATS.map((c) => ({ ...c, top: [...ps].sort((a, b) => val(b, c.key) - val(a, c.key)).slice(0, 3).filter((p) => val(p, c.key) > 0) }));
    const mine = ps.filter((p) => p.teamId === h.userTeamId);
    const myLeaders = CATS.slice(0, 7)
      .map((c) => ({ ...c, p: [...mine].sort((a, b) => val(b, c.key) - val(a, c.key))[0] }))
      .filter((x) => x.p && val(x.p, x.key) > 0);
    const potw = ps.filter((p) => p.potw?.[h.season]).sort((a, b) => b.potw![h.season] - a.potw![h.season]).slice(0, 5);
    const best = Object.entries(h.records)
      .map(([id, r]) => ({ id: Number(id), r }))
      .sort((a, b) => b.r[0] + b.r[2] / 2 - (a.r[0] + a.r[2] / 2))
      .slice(0, 5);
    return { leaders, myLeaders, potw, val, best };
  }, [league, h]);

  if (!h || !data) {
    return (
      <>
        <Header title="Season Recap" />
        <div className="content">
          <Card>No completed seasons yet. The recap appears after the Super Bowl.</Card>
        </div>
      </>
    );
  }
  const user = h.userTeamId;
  const rec = h.records[user];
  const pts = h.points?.[user];
  const result = h.playoffs?.[user] ?? 'Missed the playoffs';
  const go = (p: Player) => navigate({ name: 'player', id: p.id });
  const fmt = (n: number) => n.toLocaleString('en-US');
  return (
    <>
      <Header title={`${h.season} Season Recap`} subtitle={`Super Bowl ${superBowlNumeral(h.season)}`} />
      <div className="content">
        <div className="two-col">
          <Card title="Champion">
            {h.champion !== null && (
              <div className="row" style={{ gap: 8 }}>
                <TeamChip team={league.teams[h.champion]} />
                <b>
                  {league.teams[h.champion].city} {league.teams[h.champion].name}
                </b>
              </div>
            )}
            {h.runnerUp !== null && (
              <div className="small muted" style={{ marginTop: 6 }}>
                Beat the {league.teams[h.runnerUp].city} {league.teams[h.runnerUp].name} ({h.records[h.runnerUp]?.slice(0, 2).join('-')}).
              </div>
            )}
            <div className="small" style={{ marginTop: 8 }}>
              Best records:{' '}
              {data.best.map((b, i) => (
                <span key={b.id}>
                  {i > 0 && ', '}
                  {league.teams[b.id].abbr} {b.r[0]}-{b.r[1]}
                  {b.r[2] ? `-${b.r[2]}` : ''}
                </span>
              ))}
            </div>
          </Card>
          <Card title="Your season">
            <div className="row" style={{ gap: 8 }}>
              <TeamChip team={league.teams[user]} />
              <b>
                {rec ? `${rec[0]}-${rec[1]}${rec[2] ? `-${rec[2]}` : ''}` : '-'}
              </b>
              <span className={`pill ${result === 'Won Super Bowl' ? 'good' : result.startsWith('Lost') ? '' : 'bad'}`}>{result}</span>
            </div>
            {pts && (
              <div className="small muted" style={{ marginTop: 6 }}>
                {pts[0]} points for, {pts[1]} against ({pts[0] - pts[1] >= 0 ? '+' : ''}
                {pts[0] - pts[1]}).
              </div>
            )}
            {data.myLeaders.map((x) => (
              <div key={x.key} className="small spread" style={{ minHeight: 30 }}>
                <span className="muted">{x.label}</span>
                <button className="link" style={{ minHeight: 0, padding: 0 }} onClick={() => go(x.p)}>
                  {x.p.first[0]}. {x.p.last} {fmt(data.val(x.p, x.key))}
                </button>
              </div>
            ))}
          </Card>
        </div>
        <Card title="Awards">
          <SeasonAwards h={h} />
        </Card>
        <Card title="League leaders">
          {data.leaders.map((c) => (
            <div key={c.key} className="small" style={{ padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
              <b>{c.label}</b>:{' '}
              {c.top.map((p, i) => (
                <span key={p.id}>
                  {i > 0 && ', '}
                  <button className="link" style={{ minHeight: 0, padding: 0 }} onClick={() => go(p)}>
                    {p.first[0]}. {p.last}
                  </button>{' '}
                  <span className="muted">
                    {p.teamId !== null ? league.teams[p.teamId].abbr : 'FA'} {fmt(data.val(p, c.key))}
                  </span>
                </span>
              ))}
            </div>
          ))}
        </Card>
        {data.potw.length > 0 && (
          <Card title="Most Player of the Week honors">
            {data.potw.map((p) => (
              <div key={p.id} className="small spread" style={{ minHeight: 30 }}>
                <button className="link" style={{ minHeight: 0, padding: 0 }} onClick={() => go(p)}>
                  {p.pos} {p.first} {p.last}
                </button>
                <span className="muted">{p.potw![h.season]}×</span>
              </div>
            ))}
          </Card>
        )}
      </div>
    </>
  );
}
