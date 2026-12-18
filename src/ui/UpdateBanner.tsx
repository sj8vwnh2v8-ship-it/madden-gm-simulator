import { applyUpdate, useUpdate } from './pwa';

export function UpdateBanner() {
  const { ready, applying, error } = useUpdate();
  if (!ready) return null;
  return (
    <div className="update-banner" role="status">
      <button onClick={() => void applyUpdate()} disabled={applying}>
        {applying ? 'Saving and updating…' : 'Update available — tap to reload'}
      </button>
      {error && <div className="small">{error}</div>}
    </div>
  );
}
