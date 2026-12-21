import { useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Header, Segmented, TeamChip } from '../components';
import { CONFIG } from '../../config';
import { ABILITIES, ROLE_NAME, acceptJob, candidates, coachName, coachUnitBonus, fireCoach, hireCoach, openJobs, staff } from '../../engine/coaches';
import type { Coach, CoachRole } from '../../engine/types';
import { SchemeCard } from '../Schemes';
import { OwnerGoalsCard } from '../OwnerGoals';
import { GameManagementCard } from '../GameManagement';
import { coachTendencies, fourthLabel } from '../../engine/strategy';

const UNIT_LABEL: Record<string, string> = {
  qbAcc: 'QB accuracy',
  qbAwr: 'QB decisions',
  passBlock: 'Pass blocking',
  runBlock: 'Run blocking',
  back: 'Ball carrier',
  passRush: 'Pass rush',
  runDef: 'Run defense',
  coverage: 'Coverage',
};

function CoachLine({ c, right }: { c: Coach; right?: React.ReactNode }) {
  const gp = c.w + c.l + c.t;
  return (
    <div className="row" style={{ alignItems: 'flex-start', gap: 10, padding: '8px 0', borderTop: '1px solid var(--line)' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div>
          <b>{coachName(c)}</b> <span className="muted small">· {c.age}</span> <span className="pill">Lv {c.level}</span>
        </div>
        <div className="small muted">
          {c.archetype}
          {gp ? ` · ${c.w}-${c.l}${c.t ? `-${c.t}` : ''}` : ''}
          {c.playoffW ? ` · ${c.playoffW} playoff wins` : ''}
          {c.titles ? ` · ${c.titles} title${c.titles > 1 ? 's' : ''}` : ''}
          {c.role === 'HC' ? ` · 4th down: ${fourthLabel(coachTendencies(c).fourth)}` : ''}
        </div>
        {c.abilities.length > 0 && (
          <div className="small" style={{ marginTop: 2 }}>
            {c.abilities.map((a) => (
              <span key={a} className="tag" title={ABILITIES[a]?.text}>
                {a}
              </span>
            ))}
          </div>
        )}
      </div>
      {right}
    </div>
  );
}

export function CoachesScreen() {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const navigate = useGame((s) => s.navigate);
  const [role, setRole] = useState<CoachRole>('HC');
  const team = league.teams[league.userTeamId];
  const s = staff(league, team.id);
  const stage = league.phase === 'seasonEnd';
  const open = openJobs(league, team.id);
  const bonus = coachUnitBonus(league, team.id);
  const a = CONFIG.coaches.approval;
  const tenure = league.season - league.hiredSeason + 1;

  if (league.fired) {
    return (
      <div className="screen">
        <Header title="You're Fired" back={false} />
        <Card>
          <p>
            The {team.city} {team.name} let you go after the {league.fired.season} season (approval {league.approval}). Three teams want to talk:
          </p>
          <div className="btn-col">
            {league.fired.offers.map((id) => (
              <button key={id} className="btn" onClick={() => mutate((l) => acceptJob(l, id))}>
                <TeamChip team={league.teams[id]} /> Take the {league.teams[id].city} {league.teams[id].name} job
              </button>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="screen">
      <Header title="Coaches" subtitle={`${team.city} ${team.name} staff`} />
      <Card title="Owner Approval">
        <div className="meter" aria-label={`Approval ${league.approval}`}>
          <div className="needle" style={{ left: `${league.approval}%` }} />
        </div>
        <div className="small muted" style={{ marginTop: 6 }}>
          {league.approval}/100 · season {tenure} on the job.{' '}
          {league.expectedWins?.[team.id] !== undefined && `The owner expects about ${league.expectedWins[team.id].toFixed(0)} wins this year. `}
          {league.settings.gmCanBeFired === false
            ? 'Firing is off in Settings.'
            : tenure <= a.graceSeasons
              ? `You can't be fired in your first ${a.graceSeasons} seasons.`
              : `Below ${a.fireBelow} at season's end and you're fired.`}
        </div>
      </Card>
      <OwnerGoalsCard />

      <Card title="Your Staff">
        {(['HC', 'OC', 'DC'] as CoachRole[]).map((r) => {
          const c = s[r];
          return (
            <div key={r}>
              <div className="small muted" style={{ marginTop: 8 }}>
                {ROLE_NAME[r]}
              </div>
              {c ? (
                <CoachLine
                  c={c}
                  right={
                    stage && (
                      <button
                        className="btn small"
                        onClick={() => {
                          if (confirm(`Fire ${coachName(c)}?`)) mutate((l) => fireCoach(l, r));
                        }}
                      >
                        Fire
                      </button>
                    )
                  }
                />
              ) : (
                <div className="attn info">Open job. Hire below{stage ? ', or the best available will be hired when you advance.' : '.'}</div>
              )}
            </div>
          );
        })}
        <div className="small muted" style={{ marginTop: 10 }}>
          Game effect: {Object.entries(bonus).map(([k, v]) => `${UNIT_LABEL[k] ?? k} +${v!.toFixed(1)}`).join(', ') || 'none'}.
        </div>
        {!stage && <div className="small muted">Coaching changes happen after the Super Bowl (Season Over stage).</div>}
      </Card>

      <SchemeCard />

      <GameManagementCard />

      {(stage || open.length > 0) && (
        <Card title="Available Coaches">
          <Segmented value={role} options={(['HC', 'OC', 'DC'] as CoachRole[]).map((r) => ({ value: r, label: r }))} onChange={setRole} />
          {candidates(league, role)
            .slice(0, 25)
            .map((c) => (
              <CoachLine
                key={c.id}
                c={c}
                right={
                  <button className="btn small primary" disabled={!open.includes(role)} onClick={() => mutate((l) => hireCoach(l, team.id, c.id, role))}>
                    Hire
                  </button>
                }
              />
            ))}
          {!open.includes(role) && <div className="small muted">Fire your {role} first to hire a replacement.</div>}
        </Card>
      )}

      <Card title="Around the League">
        {league.teams.map((t) => {
          const hc = staff(league, t.id).HC;
          return (
            <button key={t.id} className="list-btn" onClick={() => navigate({ name: 'roster', teamId: t.id })}>
              <TeamChip team={t} small /> <span style={{ flex: 1 }}>{hc ? coachName(hc) : 'Vacant'}</span>
              <span className="small muted" style={{ textAlign: 'right' }}>
                {hc ? `Lv ${hc.level} ${hc.archetype}` : ''}
                {hc && <div>4th: {fourthLabel(coachTendencies(hc).fourth)} ({coachTendencies(hc).fourth.toFixed(2)}x)</div>}
              </span>
            </button>
          );
        })}
      </Card>
    </div>
  );
}
