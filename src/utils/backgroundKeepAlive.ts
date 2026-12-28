import { useEffect, useRef } from 'react';
import { setNativeKeepScreenOn } from './nativeInstalledApps.ts';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

type WakeLockNavigator = {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
};

/**
 * Keeps the store session and active downloads resilient when the user switches apps
 * or keeps Studio Store running in the background. Uses the Screen Wake Lock API when
 * enabled and available, and notifies the optional Android WebView wrapper if present.
 */
export function useBackgroundKeepAlive(enabled: boolean, hasActiveTask: boolean): void {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    let active = true;
    const nav = typeof navigator !== 'undefined' ? (navigator as unknown as WakeLockNavigator) : null;

    const release = () => {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current && !current.released) {
        current.release().catch(() => {});
      }
    };

    const acquire = async () => {
      if (!active || !enabled || !hasActiveTask) return;
      if (!nav?.wakeLock || document.visibilityState !== 'visible') return;
      try {
        if (!sentinelRef.current || sentinelRef.current.released) {
          sentinelRef.current = await nav.wakeLock.request('screen');
        }
      } catch {
        // Wake Lock may be rejected by battery saver or browser policy
      }
    };

    if (enabled && hasActiveTask) {
      setNativeKeepScreenOn(true);
      acquire();
    } else {
      setNativeKeepScreenOn(false);
      release();
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && enabled && hasActiveTask) {
        acquire();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      setNativeKeepScreenOn(false);
      release();
    };
  }, [enabled, hasActiveTask]);
}
