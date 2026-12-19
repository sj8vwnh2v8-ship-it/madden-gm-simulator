import { useLeague } from './store';
import { Card } from './components';
import { goalStatus } from '../engine/goals';

/** This season's owner goals with live progress; scored into approval after the Super Bowl. */
export function OwnerGoalsCard({ compact = false }: { compact?: boolean }) {
  const league = useLeague();
  const og = league.ownerGoals;
  const current = og && og.season === league.season && og.teamId === league.userTeamId ? og : null;
  if (!current) {
    if (compact) return null;
    return (
      <Card title="Owner goals">
        <div className="small muted">The owner sets this season's goals at Week 1, based on what your roster should do.</div>
      </Card>
    );
  }
  return (
    <Card title={`${league.season} owner goals`}>
      {current.goals.map((g, i) => {
        const st = goalStatus(league, g);
        return (
          <div key={i} className="spread small" style={{ minHeight: 40, borderBottom: '1px solid var(--line)', padding: '4px 0' }}>
            <span>
              {st.met === true ? '✅' : st.met === false ? '❌' : '⏳'} {g.text}
              <div className="muted">{st.progress}</div>
            </span>
            <span className="muted" style={{ whiteSpace: 'nowrap', marginLeft: 8 }}>
              +{g.reward} / −{g.penalty}
            </span>
          </div>
        );
      })}
      {!compact && (
        <div className="small muted" style={{ marginTop: 6 }}>
          Each goal adds to or takes from your approval after the Super Bowl (the numbers on the right), on top of wins vs. expectations and playoff success.
        </div>
      )}
    </Card>
  );
}
