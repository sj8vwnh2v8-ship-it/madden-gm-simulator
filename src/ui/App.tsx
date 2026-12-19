import { useEffect, useLayoutEffect } from "react";
import { tabOf, useGame, type Tab } from "./store";
import { accentColor } from "./format";
import { StartScreen } from "./screens/Start";
import { HomeScreen } from "./screens/Home";
import { RosterScreen } from "./screens/Roster";
import { DepthScreen } from "./screens/Depth";
import { PlayerScreen } from "./screens/Player";
import { TradesScreen } from "./screens/Trades";
import { LeagueScreen } from "./screens/League";
import { BoxScoreScreen } from "./screens/BoxScore";
import { MoreScreen, NewsScreen, HistoryScreen } from "./screens/More";
import { FranchiseScreen, HallOfFameScreen } from "./screens/Legacy";
import { RivalriesScreen } from "./screens/Rivalries";
import { InboxScreen } from "./screens/Inbox";
import { HelpScreen } from "./screens/Help";
import { RecapScreen } from "./screens/Recap";
import { CompareScreen } from "./screens/Compare";
import { CapScreen } from "./screens/Cap";
import { SettingsScreen } from "./screens/Settings";
import { SavesScreen } from "./screens/Saves";
import { EditPlayerScreen } from "./screens/EditPlayer";
import { DraftClassScreen } from "./screens/DraftClass";
import { FindPlayerScreen } from "./screens/FindPlayer";
import { WatchScreen } from "./screens/Watch";
import { ResignScreen } from "./screens/Resign";
import { FreeAgencyScreen } from "./screens/FreeAgency";
import { ScoutingScreen } from "./screens/Scouting";
import { CoachesScreen } from "./screens/Coaches";
import { FantasyDraftScreen } from "./screens/FantasyDraft";
import { NegotiateScreen } from "./screens/Negotiate";
import { DraftRoomScreen } from "./screens/DraftRoom";
import { UpdateBanner } from "./UpdateBanner";

function Toast() {
  const toast = useGame((s) => s.toast);
  const clear = () => useGame.setState({ toast: null });
  if (!toast) return null;
  return (
    <button className={`toast ${toast.ok ? "ok" : "no"}`} role="status" aria-live="polite" onClick={clear}>
      {toast.text}
    </button>
  );
}

const TABS: { id: Tab; label: string; ico: string }[] = [
  { id: "home", label: "Home", ico: "⌂" },
  { id: "roster", label: "Roster", ico: "☰" },
  { id: "trades", label: "Trades", ico: "⇄" },
  { id: "league", label: "League", ico: "🏆" },
  { id: "more", label: "More", ico: "⋯" },
];

export default function App() {
  const league = useGame((s) => s.league);
  const route = useGame((s) => s.route);
  const busy = useGame((s) => s.busy);
  const switchTab = useGame((s) => s.switchTab);
  const saveNow = useGame((s) => s.saveNow);

  useLayoutEffect(() => {
    const accent = league
      ? accentColor(league.teams[league.userTeamId])
      : "#f0b429";
    document.documentElement.style.setProperty("--accent", accent);
  }, [league]);

  // Save when the app goes to the background (iOS may kill it afterwards).
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void saveNow();
    };
    const onPageHide = () => void saveNow();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [saveNow]);

  // Laptop keyboard: Escape goes back, ? opens Help, I opens the Inbox.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey || e.altKey) return;
      const g = useGame.getState();
      if (!g.league || g.busy) return;
      if (e.key === "Escape") {
        if (g.stack.length) g.back();
      } else if (e.key === "?" && g.route.name !== "help") g.navigate({ name: "help" });
      else if ((e.key === "i" || e.key === "I") && g.route.name !== "inbox") g.navigate({ name: "inbox" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!league)
    return (
      <>
        <UpdateBanner />
        <StartScreen />
      </>
    );

  const tab = tabOf(route);
  let screen;
  switch (route.name) {
    case "home":
      screen = <HomeScreen />;
      break;
    case "roster":
      screen = <RosterScreen teamId={route.teamId} />;
      break;
    case "depth":
      screen = <DepthScreen />;
      break;
    case "player":
      screen = <PlayerScreen id={route.id} />;
      break;
    case "trades":
      screen = <TradesScreen key={`${route.with ?? ""}-${route.give ?? ""}-${route.get ?? ""}`} partner={route.with} give={route.give} get={route.get} />;
      break;
    case "resign":
      screen = <ResignScreen focusId={route.id} />;
      break;
    case "freeAgency":
      screen = <FreeAgencyScreen focusId={route.id} />;
      break;
    case "negotiate":
      screen = <NegotiateScreen id={route.id} />;
      break;
    case "fantasy":
      screen = <FantasyDraftScreen />;
      break;
    case "coaches":
      screen = <CoachesScreen />;
      break;
    case "scouting":
      screen = <ScoutingScreen />;
      break;
    case "draftRoom":
      screen = <DraftRoomScreen />;
      break;
    case "league":
      screen = <LeagueScreen tab={route.tab} />;
      break;
    case "box":
      screen = <BoxScoreScreen gameId={route.gameId} />;
      break;
    case "more":
      screen = <MoreScreen />;
      break;
    case "cap":
      screen = <CapScreen />;
      break;
    case "settings":
      screen = <SettingsScreen />;
      break;
    case "saves":
      screen = <SavesScreen />;
      break;
    case "news":
      screen = <NewsScreen />;
      break;
    case "history":
      screen = <HistoryScreen />;
      break;
    case "rivalries":
      screen = <RivalriesScreen />;
      break;
    case "inbox":
      screen = <InboxScreen />;
      break;
    case "help":
      screen = <HelpScreen />;
      break;
    case "hof":
      screen = <HallOfFameScreen />;
      break;
    case "franchise":
      screen = <FranchiseScreen teamId={route.teamId} />;
      break;
    case "compare":
      screen = <CompareScreen a={route.a} b={route.b} />;
      break;
    case "recap":
      screen = <RecapScreen key={route.season} season={route.season} />;
      break;
    case "editPlayer":
      screen = <EditPlayerScreen key={route.id} id={route.id} />;
      break;
    case "editPlayers":
      screen = <FindPlayerScreen />;
      break;
    case "draftClass":
      screen = <DraftClassScreen />;
      break;
    case "watch":
      screen = <WatchScreen key={useGame.getState().watch?.gameId} />;
      break;
  }

  return (
    <div className="app">
      <UpdateBanner />
      <Toast />
      {screen}
      <nav className="tabbar">
        <div className="sidebar-brand">
          <b>GM Simulator</b>
          <span>
            {league.teams[league.userTeamId].city}{" "}
            {league.teams[league.userTeamId].name} · {league.season}
          </span>
        </div>
        <div className="tabbar-inner">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={t.id === tab ? "active" : ""}
              onClick={() => switchTab(t.id)}
              aria-current={t.id === tab ? "page" : undefined}
            >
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
