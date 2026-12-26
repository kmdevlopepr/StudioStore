import { useEffect } from 'react';
import { Bookmark, ChevronRight, Download, Gem, X } from 'lucide-react';
import {
  CATEGORY_LABELS,
  type DiamondClaim,
  type StoreApp,
  type UserBookmark,
  type UserDownload,
} from '../types.ts';
import { getDiamondTier } from '../utils/diamonds.ts';
import { useLanguage } from '../i18n.tsx';
import { CategoryIconBadge, MetaItem } from './StoreIcons.tsx';

interface LibraryDrawerProps {
  open: boolean;
  onClose: () => void;
  bookmarks: UserBookmark[];
  downloads: UserDownload[];
  apps: StoreApp[];
  onOpenApp: (app: StoreApp) => void;
  diamonds: number;
  totalEarned: number;
  downloadsRewarded: number;
  diamondClaims: DiamondClaim[];
  isSignedIn: boolean;
  onSignIn: () => void;
}

export function LibraryDrawer({
  open,
  onClose,
  bookmarks,
  downloads,
  apps,
  onOpenApp,
  diamonds,
  totalEarned,
  downloadsRewarded,
  diamondClaims,
  isSignedIn,
  onSignIn,
}: LibraryDrawerProps) {
  const { t, lang } = useLanguage();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (open) document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const findApp = (id: string) => apps.find((a) => a.id === id);
  const tier = getDiamondTier(diamonds);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={t.library}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-[var(--md-surface-container-low)] border-s border-[var(--md-outline-variant)]/30 shadow-2xl flex flex-col animate-drawer-slide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-[var(--md-outline-variant)]/30 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
            {t.library}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-7">
          {/* Material Design 3 Diamonds Rewards Card */}
          <section className="rounded-[28px] p-5 bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold opacity-80">{t.diamonds}</p>
                <p className="mt-1 font-display text-4xl font-extrabold tracking-tight tabular-nums leading-none">
                  {diamonds.toLocaleString()}
                </p>
                <p className="mt-1.5 text-xs font-medium opacity-85">
                  {lang === 'ar' ? tier.nameAr : tier.name}
                  {tier.nextMin !== null && (
                    <span className="opacity-75">
                      {' '}
                      · {t.nextTier}: {tier.nextMin.toLocaleString()}
                    </span>
                  )}
                </p>
              </div>
              <span className="w-12 h-12 rounded-2xl bg-[var(--md-surface-container-lowest)]/60 flex items-center justify-center shrink-0">
                <Gem className="w-6 h-6 text-[var(--md-tertiary)]" strokeWidth={2.2} />
              </span>
            </div>

            {/* M3 Linear Progress Indicator */}
            <div className="h-2 w-full rounded-full bg-[var(--md-on-tertiary-container)]/15 overflow-hidden">
              <div
                style={{ width: `${tier.progress}%` }}
                className="h-full rounded-full bg-[var(--md-tertiary)] transition-all duration-300"
              />
            </div>

            <div className="flex items-center justify-between gap-3 text-xs pt-0.5 tabular-nums">
              <span>
                {t.totalEarned}: <strong>{totalEarned.toLocaleString()}</strong>
              </span>
              <span>
                {t.downloadsRewarded}: <strong>{downloadsRewarded}</strong>
              </span>
            </div>

            <p className="text-xs opacity-85 leading-relaxed">{t.diamondsHint}</p>

            {!isSignedIn && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignIn();
                }}
                className="w-full min-h-[40px] px-4 rounded-full bg-[var(--md-on-tertiary-container)] text-[var(--md-tertiary-container)] text-xs font-semibold transition-opacity hover:opacity-90"
              >
                {t.diamondsSignInHint}
              </button>
            )}
          </section>

          {/* Recent Diamond Claims */}
          <section>
            <div className="flex items-center gap-2.5 mb-3">
              <span className="w-8 h-8 rounded-full bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] flex items-center justify-center">
                <Gem className="w-4 h-4" strokeWidth={2.2} />
              </span>
              <h3 className="text-sm font-bold text-[var(--md-on-surface)]">
                {t.diamondsHistory}
              </h3>
            </div>
            {diamondClaims.length === 0 ? (
              <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                {t.diamondsEmpty}
              </p>
            ) : (
              <div className="divide-y divide-[var(--md-outline-variant)]/25">
                {diamondClaims.slice(0, 8).map((claim) => (
                  <div
                    key={claim.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                        {claim.appTitle}
                      </p>
                      <p className="text-xs font-mono text-[var(--md-on-surface-variant)]">
                        v{claim.version}
                      </p>
                    </div>
                    <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold tabular-nums text-[var(--md-tertiary)]">
                      <Gem className="w-3.5 h-3.5" strokeWidth={2.2} />+{claim.amount}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Saved Apps */}
          <section className="pt-6 border-t border-[var(--md-outline-variant)]/30">
            <div className="flex items-center gap-2.5 mb-3">
              <span className="w-8 h-8 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center">
                <Bookmark className="w-4 h-4" strokeWidth={2.2} />
              </span>
              <h3 className="text-sm font-bold text-[var(--md-on-surface)]">
                Saved apps
              </h3>
            </div>
            {bookmarks.length === 0 ? (
              <p className="text-sm text-[var(--md-on-surface-variant)]">
                Save any app, tool, or game to keep quick access to future updates here.
              </p>
            ) : (
              <div className="divide-y divide-[var(--md-outline-variant)]/25">
                {bookmarks.map((bm) => {
                  const target = findApp(bm.appId);
                  return (
                    <button
                      key={bm.appId}
                      type="button"
                      disabled={!target}
                      onClick={() => {
                        if (target) {
                          onOpenApp(target);
                          onClose();
                        }
                      }}
                      className="w-full py-3 flex items-center gap-3 text-start hover:bg-[var(--md-surface-container-high)] rounded-2xl px-2 -mx-2 transition-colors disabled:opacity-50"
                    >
                      <CategoryIconBadge category={bm.category} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                          {bm.appTitle}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2.5 text-xs text-[var(--md-on-surface-variant)]">
                          <span>{CATEGORY_LABELS[bm.category]}</span>
                          <MetaItem kind="version" value={`v${bm.version}`} className="font-mono text-[11px]" />
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[var(--md-primary)] shrink-0 rtl:rotate-180" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Downloads */}
          <section className="pt-6 border-t border-[var(--md-outline-variant)]/30">
            <div className="flex items-center gap-2.5 mb-3">
              <span className="w-8 h-8 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] flex items-center justify-center">
                <Download className="w-4 h-4" strokeWidth={2.2} />
              </span>
              <h3 className="text-sm font-bold text-[var(--md-on-surface)]">
                Recent downloads
              </h3>
            </div>
            {downloads.length === 0 ? (
              <p className="text-sm text-[var(--md-on-surface-variant)]">
                Your downloaded releases will be tracked here automatically.
              </p>
            ) : (
              <div className="divide-y divide-[var(--md-outline-variant)]/25">
                {downloads.map((dl) => {
                  const target = findApp(dl.appId);
                  return (
                    <button
                      key={dl.id}
                      type="button"
                      disabled={!target}
                      onClick={() => {
                        if (target) {
                          onOpenApp(target);
                          onClose();
                        }
                      }}
                      className="w-full py-3 flex items-center gap-3 text-start hover:bg-[var(--md-surface-container-high)] rounded-2xl px-2 -mx-2 transition-colors disabled:opacity-50"
                    >
                      <CategoryIconBadge category={dl.category} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                          {dl.appTitle}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2.5 text-xs text-[var(--md-on-surface-variant)]">
                          <span>{CATEGORY_LABELS[dl.category]}</span>
                          <MetaItem kind="version" value={`v${dl.version}`} className="font-mono text-[11px]" />
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0 rtl:rotate-180" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
