import type { League, NewsItem, NewsKind } from './types';

/** Adds a headline (newest first, capped). */
export function postNews(league: League, item: NewsItem) {
  league.news.unshift(item);
  league.newsCount = (league.newsCount ?? league.news.length - 1) + 1;
  if (league.news.length > 250) league.news.length = 250;
}

const RULES: [NewsKind, RegExp][] = [
  ['award', /All-Pro|MVP|of the Year/],
  ['record', /league record/],
  ['coach', /coach|coordinator|approval|general manager/i],
  ['trade', /\btrade|acquire|deal(s)? .* to /i],
  ['injury', /Injury|injured reserve|\bIR\b|torn|out for the season/i],
  ['draft', /draft|pick #|Round \d|undrafted|rookies/i],
  ['contract', /re-sign|extend|extension|tag|tender|holdout|holds out|contract|restructure/i],
  ['signing', /\bsign(s|ed)?\b/i],
  ['release', /releas|cut /i],
  ['morale', /requests a trade|trade request|morale/i],
  ['game', /Week \d+:|Wild Card|Divisional|Conference|Super Bowl|Preseason Week/],
];

/** The item's category: its own kind, or a best guess from the text for older items. */
export function newsKind(n: NewsItem): NewsKind {
  if (n.kind) return n.kind;
  for (const [k, re] of RULES) if (re.test(n.text)) return k;
  return 'general';
}
