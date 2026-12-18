import { useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Header, TeamChip } from '../components';
import { capHit, capSavingsIfCut, deadMoneyIfCut, releasePlayer, marketApy } from '../../engine/contracts';
import { syncDepth } from '../../engine/depth';
import { ATTR_INDEX, type Attr, type StatLine } from '../../engine/types';
import { OVR_WEIGHTS } from '../../engine/ratings';
import { DEV_SHORT, gradeClass, money, ovrClass } from '../format';
import { estimatedPotential, potentialConfidence, potentialGrade, potentialRange, projectedOvr } from '../../engine/progression';
import { CONFIG } from '../../config';

const ATTR_GROUPS: { label: string; attrs: Attr[] }[] = [
  { label: 'Physical', attrs: ['SPD', 'ACC', 'AGI', 'COD', 'STR', 'JMP'] },
  { label: 'General', attrs: ['AWR', 'STA', 'INJ', 'TGH'] },
  { label: 'Passing', attrs: ['THP', 'SAC', 'MAC', 'DAC', 'RUN', 'TUP', 'PAC'] },
  { label: 'Ball Carrier', attrs: ['CAR', 'BCV', 'TRK', 'ELU', 'SFA', 'SPM', 'JKM'] },
  { label: 'Receiving', attrs: ['CTH', 'CIT', 'SPC', 'SRR', 'MRR', 'DRR', 'RLS'] },
  { label: 'Blocking', attrs: ['PBK', 'RBK', 'IBL'] },
  { label: 'Defense', attrs: ['TAK', 'HTP', 'PUR', 'PRC', 'BSH', 'PMV', 'FMV', 'MCV', 'ZCV', 'PRS'] },
  { label: 'Kicking', attrs: ['KPW', 'KAC', 'RET'] },
];

const STAT_COLS: { label: string; keys: (keyof StatLine)[]; show: (s: StatLine) => boolean }[] = [
  { label: 'Passing', keys: ['pc', 'pa', 'py', 'ptd', 'pint', 'sk'], show: (s) => !!s.pa },
  { label: 'Rushing', keys: ['ra', 'ry', 'rtd', 'rlng', 'fum'], show: (s) => !!s.ra },
  { label: 'Receiving', keys: ['tg', 'rec', 'recy', 'rectd', 'reclng'], show: (s) => !!s.tg },
  { label: 'Defense', keys: ['tk', 'sacks', 'dint', 'pd', 'ff', 'dtd'], show: (s) => !!(s.tk || s.sacks || s.dint || s.pd) },
  { label: 'Kicking', keys: ['fgm', 'fga', 'fglng', 'xpm', 'xpa'], show: (s) => !!(s.fga || s.xpa) },
  { label: 'Punting', keys: ['pun', 'puny'], show: (s) => !!s.pun },
];
const STAT_LABEL: Record<string, string> = {
  pc: 'CMP', pa: 'ATT', py: 'YDS', ptd: 'TD', pint: 'INT', sk: 'SCK', ra: 'CAR', ry: 'YDS', rtd: 'TD', rlng: 'LNG', fum: 'FUM',
  tg: 'TGT', rec: 'REC', recy: 'YDS', rectd: 'TD', reclng: 'LNG', tk: 'TKL', sacks: 'SCK', dint: 'INT', pd: 'PD', ff: 'FF', dtd: 'TD',
  fgm: 'FGM', fga: 'FGA', fglng: 'LNG', xpm: 'XPM', xpa: 'XPA', pun: 'PUNTS', puny: 'YDS',
};

