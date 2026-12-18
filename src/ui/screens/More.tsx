import { useGame, useLeague } from '../store';
import { Card, Header, TeamChip } from '../components';
import { superBowlNumeral } from '../../engine/season';
import type { Route } from '../store';

export function MoreScreen() {
  const navigate = useGame((s) => s.navigate);
  const closeGame = useGame((s) => s.closeGame);
  const saveNow = useGame((s) => s.saveNow);
  const items: { label: string; sub: string; route: Route }[] = [
    { label: 'Coaches', sub: 'Your staff, owner approval, hiring and firing', route: { name: 'coaches' } },
    { label: 'Cap Sheet', sub: 'This year and the next four', route: { name: 'cap' } },
    { label: 'Scouting', sub: 'Scouts, regions, focus prospects and your board', route: { name: 'scouting' } },
    { label: 'Draft Room', sub: 'The live draft and your picks', route: { name: 'draftRoom' } },
    { label: 'Re-Sign and Extend', sub: 'Expiring deals, tags, tenders, options, extensions', route: { name: 'resign' } },
    { label: 'Free Agents', sub: 'Sign players, the Frenzy, undrafted rookies', route: { name: 'freeAgency' } },
    { label: 'Draft Class', sub: 'Upcoming prospects and the consensus board', route: { name: 'draftClass' } },
    { label: 'News', sub: 'League and team headlines', route: { name: 'news' } },
    { label: 'League History', sub: 'Champions and your seasons', route: { name: 'history' } },
    { label: 'Save / Load', sub: 'Slots, export and import', route: { name: 'saves' } },
    { label: 'Settings', sub: 'Rules, roster and draft CSV, player editor', route: { name: 'settings' } },
  ];
  return (
    <>
      <Header title="More" back={false} />
      <div className="content">
        <div className="card">
          <ul className="list">
            {items.map((i) => (
              <li key={i.label}>
                <button className="list-btn" onClick={() => navigate(i.route)}>
                  <span>
                    <b>{i.label}</b>
                    <div className="small muted">{i.sub}</div>
                  </span>
                  <span className="chev">›</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <button
          className="btn block"
          onClick={async () => {
            await saveNow();
            closeGame();
          }}
        >
          Save and exit to main menu
        </button>
        <p className="small muted" style={{ marginTop: 16 }}>
          Unofficial fan-made simulator. Not affiliated with the NFL, NFLPA or EA Sports. Player ratings are estimates.
        </p>
      </div>
    </>
  );
}

export function NewsScreen() {
  const league = useLeague();
  return (
    <>
      <Header title="News" />
      <div className="content">
        <div className="card">
          {league.news.map((n, i) => (
            <div key={i} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <div className="small muted">{n.season} {n.week > 0 && n.week <= 18 ? `· Week ${n.week}` : ''}</div>
              {n.text}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export function HistoryScreen() {
  const league = useLeague();
  return (
    <>
      <Header title="League History" />
      <div className="content">
        <Card title="Super Bowl champions">
          {league.history.length === 0 && <div className="muted">No completed seasons yet.</div>}
          {[...league.history].reverse().map((h) => {
            const mine = h.records[h.userTeamId];
            return (
              <div key={h.season} className="spread" style={{ minHeight: 44, borderBottom: '1px solid var(--line)' }}>
                <span>
                  <b>{h.season}</b> <span className="small muted">SB {superBowlNumeral(h.season)}</span>
                </span>
                <span className="row">
                  {h.champion !== null && <TeamChip team={league.teams[h.champion]} small />}
                  <span className="small muted">def.</span>
                  {h.runnerUp !== null && <TeamChip team={league.teams[h.runnerUp]} small />}
                </span>
                <span className="small muted">You: {mine ? `${mine[0]}-${mine[1]}${mine[2] ? `-${mine[2]}` : ''}` : '-'}</span>
              </div>
            );
          })}
        </Card>
      </div>
    </>
  );
}
