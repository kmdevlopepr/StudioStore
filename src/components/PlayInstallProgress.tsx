import type { ReactNode } from 'react';
import { Check, Loader2 } from 'lucide-react';

export type PlayInstallPhase = 'idle' | 'downloading' | 'installing' | 'installed' | 'failed';

export interface PlayInstallState {
  phase: PlayInstallPhase;
  progress: number;
  message?: string;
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
  const label =
    state.phase === 'downloading'
      ? `${isUpdate ? 'Downloading update' : 'Downloading'} · ${pct}%${fileSize ? ` of ${fileSize}` : ''}`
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
      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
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