export function PlayerScreen({ id }: { id: number }) {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const back = useGame((s) => s.back);
  const [statKind, setStatKind] = useState<'regular' | 'preseason'>('regular');
  const p = league.players[id];
  if (!p) {
    return (
      <>
        <Header title="Player" />
        <div className="content muted">This player is no longer in the league.</div>
      </>
    );
  }
  const team = p.teamId !== null ? league.teams[p.teamId] : null;
  const mine = p.teamId === league.userTeamId;
  const weighted = new Set(Object.keys(OVR_WEIGHTS[p.pos]));
  const statBook = statKind === 'preseason' ? (p.preStats ?? {}) : p.stats;
  const seasons = Object.keys(statBook).map(Number).sort((a, b) => b - a);
  const estPot = estimatedPotential(p);
  const grade = potentialGrade(estPot);
  const conf = potentialConfidence(p);
  const [potLo, potHi] = potentialRange(p);
  const proj = projectedOvr(p, league.season, league.settings.progressionSpeed);
  const peak = CONFIG.progression.peakAge[p.pos];
  const dead = deadMoneyIfCut(p, league.season);
  const savings = capSavingsIfCut(p, league.season);

  const release = () => {
    const msg = `Release ${p.first} ${p.last}?\n\nDead money this season: ${money(dead)}\nCap savings this season: ${money(savings)}`;
    if (!confirm(msg)) return;
    mutate((l) => {
      releasePlayer(l, l.players[id]);
      syncDepth(l, l.teams[l.userTeamId]);
    });
    back();
  };

  return (
    <>
      <Header title={`${p.first} ${p.last}`} subtitle={`${p.pos} · #${p.jersey} · ${team ? team.abbr : 'Free Agent'}`} />
      <div className="content">
        <Card>
          <div className="spread">
            <div>
              <div className="row">
                {team && <TeamChip team={team} />}
                <span className={ovrClass(p.ovr)} style={{ fontSize: 22, padding: '4px 10px' }}>
                  {p.ovr}
                </span>
              </div>
              <div className="small muted" style={{ marginTop: 6 }}>
                {p.archetype} {p.pos}
              </div>
            </div>
            <div className="right small">
              <div>Age {p.age} · {p.yearsPro === 0 ? 'Rookie' : `${p.yearsPro} yrs pro`}</div>
              <div>
                Dev: <span className={`tag dev-${DEV_SHORT[p.dev]}`}>{p.dev}</span>
              </div>
              <div className="muted">{p.personality}</div>
              {p.real && <div className="muted">Real player · approx. ratings</div>}
            </div>
          </div>
          {p.injury && (
            <div className="attn block" style={{ marginTop: 10, marginBottom: 0 }}>
              Injured: {p.injury.desc}, out {p.injury.weeks >= 18 ? 'for the season' : `${p.injury.weeks} more week(s)`}
            </div>
          )}
        </Card>

        <Card title="Potential">
          <div className="spread">
            <div className="row">
              <span className={gradeClass(grade)} style={{ fontSize: 20, padding: '4px 10px' }}>
                {grade}
              </span>
              <div className="small">
                <div>
                  Ceiling {conf.level === 'Exact' ? <b>{estPot}</b> : <b>{potLo}-{potHi}</b>} OVR
                </div>
                <div className="muted">{conf.level === 'Exact' ? 'Known exactly' : `${conf.level} confidence`}</div>
              </div>
            </div>
            <div className="right small">
              <div>
                Next season: <b>{proj}</b>{' '}
                <span className={proj > p.ovr ? 'good' : proj < p.ovr ? 'bad' : 'muted'}>
                  ({proj - p.ovr > 0 ? '+' : ''}
                  {proj - p.ovr})
                </span>
              </div>
              <div className="muted">{p.age < peak ? `Growing until about ${peak}` : p.age <= peak + 1 ? 'Prime years' : 'Declining with age'}</div>
            </div>
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>
            Young players grow toward their ceiling. Growth is faster with a better dev trait and more starts. Scouting confidence rises each season and is exact by year {CONFIG.progression.potExactAfterYears}.
          </div>
        </Card>

        <Card title="Contract">
          {p.contract ? (
            <>
              <div className="table-wrap" style={{ maxHeight: 'none' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Season</th>
                      <th className="align-right">Base</th>
                      <th className="align-right">Bonus</th>
                      <th className="align-right">Cap Hit</th>
                      <th className="align-right">Gtd</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.contract.years
                      .filter((y) => y.season >= league.season)
                      .map((y) => (
                        <tr key={y.season}>
                          <td>{y.season}</td>
                          <td className="align-right">{money(y.base)}</td>
                          <td className="align-right">{money(y.proration)}</td>
                          <td className="align-right">
                            <b>{money(y.base + y.proration)}</b>
                          </td>
                          <td className="align-right">{y.gtd ? money(y.gtd) : '-'}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <div className="small muted" style={{ marginTop: 8 }}>
                Signing bonus {money(p.contract.signingBonus)} (signed {p.contract.signedSeason}). Market value ≈ {money(marketApy(p.pos, p.ovr, p.age, p.yearsPro))}/yr.
              </div>
              {mine && (
                <div style={{ marginTop: 10 }}>
                  <div className="small">
                    Release now: dead money <b>{money(dead)}</b>, cap savings <b className={savings >= 0 ? 'good' : 'bad'}>{money(savings)}</b> (cap hit {money(capHit(p, league.season))}).
                  </div>
                  <button className="btn danger block" style={{ marginTop: 8 }} onClick={release}>
                    Release Player
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="muted">No contract.</div>
          )}
        </Card>

        <Card
          title="Stats"
          right={
            <select value={statKind} onChange={(e) => setStatKind(e.target.value as 'regular' | 'preseason')} aria-label="Stat type">
              <option value="regular">Regular season</option>
              <option value="preseason">Preseason</option>
            </select>
          }
        >
          {seasons.length === 0 && <div className="muted small">No {statKind === 'preseason' ? 'preseason' : 'regular-season'} stats yet.</div>}
          {STAT_COLS.map((grp) => {
            const rows = seasons.filter((s) => grp.show(statBook[s]));
            if (!rows.length) return null;
            return (
              <div key={grp.label} style={{ marginBottom: 10 }}>
                <div className="small muted" style={{ fontWeight: 700, marginBottom: 4 }}>
                  {grp.label}
                </div>
                <div className="table-wrap" style={{ maxHeight: 'none' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th className="sticky-col">Year</th>
                        <th className="align-right">GP</th>
                        {grp.keys.map((k) => (
                          <th key={k} className="align-right">
                            {STAT_LABEL[k]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((s) => (
                        <tr key={s}>
                          <td className="sticky-col">{s}</td>
                          <td className="align-right">{statBook[s].gp ?? 0}</td>
                          {grp.keys.map((k) => (
                            <td key={k} className="align-right">
                              {statBook[s][k] ?? 0}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </Card>

        <Card title="Ratings">
          {ATTR_GROUPS.map((g) => (
            <div key={g.label} style={{ marginBottom: 10 }}>
              <div className="small muted" style={{ fontWeight: 700, marginBottom: 4 }}>
                {g.label}
              </div>
              <div className="ratings">
                {g.attrs.map((a) => {
                  const v = p.attrs[ATTR_INDEX[a]];
                  return (
                    <div key={a} className="rating" style={weighted.has(a) ? { outline: '1px solid var(--accent)' } : undefined}>
                      <span className="muted">{a}</span>
                      <b className={v >= 90 ? 'good' : v < 50 ? 'muted' : ''}>{v}</b>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="small muted">Outlined ratings feed this position's overall.</div>
        </Card>
      </div>
    </>
  );
}
