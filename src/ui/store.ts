import { create } from 'zustand';
import type { League } from '../engine/types';
import type { WatchPlay } from '../engine/sim';
import { advance, withRng } from '../engine/season';
import { importRosterCsv } from '../engine/rosterCsv';
import { startFantasyDraft } from '../engine/fantasy';
import { createLeague, fillRosterAfterImport } from '../engine/league';
import { newSlotId, readSave, writeBackup, writeSave } from './storage';

export type Route =
  | { name: 'home' }
  | { name: 'roster'; teamId?: number }
  | { name: 'depth' }
  | { name: 'player'; id: number }
  | { name: 'league'; tab?: 'schedule' | 'standings' | 'power' | 'leaders' }
  | { name: 'box'; gameId: number }
  | { name: 'more' }
  | { name: 'cap' }
  | { name: 'settings' }
  | { name: 'saves' }
  | { name: 'news' }
  | { name: 'history' }
  | { name: 'hof' }
  | { name: 'rivalries' }
  | { name: 'inbox' }
  | { name: 'help' }
  | { name: 'franchise'; teamId?: number }
  | { name: 'recap'; season?: number }
  | { name: 'compare'; a: number; b: number }
  | { name: 'editPlayer'; id: number }
  | { name: 'editPlayers' }
  | { name: 'draftClass' }
  | { name: 'watch' }
  | { name: 'resign'; id?: number }
  | { name: 'freeAgency'; id?: number }
  | { name: 'scouting' }
  | { name: 'coaches' }
  | { name: 'fantasy' }
  | { name: 'negotiate'; id: number }
  | { name: 'draftRoom' }
  | { name: 'trades'; with?: number; give?: number; get?: number };

export type Tab = 'home' | 'roster' | 'trades' | 'league' | 'more';

export function tabOf(r: Route): Tab {
  switch (r.name) {
    case 'home':
    case 'watch':
    case 'resign':
    case 'freeAgency':
    case 'draftRoom':
    case 'fantasy':
      return 'home';
    case 'roster':
    case 'depth':
    case 'player':
    case 'editPlayer':
    case 'negotiate':
      return 'roster';
    case 'trades':
      return 'trades';
    case 'league':
    case 'box':
      return 'league';
    default:
      return 'more';
  }
}

