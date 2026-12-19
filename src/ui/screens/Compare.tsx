import { useMemo } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Header, TeamChip } from '../components';
import { OVR_WEIGHTS } from '../../engine/ratings';
import { estimatedPotential, potentialGrade, projectedOvr } from '../../engine/progression';
import { capHit, yearsLeft } from '../../engine/contracts';
import { playerValueFor, tradeContext } from '../../engine/trade';
import { playerFits, teamScheme } from '../../engine/schemes';
import { ATTR_INDEX, type Attr, type Player } from '../../engine/types';
import { money, statSummary, seasonLine } from '../format';

type Row = { label: string; a: number | string; b: number | string; better?: 'a' | 'b' | null };

const DEV_RANK = { Normal: 0, Star: 1, Superstar: 2, 'X-Factor': 3 } as const;

/** Two players side by side: ratings, contract, value and the attributes that make up the position's overall. */
export function CompareScreen({ a, b }: { a: number; b: number }) {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const pa = league.players[a];
  const pb = league.players[b];
  const pool = useMemo(
    () =>
      pa
        ? Object.values(league.players)
            .filter((p) => p.pos === pa.pos && p.id !== pa.id && !p.retired && p.teamId !== null)
            .sort((x, y) => y.ovr - x.ovr)
            .slice(0, 60)
        : [],
    [league, pa],
  );
  if (!pa || !pb) {
    return (
      <>
        <Header title="Compare" />
        <div className="content">
          <Card>That player is no longer in the league.</Card>
        </div>
      </>
    );
  }
  const ctx = tradeContext(league);
  const scheme = teamScheme(league.teams[league.userTeamId]);
  const fit = (p: Player) => {
    const f = playerFits(p, scheme.off) ?? playerFits(p, scheme.def);
    return f === null ? '-' : f ? '✓ fits' : '✗';
  };
  const hi = (x: number, y: number, lowGood = false): 'a' | 'b' | null => (x === y ? null : (x > y) !== lowGood ? 'a' : 'b');
  const team = (p: Player) => (p.teamId !== null ? league.teams[p.teamId].abbr : 'FA');
  const potA = estimatedPotential(pa);
  const potB = estimatedPotential(pb);
  const projA = projectedOvr(pa, league.season, league.settings.progressionSpeed);
  const projB = projectedOvr(pb, league.season, league.settings.progressionSpeed);
  const hitA = pa.contract ? capHit(pa, league.season) : 0;
  const hitB = pb.contract ? capHit(pb, league.season) : 0;
  const valA = Math.round(playerValueFor(ctx, pa, league.userTeamId));
  const valB = Math.round(playerValueFor(ctx, pb, league.userTeamId));
  const rows: Row[] = [
    { label: 'Team', a: team(pa), b: team(pb) },
    { label: 'Overall', a: pa.ovr, b: pb.ovr, better: hi(pa.ovr, pb.ovr) },
    { label: 'Next season (proj.)', a: projA, b: projB, better: hi(projA, projB) },
    { label: 'Potential', a: potentialGrade(potA), b: potentialGrade(potB), better: hi(potA, potB) },
    { label: 'Age', a: pa.age, b: pb.age, better: hi(pa.age, pb.age, true) },
    { label: 'Dev trait', a: pa.dev, b: pb.dev, better: hi(DEV_RANK[pa.dev], DEV_RANK[pb.dev]) },
    { label: 'Archetype', a: pa.archetype, b: pb.archetype },
    { label: 'Your scheme', a: fit(pa), b: fit(pb) },
    { label: 'Cap hit', a: pa.contract ? money(hitA) : '-', b: pb.contract ? money(hitB) : '-', better: pa.contract && pb.contract ? hi(hitA, hitB, true) : null },
    { label: 'Years left', a: pa.contract ? yearsLeft(pa.contract, league.season) : 0, b: pb.contract ? yearsLeft(pb.contract, league.season) : 0 },
    { label: 'Trade value (to you)', a: valA, b: valB, better: hi(valA, valB) },
    { label: `${league.season} stats`, a: statSummary(pa, seasonLine(pa, league.season)) || '-', b: statSummary(pb, seasonLine(pb, league.season)) || '-' },
  ];
  const attrs = (Object.entries(OVR_WEIGHTS[pa.pos]) as [Attr, number][]).sort((x, y) => y[1] - x[1]).map(([k]) => k);
  return (
    <>
      <Header title="Compare players" subtitle={pa.pos} />
      <div className="content">
        <Card>
          <div className="small muted" style={{ marginBottom: 6 }}>Compare with another {pa.pos}:</div>
          <select aria-label="Second player" value={pb.id} onChange={(e) => navigate({ name: 'compare', a: pa.id, b: Number(e.target.value) })} style={{ width: '100%' }}>
            {[pb, ...pool.filter((p) => p.id !== pb.id)].map((p) => (
              <option key={p.id} value={p.id}>
                {p.ovr} {p.first} {p.last} ({team(p)})
              </option>
            ))}
          </select>
        </Card>
        <div className="table-wrap" style={{ maxHeight: 'none' }}>
          <table className="data-table compare">
            <thead>
              <tr>
                <th className="sticky-col" />
                {[pa, pb].map((p) => (
                  <th key={p.id}>
                    <button className="link" style={{ minHeight: 0, padding: 0 }} onClick={() => navigate({ name: 'player', id: p.id })}>
                      {p.first[0]}. {p.last}
                    </button>{' '}
                    {p.teamId !== null && <TeamChip team={league.teams[p.teamId]} small />}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <td className="sticky-col muted">{r.label}</td>
                  <td className={r.better === 'a' ? 'good' : ''}>{r.a}</td>
                  <td className={r.better === 'b' ? 'good' : ''}>{r.b}</td>
                </tr>
              ))}
              <tr>
                <td className="sticky-col" colSpan={3} style={{ fontWeight: 700, paddingTop: 12 }}>
                  Key ratings for {pa.pos}
                </td>
              </tr>
              {attrs.map((k) => {
                const x = pa.attrs[ATTR_INDEX[k]];
                const y = pb.attrs[ATTR_INDEX[k]];
                return (
                  <tr key={k}>
                    <td className="sticky-col muted">{k}</td>
                    <td className={x > y ? 'good' : ''}>{x}</td>
                    <td className={y > x ? 'good' : ''}>{y}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
