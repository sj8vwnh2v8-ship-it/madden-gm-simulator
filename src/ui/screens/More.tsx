import { useState } from 'react';
import { useGame, useLeague } from '../store';
import { Card, Chips, Header, Segmented, TeamChip } from '../components';
import { newsKind } from '../../engine/news';
import { NFL_CAREER, NFL_SINGLE, NFL_TEAM, RECORD_STATS, TEAM_RECORDS } from '../../engine/records';
import type { NewsKind, RecordEntry, SeasonSummary } from '../../engine/types';
import { superBowlNumeral } from '../../engine/season';
import type { Route } from '../store';
import { unreadCount } from './Inbox';

export function MoreScreen() {
  const navigate = useGame((s) => s.navigate);
  const closeGame = useGame((s) => s.closeGame);
  const saveNow = useGame((s) => s.saveNow);
  const unread = unreadCount(useLeague());
  const items: { label: string; sub: string; route: Route }[] = [
    { label: unread ? `Inbox (${unread} new)` : 'Inbox', sub: 'To-dos with shortcuts, and every message about your team', route: { name: 'inbox' } },
    { label: 'Coaches', sub: 'Your staff, owner approval, hiring and firing', route: { name: 'coaches' } },
    { label: 'Cap Sheet', sub: 'This year and the next four', route: { name: 'cap' } },
    { label: 'Scouting', sub: 'Scouts, regions, focus prospects and your board', route: { name: 'scouting' } },
    { label: 'Draft Room', sub: 'The live draft and your picks', route: { name: 'draftRoom' } },
    { label: 'Re-Sign and Extend', sub: 'Expiring deals, tags, tenders, options, extensions', route: { name: 'resign' } },
    { label: 'Free Agents', sub: 'Sign players, the Frenzy, undrafted rookies', route: { name: 'freeAgency' } },
    { label: 'Draft Class', sub: 'Upcoming prospects and the consensus board', route: { name: 'draftClass' } },
    { label: 'News', sub: 'League and team headlines', route: { name: 'news' } },
    { label: 'League History', sub: 'Champions, awards, All-Pros and records', route: { name: 'history' } },
    { label: 'Franchise History', sub: 'Every team: seasons, leaders, team records', route: { name: 'franchise' } },
    { label: 'Rivalries', sub: 'Your rivals and the league’s fiercest feuds, with their history', route: { name: 'rivalries' } },
    { label: 'Hall of Fame', sub: 'Inductees and retired players with a case', route: { name: 'hof' } },
    { label: 'Save / Load', sub: 'Slots, export and import', route: { name: 'saves' } },
    { label: 'Settings', sub: 'Auto-manage, rules, roster and draft CSV, player editor', route: { name: 'settings' } },
    { label: 'Help', sub: 'How the game works: the year, trades, the cap, the draft, shortcuts', route: { name: 'help' } },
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

const NEWS_FILTERS = ['All', 'My Team', 'Stories', 'Games', 'Trades', 'Signings', 'Contracts', 'Injuries', 'Coaches', 'Awards', 'Draft'] as const;
type NewsFilter = (typeof NEWS_FILTERS)[number];
const FILTER_KINDS: Partial<Record<NewsFilter, NewsKind[]>> = {
  Stories: ['story'],
  Games: ['game'],
  Trades: ['trade', 'morale'],
  Signings: ['signing', 'release'],
  Contracts: ['contract'],
  Injuries: ['injury'],
  Coaches: ['coach'],
  Awards: ['award', 'record'],
  Draft: ['draft'],
};

export function NewsScreen() {
  const league = useLeague();
  const [filter, setFilter] = useState<NewsFilter>('All');
  const user = league.teams[league.userTeamId];
  const mineRe = new RegExp(`\\b(${user.abbr}|${user.name})\\b`);
  const items = league.news.filter((n) => {
    if (filter === 'All') return true;
    // Items without a team are the user's own (game results, his moves) unless they name another team.
    if (filter === 'My Team') return n.team === league.userTeamId || (n.team === undefined && (!n.kind || mineRe.test(n.text)));
    return FILTER_KINDS[filter]!.includes(newsKind(n));
  });
  return (
    <>
      <Header title="News" />
      <div className="content">
        <Chips value={filter} options={[...NEWS_FILTERS]} onChange={setFilter} />
        <div className="card">
          {items.length === 0 && <div className="muted">Nothing here yet.</div>}
          {items.map((n, i) => (
            <div key={i} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <div className="small muted">
                {n.season} {n.week > 0 && n.week <= 18 ? `· Week ${n.week}` : ''} · {newsKind(n)}
              </div>
              {n.text}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function RecordsCard() {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const r = league.records ?? { single: {}, career: {}, team: {} };
  const fmt = (v: number) => (Number.isInteger(v) ? v.toLocaleString() : v.toFixed(1));
  const row = (label: string, e: RecordEntry | undefined, nfl?: [number, string]) => (
    <tr key={label}>
      <td>{label}</td>
      <td>
        {e ? (
          <button className="link" style={{ minHeight: 0, padding: 0 }} disabled={e.playerId === undefined || !league.players[e.playerId]} onClick={() => e.playerId !== undefined && navigate({ name: 'player', id: e.playerId })}>
            <b>{fmt(e.value)}</b> {e.name}
            {e.playerId !== undefined ? ` (${e.season})` : ''}
          </button>
        ) : (
          <span className="muted">-</span>
        )}
      </td>
      <td className="small muted">{nfl ? `${fmt(nfl[0])} · ${nfl[1]}` : ''}</td>
    </tr>
  );
  return (
    <>
      <Card title="League records (single season)">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Stat</th>
                <th>This league</th>
                <th>Real NFL</th>
              </tr>
            </thead>
            <tbody>{RECORD_STATS.map((s) => row(s.label, r.single[s.key], NFL_SINGLE[s.key]))}</tbody>
          </table>
        </div>
      </Card>
      <Card title="Career records">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Stat</th>
                <th>This league</th>
                <th>Real NFL</th>
              </tr>
            </thead>
            <tbody>{RECORD_STATS.map((s) => row(s.label, r.career[s.key], NFL_CAREER[s.key]))}</tbody>
          </table>
        </div>
        <div className="small muted">Career totals count seasons played in this league only.</div>
      </Card>
      <Card title="Team records">
        <div className="table-wrap">
          <table className="data-table">
            <tbody>{TEAM_RECORDS.map((s) => row(s.label, r.team[s.key], NFL_TEAM[s.key]))}</tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

export function SeasonAwards({ h }: { h: SeasonSummary }) {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const go = (id?: number) => id !== undefined && league.players[id] && navigate({ name: 'player', id });
  return (
    <div style={{ padding: '6px 0 10px' }}>
      {(h.awards ?? []).map((a) => (
        <div key={a.award} className="small" style={{ padding: '3px 0' }}>
          <b>{a.award}</b>:{' '}
          <button className="link" style={{ minHeight: 0, padding: 0 }} onClick={() => go(a.playerId)}>
            {a.pos ? `${a.pos} ` : ''}
            {a.name}
          </button>{' '}
          <span className="muted">
            ({league.teams[a.teamId].abbr}) {a.line}
          </span>
        </div>
      ))}
      {h.allPro && h.allPro.length > 0 && (
        <div className="small" style={{ marginTop: 6 }}>
          <b>All-Pro</b>:{' '}
          {h.allPro.map((a, i) => (
            <span key={i}>
              {i > 0 && ', '}
              <span className="muted">{a.slot}</span>{' '}
              <button className="link" style={{ minHeight: 0, padding: 0 }} onClick={() => go(a.playerId)}>
                {a.name}
              </button>
            </span>
          ))}
        </div>
      )}
      {!h.awards && <div className="small muted">No awards recorded for this season.</div>}
    </div>
  );
}

export function HistoryScreen() {
  const league = useLeague();
  const navigate = useGame((s) => s.navigate);
  const [open, setOpen] = useState<number | null>(league.history.at(-1)?.season ?? null);
  const [tab, setTab] = useState<'seasons' | 'records'>('seasons');
  return (
    <>
      <Header title="League History" />
      <div className="content">
        <Segmented value={tab} options={[{ value: 'seasons', label: 'Seasons and awards' }, { value: 'records', label: 'Records' }]} onChange={setTab} />
        {tab === 'records' ? (
          <RecordsCard />
        ) : (
          <Card title="Seasons">
            {league.history.length === 0 && <div className="muted">No completed seasons yet.</div>}
            {[...league.history].reverse().map((h) => {
              const mine = h.records[h.userTeamId];
              return (
                <div key={h.season} style={{ borderBottom: '1px solid var(--line)' }}>
                  <button className="list-btn spread" style={{ width: '100%', minHeight: 44 }} onClick={() => setOpen(open === h.season ? null : h.season)}>
                    <span>
                      <b>{h.season}</b> <span className="small muted">SB {superBowlNumeral(h.season)}</span>
                    </span>
                    <span className="row">
                      {h.champion !== null && <TeamChip team={league.teams[h.champion]} small />}
                      <span className="small muted">def.</span>
                      {h.runnerUp !== null && <TeamChip team={league.teams[h.runnerUp]} small />}
                    </span>
                    <span className="small muted">
                      {league.teams[h.userTeamId].abbr} {mine ? `${mine[0]}-${mine[1]}${mine[2] ? `-${mine[2]}` : ''}` : '-'} {open === h.season ? '▾' : '›'}
                    </span>
                  </button>
                  {open === h.season && (
                    <>
                      <SeasonAwards h={h} />
                      <button className="btn small" style={{ marginBottom: 10 }} onClick={() => navigate({ name: 'recap', season: h.season })}>
                        Season recap ›
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </Card>
        )}
      </div>
    </>
  );
}
