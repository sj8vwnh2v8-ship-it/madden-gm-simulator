import { useMemo } from 'react';
import { useGame, useLeague } from './store';
import { Card } from './components';
import { DEF_SCHEMES, OFF_SCHEMES, SCHEME_TEXT, playerFits, rankSchemes, recommendedSchemes, schemeBaseline, teamScheme, type DefScheme, type OffScheme } from '../engine/schemes';
import { buildLineup } from '../engine/depth';
import type { Player } from '../engine/types';

/** ✓ when the player's archetype suits my scheme at his position, ✗ when it doesn't, blank when the scheme doesn't care. */
export function FitMark({ p }: { p: Player }) {
  const league = useLeague();
  const s = teamScheme(league.teams[league.userTeamId]);
  const f = playerFits(p, s.off) ?? playerFits(p, s.def);
  if (f === null) return <span className="muted">-</span>;
  return f ? <span className="good" title={`Fits your scheme as a ${p.archetype}`}>✓</span> : <span className="muted" title={`${p.archetype} doesn't fit your scheme`}>✗</span>;
}

export function fitSort(league: ReturnType<typeof useLeague>, p: Player): number {
  const s = teamScheme(league.teams[league.userTeamId]);
  const f = playerFits(p, s.off) ?? playerFits(p, s.def);
  return f === null ? 1 : f ? 2 : 0;
}

/** Pick my offensive and defensive schemes, with one or two recommended from my starters. */
export function SchemeCard() {
  const league = useLeague();
  const version = useGame((s) => s.version);
  const mutate = useGame((s) => s.mutate);
  const team = league.teams[league.userTeamId];
  const cur = teamScheme(team);
  const data = useMemo(() => {
    const lineup = buildLineup(league, team);
    const off = [lineup.QB, lineup.HB[0], lineup.FB, ...lineup.WR, lineup.TE[0], ...lineup.OL].filter((p): p is Player => !!p);
    const def = [...lineup.DE, ...lineup.DT, ...lineup.LB, ...lineup.CB, ...lineup.S];
    return {
      base: schemeBaseline(league),
      off: rankSchemes(league, team, 'off'),
      def: rankSchemes(league, team, 'def'),
      recOff: recommendedSchemes(league, team, 'off'),
      recDef: recommendedSchemes(league, team, 'def'),
      misfitsOff: off.filter((p) => playerFits(p, cur.off) === false),
      misfitsDef: def.filter((p) => playerFits(p, cur.def) === false),
    };
  }, [league, version, team, cur.off, cur.def]); // eslint-disable-line react-hooks/exhaustive-deps

  const side = (label: string, key: 'off' | 'def') => {
    const list = key === 'off' ? OFF_SCHEMES : DEF_SCHEMES;
    const ranks = data[key];
    const rec = key === 'off' ? data.recOff : data.recDef;
    const misfits = key === 'off' ? data.misfitsOff : data.misfitsDef;
    const current = cur[key];
    return (
      <div style={{ marginBottom: 12 }}>
        <div className="small muted" style={{ fontWeight: 700, marginBottom: 6 }}>{label}</div>
        <div className="small" style={{ marginBottom: 6 }}>
          Recommended for your roster: {rec.map((r, i) => (
            <span key={r}>
              {i > 0 && ' or '}
              <b className="accent">{r}</b>
            </span>
          ))}
        </div>
        {list.map((name) => {
          const r = ranks.find((x) => x.scheme === name)!;
          const pct = Number.isNaN(r.fit) ? null : Math.round(r.fit * 100);
          const active = current === name;
          return (
            <button
              key={name}
              className={`list-btn spread ${active ? 'user-row' : ''}`}
              style={{ width: '100%', minHeight: 48, textAlign: 'left' }}
              onClick={() =>
                mutate((l) => {
                  const t = l.teams[l.userTeamId];
                  t.scheme = { ...teamScheme(t), [key]: name } as { off: OffScheme; def: DefScheme };
                })
              }
            >
              <span>
                {active ? '● ' : '○ '}
                <b>{name}</b> {rec.includes(name) && <span className="pill good">Recommended</span>}
                <div className="small muted">{SCHEME_TEXT[name]}</div>
              </span>
              <span style={{ whiteSpace: 'nowrap', marginLeft: 8, textAlign: 'right' }}>
                <b className={r.rel >= 0.3 ? 'good' : r.rel < 0 ? 'bad' : ''}>{fitGrade(r.rel)}</b>
                <div className="small muted">{pct === null ? 'any roster' : `${pct}% · avg ${Math.round((data.base[name] ?? 0) * 100)}%`}</div>
              </span>
            </button>
          );
        })}
        {misfits.length > 0 && current !== 'Balanced' && (
          <div className="small muted" style={{ marginTop: 6 }}>
            Starters who don't fit {current}: {misfits.map((p) => `${p.pos} ${p.first[0]}. ${p.last} (${p.archetype})`).join(', ')}.
          </div>
        )}
      </div>
    );
  };

  return (
    <Card title="Schemes">
      <div className="small muted" style={{ marginBottom: 8 }}>
        The grade compares your fit with a typical NFL roster: the share of key starters whose archetype suits the scheme (the QB counts triple) against the league average. Schemes with broad wants fit everyone a little, so beating the average is what counts. A good fit boosts the scheme's strengths on game day, a poor one costs a little. The scheme also shapes your run/pass mix. Players who fit are marked ✓ on your roster, in free agency and on the draft board.
      </div>
      {side('Offense', 'off')}
      {side('Defense', 'def')}
    </Card>
  );
}

function fitGrade(rel: number): string {
  return rel >= 0.5 ? 'A' : rel >= 0.3 ? 'B' : rel >= 0.1 ? 'C' : rel >= -0.1 ? 'D' : 'F';
}
