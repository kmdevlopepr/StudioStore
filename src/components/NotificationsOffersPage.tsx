import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellOff,
  Check,
  CheckCheck,
  Clock,
  Code2,
  EyeOff,
  Gem,
  Gift,
  HardDrive,
  Lock,
  MoreVertical,
  Package,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { DeveloperProfile, OfferBadgeKind, StoreApp, StoreOfferItem, UserOfferState } from '../types.ts';
import { DEFAULT_OFFER_BANNER } from '../data/showcaseOffers.ts';
import { useLanguage } from '../i18n.tsx';
import { resolveImageUrl } from '../utils/imageUrl.ts';
import { evaluateAppAvailability } from '../utils/countryAvailability.ts';
import { getAppPackageName } from '../utils/deviceUpdates.ts';
import { formatDurationRemaining, isOfferExpired } from '../utils/offerCountdown.ts';
import { AppChartRow } from './AppCard.tsx';
import { AppIconTile } from './AppIconTile.tsx';
import { NOTIFICATION_ICON_SRC } from './SplashScreen.tsx';
import type { NavSection } from './Header.tsx';

interface NotificationsOffersPageProps {
  offers: StoreOfferItem[];
  offerStates: Record<string, UserOfferState>;
  apps: StoreApp[];
  installedMap?: Record<string, boolean>;
  userCountry: string;
  isSignedIn: boolean;
  onRequireAuth: () => void;
  initialOfferId?: string | null;
  onClearInitialOffer?: () => void;
  onBack: () => void;
  onMarkRead: (offerId: string, read: boolean) => void;
  onDismiss: (offerId: string, dismissed: boolean) => void;
  onMarkAllRead: () => void;
  onClaimOffer: (offer: StoreOfferItem) => Promise<void> | void;
  onOpenApp: (app: StoreApp) => void;
  onQuickDownload: (app: StoreApp) => void;
  onNavigateSection: (section: NavSection) => void;
  preRegisteredMap?: Record<string, boolean>;
  onTogglePreRegister?: (app: StoreApp) => void;
  pendingDeveloperRequests?: DeveloperProfile[];
  onReviewDeveloperRequests?: () => void;
}

function formatRelativeTime(isoDate: string, lang: 'en' | 'ar'): string {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return lang === 'ar' ? 'الآن' : 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) {
    return lang === 'ar' ? `منذ ${mins} دقيقة` : `${mins} min${mins === 1 ? '' : 's'} ago`;
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return lang === 'ar' ? `منذ ${hours} ساعة` : `${hours} hour${hours === 1 ? '' : 's'} ago`;
  }
  const days = Math.floor(hours / 24);
  if (days < 7) {
    return lang === 'ar' ? `منذ ${days} يوم` : `${days} day${days === 1 ? '' : 's'} ago`;
  }
  const weeks = Math.floor(days / 7);
  if (weeks < 5) {
    return lang === 'ar' ? `منذ ${weeks} أسبوع` : `${weeks} week${weeks === 1 ? '' : 's'} ago`;
  }
  const months = Math.floor(days / 30);
  return lang === 'ar' ? `منذ ${months} شهر` : `${months} month${months === 1 ? '' : 's'} ago`;
}

function OfferLeadingBadge({
  badgeKind,
  linkedApp,
}: {
  badgeKind: OfferBadgeKind;
  linkedApp?: StoreApp;
}) {
  if (linkedApp) {
    return (
      <AppIconTile
        title={linkedApp.title}
        category={linkedApp.category}
        coverUrl={linkedApp.coverUrl}
        coverPreset={linkedApp.coverPreset}
        sizeClass="w-11 h-11 shrink-0"
      />
    );
  }

  const toneStyle =
    badgeKind === 'gift'
      ? 'bg-emerald-500/15 text-emerald-600 dark:bg-emerald-400/18 dark:text-emerald-300'
      : badgeKind === 'diamonds'
      ? 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)]'
      : badgeKind === 'cleanup'
      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
      : badgeKind === 'app'
      ? 'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface)]'
      : 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]';

  const Icon =
    badgeKind === 'gift'
      ? Gift
      : badgeKind === 'diamonds'
      ? Gem
      : badgeKind === 'cleanup'
      ? HardDrive
      : badgeKind === 'app'
      ? Package
      : Sparkles;

  if (badgeKind === 'app' && !linkedApp) {
    return (
      <span className="w-11 h-11 rounded-full bg-[var(--md-surface-container-highest)] ring-1 ring-inset ring-[var(--md-outline-variant)]/30 flex items-center justify-center shrink-0 p-2">
        <img
          src={NOTIFICATION_ICON_SRC}
          alt="Studio Store"
          className="w-full h-full object-contain"
        />
      </span>
    );
  }

  return (
    <span
      className={`w-11 h-11 rounded-full ring-1 ring-inset ring-[var(--md-outline-variant)]/30 flex items-center justify-center shrink-0 ${toneStyle}`}
    >
      <Icon className="w-5 h-5" strokeWidth={2.1} />
    </span>
  );
}

