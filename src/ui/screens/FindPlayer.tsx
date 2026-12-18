import { useMemo, useState } from 'react';
import { useGame, useLeague } from '../store';
import { Header } from '../components';

/** Search any player in the league to open the editor. */
export function FindPlayerScreen() {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const [q, setQ] = useState('');
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return Object.values(league.players)
      .filter((p) => !p.retired && `${p.first} ${p.last}`.toLowerCase().includes(s))
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 40);
  }, [league, q]);
  return (
    <>
      <Header title="Edit Players" />
      <div className="content">
        <input type="text" placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%' }} autoFocus aria-label="Player name" />
        <div className="small muted" style={{ margin: '6px 0' }}>
          Type at least 2 letters. You can also tap Edit on any player card.
        </div>
        <div className="card">
          <ul className="list">
            {hits.map((p) => (
              <li key={p.id}>
                <button className="list-btn" onClick={() => navigate({ name: 'editPlayer', id: p.id })}>
                  <span>
                    <b>{p.first} {p.last}</b>
                    <div className="small muted">
                      {p.pos} · {p.ovr} OVR · {p.teamId !== null ? league.teams[p.teamId].abbr : 'Free agent'}
                      {p.ps ? ' (PS)' : ''}
                    </div>
                  </span>
                  <span className="chev">›</span>
                </button>
              </li>
            ))}
            {q.trim().length >= 2 && hits.length === 0 && <li className="muted small">No players found.</li>}
          </ul>
        </div>
      </div>
    </>
  );
}
