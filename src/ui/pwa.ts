import { create } from 'zustand';
import { registerSW } from 'virtual:pwa-register';
import { useGame } from './store';

/**
 * Service worker updates. A new version installs in the background and waits; the app shows
 * "Update available — tap to reload". Tapping saves the game first (and only reloads if the
 * save succeeded), then activates the new version. Saves live in IndexedDB, which updates
 * never touch, and old save files are migrated on load.
 */
interface UpdateState {
  ready: boolean;
  applying: boolean;
  error: string | null;
}

export const useUpdate = create<UpdateState>(() => ({ ready: false, applying: false, error: null }));

let updateSW: ((reload?: boolean) => Promise<void>) | null = null;

const CHECK_EVERY_MS = 30 * 60 * 1000;

export function setupPwa() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      useUpdate.setState({ ready: true });
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      // Look for a new deploy now and then, and whenever the app comes back to the foreground.
      const check = () => {
        if (navigator.onLine && !reg.installing) void reg.update().catch(() => undefined);
      };
      setInterval(check, CHECK_EVERY_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });
  // Ask the browser not to evict saved games under storage pressure.
  void navigator.storage?.persist?.().catch(() => false);
}

/** Saves the current game, then reloads into the new version. */
export async function applyUpdate() {
  const st = useUpdate.getState();
  if (st.applying) return;
  useUpdate.setState({ applying: true, error: null });
  // Wait for any running sim to finish so the save includes it.
  for (let i = 0; i < 600 && useGame.getState().busy; i++) await new Promise((r) => setTimeout(r, 100));
  await useGame.getState().saveNow();
  const err = useGame.getState().saveError;
  if (err) {
    useUpdate.setState({ applying: false, error: `Couldn't save your game (${err}), so the update was not applied. Export your save from Saves first.` });
    return;
  }
  if (updateSW) await updateSW(true);
  else window.location.reload();
}
