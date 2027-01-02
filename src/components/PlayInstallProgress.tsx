import type { ReactNode } from 'react';
import { Bell, Check, Download, Gem, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { useLanguage } from '../i18n.tsx';

export type PlayInstallPhase = 'idle' | 'downloading' | 'installing' | 'installed' | 'failed';

export interface PlayInstallState {
  phase: PlayInstallPhase;
  progress: number;
  message?: string;
  downloadedBytes?: number;
  totalBytes?: number;
  speedBps?: number;
  etaSeconds?: number | null;
}

function formatTransferBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function formatTransferEta(etaSeconds?: number | null): string {
  if (etaSeconds == null || !Number.isFinite(etaSeconds) || etaSeconds < 0) return '';
  if (etaSeconds < 60) return `${Math.max(1, Math.round(etaSeconds))}s left`;
  const mins = Math.floor(etaSeconds / 60);
  const secs = Math.round(etaSeconds % 60);
  return secs > 0 ? `${mins}m ${secs}s left` : `${mins}m left`;
}

interface PlayIconProgressRingProps {
  phase: PlayInstallPhase;
  progress: number;
  isUpdate?: boolean;
  children: ReactNode;
}

/**
 * Wraps an app icon with Google Play Store's signature circular progress ring:
 *  - During download: icon smoothly scales down inside a sweeping circular ring.
 *  - During install/update: spinning dual arc wraps the icon.
 *  - On complete: crisp emerald checkmark pop before settling cleanly back to full scale.
 */
export function PlayIconProgressRing({
  phase,
  progress,
  isUpdate = false,
  children,
}: PlayIconProgressRingProps) {
  const isActive = phase === 'downloading' || phase === 'installing';
  const isDone = phase === 'installed';
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    clamped > 0
      ? circumference * (1 - clamped / 100)
      : circumference * 0.72;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      {/* Circular SVG Progress / Install Ring */}
      {(isActive || isDone) && (
        <svg
          viewBox="0 0 100 100"
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-1.5 h-[calc(100%+12px)] w-[calc(100%+12px)] ${
            phase === 'installing' || (phase === 'downloading' && clamped <= 0)
              ? 'animate-play-ring-spin'
              : ''
          }`}
        >
          {/* Track */}
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            className={
              isDone
                ? 'text-emerald-500/25'
                : 'text-[var(--md-outline-variant)]/40'
            }
          />
          {/* Progress Arc */}
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={
              isDone
                ? 0
                : phase === 'installing'
                ? circumference * 0.68
                : dashOffset
            }
            transform="rotate(-90 50 50)"
            className={`transition-[stroke-dashoffset,color] duration-200 ease-out ${
              isDone
                ? 'text-emerald-500'
                : phase === 'installing'
                ? 'text-emerald-500'
                : isUpdate
                ? 'text-[#00658E] dark:text-[#84CFFF]'
                : 'text-[#D91E18]'
            }`}
          />
        </svg>
      )}

      {/* App icon scales down smoothly while downloading/installing just like Google Play */}
      <div
        className={`transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] ${
          isActive ? 'scale-[0.74]' : isDone ? 'scale-[0.94] animate-play-check-pop' : 'scale-100'
        }`}
      >
        {children}
      </div>

      {/* Live corner badge */}
      {isActive && (
        <span
          aria-hidden="true"
          className={`absolute -bottom-1 -end-1 min-w-[28px] h-6 px-1.5 rounded-full text-[10px] font-bold text-white shadow-md ring-2 ring-[var(--md-surface)] flex items-center justify-center tabular-nums ${
            phase === 'installing' ? 'bg-emerald-600' : 'bg-[#D91E18]'
          }`}
        >
          {phase === 'installing' ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            `${clamped}%`
          )}
        </span>
      )}

      {isDone && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1 -end-1 w-6 h-6 rounded-full bg-emerald-600 text-white shadow-md ring-2 ring-[var(--md-surface)] flex items-center justify-center animate-play-check-pop"
        >
          <Check className="w-3.5 h-3.5" strokeWidth={3} />
        </span>
      )}
    </div>
  );
}

interface PlayStatusStripProps {
  state: PlayInstallState;
  isUpdate?: boolean;
  fileSize?: string;
}

/** Smooth Play-Store-style linear progress & status indicator shown under the primary button. */
export function PlayStatusStrip({
  state,
  isUpdate = false,
  fileSize,
}: PlayStatusStripProps) {
  if (state.phase === 'idle') return null;

  const pct = Math.max(0, Math.min(100, Math.round(state.progress)));
  const hasByteCount = typeof state.downloadedBytes === 'number' && state.downloadedBytes > 0;
  const hasTotalBytes = typeof state.totalBytes === 'number' && state.totalBytes > 0;
  const speedText =
    typeof state.speedBps === 'number' && state.speedBps > 0
      ? `${formatTransferBytes(state.speedBps)}/s`
      : '';
  const etaText = formatTransferEta(state.etaSeconds);
  const bytesText = hasByteCount
    ? `${formatTransferBytes(state.downloadedBytes)}${
        hasTotalBytes
          ? ` / ${formatTransferBytes(state.totalBytes)}`
          : fileSize
          ? ` / ${fileSize}`
          : ''
      }`
    : '';
  const label =
    state.phase === 'downloading'
      ? `${isUpdate ? 'Downloading update' : 'Downloading'} · ${pct}%${
          !hasByteCount && fileSize ? ` of ${fileSize}` : ''
        }`
      : state.phase === 'installing'
      ? isUpdate
        ? 'Updating app…'
        : 'Installing…'
      : state.phase === 'installed'
      ? isUpdate
        ? 'Updated successfully'
        : 'Installed successfully'
      : state.message || 'Install did not complete';

  return (
    <div className="mt-3 max-w-sm space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
        <span
          className={`inline-flex items-center gap-1.5 ${
            state.phase === 'installed'
              ? 'text-emerald-700 dark:text-emerald-400'
              : state.phase === 'failed'
              ? 'text-red-600 dark:text-red-400'
              : 'text-[var(--md-on-surface-variant)]'
          }`}
        >
          {state.phase === 'installing' && (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
          )}
          {state.phase === 'installed' && (
            <Check className="w-3.5 h-3.5 text-emerald-600 animate-play-check-pop" strokeWidth={3} />
          )}
          <span>{label}</span>
        </span>
        {state.phase === 'downloading' && (bytesText || speedText || etaText) && (
          <span className="font-mono text-[11px] font-medium text-[var(--md-on-surface-variant)] tabular-nums">
            {[bytesText, speedText, etaText].filter(Boolean).join(' · ')}
          </span>
        )}
      </div>

      {(state.phase === 'downloading' || state.phase === 'installing') && (
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--md-surface-container-highest)]">
          {state.phase === 'installing' ? (
            <div className="h-full w-2/5 rounded-full bg-emerald-500 animate-play-shimmer" />
          ) : (
            <div
              className={`h-full rounded-full transition-all duration-200 ease-out ${
                isUpdate ? 'bg-[#00658E] dark:bg-[#84CFFF]' : 'bg-[#D91E18]'
              }`}
              style={{ width: `${Math.max(4, pct)}%` }}
            />
          )}
        </div>
      )}
    </div>
  );
}

export interface PlayDownloadButtonProps {
  phase?: PlayInstallPhase;
  progress?: number;
  isInstalled?: boolean;
  hasUpdate?: boolean;
  needsUnlock?: boolean;
  price?: number;
  reward?: number;
  isClaimed?: boolean;
  comingSoon?: boolean;
  isPreRegistered?: boolean;
  onAction?: () => void;
  onPreRegister?: () => void;
  onOpenApp?: () => void;
  onUninstall?: () => void;
  onCancel?: () => void;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'primary' | 'white' | 'amber';
  className?: string;
  label?: string;
  installedLabel?: string;
}

/**
 * Material Design 3 / Google Play Store interactive install & download action button.
 * - Idle / Not installed: "Install" (or Price / Reward)
 * - Downloading: transforms into an animated filling progress bar with real-time percentage
 * - Installing: pulsing spinner and "Installing…"
 * - Installed: turns off (disabled/subdued) and displays "✓ Installed" until app is uninstalled
 * - Update available: "Update" button to upgrade
 */
export function PlayDownloadButton({
  phase = 'idle',
  progress = 0,
  isInstalled = false,
  hasUpdate = false,
  needsUnlock = false,
  price = 0,
  reward = 0,
  isClaimed = false,
  comingSoon = false,
  isPreRegistered = false,
  onAction,
  onPreRegister,
  onOpenApp,
  onUninstall,
  onCancel,
  size = 'md',
  variant = 'primary',
  className = '',
  label,
  installedLabel,
}: PlayDownloadButtonProps) {
  const { t } = useLanguage();
  const clampedProgress = Math.max(0, Math.min(100, Math.round(progress)));

  const sizeClasses =
    size === 'sm'
      ? 'min-h-[32px] px-3 text-[11px]'
      : size === 'lg'
      ? 'min-h-[44px] px-6 text-sm'
      : 'min-h-[36px] sm:min-h-[38px] px-4 text-xs';

  const iconClass =
    size === 'sm'
      ? 'w-3 h-3'
      : size === 'lg'
      ? 'w-4 h-4'
      : 'w-3.5 h-3.5';

  const defaultThemeClasses =
    variant === 'white'
      ? 'bg-white text-[#141519] hover:bg-white/92'
      : variant === 'amber'
      ? 'bg-amber-600 hover:bg-amber-700 text-white'
      : 'bg-[var(--md-primary)] hover:bg-[var(--md-primary-hover)] text-[var(--md-on-primary)]';

  // 1. Google Play Downloading animation with real-time percentage fill
  if (phase === 'downloading') {
    return (
      <div className="inline-flex items-center gap-1.5 shrink-0">
        <div
          role="progressbar"
          aria-valuenow={clampedProgress}
          aria-valuemin={0}
          aria-valuemax={100}
          className={`relative overflow-hidden rounded-full font-semibold tabular-nums inline-flex items-center justify-center select-none shadow-sm ${sizeClasses} ${className} bg-slate-200/90 dark:bg-slate-800/90 min-w-[100px]`}
        >
          {/* Filling background bar like Google Play */}
          <div
            className={`absolute inset-y-0 start-0 transition-all duration-200 ease-out ${
              hasUpdate ? 'bg-[#00658E]' : 'bg-[#D91E18]'
            }`}
            style={{ width: `${Math.max(10, clampedProgress)}%` }}
          />
          {/* Subtle shimmer */}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-play-shimmer pointer-events-none" />
          <span className="relative z-10 inline-flex items-center gap-1.5 text-white font-bold drop-shadow-sm">
            <Loader2 className={`${iconClass} animate-spin shrink-0`} strokeWidth={2.4} />
            <span>{clampedProgress}%</span>
          </span>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCancel();
            }}
            aria-label={t.cancel}
            title={t.cancel}
            className="w-8 h-8 rounded-full border border-slate-300 dark:border-white/20 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-xs font-bold transition active:scale-95"
          >
            ✕
          </button>
        )}
      </div>
    );
  }

  // 2. Installing phase
  if (phase === 'installing') {
    return (
      <div
        className={`relative overflow-hidden rounded-full font-semibold inline-flex items-center justify-center select-none shadow-sm cursor-wait ${sizeClasses} ${className} bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 min-w-[110px]`}
      >
        <div className="absolute inset-0 bg-emerald-500/20 animate-pulse" />
        <span className="relative z-10 inline-flex items-center gap-1.5 font-bold">
          <Loader2 className={`${iconClass} animate-spin shrink-0 text-emerald-600 dark:text-emerald-400`} strokeWidth={2.4} />
          <span>{hasUpdate ? 'Updating…' : 'Installing…'}</span>
        </span>
      </div>
    );
  }

  // 3. Coming soon Pre-register CTA
  if (comingSoon) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          (onPreRegister ?? onAction)?.();
        }}
        className={`shrink-0 rounded-full font-semibold inline-flex items-center justify-center gap-1.5 transition active:scale-[0.97] shadow-sm ${
          isPreRegistered
            ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 hover:bg-emerald-600/20'
            : variant === 'white'
            ? 'bg-white text-[#141519] hover:bg-white/90'
            : 'bg-sky-600 hover:bg-sky-700 text-white'
        } ${sizeClasses} ${className}`}
      >
        {isPreRegistered ? (
          <Check className={`${iconClass} shrink-0`} strokeWidth={2.5} />
        ) : (
          <Bell className={`${iconClass} shrink-0`} strokeWidth={2.2} />
        )}
        <span>{isPreRegistered ? t.preRegistered : t.preRegister}</span>
      </button>
    );
  }

  // 4. Installed state: show Open and Uninstall buttons side-by-side (or Installed badge when no actions are attached)
  if (isInstalled && !hasUpdate) {
    const text = installedLabel || t.installedBadge || 'Installed';
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5 shrink-0">
        {!onOpenApp && (
          <button
            type="button"
            disabled
            aria-disabled="true"
            title={`${text} on this device`}
            className={`relative rounded-full font-semibold inline-flex items-center justify-center gap-1.5 cursor-default pointer-events-none select-none opacity-95 ${sizeClasses} ${className} bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30`}
          >
            <img
              src="/assets/aistudio/1798895703705_09d1b178.png"
              alt=""
              aria-hidden="true"
              className="w-4 h-4 rounded-[4px] bg-white p-[1px] ring-1 ring-black/10 object-contain shrink-0"
            />
            <span>{text}</span>
          </button>
        )}
        {onOpenApp && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenApp();
            }}
            className={`rounded-full font-semibold inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition active:scale-[0.98] ${sizeClasses}`}
          >
            {t.open}
          </button>
        )}
        {onUninstall && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUninstall();
            }}
            title={t.uninstall}
            aria-label={t.uninstall}
            className={`rounded-full font-semibold inline-flex items-center justify-center gap-1 border border-rose-500/40 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300 transition active:scale-[0.98] ${sizeClasses}`}
          >
            <Trash2 className={`${iconClass} shrink-0`} />
            {size !== 'sm' && <span>{t.uninstall}</span>}
          </button>
        )}
      </div>
    );
  }

  // 4. Update available
  if (hasUpdate) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onAction?.();
        }}
        className={`shrink-0 rounded-full font-semibold inline-flex items-center justify-center gap-1.5 transition active:scale-[0.97] shadow-sm bg-[#D91E18] text-white hover:bg-[#B81D18] ${sizeClasses} ${className}`}
      >
        <RefreshCw className={`${iconClass} shrink-0`} strokeWidth={2.2} />
        <span>{t.update}</span>
      </button>
    );
  }

  // 5. Requires Diamond unlock
  if (needsUnlock) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onAction?.();
        }}
        className={`shrink-0 rounded-full font-semibold inline-flex items-center justify-center gap-1.5 transition active:scale-[0.97] shadow-sm bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] hover:brightness-95 ${sizeClasses} ${className}`}
      >
        <Gem className={`${iconClass} shrink-0`} strokeWidth={2.2} />
        <span>{price > 0 ? price : t.unlockWithDiamonds}</span>
      </button>
    );
  }

  // 6. Earn Diamonds reward
  if (reward > 0 && !isClaimed) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onAction?.();
        }}
        className={`shrink-0 rounded-full font-semibold inline-flex items-center justify-center gap-1.5 transition active:scale-[0.97] shadow-sm bg-amber-600 hover:bg-amber-700 text-white ${sizeClasses} ${className}`}
      >
        <Gem className={`${iconClass} shrink-0`} strokeWidth={2.2} />
        <span>{t.earnDiamonds}</span>
      </button>
    );
  }

  // 7. Standard Install
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onAction?.();
      }}
      className={`shrink-0 rounded-full font-semibold inline-flex items-center justify-center gap-1.5 transition active:scale-[0.97] shadow-sm ${defaultThemeClasses} ${sizeClasses} ${className}`}
    >
      <Download className={`${iconClass} shrink-0`} strokeWidth={2.2} />
      <span>{label || t.install}</span>
    </button>
  );
}
