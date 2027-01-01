import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Download, Gem, Lock, Sparkles, X } from 'lucide-react';
import { type StoreApp } from '../types.ts';
import { getAppPackageName } from '../utils/deviceUpdates.ts';
import { getEffectiveDailyBonus } from '../utils/diamonds.ts';
import { formatDurationRemaining, getNextDailyResetIso } from '../utils/offerCountdown.ts';
import { useLanguage } from '../i18n.tsx';
import { AppIconTile } from './AppIconTile.tsx';
import { M3Badge } from './StoreIcons.tsx';

interface DiamondsOfferPopupModalProps {
  open: boolean;
  onClose: () => void;
  specialApps: StoreApp[];
  diamonds: number;
  dailyClaimedToday: boolean;
  claimingDaily: boolean;
  onClaimDaily: () => Promise<void>;
  unlockedMap: Record<string, boolean>;
  installedMap: Record<string, boolean>;
  onUnlockOrInstallApp: (app: StoreApp) => void;
  onInspectApp: (app: StoreApp) => void;
  isSignedIn: boolean;
  onRequireAuth: () => void;
  passActive?: boolean;
}

export function DiamondsOfferPopupModal({
  open,
  onClose,
  specialApps,
  diamonds,
  dailyClaimedToday,
  claimingDaily,
  onClaimDaily,
  unlockedMap,
  installedMap,
  onUnlockOrInstallApp,
  onInspectApp,
  isSignedIn,
  onRequireAuth,
  passActive = false,
}: DiamondsOfferPopupModalProps) {
  const { t, lang } = useLanguage();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (open) {
      document.addEventListener('keydown', onKey);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open || specialApps.length === 0) return null;

  const dailyAmount = getEffectiveDailyBonus(passActive);
  const resetCountdown = formatDurationRemaining(getNextDailyResetIso(nowMs), nowMs, lang);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-label={t.specialAppsOfferTitle}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/40 shadow-2xl animate-modal-reveal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Offer Hero */}
        <div className="relative overflow-hidden bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--md-surface-container-lowest)]/75 px-3 py-1 text-xs font-bold text-[var(--md-on-surface)] tabular-nums">
              <Gem className="w-3.5 h-3.5 text-[var(--md-tertiary)]" strokeWidth={2.3} />
              <span>
                {diamonds.toLocaleString()} {t.diamonds}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full bg-black/10 hover:bg-black/15 text-[var(--md-on-tertiary-container)] transition-colors"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          <div className="mt-4 flex items-start gap-3.5">
            <span className="w-12 h-12 rounded-2xl bg-[var(--md-surface-container-lowest)]/80 flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 text-[var(--md-tertiary)]" strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold leading-snug">
                {t.specialAppsOfferTitle}
              </h2>
              <p className="mt-1 text-xs sm:text-[13px] opacity-90 leading-relaxed">
                {t.specialAppsOfferSubtitle}
              </p>
            </div>
          </div>

          {/* Daily +10 Diamonds Strip */}
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[var(--md-surface-container-lowest)]/75 px-3.5 py-2.5 text-[var(--md-on-surface)]">
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{t.dailyDiamondsTitle}</p>
              <p className="text-[11px] text-[var(--md-on-surface-variant)] truncate inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3 h-3 shrink-0" />
                <span>
                  {isSignedIn
                    ? dailyClaimedToday
                      ? `${t.resetsIn}: ${resetCountdown.label.replace(/^Ends in |^ينتهي خلال /, '')}`
                      : t.dailyDiamondsDesc
                    : t.signInToEarnDiamonds}
                </span>
              </p>
            </div>
            {!isSignedIn ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequireAuth();
                }}
                className="shrink-0 min-h-[34px] px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 bg-[var(--md-primary)] hover:bg-[var(--md-primary-hover)] text-[var(--md-on-primary)] active:scale-[0.97]"
              >
                <Lock className="w-3.5 h-3.5" />
                {t.signInGoogle}
              </button>
            ) : (
              <button
                type="button"
                disabled={dailyClaimedToday || claimingDaily}
                onClick={() => void onClaimDaily()}
                className={`shrink-0 min-h-[34px] px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all tabular-nums ${
                  dailyClaimedToday
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-default'
                    : 'bg-[var(--md-primary)] hover:bg-[var(--md-primary-hover)] text-[var(--md-on-primary)] active:scale-[0.97]'
                }`}
              >
                {dailyClaimedToday ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t.dailyClaimedToday}
                  </>
                ) : (
                  <>
                    <Gem className="w-3.5 h-3.5" />+{dailyAmount}
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Special Apps List */}
        <div className="p-5 sm:p-6 space-y-3">
          {specialApps.slice(0, 4).map((app) => {
            const price = Math.max(0, Math.floor(app.diamondPrice || 0));
            const isInstalled = Boolean(installedMap[getAppPackageName(app)]);
            const isUnlocked = Boolean(unlockedMap[app.id]) || isInstalled;
            const canAfford = diamonds >= price;

            return (
              <div
                key={app.id}
                onClick={() => {
                  onClose();
                  onInspectApp(app);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onClose();
                    onInspectApp(app);
                  }
                }}
                className="flex items-center gap-3.5 rounded-[22px] bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] p-3.5 transition-colors cursor-pointer"
              >
                <AppIconTile
                  title={app.title}
                  category={app.category}
                  coverUrl={app.coverUrl}
                  coverPreset={app.coverPreset}
                  sizeClass="w-13 h-13"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-display text-sm font-bold text-[var(--md-on-surface)] truncate">
                    {app.title}
                  </p>
                  <p className="text-[11px] text-[var(--md-on-surface-variant)] line-clamp-1">
                    {app.tagline}
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    <M3Badge
                      kind={isUnlocked ? 'unlocked' : 'diamond_price'}
                      label={isUnlocked ? t.unlockedBadge : `${price} ${t.diamonds}`}
                    />
                    <M3Badge kind="size" label={app.fileSize} />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUnlockOrInstallApp(app);
                  }}
                  className={`shrink-0 min-h-[38px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.97] ${
                    isInstalled
                      ? 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)]'
                      : isUnlocked
                      ? 'bg-[var(--md-primary)] hover:bg-[var(--md-primary-hover)] text-[var(--md-on-primary)]'
                      : canAfford
                      ? 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] hover:brightness-95'
                      : 'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {isInstalled ? (
                    t.open
                  ) : isUnlocked ? (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      {t.install}
                    </>
                  ) : (
                    <>
                      <Gem className="w-3.5 h-3.5" />
                      {price}
                    </>
                  )}
                </button>
              </div>
            );
          })}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-5 rounded-full text-xs font-semibold text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] transition-colors"
            >
              {t.maybeLater}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