interface GameState {
  league: League | null;
  slot: string | null;
  version: number;
  busy: string | null;
  route: Route;
  stack: Route[];
  saveError: string | null;
  /** A short message shown at the top of the screen for a few seconds (e.g. a contract answer). */
  toast: { ok: boolean; text: string; id: number } | null;
  showToast: (ok: boolean, text: string) => void;
  /** The last watched game's play feed (kept in memory only, not saved). */
  watch: { gameId: number; plays: WatchPlay[] } | null;
  watchNextGame: () => void;
  newGame: (teamId: number, name: string, opts?: { fantasy?: boolean; rosterCsv?: string }) => string | null;
  loadSlot: (slot: string) => Promise<boolean>;
  setLeague: (league: League, slot?: string) => void;
  closeGame: () => void;
  mutate: (fn: (league: League) => void) => void;
  runBusy: (label: string, fn: (league: League) => void, opts?: { backup?: boolean }) => void;
  /** Snapshot the league into the slot's automatic backups (before an Advance). */
  backup: () => void;
  navigate: (route: Route) => void;
  switchTab: (tab: Tab) => void;
  back: () => void;
  saveNow: () => Promise<void>;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export const useGame = create<GameState>((set, get) => {
  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void get().saveNow(), 400);
  };
  return {
    league: null,
    slot: null,
    version: 0,
    busy: null,
    route: { name: 'home' },
    stack: [],
    saveError: null,
    toast: null,
    showToast(ok, text) {
      const id = Date.now();
      set({ toast: { ok, text, id } });
      setTimeout(() => {
        if (get().toast?.id === id) set({ toast: null });
      }, 6000);
    },
    watch: null,

    watchNextGame() {
      set({ busy: 'Kickoff…' });
      setTimeout(() => {
        try {
          get().backup();
          let feed: { gameId: number; plays: WatchPlay[] } | null = null;
          get().mutate((l) => advance(l, { onWatch: (gameId, plays) => (feed = { gameId, plays }) }));
          if (feed) {
            set({ watch: feed });
            get().navigate({ name: 'watch' });
          }
        } finally {
          set({ busy: null });
        }
      }, 30);
    },

    newGame(teamId, name, opts = {}) {
      const seed = Math.floor(Math.random() * 2 ** 31);
      const league = createLeague(seed, teamId, name);
      let note: string | null = null;
      if (opts.rosterCsv) {
        const r = withRng(league, (rng) => importRosterCsv(league, opts.rosterCsv!, rng));
        note = `Imported rosters for ${r.teams.length} teams: ${r.added} added, ${r.updated} matched, ${r.reserve} on reserve lists${r.errors.length ? `, ${r.errors.length} rows skipped` : ''}.`;
        if (!r.teams.length) return `No rosters found in that file. ${r.errors.slice(0, 3).join(' ')}`;
        for (const t of league.teams) withRng(league, (rng) => fillRosterAfterImport(league, rng, t));
      }
      if (opts.fantasy) withRng(league, (rng) => startFantasyDraft(league, rng));
      if (note) league.news.unshift({ season: league.season, week: 0, kind: 'general', text: note });
      set({ league, slot: newSlotId(), version: get().version + 1, route: opts.fantasy ? { name: 'fantasy' } : { name: 'home' }, stack: [] });
      scheduleSave();
      return null;
    },

    async loadSlot(slot) {
      const league = await readSave(slot);
      if (!league) return false;
      set({ watch: null, league, slot, version: get().version + 1, route: { name: 'home' }, stack: [] });
      await writeSave(slot, league); // marks as last played
      return true;
    },

    setLeague(league, slot) {
      set({ watch: null, league, slot: slot ?? newSlotId(), version: get().version + 1, route: { name: 'home' }, stack: [] });
      scheduleSave();
    },

    closeGame() {
      set({ watch: null, league: null, slot: null, route: { name: 'home' }, stack: [] });
    },

    mutate(fn) {
      const { league } = get();
      if (!league) return;
      fn(league);
      set({ version: get().version + 1 });
      scheduleSave();
    },

    backup() {
      const { league, slot } = get();
      if (league && slot) void writeBackup(slot, league).catch(() => undefined);
    },

    runBusy(label, fn, opts) {
      set({ busy: label });
      // Let the "Simulating…" overlay paint before the synchronous sim runs.
      setTimeout(() => {
        try {
          if (opts?.backup) get().backup();
          get().mutate(fn);
        } finally {
          set({ busy: null });
        }
      }, 30);
    },

    navigate(route) {
      set({ stack: [...get().stack, get().route], route });
      window.scrollTo(0, 0);
    },

    switchTab(tab) {
      const roots: Record<Tab, Route> = { home: { name: 'home' }, roster: { name: 'roster' }, trades: { name: 'trades' }, league: { name: 'league' }, more: { name: 'more' } };
      set({ route: roots[tab], stack: [] });
      window.scrollTo(0, 0);
    },

    back() {
      const stack = [...get().stack];
      const prev = stack.pop();
      set({ route: prev ?? { name: 'home' }, stack });
    },

    async saveNow() {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      const { league, slot } = get();
      if (!league || !slot) return;
      try {
        await writeSave(slot, league);
        set({ saveError: null });
      } catch (e) {
        set({ saveError: e instanceof Error ? e.message : String(e) });
      }
    },
  };
});

/** Re-render on every league change and return the (mutable) league. */
export function useLeague(): League {
  const league = useGame((s) => s.league);
  useGame((s) => s.version);
  if (!league) throw new Error('No league loaded');
  return league;
}