export function NotificationsOffersPage({
  offers,
  offerStates,
  apps,
  installedMap,
  userCountry,
  isSignedIn,
  onRequireAuth,
  initialOfferId,
  onClearInitialOffer,
  onBack,
  onMarkRead,
  onDismiss,
  onMarkAllRead,
  onClaimOffer,
  onOpenApp,
  onQuickDownload,
  onNavigateSection,
  preRegisteredMap,
  onTogglePreRegister,
  pendingDeveloperRequests = [],
  onReviewDeveloperRequests,
}: NotificationsOffersPageProps) {
  const { t, lang } = useLanguage();
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(initialOfferId || null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [termsExpanded, setTermsExpanded] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(
      () => setNowMs(Date.now()),
      selectedOfferId ? 1000 : 15000
    );
    return () => window.clearInterval(id);
  }, [selectedOfferId]);

  useEffect(() => {
    if (initialOfferId) {
      setSelectedOfferId(initialOfferId);
      setTermsExpanded(false);
      setBannerFailed(false);
    }
  }, [initialOfferId]);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuId]);

  const sortedOffers = useMemo(
    () => [...offers].filter((o) => o.enabled).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [offers]
  );

  const visibleOffers = useMemo(
    () => sortedOffers.filter((o) => !offerStates[o.id]?.dismissed),
    [sortedOffers, offerStates]
  );

  const dismissedOffers = useMemo(
    () => sortedOffers.filter((o) => offerStates[o.id]?.dismissed),
    [sortedOffers, offerStates]
  );

  const unreadCount = useMemo(
    () => visibleOffers.filter((o) => !offerStates[o.id]?.read).length,
    [visibleOffers, offerStates]
  );

  const selectedOffer = useMemo(
    () => sortedOffers.find((o) => o.id === selectedOfferId) || null,
    [sortedOffers, selectedOfferId]
  );

  const handleOpenOffer = (offer: StoreOfferItem) => {
    setOpenMenuId(null);
    setTermsExpanded(false);
    setBannerFailed(false);
    setSelectedOfferId(offer.id);
    if (!offerStates[offer.id]?.read) {
      onMarkRead(offer.id, true);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackFromDetail = () => {
    setSelectedOfferId(null);
    setTermsExpanded(false);
    if (onClearInitialOffer) onClearInitialOffer();
  };

  const handleClaim = async (offer: StoreOfferItem) => {
    if (!isSignedIn) {
      onRequireAuth();
      return;
    }
    if (isOfferExpired(offer, nowMs)) return;
    setClaimingId(offer.id);
    try {
      await onClaimOffer(offer);
    } finally {
      setClaimingId(null);
    }
  };

  if (selectedOffer) {
    const state = offerStates[selectedOffer.id];
    const isSaved = Boolean(isSignedIn && state?.saved);
    const countdown = formatDurationRemaining(selectedOffer.endsAt, nowMs, lang);
    const expired = countdown.expired;
    const deadlineText = countdown.hasDeadline ? countdown.label : selectedOffer.endsAtLabel;
    const eligibleIds = Array.from(
      new Set([
        ...(selectedOffer.eligibleAppIds || []),
        ...(selectedOffer.appId ? [selectedOffer.appId] : []),
      ])
    ).filter(Boolean);
    const eligibleApps = eligibleIds
      .map((id) => apps.find((a) => a.id === id))
      .filter((a): a is StoreApp => Boolean(a));
    const bannerSrc = resolveImageUrl(selectedOffer.bannerUrl || DEFAULT_OFFER_BANNER);

    return (
      <div className="min-h-[calc(100dvh-8rem)]">
        {/* Detail Top Bar matching Screenshot 1 */}
        <div className="sticky top-16 z-20 bg-[var(--md-surface)]/95 backdrop-blur-md border-b border-[var(--md-outline-variant)]/30">
          <div className="max-w-4xl px-3 sm:px-6 lg:px-8 h-14 flex items-center gap-2">
            <button
              type="button"
              onClick={handleBackFromDetail}
              aria-label={t.back}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] transition-colors"
            >
              <ArrowLeft className="w-5 h-5 rtl:rotate-180" strokeWidth={2.2} />
            </button>
            <h2 className="font-display text-lg font-semibold text-[var(--md-on-surface)] truncate">
              {selectedOffer.kind === 'notification' ? t.notificationDetails : t.offerDetails}
            </h2>
          </div>
        </div>

        {/* Hero Artwork Banner */}
        <div className="max-w-4xl sm:px-6 lg:px-8 sm:pt-4">
          <div className="relative w-full aspect-[16/9] max-h-[280px] sm:rounded-[28px] overflow-hidden bg-gradient-to-br from-[#DCE4F9] via-[#C6D5FA] to-[#B4C8F8] dark:from-[#1B2542] dark:via-[#233158] dark:to-[#18213B]">
            {!bannerFailed && bannerSrc && (
              <img
                src={bannerSrc}
                alt={selectedOffer.title}
                referrerPolicy="no-referrer"
                onError={() => setBannerFailed(true)}
                className="w-full h-full object-cover object-center"
              />
            )}
          </div>
        </div>

        {/* Offer Content */}
        <div className="max-w-4xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          <div className="space-y-3">
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--md-on-surface)] leading-[1.2]">
              {selectedOffer.title}
            </h1>

            {/* Saved Status + Expiry Line OR Claim CTA */}
            <div className="flex flex-wrap items-center gap-3">
              {isSaved ? (
                <div className="inline-flex flex-wrap items-center gap-2 text-sm font-medium">
                  <span className="inline-flex items-center gap-1.5 text-[var(--md-primary)] font-semibold">
                    <Check className="w-4 h-4" strokeWidth={2.6} />
                    {t.savedOffer}
                  </span>
                  {deadlineText && (
                    <span
                      className={`inline-flex items-center gap-1 tabular-nums ${
                        expired
                          ? 'text-rose-600 dark:text-rose-400 font-semibold'
                          : countdown.urgent
                          ? 'text-amber-600 dark:text-amber-300 font-semibold'
                          : 'text-[var(--md-on-surface-variant)]'
                      }`}
                    >
                      · <Clock className="w-3.5 h-3.5" />
                      {deadlineText}
                    </span>
                  )}
                  {selectedOffer.rewardDiamonds > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--md-tertiary)] tabular-nums">
                      · <Gem className="w-3.5 h-3.5" strokeWidth={2.2} />+
                      {selectedOffer.rewardDiamonds} {t.diamonds}
                    </span>
                  )}
                </div>
              ) : selectedOffer.kind === 'offer' || selectedOffer.rewardDiamonds > 0 ? (
                <div className="flex flex-wrap items-center gap-3">
                  {!isSignedIn ? (
                    <button
                      type="button"
                      onClick={onRequireAuth}
                      className="min-h-[42px] px-5 rounded-full bg-[var(--md-primary)] hover:bg-[var(--md-primary-hover)] text-[var(--md-on-primary)] text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                    >
                      <Lock className="w-4 h-4" strokeWidth={2.2} />
                      {t.signInToClaimOffer}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={expired || claimingId === selectedOffer.id}
                      onClick={() => handleClaim(selectedOffer)}
                      className="min-h-[42px] px-5 rounded-full bg-[var(--md-primary)] hover:bg-[var(--md-primary-hover)] text-[var(--md-on-primary)] text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed"
                    >
                      {expired ? (
                        t.offerExpired
                      ) : selectedOffer.rewardDiamonds > 0 ? (
                        <>
                          <Gem className="w-4 h-4" strokeWidth={2.2} />
                          {t.claimOffer} (+{selectedOffer.rewardDiamonds} {t.diamonds})
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" strokeWidth={2.2} />
                          {t.saveOffer}
                        </>
                      )}
                    </button>
                  )}
                  {deadlineText && (
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
                        expired
                          ? 'text-rose-600 dark:text-rose-400'
                          : countdown.urgent
                          ? 'text-amber-600 dark:text-amber-300'
                          : 'text-[var(--md-on-surface-variant)]'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      {deadlineText}
                    </span>
                  )}
                </div>
              ) : (
                deadlineText && (
                  <p
                    className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
                      expired
                        ? 'text-rose-600 dark:text-rose-400'
                        : countdown.urgent
                        ? 'text-amber-600 dark:text-amber-300'
                        : 'text-[var(--md-on-surface-variant)]'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {deadlineText}
                  </p>
                )
              )}
            </div>

            <p className="text-[14.5px] text-[var(--md-on-surface-variant)] leading-relaxed">
              {selectedOffer.description || selectedOffer.summary}{' '}
              {selectedOffer.terms && (
                <button
                  type="button"
                  onClick={() => setTermsExpanded((prev) => !prev)}
                  className="inline text-[var(--md-primary)] font-medium underline underline-offset-2 hover:opacity-80"
                >
                  {termsExpanded ? t.hideTerms : t.seeTerms}
                </button>
              )}
            </p>

            {termsExpanded && selectedOffer.terms && (
              <div className="rounded-2xl bg-[var(--md-surface-container)] p-4 text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                {selectedOffer.terms}
              </div>
            )}
          </div>

          {selectedOffer.howToUse.length > 0 && (
            <section className="space-y-2.5 pt-2">
              <h2 className="font-display text-[17px] font-bold text-[var(--md-on-surface)]">
                {t.howToUseOffer}
              </h2>
              <ul className="space-y-2 ps-5 list-disc text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                {selectedOffer.howToUse.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </section>
          )}

          {eligibleApps.length > 0 ? (
            <section className="space-y-3 pt-2">
              <h2 className="font-display text-[17px] font-bold text-[var(--md-on-surface)]">
                {t.eligibleApps}
              </h2>
              <div className="space-y-2.5">
                {eligibleApps.map((app, idx) => {
                  const avail = evaluateAppAvailability(app, userCountry, {
                    notAvailable: t.notAvailable,
                    comingSoon: t.comingSoon,
                    notPublishedYet: t.notPublishedYet,
                    notAvailableInCountry: t.notAvailableInCountry,
                  });
                  return (
                    <AppChartRow
                      key={app.id}
                      app={app}
                      rank={idx + 1}
                      onOpen={onOpenApp}
                      onQuickDownload={onQuickDownload}
                      isInstalled={Boolean(installedMap?.[getAppPackageName(app)])}
                      isComingSoon={avail.comingSoon}
                      isPreRegistered={Boolean(preRegisteredMap?.[app.id])}
                      onPreRegister={onTogglePreRegister}
                      unavailableLabel={
                        avail.available || avail.comingSoon ? undefined : avail.badge
                      }
                    />
                  );
                })}
              </div>
            </section>
          ) : (
            selectedOffer.targetSection && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigateSection(selectedOffer.targetSection!)}
                  className="min-h-[42px] px-5 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-sm font-semibold hover:brightness-95 transition-all"
                >
                  {t.openTargetSection}
                </button>
              </div>
            )
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100dvh-8rem)]">
      {/* Feed Header Bar matching Screenshot 2 */}
      <div className="sticky top-16 z-20 bg-[var(--md-surface)]/95 backdrop-blur-md border-b border-[var(--md-outline-variant)]/30">
        <div className="max-w-4xl px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label={t.back}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5 rtl:rotate-180" strokeWidth={2.2} />
            </button>
            <h2 className="font-display text-lg font-semibold text-[var(--md-on-surface)] truncate">
              {t.notificationsAndOffers}
            </h2>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-[var(--md-primary)] hover:bg-[var(--md-primary-container)]/50 transition-colors"
            >
              <CheckCheck className="w-4 h-4" strokeWidth={2.2} />
              <span>{t.markAllRead}</span>
            </button>
          )}
        </div>
      </div>

      {/* Chronological Feed List */}
      <div className="max-w-4xl px-2 sm:px-6 lg:px-8 py-3 space-y-3">
        {pendingDeveloperRequests.length > 0 && (
          <section className="mx-1 sm:mx-0 rounded-3xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/75 dark:bg-amber-950/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Code2 className="w-4.5 h-4.5" strokeWidth={2.2} />
                </span>
                <div>
                  <h3 className="font-display text-sm font-bold text-[var(--md-on-surface)]">
                    Developer Portal Requests ({pendingDeveloperRequests.length})
                  </h3>
                  <p className="text-xs text-[var(--md-on-surface-variant)]">
                    Pending applications waiting for admin review
                  </p>
                </div>
              </div>
              {onReviewDeveloperRequests && (
                <button
                  type="button"
                  onClick={onReviewDeveloperRequests}
                  className="px-4 py-1.5 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-xs font-semibold transition-colors"
                >
                  Review requests
                </button>
              )}
            </div>

            <div className="divide-y divide-amber-200/60 dark:divide-amber-800/40">
              {pendingDeveloperRequests.map((dev) => {
                const rawTs = dev.updatedAt || dev.createdAt;
                const isoTs =
                  typeof rawTs === 'string'
                    ? rawTs
                    : rawTs &&
                      typeof rawTs === 'object' &&
                      'toDate' in rawTs &&
                      typeof (rawTs as { toDate: () => Date }).toDate === 'function'
                    ? (rawTs as { toDate: () => Date }).toDate().toISOString()
                    : '';
                const relativeTime = isoTs ? formatRelativeTime(isoTs, lang) : '';
                return (
                  <button
                    key={dev.uid}
                    type="button"
                    onClick={onReviewDeveloperRequests}
                    className="w-full py-2.5 flex items-start justify-between gap-3 text-start hover:opacity-90 transition-opacity"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                        {dev.studioName || dev.displayName}{' '}
                        <span className="font-normal text-[var(--md-on-surface-variant)]">
                          ({dev.displayName})
                        </span>
                      </p>
                      <p className="text-xs text-[var(--md-on-surface-variant)] truncate">
                        Applied with {dev.email || dev.contactEmail}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-0.5 shrink-0">
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 text-[10px] font-bold uppercase">
                        Pending
                      </span>
                      {relativeTime && (
                        <span className="text-[11px] text-[var(--md-on-surface-variant)]">
                          {relativeTime}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {visibleOffers.length === 0 && pendingDeveloperRequests.length === 0 ? (
          <div className="my-8 mx-2 rounded-[28px] bg-[var(--md-surface-container)] p-10 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] flex items-center justify-center mx-auto">
              <BellOff className="w-6 h-6" strokeWidth={1.9} />
            </div>
            <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
              {t.noNotificationsTitle}
            </h3>
            <p className="text-sm text-[var(--md-on-surface-variant)] max-w-md mx-auto">
              {t.noNotificationsBody}
            </p>
            {dismissedOffers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  dismissedOffers.forEach((o) => onDismiss(o.id, false));
                }}
                className="mt-2 inline-flex items-center gap-2 min-h-[40px] px-5 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] text-xs font-semibold hover:brightness-95"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t.restoreDismissed}
              </button>
            )}
          </div>
        ) : visibleOffers.length > 0 ? (
          <div className="divide-y divide-[var(--md-outline-variant)]/20">
            {visibleOffers.map((offer) => {
              const state = offerStates[offer.id];
              const isRead = Boolean(state?.read);
              const isSaved = Boolean(isSignedIn && state?.saved);
              const isMenuOpen = openMenuId === offer.id;
              const linkedApp = offer.appId ? apps.find((a) => a.id === offer.appId) : undefined;
              const relativeTime = formatRelativeTime(offer.createdAt, lang);
              const countdown = formatDurationRemaining(offer.endsAt, nowMs, lang);
              const expired = countdown.expired;
              const deadlineText = countdown.hasDeadline ? countdown.label : offer.endsAtLabel;

              return (
                <div
                  key={offer.id}
                  className={`relative flex items-start gap-3.5 px-3 sm:px-4 py-4 rounded-2xl transition-colors ${
                    isRead
                      ? 'hover:bg-[var(--md-surface-container)]'
                      : 'bg-[var(--md-primary-container)]/16 hover:bg-[var(--md-primary-container)]/26'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenOffer(offer)}
                    className="flex items-start gap-3.5 flex-1 min-w-0 text-start"
                  >
                    <div className="relative pt-0.5 shrink-0">
                      <OfferLeadingBadge badgeKind={offer.badgeKind} linkedApp={linkedApp} />
                      {!isRead && (
                        <span
                          aria-label={t.newBadge}
                          className="absolute -top-0.5 -end-0.5 w-2.5 h-2.5 rounded-full bg-[var(--md-primary)] ring-2 ring-[var(--md-surface)]"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <p className="font-display text-[15px] font-semibold text-[var(--md-on-surface)] leading-snug">
                          {offer.title}
                        </p>
                        {isSaved && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--md-primary)]">
                            <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                            {t.savedOffer}
                          </span>
                        )}
                      </div>

                      <p className="text-[13px] text-[var(--md-on-surface-variant)] line-clamp-2 leading-relaxed">
                        {offer.summary}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-[var(--md-on-surface-variant)]/85">
                        {relativeTime && <span>{relativeTime}</span>}
                        {deadlineText && (
                          <span
                            className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                              expired
                                ? 'text-rose-600 dark:text-rose-400'
                                : countdown.urgent
                                ? 'text-amber-600 dark:text-amber-300'
                                : ''
                            }`}
                          >
                            · <Clock className="w-3 h-3" />
                            {deadlineText}
                          </span>
                        )}
                        {offer.rewardDiamonds > 0 && !isSaved && !expired && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--md-tertiary)] tabular-nums">
                            · <Gem className="w-3 h-3" strokeWidth={2.2} />+{offer.rewardDiamonds}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Per-item overflow menu trigger */}
                  <div
                    className="relative shrink-0"
                    ref={isMenuOpen ? menuContainerRef : undefined}
                  >
                    <button
                      type="button"
                      aria-label={`Actions for ${offer.title}`}
                      aria-expanded={isMenuOpen}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuId((prev) => (prev === offer.id ? null : offer.id));
                      }}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-highest)] transition-colors"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {isMenuOpen && (
                      <div
                        role="menu"
                        className="absolute end-0 top-10 w-52 rounded-2xl bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/40 shadow-xl py-1.5 z-30 animate-modal-reveal"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleOpenOffer(offer)}
                          className="w-full px-4 py-2.5 text-start text-sm text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)]"
                        >
                          {t.openDetails}
                        </button>
                        {(offer.kind === 'offer' || offer.rewardDiamonds > 0) &&
                          !isSaved &&
                          !expired && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                handleClaim(offer);
                              }}
                              className="w-full px-4 py-2.5 text-start text-sm font-semibold text-[var(--md-primary)] hover:bg-[var(--md-surface-container-highest)] flex items-center gap-2"
                            >
                              {isSignedIn ? (
                                <Gem className="w-4 h-4 shrink-0" />
                              ) : (
                                <Lock className="w-4 h-4 shrink-0" />
                              )}
                              <span>
                                {!isSignedIn
                                  ? t.signInGoogle
                                  : offer.rewardDiamonds > 0
                                  ? `${t.claimOffer} (+${offer.rewardDiamonds})`
                                  : t.saveOffer}
                              </span>
                            </button>
                          )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuId(null);
                            onMarkRead(offer.id, !isRead);
                          }}
                          className="w-full px-4 py-2.5 text-start text-sm text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)]"
                        >
                          {isRead ? t.markAsUnread : t.markAsRead}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuId(null);
                            onDismiss(offer.id, true);
                          }}
                          className="w-full px-4 py-2.5 text-start text-sm text-rose-600 dark:text-rose-400 hover:bg-[var(--md-surface-container-highest)] flex items-center gap-2"
                        >
                          <EyeOff className="w-4 h-4 shrink-0" />
                          <span>{t.dismissOffer}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {visibleOffers.length > 0 && dismissedOffers.length > 0 && (
          <div className="pt-4 text-center">
            <button
              type="button"
              onClick={() => dismissedOffers.forEach((o) => onDismiss(o.id, false))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t.restoreDismissed} ({dismissedOffers.length})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
