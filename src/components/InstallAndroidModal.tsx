import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  downloadStudioStoreApk,
  isAndroidDevice,
  isStandaloneApp,
  promptPwaInstall,
  subscribeToInstallPrompt,
} from '../utils/pwaInstall.ts';
import { BRAND_ICON_SRC } from './SplashScreen.tsx';
import { STORE_RELEASE_CHANNEL, STORE_VERSION } from '../types.ts';

interface InstallAndroidModalProps {
  open: boolean;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export function InstallAndroidModal({
  open,
  onClose,
  onNotify,
}: InstallAndroidModalProps) {
  const [canInstall, setCanInstall] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [installing, setInstalling] = useState(false);
  const isAndroid = isAndroidDevice();

  useEffect(() => {
    setIsStandalone(isStandaloneApp());
    const unsub = subscribeToInstallPrompt((avail) => setCanInstall(avail));
    return () => unsub();
  }, []);

  if (!open) return null;

  const handleInstallClick = async () => {
    setInstalling(true);
    try {
      const outcome = await promptPwaInstall();
      if (outcome === 'accepted') {
        onNotify?.('Studio Store installed successfully! Check your home screen.');
        onClose();
      } else if (outcome === 'unsupported') {
        onNotify?.('Use the browser menu (⋮) and select "Install app" or "Add to Home screen".');
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleDownloadApkClick = () => {
    downloadStudioStoreApk();
    onNotify?.(`StudioStore-v${STORE_VERSION}.apk downloaded. Tap to open and install.`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-modal-reveal"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[28px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/35 shadow-2xl p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <img
              src={BRAND_ICON_SRC}
              alt="Studio Store"
              className="w-14 h-14 rounded-2xl object-cover shadow-md ring-1 ring-black/5"
            />
            <div>
              <h2
                id="install-modal-title"
                className="font-display text-lg font-bold text-[var(--md-on-surface)]"
              >
                Studio Store for Android
              </h2>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-xs text-[var(--md-on-surface-variant)]">
                  v{STORE_VERSION} · {STORE_RELEASE_CHANNEL}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  Verified APK &amp; PWA
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-full hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isStandalone ? (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-4 flex items-center gap-3 text-xs text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <p className="leading-relaxed">
              Studio Store is already installed and running as a standalone Android app on this device!
            </p>
          </div>
        ) : (
          <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
            Install Studio Store directly on your Android device to browse, download APKs, receive device update notifications, and keep offline database access.
          </p>
        )}

        <div className="space-y-2.5">
          {/* Method 1: Instant PWA WebAPK install */}
          {!isStandalone && (
            <button
              type="button"
              disabled={installing}
              onClick={handleInstallClick}
              className="w-full min-h-[48px] rounded-full bg-[#D91E18] hover:bg-[#B31410] active:scale-[0.98] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-60"
            >
              <Smartphone className="w-4 h-4" />
              <span>{installing ? 'Installing…' : 'Install on Android (1-Tap)'}</span>
            </button>
          )}

          {/* Method 2: Direct Studio Store APK download */}
          <button
            type="button"
            onClick={handleDownloadApkClick}
            className="w-full min-h-[46px] rounded-full bg-[var(--md-surface-container-high)] hover:bg-[var(--md-surface-container-highest)] border border-[var(--md-outline-variant)]/40 text-[var(--md-on-surface)] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4 text-[var(--md-primary)]" />
            <span>Download Studio Store APK (.apk)</span>
          </button>
        </div>

        {/* Method 3: Browser menu fallback steps */}
        {!isStandalone && (
          <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/20 p-3.5 space-y-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-[var(--md-on-surface)]">
              <Sparkles className="w-3.5 h-3.5 text-[var(--md-primary)]" />
              <span>How to install via browser menu:</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-[var(--md-on-surface-variant)] leading-relaxed ps-1">
              <li>
                Tap the browser menu (<strong>⋮</strong> in Chrome, Brave, or Samsung Internet).
              </li>
              <li>
                Tap <strong>&ldquo;Install app&rdquo;</strong> or <strong>&ldquo;Add to Home screen&rdquo;</strong>.
              </li>
              <li>Open Studio Store anytime from your Android home screen or app drawer!</li>
            </ol>
          </div>
        )}

        {isAndroid && !isStandalone && (
          <p className="text-[11px] text-center text-[var(--md-on-surface-variant)] opacity-80">
            Works on Android 8.0+ phones, tablets, and emulators.
          </p>
        )}
      </div>
    </div>
  );
}
