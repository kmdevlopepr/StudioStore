import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LanguageProvider } from './i18n.tsx';
import './index.css';

const RELOAD_GUARD_KEY = 'buildshelf-chunk-reload-v1';

async function clearStaleCachesAndReloadOnce(): Promise<void> {
  try {
    if (sessionStorage.getItem(RELOAD_GUARD_KEY)) return;
    sessionStorage.setItem(RELOAD_GUARD_KEY, '1');
  } catch {
    return;
  }
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // Ignore cleanup errors
  }
  window.location.reload();
}

function isDevOrPreviewHost(): boolean {
  if (import.meta.env.DEV) return true;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('ais-dev-')
  );
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    void clearStaleCachesAndReloadOnce();
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      if (isDevOrPreviewHost()) {
        // Evict any previously registered SW/cache in dev or preview sandboxes so stale modules never blank the app
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {});
        if ('caches' in window) {
          caches
            .keys()
            .then((keys) =>
              Promise.all(
                keys
                  .filter((k) => k.startsWith('buildshelf-') || k.startsWith('studiostore-'))
                  .map((k) => caches.delete(k))
              )
            )
            .catch(() => {});
        }
        return;
      }

      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {
          // Service worker registration is optional in restricted sandboxes
        });
    });
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <ErrorBoundary>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </ErrorBoundary>
  );
  (window as unknown as { __buildshelfMounted?: boolean }).__buildshelfMounted = true;
  try {
    sessionStorage.removeItem('studiostore-boot-recover-v1');
    sessionStorage.removeItem(RELOAD_GUARD_KEY);
  } catch {
    // Ignore storage issues
  }
}
