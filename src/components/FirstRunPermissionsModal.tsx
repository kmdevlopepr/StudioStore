import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  NATIVE_PERMISSIONS_UPDATED_EVENT,
  getNativePermissionsStatus,
  isNativeAndroidShell,
  openNativeInstallUnknownAppsSettings,
  requestNativeAllPermissions,
  requestWebNotificationPermission,
  type NativePermissionsStatus,
} from '../utils/nativeInstalledApps.ts';

const ONBOARDED_KEY = 'studiostore-permissions-onboarded-v1';

function readOnboardedFlag(): boolean {
  try {
    return localStorage.getItem(ONBOARDED_KEY) === '1';
  } catch {
    return true;
  }
}

function writeOnboardedFlag(): void {
  try {
    localStorage.setItem(ONBOARDED_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export function FirstRunPermissionsModal() {
  const [open, setOpen] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [nativeStatus, setNativeStatus] = useState<NativePermissionsStatus | null>(null);
  const [webNotifPermission, setWebNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'denied'
  );

  useEffect(() => {
    if (readOnboardedFlag()) return;

    const android = isNativeAndroidShell();
    setIsAndroid(android);

    if (android) {
      const status = getNativePermissionsStatus();
      setNativeStatus(status);
      if (status && !status.allGranted) {
        setOpen(true);
      } else if (!status) {
        // Older native wrapper without status getter — skip intrusive dialog
        writeOnboardedFlag();
      } else {
        writeOnboardedFlag();
      }
      return;
    }

    // Web / PWA: only prompt if Notification permission has never been decided
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      setWebNotifPermission(Notification.permission);
      setOpen(true);
    }
  }, []);

  useEffect(() => {
    if (!open || !isAndroid) return;
    const sync = () => {
      const updated = getNativePermissionsStatus();
      if (updated) {
        setNativeStatus(updated);
        if (updated.allGranted) {
          writeOnboardedFlag();
          setOpen(false);
        }
      }
    };
    window.addEventListener(NATIVE_PERMISSIONS_UPDATED_EVENT, sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener(NATIVE_PERMISSIONS_UPDATED_EVENT, sync);
      window.removeEventListener('focus', sync);
    };
  }, [open, isAndroid]);

  if (!open) return null;

  const dismiss = () => {
    writeOnboardedFlag();
    setOpen(false);
  };

  const handleAllowAll = () => {
    if (isAndroid) {
      requestNativeAllPermissions();
      if (nativeStatus && !nativeStatus.canInstallPackages) {
        // Give runtime permission dialog a moment before offering settings if already granted
        window.setTimeout(() => {
          const after = getNativePermissionsStatus();
          if (after) setNativeStatus(after);
        }, 600);
      }
      return;
    }
    requestWebNotificationPermission();
    window.setTimeout(() => {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        setWebNotifPermission(Notification.permission);
      }
      dismiss();
    }, 300);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-modal-reveal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="permissions-dialog-title"
    >
      <div className="w-full max-w-md rounded-[28px] bg-[var(--md-surface)] p-6 shadow-2xl ring-1 ring-[var(--md-outline-variant)]/30 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
              <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h2
                id="permissions-dialog-title"
                className="font-display text-lg font-bold text-[var(--md-on-surface)] leading-snug"
              >
                Enable app permissions
              </h2>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                Allow these so Studio Store can download, install, and notify you smoothly.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close permissions dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {isAndroid && nativeStatus ? (
            <>
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--md-surface-container)] p-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <Bell className="h-5 w-5 shrink-0 text-[var(--md-primary)]" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--md-on-surface)]">
                      Notifications
                    </p>
                    <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                      Download progress and new app update alerts
                    </p>
                  </div>
                </div>
                {nativeStatus.notificationsGranted ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Granted
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                    Needed
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--md-surface-container)] p-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <Download className="h-5 w-5 shrink-0 text-[var(--md-primary)]" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--md-on-surface)]">
                      Install apps
                    </p>
                    <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                      Required by Android to install and update APKs
                    </p>
                  </div>
                </div>
                {nativeStatus.canInstallPackages ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Granted
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => openNativeInstallUnknownAppsSettings()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--md-primary)] px-3 py-1 text-[11px] font-semibold text-[var(--md-on-primary)] hover:bg-[var(--md-primary-hover)] transition"
                  >
                    Allow
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </div>

              {nativeStatus.storageNeeded && (
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--md-surface-container)] p-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <FolderOpen className="h-5 w-5 shrink-0 text-[var(--md-primary)]" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--md-on-surface)]">
                        Storage access
                      </p>
                      <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                        Save APKs to your chosen Downloads folder
                      </p>
                    </div>
                  </div>
                  {nativeStatus.storageGranted ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Granted
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      Needed
                    </span>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--md-surface-container)] p-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <Bell className="h-5 w-5 shrink-0 text-[var(--md-primary)]" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--md-on-surface)]">
                    Notifications
                  </p>
                  <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                    Get alerted when downloads finish or new app updates arrive
                  </p>
                </div>
              </div>
              {webNotifPermission === 'granted' ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Granted
                </span>
              ) : (
                <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  Recommended
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={dismiss}
            className="h-10 rounded-full px-5 text-sm font-semibold text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] transition"
          >
            Not now
          </button>
          <button
            type="button"
            onClick={handleAllowAll}
            className="h-10 rounded-full bg-[var(--md-primary)] px-6 text-sm font-semibold text-[var(--md-on-primary)] hover:bg-[var(--md-primary-hover)] transition"
          >
            Allow all
          </button>
        </div>
      </div>
    </div>
  );
}
