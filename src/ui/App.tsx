import { useEffect, useLayoutEffect } from 'react';
import { tabOf, useGame, type Tab } from './store';
import { accentColor } from './format';
import { StartScreen } from './screens/Start';
import { HomeScreen } from './screens/Home';
import { RosterScreen } from './screens/Roster';
import { DepthScreen } from './screens/Depth';
import { PlayerScreen } from './screens/Player';
import { TradesScreen } from './screens/Trades';
import { LeagueScreen } from './screens/League';
import { BoxScoreScreen } from './screens/BoxScore';
import { MoreScreen, NewsScreen, HistoryScreen } from './screens/More';
import { CapScreen } from './screens/Cap';
import { SettingsScreen } from './screens/Settings';
import { SavesScreen } from './screens/Saves';
import { EditPlayerScreen } from './screens/EditPlayer';
import { DraftClassScreen } from './screens/DraftClass';
import { FindPlayerScreen } from './screens/FindPlayer';

const TABS: { id: Tab; label: string; ico: string }[] = [
  { id: 'home', label: 'Home', ico: '⌂' },
  { id: 'roster', label: 'Roster', ico: '☰' },
  { id: 'trades', label: 'Trades', ico: '⇄' },
  { id: 'league', label: 'League', ico: '🏆' },
  { id: 'more', label: 'More', ico: '⋯' },
];

export default function App() {
  const league = useGame((s) => s.league);
  const route = useGame((s) => s.route);
  const busy = useGame((s) => s.busy);
  const switchTab = useGame((s) => s.switchTab);
  const saveNow = useGame((s) => s.saveNow);

  useLayoutEffect(() => {
    const accent = league ? accentColor(league.teams[league.userTeamId]) : '#f0b429';
    document.documentElement.style.setProperty('--accent', accent);
  }, [league]);

  // Save when the app goes to the background (iOS may kill it afterwards).
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void saveNow();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [saveNow]);

  if (!league) return <StartScreen />;

  const tab = tabOf(route);
  let screen;
  switch (route.name) {
    case 'home':
      screen = <HomeScreen />;
      break;
    case 'roster':
      screen = <RosterScreen teamId={route.teamId} />;
      break;
    case 'depth':
      screen = <DepthScreen />;
      break;
    case 'player':
      screen = <PlayerScreen id={route.id} />;
      break;
    case 'trades':
      screen = <TradesScreen />;
      break;
    case 'league':
      screen = <LeagueScreen tab={route.tab} />;
      break;
    case 'box':
      screen = <BoxScoreScreen gameId={route.gameId} />;
      break;
    case 'more':
      screen = <MoreScreen />;
      break;
    case 'cap':
      screen = <CapScreen />;
      break;
    case 'settings':
      screen = <SettingsScreen />;
      break;
    case 'saves':
      screen = <SavesScreen />;
      break;
    case 'news':
      screen = <NewsScreen />;
      break;
    case 'history':
      screen = <HistoryScreen />;
      break;
    case 'editPlayer':
      screen = <EditPlayerScreen key={route.id} id={route.id} />;
      break;
    case 'editPlayers':
      screen = <FindPlayerScreen />;
      break;
    case 'draftClass':
      screen = <DraftClassScreen />;
      break;
  }

  return (
    <div className="app">
      {screen}
      <nav className="tabbar">
        <div className="tabbar-inner">
          {TABS.map((t) => (
            <button key={t.id} className={t.id === tab ? 'active' : ''} onClick={() => switchTab(t.id)} aria-current={t.id === tab ? 'page' : undefined}>
              <span className="ico" aria-hidden>
                {t.ico}
              </span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
      {busy && (
        <div className="busy" role="status">
          <div>{busy}</div>
        </div>
      )}
    </div>
  );
}
