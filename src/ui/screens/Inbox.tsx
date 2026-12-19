import { useEffect, useMemo } from 'react';
import { useGame, useLeague, type Route } from '../store';
import { Card, Header } from '../components';
import { attentionItems } from '../../engine/season';
import type { League, NewsItem } from '../../engine/types';
import { newsKind } from '../../engine/news';

/** News about my team: tagged with my team, or untagged items that name it. */
export function myMessages(league: League): NewsItem[] {
  const user = league.teams[league.userTeamId];
  const mineRe = new RegExp(`\\b(${user.abbr}|${user.name})\\b`);
  // Untagged items are mine (my game results, my injuries) unless they're league trades or awards.
  return league.news.filter(
    (n) => n.team === league.userTeamId || mineRe.test(n.text) || (n.team === undefined && !n.kind && !['trade', 'award', 'record'].includes(newsKind(n))),
  );
}

/** How many of my messages arrived since the inbox was last opened. */
export function unreadCount(league: League): number {
  const fresh = Math.max(0, Math.min(league.news.length, (league.newsCount ?? 0) - (league.inboxRead ?? 0)));
  if (!fresh) return 0;
  return myMessages({ ...league, news: league.news.slice(0, fresh) }).length;
}

/** Where a to-do item is handled, judged from its text. */
function goFor(text: string): { label: string; route: Route } | null {
  const rules: [RegExp, string, Route][] = [
    [/trade offer|Requested a trade/i, 'Trade Center', { name: 'trades' }],
    [/offer sheet|Free Agen|undrafted|free agents/i, 'Free Agents', { name: 'freeAgency' }],
    [/expiring|5th-year|re-sign|Holding out/i, 'Re-Sign', { name: 'resign' }],
    [/on the clock|draft/i, 'Draft Room', { name: 'draftRoom' }],
    [/focus prospects|Scouting/i, 'Scouting', { name: 'scouting' }],
    [/coach|fired|approval/i, 'Coaches', { name: 'coaches' }],
    [/scheme|fits/i, 'Coaches', { name: 'coaches' }],
    [/cap/i, 'Cap Sheet', { name: 'cap' }],
    [/Depth chart|injured reserve|IR|Cut down|Roster has|Thin at/i, 'Roster', { name: 'roster' }],
  ];
  const r = rules.find(([re]) => re.test(text));
  return r ? { label: r[1], route: r[2] } : null;
}

export function InboxScreen() {
  const league = useLeague();
  const mutate = useGame((s) => s.mutate);
  const navigate = useGame((s) => s.navigate);
  // Snapshot what was unread on arrival, then mark everything read.
  const unread = useMemo(() => unreadCount(league), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if ((league.inboxRead ?? -1) !== (league.newsCount ?? 0)) mutate((l) => (l.inboxRead = l.newsCount ?? 0));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const todo = attentionItems(league).filter((i) => i.level !== 'info' || !/^Bye week|^Preseason:/.test(i.text));
  const msgs = myMessages(league).slice(0, 60);

  return (
    <>
      <Header title="Inbox" subtitle={unread ? `${unread} new` : 'All caught up'} />
      <div className="content">
        <Card title="To do">
          {todo.length === 0 && <div className="small muted">Nothing needs you right now.</div>}
          {todo.map((i, k) => {
            const go = goFor(i.text);
            return (
              <div key={k} className={`attn ${i.level}`} style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                <span>{i.text}</span>
                {go && (
                  <button className="btn small" style={{ flexShrink: 0 }} onClick={() => navigate(go.route)}>
                    {go.label} ›
                  </button>
                )}
              </div>
            );
          })}
        </Card>
        <Card title="Messages">
          {msgs.length === 0 && <div className="small muted">No messages yet.</div>}
          {msgs.map((n, i) => (
            <div key={i} className="small" style={{ padding: '6px 0', borderBottom: '1px solid var(--line)', fontWeight: i < unread ? 600 : undefined }}>
              {i < unread && <span className="tag" style={{ marginRight: 6 }}>New</span>}
              <span className="muted">
                {n.season} {n.week ? `W${n.week}` : ''}
              </span>{' '}
              {n.text}
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}
