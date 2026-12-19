import { useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Header, TeamChip } from '../components';
import { careerLine, careerTeams, franchiseLeaders, franchiseSeasons, franchiseSummary, hofCandidates } from '../../engine/legacy';
import { CONFIG } from '../../config';

const num = (n: number) => (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(1));

/** Inducted classes, newest first, and the retired players with a case. */
export function HallOfFameScreen() {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const hof = league.hallOfFame ?? [];
  const years = [...new Set(hof.map((h) => h.inducted))].sort((a, b) => b - a);
  const cands = hofCandidates(league, 15);
  const bar = CONFIG.legacy.threshold;
  return (
    <>
      <Header title="Hall of Fame" />
      <div className="content">
        <Card title="How the vote works">
          <div className="small muted">
            Players are on the ballot {CONFIG.legacy.waitYears} full seasons after their last one. Up to {CONFIG.legacy.classMax} go in each offseason, judged on seasons near the top
            of their position, awards, Super Bowl rings and career stats (real players also get credit for their careers before 2026). A case needs {bar} points.
          </div>
        </Card>
        <Card title="Inductees">
          {hof.length === 0 && <div className="muted small">Nobody yet. The first class is voted in {CONFIG.legacy.waitYears + 1} league years after the first retirements.</div>}
          {years.map((y) => (
            <div key={y} style={{ marginBottom: 10 }}>
              <div className="small" style={{ fontWeight: 600, margin: '6px 0' }}>
                Class of {y}
              </div>
              {hof
                .filter((h) => h.inducted === y)
                .sort((a, b) => b.score - a.score)
                .map((h) => (
                  <button key={h.id} className="link-row" onClick={() => league.players[h.id] && navigate({ name: 'player', id: h.id })}>
                    <div>
                      <b>
                        {h.pos} {h.name}
                      </b>{' '}
                      {h.firstBallot && <span className="pill small">First ballot</span>}
                    </div>
                    <div className="small muted">
                      {h.teams.join(', ')} · {h.line} · retired after {h.retired}
                    </div>
                  </button>
                ))}
            </div>
          ))}
        </Card>
        <Card title="Retired, with a case">
          {cands.length === 0 && <div className="muted small">No retired player has a strong case yet.</div>}
          {cands.map(({ p, score, eligible }) => (
            <button key={p.id} className="link-row" onClick={() => navigate({ name: 'player', id: p.id })}>
              <div className="spread">
                <b>
                  {p.pos} {p.first} {p.last}
                </b>
                <span className={score >= bar ? 'good-text small' : 'small muted'}>
                  {score} / {bar}
                </span>
              </div>
              <div className="small muted">
                {careerTeams(league, p).join(', ')} · {careerLine(p)} · {eligible + 1 > league.season ? `on the ballot after the ${eligible} season` : score >= bar ? 'waiting for a spot in a class' : 'short of the bar'}
              </div>
            </button>
          ))}
        </Card>
      </div>
    </>
  );
}

/** A team's history since 2026: record, titles, season by season, leaders, records and Hall of Famers. */
export function FranchiseScreen({ teamId }: { teamId?: number }) {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const [id, setId] = useState(teamId ?? league.userTeamId);
  const team = league.teams[id];
  const sum = franchiseSummary(league, id);
  const seasons = franchiseSeasons(league, id);
  const lead = franchiseLeaders(league, id);
  const rec = (w: number, l: number, t: number) => `${w}-${l}${t ? `-${t}` : ''}`;
  return (
    <>
      <Header title="Franchise History" />
      <div className="content">
        <Card>
          <select value={id} onChange={(e) => setId(Number(e.target.value))} style={{ width: '100%' }} aria-label="Team">
            {[...league.teams]
              .sort((a, b) => a.city.localeCompare(b.city))
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.city} {t.name}
                </option>
              ))}
          </select>
          <div className="row" style={{ marginTop: 10 }}>
            <TeamChip team={team} />
            <b>
              {team.city} {team.name}
            </b>
          </div>
          {sum.seasons === 0 ? (
            <div className="small muted" style={{ marginTop: 8 }}>
              History starts after the first completed season.
            </div>
          ) : (
            <div className="small" style={{ marginTop: 8, lineHeight: 1.6 }}>
              <div>
                All-time since 2026: <b>{rec(sum.w, sum.l, sum.t)}</b> in {sum.seasons} season{sum.seasons === 1 ? '' : 's'}
              </div>
              <div>
                Super Bowl titles: <b>{sum.titles.length}</b>
                {sum.titles.length > 0 && ` (${sum.titles.join(', ')})`} · Playoff trips: <b>{sum.playoffs}</b>
              </div>
              {sum.best && (
                <div>
                  Best season: {sum.best.season}, {rec(sum.best.w, sum.best.l, sum.best.t)}
                  {sum.best.playoff ? ` (${sum.best.playoff})` : ''}
                </div>
              )}
            </div>
          )}
        </Card>
        {seasons.length > 0 && (
          <Card title="Season by season">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Year</th>
                    <th>Record</th>
                    <th>PF</th>
                    <th>PA</th>
                    <th>Playoffs</th>
                  </tr>
                </thead>
                <tbody>
                  {seasons.map((s) => (
                    <tr key={s.season}>
                      <td>
                        {s.season}
                        {s.user ? ' ★' : ''}
                      </td>
                      <td>{rec(s.w, s.l, s.t)}</td>
                      <td>{s.pf ?? '-'}</td>
                      <td>{s.pa ?? '-'}</td>
                      <td className={s.champion ? 'good-text' : ''}>{s.playoff ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="small muted" style={{ marginTop: 6 }}>
              ★ seasons you ran this team
            </div>
          </Card>
        )}
        {lead.career.length > 0 && (
          <Card title="Franchise leaders (since 2026)">
            {lead.career.map((c) => (
              <div key={c.key} style={{ marginBottom: 8 }}>
                <div className="small muted">{c.label}</div>
                {c.top.map((x, i) => (
                  <button key={x.id} className="link-row small" style={{ minHeight: 36, padding: '6px 0' }} onClick={() => league.players[x.id] && navigate({ name: 'player', id: x.id })}>
                    {i + 1}. {x.name} <span className="muted">· {num(x.value)}</span>
                  </button>
                ))}
              </div>
            ))}
          </Card>
        )}
        {lead.single.length > 0 && (
          <Card title="Single-season bests">
            {lead.single.map((x) => (
              <button key={x.key} className="link-row small" onClick={() => league.players[x.id] && navigate({ name: 'player', id: x.id })}>
                <span className="muted">{x.label}:</span> {num(x.value)}, {x.name} ({x.season})
              </button>
            ))}
          </Card>
        )}
        <Card title="Hall of Famers">
          {sum.hof.length === 0 && <div className="small muted">None yet (a Hall of Famer counts for the team he played the most seasons with).</div>}
          {sum.hof.map((h) => (
            <div key={h.id} className="small" style={{ padding: '6px 0' }}>
              <b>
                {h.pos} {h.name}
              </b>{' '}
              <span className="muted">· Class of {h.inducted}</span>
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}
