import { useEffect, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Download,
  Gem,
  Gift,
  Lock,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  STUDIO_PASS_DIAMOND_PRICE,
  type DiamondClaim,
  type DiamondRankEntry,
  type StoreApp,
  type UserBookmark,
  type UserDownload,
} from '../types.ts';
import {
  DIAMOND_TIERS,
  getDiamondTier,
  getEffectiveDailyBonus,
  getStudioPassDaysRemaining,
  hasClaimedDailyToday,
  isStudioPassActive,
} from '../utils/diamonds.ts';
import { formatDurationRemaining, getNextDailyResetIso } from '../utils/offerCountdown.ts';
import { useLanguage } from '../i18n.tsx';
import { CategoryIconBadge, MetaItem, PassMemberBadge } from './StoreIcons.tsx';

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
  leaderboard: DiamondRankEntry[];
  claimingDaily: boolean;
  onClaimDaily: () => Promise<void>;
  onOpenSpecialOfferPopup?: () => void;
  hasSpecialApps?: boolean;
  isSignedIn: boolean;
  onSignIn: () => void;
  onOpenOffers?: () => void;
  unreadOfferCount?: number;
  passExpiresAt?: string | null;
  passAppCount?: number;
  onOpenStudioPass?: () => void;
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
  leaderboard,
  claimingDaily,
  onClaimDaily,
  onOpenSpecialOfferPopup,
  hasSpecialApps = false,
  isSignedIn,
  onSignIn,
  onOpenOffers,
  unreadOfferCount = 0,
  passExpiresAt = null,
  passAppCount = 0,
  onOpenStudioPass,
}: LibraryDrawerProps) {
  const { t, lang } = useLanguage();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (open) document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  const findApp = (id: string) => apps.find((a) => a.id === id);
  const tier = getDiamondTier(totalEarned);
  const dailyClaimed = isSignedIn && hasClaimedDailyToday(diamondClaims);
  const currentRankEntry = leaderboard.find((e) => e.isCurrentUser);
  const passActive = isSignedIn && isStudioPassActive(passExpiresAt);
  const passDaysLeft = passActive ? getStudioPassDaysRemaining(passExpiresAt) : 0;
  const dailyBonusAmount = getEffectiveDailyBonus(passActive);
  const resetCountdown = formatDurationRemaining(getNextDailyResetIso(nowMs), nowMs, lang);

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
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-semibold opacity-80">{t.diamonds}</p>
                  {currentRankEntry && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--md-surface-container-lowest)]/75 px-2 py-0.5 text-[10.5px] font-bold text-[var(--md-on-surface)] tabular-nums">
                      <Crown className="w-3 h-3 text-amber-500" />#{currentRankEntry.rank}
                    </span>
                  )}
                  {passActive && <PassMemberBadge label="Pass Member" />}
                </div>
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

            {/* Daily +10 Diamonds Claim Card */}
            <div className="rounded-2xl bg-[var(--md-surface-container-lowest)]/80 p-3.5 text-[var(--md-on-surface)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold inline-flex items-center gap-1.5">
                  <span>{t.dailyDiamondsTitle}</span>
                  {passActive && (
                    <span className="rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide">
                      2× Pass
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--md-on-surface-variant)] leading-snug inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>
                    {!isSignedIn
                      ? t.signInToEarnDiamonds
                      : dailyClaimed
                      ? `${t.resetsIn}: ${resetCountdown.label.replace(/^Ends in |^ينتهي خلال /, '')}`
                      : t.dailyDiamondsDesc}
                  </span>
                </p>
              </div>
              {!isSignedIn ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSignIn();
                  }}
                  className="shrink-0 min-h-[36px] px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 bg-[var(--md-primary)] hover:bg-[var(--md-primary-hover)] text-[var(--md-on-primary)] active:scale-[0.97]"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {t.signInGoogle}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={dailyClaimed || claimingDaily}
                  onClick={() => void onClaimDaily()}
                  className={`shrink-0 min-h-[36px] px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all tabular-nums ${
                    dailyClaimed
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-default'
                      : 'bg-[var(--md-primary)] hover:bg-[var(--md-primary-hover)] text-[var(--md-on-primary)] active:scale-[0.97]'
                  }`}
                >
                  {dailyClaimed ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.dailyClaimedToday}
                    </>
                  ) : (
                    <>
                      <Gem className="w-3.5 h-3.5" />+{dailyBonusAmount}
                    </>
                  )}
                </button>
              )}
            </div>

            <p className="text-xs opacity-85 leading-relaxed">{t.diamondsHint}</p>

            {onOpenStudioPass && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStudioPass();
                }}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-[#D91E18] text-white text-xs font-semibold flex items-center justify-between gap-2 shadow-sm hover:brightness-105 active:scale-[0.99] transition"
              >
                <span className="inline-flex items-center gap-2.5 text-left min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                    <Crown className="w-4 h-4 text-white" strokeWidth={2.4} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-bold leading-tight truncate">
                      Studio Store Pass
                    </span>
                    <span className="block text-[10.5px] opacity-90 tabular-nums truncate">
                      {passActive
                        ? `Active · ${passDaysLeft}d left`
                        : `${STUDIO_PASS_DIAMOND_PRICE} Diamonds / mo${passAppCount > 0 ? ` · ${passAppCount} apps` : ''}`}
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 shrink-0 rtl:rotate-180" />
              </button>
            )}

            {hasSpecialApps && onOpenSpecialOfferPopup && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSpecialOfferPopup();
                }}
                className="w-full min-h-[40px] px-4 rounded-full bg-[var(--md-surface-container-lowest)]/75 hover:bg-[var(--md-surface-container-lowest)] text-[var(--md-on-surface)] text-xs font-semibold inline-flex items-center justify-between transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--md-tertiary)]" />
                  <span>{t.specialAppsOfferTitle}</span>
                </span>
                <ChevronRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            )}

            {onOpenOffers && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenOffers();
                }}
                className="w-full min-h-[40px] px-4 rounded-full bg-[var(--md-surface-container-lowest)]/75 hover:bg-[var(--md-surface-container-lowest)] text-[var(--md-on-surface)] text-xs font-semibold inline-flex items-center justify-between transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{t.notificationsAndOffers}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  {unreadOfferCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {unreadOfferCount}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                </span>
              </button>
            )}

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

          {/* Diamonds Ranking System & Collector Leaderboard */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] flex items-center justify-center">
                  <Trophy className="w-4 h-4" strokeWidth={2.2} />
                </span>
                <h3 className="text-sm font-bold text-[var(--md-on-surface)]">
                  {t.diamondsRanking}
                </h3>
              </div>
              {currentRankEntry && (
                <span className="rounded-full bg-[var(--md-surface-container-high)] px-2.5 py-1 text-[11px] font-bold text-[var(--md-on-surface)] tabular-nums">
                  {t.yourRank}: #{currentRankEntry.rank}
                </span>
              )}
            </div>

            {/* 5 Rank Tiers */}
            <div className="grid grid-cols-5 gap-1.5">
              {DIAMOND_TIERS.map((item) => {
                const reached = totalEarned >= item.min;
                const isCurrent = item.name === tier.name;
                return (
                  <div
                    key={item.name}
                    className={`rounded-2xl px-1.5 py-2 text-center border transition-colors ${
                      isCurrent
                        ? 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] border-[var(--md-tertiary)]/50'
                        : reached
                        ? 'bg-[var(--md-surface-container)] text-[var(--md-on-surface)] border-[var(--md-outline-variant)]/40'
                        : 'bg-[var(--md-surface-container)]/50 text-[var(--md-on-surface-variant)] border-transparent opacity-70'
                    }`}
                  >
                    <p className="text-[10.5px] font-bold truncate">
                      {lang === 'ar' ? item.nameAr : item.name}
                    </p>
                    <p className="mt-0.5 text-[10px] font-mono tabular-nums opacity-80">
                      {item.min}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Leaderboard */}
            {leaderboard.length > 0 && (
              <div className="rounded-[22px] bg-[var(--md-surface-container)] divide-y divide-[var(--md-outline-variant)]/25 overflow-hidden">
                {leaderboard.slice(0, 8).map((entry) => {
                  const badgeStyle =
                    entry.rank === 1
                      ? 'bg-amber-500 text-white'
                      : entry.rank === 2
                      ? 'bg-slate-400 text-white'
                      : entry.rank === 3
                      ? 'bg-amber-700 text-white'
                      : 'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)]';
                  return (
                    <div
                      key={entry.uid}
                      className={`px-3.5 py-2.5 flex items-center gap-3 ${
                        entry.isCurrentUser ? 'bg-[var(--md-tertiary-container)]/35' : ''
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums ${badgeStyle}`}
                      >
                        {entry.rank}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[var(--md-on-surface)] truncate">
                          {entry.displayName}
                        </p>
                        <p className="text-[10.5px] text-[var(--md-on-surface-variant)] truncate">
                          {lang === 'ar' ? entry.tierNameAr : entry.tierName}
                        </p>
                      </div>
                      <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold tabular-nums text-[var(--md-tertiary)]">
                        <Gem className="w-3.5 h-3.5" strokeWidth={2.2} />
                        {entry.totalEarned.toLocaleString()}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Diamond Claims */}
          <section className="pt-6 border-t border-[var(--md-outline-variant)]/30">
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
                        {claim.version === 'unlock' || claim.version === 'offer'
                          ? claim.version
                          : `v${claim.version}`}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
                        claim.amount < 0
                          ? 'text-[var(--md-on-surface-variant)]'
                          : 'text-[var(--md-tertiary)]'
                      }`}
                    >
                      <Gem className="w-3.5 h-3.5" strokeWidth={2.2} />
                      {claim.amount >= 0 ? `+${claim.amount}` : claim.amount}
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
                          <MetaItem kind="version" value={`v${bm.version}`} className="text-[11px]" />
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
                          <MetaItem kind="version" value={`v${dl.version}`} className="text-[11px]" />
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
