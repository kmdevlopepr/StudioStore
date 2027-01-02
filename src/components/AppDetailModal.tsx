import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Flag,
  Gem,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  REPORT_REASON_LABELS,
  type AppReview,
  type DownloadRecord,
  type Release,
  type ReportReason,
  type StoreApp,
  type StoreUser,
} from '../types.ts';
import {
  deleteAppReview,
  fetchAppReleases,
  fetchAppReviews,
  saveAppReview,
  submitAppReport,
  submitReviewReport,
} from '../services/storeService.ts';
import { getReadableErrorMessage } from '../utils/errors.ts';
import { SHOWCASE_RELEASES } from '../data/showcaseCatalog.ts';
import {
  DownloadMilestoneBadge,
  InstalledMiniIcon,
  M3Badge,
  PassExclusiveBadge,
  PassMemberBadge,
  PegiBadge,
  StarRatingBadge,
  StudioPassBadge,
} from './StoreIcons.tsx';
import { TopCommentsSlider } from './TopCommentsSlider.tsx';
import { getAppDownloadReward } from '../utils/diamonds.ts';
import { AppIconTile } from './AppIconTile.tsx';
import {
  PlayIconProgressRing,
  PlayStatusStrip,
  type PlayInstallState,
} from './PlayInstallProgress.tsx';
import { isSafeGithubUrl } from '../utils/sqlExport.ts';
import { getAppPackageName, type DeviceUpdateMatch } from '../utils/deviceUpdates.ts';
import { evaluateAppAvailability } from '../utils/countryAvailability.ts';
import { resolveImageUrl } from '../utils/imageUrl.ts';
import { extractYouTubeVideoId } from '../utils/youtube.ts';
import { RawYouTubeBackground } from './RawYouTubeBackground.tsx';
import { DeveloperAppsModal } from './DeveloperAppsModal.tsx';
import { useLanguage } from '../i18n.tsx';

interface AppDetailModalProps {
  app: StoreApp | null;
  allApps: StoreApp[];
  onClose: () => void;
  onDownload: (app: StoreApp) => void;
  onCancelDownload?: (record: DownloadRecord) => void;
  activeDownload?: DownloadRecord | null;
  installState?: PlayInstallState | null;
  isBookmarked: boolean;
  onToggleBookmark: (app: StoreApp) => void;
  deviceMatch?: DeviceUpdateMatch;
  isNativeInstalled?: boolean;
  onOpenNativeApp?: (app: StoreApp) => void;
  onUninstallNativeApp?: (app: StoreApp) => void;
  user: StoreUser | null;
  onSignIn: () => void;
  hasEarnedDiamonds?: boolean;
  isUnlocked?: boolean;
  passActive?: boolean;
  passGoldBadge?: boolean;
  passCommentFrame?: boolean;
  onOpenStudioPass?: () => void;
  onSearchTag?: (tag: string) => void;
  onOpenApp?: (app: StoreApp) => void;
  onNotify?: (msg: string, type?: 'info' | 'success' | 'error') => void;
  userCountry?: string;
  autoOpenSeconds?: number | null;
  onStopAutoOpen?: () => void;
  onDisableAutoOpen?: () => void;
  canEdit?: boolean;
  onEditApp?: (app: StoreApp) => void;
  isPreRegistered?: boolean;
  onTogglePreRegister?: (app: StoreApp) => void;
}

export function AppDetailModal({
  app,
  allApps,
  onClose,
  onDownload,
  onCancelDownload,
  activeDownload,
  installState,
  isBookmarked,
  onToggleBookmark,
  deviceMatch,
  isNativeInstalled,
  onOpenNativeApp,
  onUninstallNativeApp,
  user,
  onSignIn,
  hasEarnedDiamonds = false,
  isUnlocked = false,
  passActive = false,
  passGoldBadge = true,
  passCommentFrame = true,
  onOpenStudioPass,
  onSearchTag,
  onOpenApp,
  onNotify,
  userCountry = '',
  autoOpenSeconds = null,
  onStopAutoOpen,
  onDisableAutoOpen,
  canEdit = false,
  onEditApp,
  isPreRegistered = false,
  onTogglePreRegister,
}: AppDetailModalProps) {
  const { t } = useLanguage();
  const [releases, setReleases] = useState<Release[]>([]);
  const [loadingReleases, setLoadingReleases] = useState(false);
  const [reviews, setReviews] = useState<AppReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [copiedSha, setCopiedSha] = useState(false);

  // Screenshot lightbox
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  // Review form
  const [editingReview, setEditingReview] = useState(false);
  const [draftRating, setDraftRating] = useState(5);
  const [draftComment, setDraftComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Report modal (app OR individual review)
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTargetReview, setReportTargetReview] = useState<AppReview | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>('suspicious_behavior');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [promoImgFailed, setPromoImgFailed] = useState(false);
  const [reviewsLoadFailed, setReviewsLoadFailed] = useState(false);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const [failedShots, setFailedShots] = useState<Record<number, boolean>>({});
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [failedHeroUrls, setFailedHeroUrls] = useState<Record<string, boolean>>({});
  const [developerModalOpen, setDeveloperModalOpen] = useState(false);

  const loadReviews = (targetApp: StoreApp, isActive?: () => boolean) => {
    if (targetApp.isSamplePreview) {
      setReviews([]);
      setReviewsLoadFailed(false);
      setLoadingReviews(false);
      return;
    }
    setLoadingReviews(true);
    setReviewsLoadFailed(false);
    fetchAppReviews(targetApp.id)
      .then((list) => {
        if (!isActive || isActive()) setReviews(list);
      })
      .catch(() => {
        if (!isActive || isActive()) {
          setReviews([]);
          setReviewsLoadFailed(true);
        }
      })
      .finally(() => {
        if (!isActive || isActive()) setLoadingReviews(false);
      });
  };

  useEffect(() => {
    if (!app) return;
    let active = true;
    setLightboxIdx(null);
    setEditingReview(false);
    setReviewError(null);
    setReportOpen(false);
    setReportTargetReview(null);
    setReportSuccess(false);
    setReportError(null);
    setPromoImgFailed(false);
    setFailedAvatars({});
    setFailedShots({});
    setHeroSlideIdx(0);
    setFailedHeroUrls({});

    if (app.isSamplePreview) {
      setReleases(SHOWCASE_RELEASES[app.id] || []);
      setLoadingReleases(false);
    } else {
      setLoadingReleases(true);
      fetchAppReleases(app.id)
        .then((list) => {
          if (active) setReleases(list);
        })
        .catch(() => {
          if (active) setReleases([]);
        })
        .finally(() => {
          if (active) setLoadingReleases(false);
        });
    }

    loadReviews(app, () => active);

    return () => {
      active = false;
    };
  }, [app]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (lightboxIdx !== null) setLightboxIdx(null);
        else if (reportOpen) setReportOpen(false);
        else onClose();
      }
    }
    if (app) {
      document.addEventListener('keydown', onKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [app, lightboxIdx, reportOpen, onClose]);

  const myReview = useMemo(
    () => (user ? reviews.find((r) => r.userId === user.uid) || null : null),
    [reviews, user]
  );

  const ratingStats = useMemo(() => {
    const counts = [0, 0, 0, 0, 0]; // index 0 -> 1 star, index 4 -> 5 stars
    let sum = 0;
    for (const r of reviews) {
      const idx = Math.max(1, Math.min(5, Math.round(r.rating))) - 1;
      counts[idx] += 1;
      sum += idx + 1;
    }
    const total = reviews.length;
    const avg = total > 0 ? sum / total : 0;
    return { avg, total, counts };
  }, [reviews]);

  const orderedReviews = useMemo(
    () =>
      [...reviews].sort((a, b) => {
        const aPass = Boolean(a.isPassSubscriber || (user && a.userId === user.uid && passActive));
        const bPass = Boolean(b.isPassSubscriber || (user && b.userId === user.uid && passActive));
        if (aPass !== bPass) return bPass ? 1 : -1;
        return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
      }),
    [reviews, user, passActive]
  );

  const topAppReviews = useMemo(
    () =>
      [...reviews]
        .filter((r) => (r.comment || '').trim().length > 0)
        .sort((a, b) => {
          const aPass = Boolean(a.isPassSubscriber || (user && a.userId === user.uid && passActive));
          const bPass = Boolean(b.isPassSubscriber || (user && b.userId === user.uid && passActive));
          if (aPass !== bPass) return bPass ? 1 : -1;
          return b.rating - a.rating || (b.comment || '').length - (a.comment || '').length;
        })
        .slice(0, 8),
    [reviews, user, passActive]
  );

  const relatedApps = useMemo(() => {
    if (!app) return [];
    const appTags = new Set(app.tags || []);
    return allApps
      .filter((a) => a.id !== app.id && a.status === 'published')
      .map((candidate) => {
        let score = 0;
        if (candidate.category === app.category) score += 2;
        if (candidate.authorName === app.authorName) score += 1;
        for (const tg of candidate.tags || []) {
          if (appTags.has(tg)) score += 1;
        }
        return { app: candidate, score };
      })
      .sort((a, b) => b.score - a.score || b.app.downloadCount - a.app.downloadCount)
      .slice(0, 6)
      .map((x) => x.app);
  }, [app, allApps]);

  const promoVideoId = useMemo(
    () => (app ? extractYouTubeVideoId(app.promoVideoUrl) : null),
    [app]
  );

  const heroSlides = useMemo(() => {
    if (!app) return [] as { url: string; screenshotIdx: number | null }[];
    const list: { url: string; screenshotIdx: number | null }[] = [];
    const seen = new Set<string>();
    const addSlide = (raw: string | undefined, screenshotIdx: number | null) => {
      const trimmed = (raw || '').trim();
      if (!trimmed || seen.has(trimmed) || failedHeroUrls[trimmed]) return;
      seen.add(trimmed);
      list.push({ url: trimmed, screenshotIdx });
    };
    if (!promoImgFailed && app.featuredBgUrl) {
      addSlide(app.featuredBgUrl, null);
    }
    (app.screenshots || []).forEach((shot, idx) => {
      addSlide(shot, idx);
    });
    return list;
  }, [app, promoImgFailed, failedHeroUrls]);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % heroSlides.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [heroSlides.length]);

  useEffect(() => {
    if (heroSlideIdx >= heroSlides.length) {
      setHeroSlideIdx(0);
    }
  }, [heroSlideIdx, heroSlides.length]);

  if (!app) return null;

  const screenshots = (app.screenshots || []).filter(Boolean);
  const tags = (app.tags || []).filter(Boolean);
  const ageLabel =
    app.ageRatingValue && app.ageRatingValue !== 'Unrated'
      ? `${app.ageRatingSystem || 'PEGI'} ${app.ageRatingValue}`
      : 'Unrated';

  const hasUpdate = deviceMatch?.status === 'update_available';
  const isUpToDate =
    deviceMatch?.status === 'up_to_date' || deviceMatch?.status === 'ahead';
  const pkgName = getAppPackageName(app);
  const isInstalledOnDevice = Boolean(isNativeInstalled || deviceMatch);
  const diamondPrice = Math.max(0, Math.floor(app.diamondPrice || 0));
  const customDownloadReward = Math.max(0, Math.floor(app.downloadRewardDiamonds || 0));
  const downloadReward = getAppDownloadReward(app, passActive);
  const includedByPass = Boolean((app.inStudioPass || app.passExclusive) && passActive);
  const isPassExclusiveLocked = Boolean(app.passExclusive && !passActive && !isInstalledOnDevice);
  const effectivelyUnlocked = isUnlocked || includedByPass;
  const requiresDiamondUnlock =
    !isPassExclusiveLocked && diamondPrice > 0 && !effectivelyUnlocked && !isInstalledOnDevice;
  const availability = evaluateAppAvailability(app, userCountry, {
    notAvailable: t.notAvailable,
    comingSoon: t.comingSoon,
    notPublishedYet: t.notPublishedYet,
    notAvailableInCountry: t.notAvailableInCountry,
  });

  const handleSaveReview = async () => {
    if (!user) {
      onSignIn();
      return;
    }
    if (app.isSamplePreview) {
      setReviewError('Reviews are saved for catalog listings published in the live store.');
      return;
    }
    setSavingReview(true);
    setReviewError(null);
    try {
      await saveAppReview(app.id, user, draftRating, draftComment, passActive);
      const updated = await fetchAppReviews(app.id);
      setReviews(updated);
      setReviewsLoadFailed(false);
      setEditingReview(false);
      onNotify?.('Your review has been saved.', 'success');
    } catch (err) {
      setReviewError(
        getReadableErrorMessage(err, 'Could not save your review. Please try again.')
      );
    } finally {
      setSavingReview(false);
    }
  };

  const handleDeleteReview = async () => {
    if (!user || !myReview) return;
    setSavingReview(true);
    setReviewError(null);
    try {
      await deleteAppReview(app.id, user.uid);
      setReviews((prev) => prev.filter((r) => r.userId !== user.uid));
      setEditingReview(false);
      onNotify?.('Review deleted.', 'info');
    } catch (err) {
      setReviewError(
        getReadableErrorMessage(err, 'Could not delete your review. Please try again.')
      );
    } finally {
      setSavingReview(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!user) {
      onSignIn();
      return;
    }
    setSubmittingReport(true);
    setReportError(null);
    try {
      if (reportTargetReview) {
        await submitReviewReport(app, reportTargetReview, user, reportDetails);
      } else {
        await submitAppReport(app, user, reportReason, reportDetails);
      }
      setReportSuccess(true);
      setReportDetails('');
      onNotify?.('Report submitted to moderators.', 'success');
    } catch (err) {
      const msg = getReadableErrorMessage(err, 'Could not submit report. Please try again.');
      setReportError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setSubmittingReport(false);
    }
  };

  const copySha = async () => {
    if (!app.sha256) return;
    try {
      await navigator.clipboard.writeText(app.sha256);
      setCopiedSha(true);
      window.setTimeout(() => setCopiedSha(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const isDownloading =
    activeDownload?.status === 'downloading' || activeDownload?.status === 'paused';
  const effectiveInstallState: PlayInstallState =
    installState && installState.phase !== 'idle'
      ? {
          ...installState,
          downloadedBytes: installState.downloadedBytes ?? activeDownload?.downloadedBytes,
          totalBytes: installState.totalBytes ?? activeDownload?.totalBytes,
          speedBps: installState.speedBps ?? activeDownload?.speedBps,
          etaSeconds:
            installState.etaSeconds !== undefined
              ? installState.etaSeconds
              : activeDownload?.etaSeconds,
        }
      : isDownloading
      ? {
          phase: 'downloading',
          progress: activeDownload?.progress ?? 0,
          downloadedBytes: activeDownload?.downloadedBytes,
          totalBytes: activeDownload?.totalBytes,
          speedBps: activeDownload?.speedBps,
          etaSeconds: activeDownload?.etaSeconds,
        }
      : { phase: 'idle', progress: 0 };
  const isInstalling = effectiveInstallState.phase === 'installing';
  const isJustInstalled = effectiveInstallState.phase === 'installed';
  const isBusyInstall = effectiveInstallState.phase === 'downloading' || isInstalling;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[var(--md-surface)] animate-modal-reveal"
      role="dialog"
      aria-modal="true"
      aria-label={app.title}
    >
      {/* Top Sticky App Bar */}
      <header className="sticky top-0 z-20 flex min-h-[calc(env(safe-area-inset-top,0px)+74px)] items-center justify-between gap-3 border-b border-[var(--md-outline-variant)]/25 bg-[var(--md-surface)]/92 px-3 pt-[calc(env(safe-area-inset-top,0px)+14px)] pb-2.5 backdrop-blur-md sm:px-6">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-[var(--md-on-surface)] transition hover:bg-[var(--md-surface-container-high)]"
        >
          <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
          <span className="hidden sm:inline">{t.back}</span>
        </button>

        <span className="truncate text-sm font-semibold text-[var(--md-on-surface)]">
          {app.title}
        </span>

        <div className="flex items-center gap-1.5">
          {Boolean(user && canEdit && onEditApp && !app.isSamplePreview) && (
            <button
              type="button"
              onClick={() => onEditApp?.(app)}
              aria-label={`Edit ${app.title}`}
              title={`Edit ${app.title}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-primary-container)] px-3.5 text-xs font-semibold text-[var(--md-on-primary-container)] transition hover:brightness-95 active:scale-[0.97]"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleBookmark(app)}
            aria-label={isBookmarked ? t.saved : t.save}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition ${
              isBookmarked
                ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
            }`}
          >
            <Bookmark className="h-5 w-5" fill={isBookmarked ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!user) {
                onSignIn();
                return;
              }
              setReportTargetReview(null);
              setReportSuccess(false);
              setReportError(null);
              setReportOpen(true);
            }}
            aria-label={t.reportApp}
            title={t.reportApp}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--md-on-surface-variant)] transition hover:bg-rose-100 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
          >
            <Flag className="h-4.5 w-4.5" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 pb-16">
        {/* Full-Bleed Hero Header with Raw YouTube Background Video & Image Fallback */}
        <section className="relative -mx-4 -mt-6 overflow-hidden sm:mx-0 sm:mt-0 sm:rounded-[28px] shadow-xl ring-1 ring-black/10 dark:ring-white/10">
          <RawYouTubeBackground
            videoId={promoVideoId}
            fallbackImageUrl={heroSlides[0]?.url || app.featuredBgUrl || null}
            fallbackBlurImageUrl={app.coverUrl || null}
            gradientClass={
              app.featuredGradient ||
              (app.category === 'tools'
                ? 'from-[#0F172A] via-[#1E293B] to-[#334155]'
                : app.category === 'games'
                ? 'from-[#7C2D12] via-[#B45309] to-[#451A03]'
                : 'from-[#9E1410] via-[#B81D18] to-[#3F0B09]')
            }
            alt={app.title}
            autoplayWithSound={true}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0F13] via-[#0D0F13]/72 to-[#0D0F13]/25"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0D0F13]/55 via-transparent to-transparent"
          />

          <div className="relative z-10 flex flex-col gap-5 px-5 pb-6 pt-20 sm:flex-row sm:items-end sm:px-7 sm:pb-7 sm:pt-28">
            <div className="relative shrink-0 self-start sm:self-end drop-shadow-2xl">
              <PlayIconProgressRing
                phase={effectiveInstallState.phase}
                progress={effectiveInstallState.progress}
                isUpdate={hasUpdate}
              >
                <AppIconTile
                  title={app.title}
                  category={app.category}
                  coverUrl={app.coverUrl}
                  coverPreset={app.coverPreset}
                  sizeClass="w-20 h-20 sm:w-24 sm:h-24 ring-2 ring-white/25 shadow-2xl"
                />
              </PlayIconProgressRing>
              {(isInstalledOnDevice || isJustInstalled) && (
                <InstalledMiniIcon
                  size="lg"
                  className="pointer-events-none absolute -bottom-1 -end-1 ring-2 ring-white shadow-lg"
                />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h1 className="font-display text-2xl font-bold tracking-tight text-white drop-shadow-sm sm:text-3xl">
                {app.title}
              </h1>
              <button
                type="button"
                onClick={() => setDeveloperModalOpen(true)}
                className="mt-1 text-sm font-semibold text-[#FF8A80] hover:underline text-left transition"
              >
                {app.authorName}
              </button>
              <p className="mt-1.5 text-sm text-white/85">
                {app.tagline}
              </p>

              {/* Material Design 3 Tonal Badges */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {app.passExclusive ? (
                  onOpenStudioPass ? (
                    <button
                      type="button"
                      onClick={onOpenStudioPass}
                      className="transition hover:brightness-105 active:scale-[0.98]"
                    >
                      <PassExclusiveBadge label="Subscribers Only" size="sm" />
                    </button>
                  ) : (
                    <PassExclusiveBadge label="Subscribers Only" size="sm" />
                  )
                ) : (
                  app.inStudioPass &&
                  (onOpenStudioPass ? (
                    <button
                      type="button"
                      onClick={onOpenStudioPass}
                      className="transition hover:brightness-105 active:scale-[0.98]"
                    >
                      <StudioPassBadge label="Studio Pass" size="sm" />
                    </button>
                  ) : (
                    <StudioPassBadge label="Studio Pass" size="sm" />
                  ))
                )}
                {!availability.available && (
                  <M3Badge kind="unavailable" label={availability.badge} />
                )}
                {availability.available && hasUpdate && (
                  <M3Badge kind="update" label={t.updateAvailable} />
                )}
                {availability.available && !hasUpdate && isUpToDate && (
                  <M3Badge kind="installed" label={t.installedBadge} />
                )}
                {diamondPrice > 0 && (
                  <M3Badge
                    kind={effectivelyUnlocked || isInstalledOnDevice ? 'unlocked' : 'diamond_price'}
                    label={
                      includedByPass
                        ? 'Included in Pass'
                        : effectivelyUnlocked || isInstalledOnDevice
                        ? t.unlockedBadge
                        : `${diamondPrice} ${t.diamonds}`
                    }
                  />
                )}
                {customDownloadReward > 0 && availability.available && (
                  <M3Badge
                    kind={hasEarnedDiamonds ? 'unlocked' : 'reward_diamonds'}
                    label={
                      hasEarnedDiamonds
                        ? t.rewardClaimed
                        : `${t.bonusRewardLabel} +${downloadReward.toLocaleString()}`
                    }
                  />
                )}
                <PegiBadge system={app.ageRatingSystem} value={app.ageRatingValue} size="sm" />
                <M3Badge kind="version" label={`v${app.currentVersion}`} />
                <M3Badge kind="size" label={app.fileSize} />
                <DownloadMilestoneBadge count={app.downloadCount} size="sm" />
                {ratingStats.total > 0 && (
                  <StarRatingBadge
                    rating={ratingStats.avg}
                    reviewCount={ratingStats.total}
                    size="sm"
                  />
                )}
              </div>

              {/* Primary Actions */}
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {!availability.available ? (
                  availability.comingSoon ? (
                    <button
                      type="button"
                      onClick={() => onTogglePreRegister?.(app)}
                      className={`inline-flex h-11 min-w-[175px] items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold shadow-lg transition active:scale-[0.98] ${
                        isPreRegistered
                          ? 'bg-emerald-600/90 text-white hover:bg-emerald-600'
                          : 'bg-sky-600 text-white hover:bg-sky-700'
                      }`}
                    >
                      {isPreRegistered ? (
                        <Check className="h-4 w-4" strokeWidth={2.5} />
                      ) : (
                        <Bell className="h-4 w-4" />
                      )}
                      {isPreRegistered ? t.preRegistered : t.preRegister}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex h-11 min-w-[170px] cursor-not-allowed items-center justify-center gap-2 rounded-full bg-white/15 backdrop-blur-md px-6 text-sm font-semibold text-white/80"
                    >
                      {availability.badge}
                    </button>
                  )
                ) : isInstalling ? (
                  <button
                    type="button"
                    disabled
                    className="inline-flex h-11 min-w-[160px] cursor-wait items-center justify-center gap-2 rounded-full bg-emerald-600/90 px-6 text-sm font-semibold text-white"
                  >
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {hasUpdate ? 'Updating…' : 'Installing…'}
                  </button>
                ) : effectiveInstallState.phase === 'downloading' ? (
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      disabled
                      className={`inline-flex h-11 min-w-[150px] items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white tabular-nums ${
                        hasUpdate ? 'bg-[#00658E]' : 'bg-[#D91E18]'
                      }`}
                    >
                      {Math.round(effectiveInstallState.progress)}%
                    </button>
                    {activeDownload && onCancelDownload && (
                      <button
                        type="button"
                        onClick={() => onCancelDownload(activeDownload)}
                        className="inline-flex h-11 items-center justify-center rounded-full border border-white/35 bg-black/35 backdrop-blur-md px-5 text-sm font-semibold text-white transition hover:bg-black/55"
                      >
                        {t.cancel}
                      </button>
                    )}
                  </div>
                ) : (isInstalledOnDevice || isJustInstalled) && !hasUpdate && onOpenNativeApp ? (
                  <div className="inline-flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenNativeApp(app)}
                      className={`inline-flex h-11 min-w-[140px] items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 text-sm font-semibold text-white shadow-lg transition hover:bg-emerald-700 active:scale-[0.98] ${
                        isJustInstalled ? 'animate-play-check-pop' : ''
                      }`}
                    >
                      {isJustInstalled && <Check className="h-4 w-4" strokeWidth={2.8} />}
                      {t.open}
                    </button>
                    {onUninstallNativeApp && (
                      <button
                        type="button"
                        onClick={() => onUninstallNativeApp(app)}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-rose-400/50 bg-rose-600/20 backdrop-blur-md px-5 text-sm font-semibold text-rose-100 shadow-lg transition hover:bg-rose-600/35 active:scale-[0.98]"
                      >
                        <Trash2 className="h-4 w-4" />
                        {t.uninstall}
                      </button>
                    )}
                  </div>
                ) : isJustInstalled ? (
                  <button
                    type="button"
                    onClick={() => onDownload(app)}
                    className="inline-flex h-11 min-w-[150px] items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 text-sm font-semibold text-white shadow-lg transition hover:bg-emerald-700 animate-play-check-pop"
                  >
                    <Check className="h-4 w-4" strokeWidth={2.8} />
                    {t.latest}
                  </button>
                ) : isPassExclusiveLocked ? (
                  <button
                    type="button"
                    onClick={() => (onOpenStudioPass ? onOpenStudioPass() : onDownload(app))}
                    className="inline-flex h-11 min-w-[190px] items-center justify-center gap-2 rounded-full bg-gradient-to-r from-purple-700 via-fuchsia-600 to-amber-500 text-white px-6 text-sm font-bold shadow-lg transition hover:brightness-105 active:scale-[0.98]"
                  >
                    <Crown className="h-4 w-4" />
                    Unlock with Studio Pass
                  </button>
                ) : requiresDiamondUnlock ? (
                  <button
                    type="button"
                    onClick={() => onDownload(app)}
                    className="inline-flex h-11 min-w-[170px] items-center justify-center gap-2 rounded-full bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] px-6 text-sm font-semibold shadow-lg transition hover:brightness-95 active:scale-[0.98]"
                  >
                    <Gem className="h-4 w-4" />
                    {t.unlockWithDiamonds} · {diamondPrice} {t.diamonds}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onDownload(app)}
                    className="inline-flex h-11 min-w-[150px] items-center justify-center gap-2 rounded-full bg-[#D91E18] px-6 text-sm font-semibold text-white shadow-lg transition hover:bg-[#B81D18] active:scale-[0.98]"
                  >
                    {hasUpdate ? (
                      <>
                        <RefreshCw className="h-4 w-4" />
                        {t.update}
                      </>
                    ) : isUpToDate ? (
                      <>
                        <Check className="h-4 w-4" />
                        {t.latest}
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4" />
                        {t.install}
                      </>
                    )}
                  </button>
                )}

                {app.githubRepoUrl && isSafeGithubUrl(app.githubRepoUrl) && !isBusyInstall && (
                  <a
                    href={app.githubRepoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-white/15 backdrop-blur-md px-5 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/25"
                  >
                    <ExternalLink className="h-4 w-4" />
                    {t.source}
                  </a>
                )}

                {availability.available && diamondPrice === 0 && !isPassExclusiveLocked && !hasEarnedDiamonds && !isBusyInstall && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold tabular-nums backdrop-blur-md ${
                      customDownloadReward > 0
                        ? 'bg-amber-400/25 text-amber-100 ring-1 ring-amber-300/35'
                        : 'bg-[#D91E18]/30 text-white ring-1 ring-white/20'
                    }`}
                  >
                    <Gem className="h-3.5 w-3.5" />+{downloadReward.toLocaleString()}
                    {passActive && (
                      <span className="ms-0.5 rounded-full bg-amber-300/90 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950 leading-none">
                        1.5×
                      </span>
                    )}
                  </span>
                )}
              </div>

              {!availability.available && (
                <p
                  className={`mt-3 max-w-md rounded-2xl border backdrop-blur-md px-4 py-2.5 text-xs font-medium ${
                    availability.comingSoon
                      ? 'border-sky-300/40 bg-sky-950/60 text-sky-100'
                      : 'border-amber-300/40 bg-amber-950/60 text-amber-100'
                  }`}
                >
                  {availability.comingSoon && isPreRegistered
                    ? `${t.preRegistered} · ${t.preRegisteredAutoHint}`
                    : availability.message}
                </p>
              )}

              {autoOpenSeconds !== null && autoOpenSeconds > 0 && onOpenNativeApp && (
                <div className="mt-3 rounded-2xl border border-emerald-400/40 bg-emerald-950/75 backdrop-blur-md px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-emerald-100 tabular-nums">
                      Opening {app.title} in {autoOpenSeconds}…
                    </p>
                    {onDisableAutoOpen && (
                      <button
                        type="button"
                        onClick={onDisableAutoOpen}
                        className="mt-0.5 text-[11px] font-semibold text-emerald-200/85 underline hover:text-white"
                      >
                        Don&apos;t auto-open after install
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onStopAutoOpen && (
                      <button
                        type="button"
                        onClick={onStopAutoOpen}
                        className="h-9 rounded-full border border-emerald-400/40 bg-black/30 px-4 text-xs font-semibold text-emerald-100 hover:bg-emerald-900/60 transition"
                      >
                        Stop
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onStopAutoOpen?.();
                        onOpenNativeApp(app);
                      }}
                      className="h-9 rounded-full bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                    >
                      {t.open}
                    </button>
                  </div>
                </div>
              )}

              <PlayStatusStrip
                state={effectiveInstallState}
                isUpdate={hasUpdate}
                fileSize={app.fileSize}
              />
            </div>
          </div>
        </section>

        {/* Promotional Artwork & Screenshots Slider (when images exist) */}
        {heroSlides.length > 0 && (
        <section
          className={`relative aspect-[16/9] w-full overflow-hidden rounded-[24px] bg-gradient-to-br ${
            app.featuredGradient ||
            (app.category === 'tools'
              ? 'from-[#0F172A] via-[#1E293B] to-[#334155]'
              : app.category === 'games'
              ? 'from-[#7C2D12] via-[#B45309] to-[#451A03]'
              : 'from-[#9E1410] via-[#B81D18] to-[#3F0B09]')
          } ring-1 ring-black/5 dark:ring-white/10`}
        >
          {heroSlides.map((slide, idx) => {
                const isActive = idx === heroSlideIdx;
                return (
                  <button
                    key={`${slide.url.slice(0, 28)}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (slide.screenshotIdx !== null) {
                        setLightboxIdx(slide.screenshotIdx);
                      }
                    }}
                    aria-label={
                      slide.screenshotIdx !== null
                        ? `View screenshot ${slide.screenshotIdx + 1}`
                        : `${app.title} promotional artwork`
                    }
                    className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${
                      isActive ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
                    } ${slide.screenshotIdx !== null ? 'cursor-zoom-in' : 'cursor-default'}`}
                  >
                    <img
                      src={resolveImageUrl(slide.url)}
                      alt={`${app.title} preview ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      onError={() => {
                        if (slide.screenshotIdx === null) {
                          setPromoImgFailed(true);
                        }
                        setFailedHeroUrls((prev) => ({ ...prev, [slide.url]: true }));
                      }}
                      className="h-full w-full object-cover object-center"
                    />
                  </button>
                );
              })}
              {heroSlides.length > 1 && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center justify-center gap-1.5 bg-gradient-to-t from-black/45 via-black/15 to-transparent pb-3 pt-6">
                  {heroSlides.map((slide, idx) => (
                    <button
                      key={`dot-${slide.url.slice(0, 20)}-${idx}`}
                      type="button"
                      onClick={() => setHeroSlideIdx(idx)}
                      aria-label={`Show preview slide ${idx + 1}`}
                      className={`pointer-events-auto h-1.5 rounded-full transition-all duration-300 ${
                        idx === heroSlideIdx
                          ? 'w-6 bg-white'
                          : 'w-1.5 bg-white/55 hover:bg-white/80'
                      }`}
                    />
                  ))}
            </div>
          )}
        </section>
        )}

        {/* Key Stats Strip */}
        <section className="grid grid-cols-2 divide-x divide-[var(--md-outline-variant)]/30 overflow-hidden rounded-[22px] bg-[var(--md-surface-container)] sm:grid-cols-4 rtl:divide-x-reverse">
          <div className="flex flex-col items-center justify-center px-3 py-4 text-center">
            <div className="flex items-center gap-1 text-base font-bold text-[var(--md-on-surface)]">
              <span>{ratingStats.total > 0 ? ratingStats.avg.toFixed(1) : '—'}</span>
              <Star className="h-4 w-4 text-amber-500" fill="currentColor" />
            </div>
            <span className="mt-0.5 text-[11px] text-[var(--md-on-surface-variant)]">
              {ratingStats.total} {ratingStats.total === 1 ? 'review' : 'reviews'}
            </span>
          </div>
          <div className="flex flex-col items-center justify-center px-3 py-4 text-center">
            <DownloadMilestoneBadge count={app.downloadCount} size="lg" />
            <span className="mt-1.5 text-[11px] text-[var(--md-on-surface-variant)]">
              {t.completedCount}
            </span>
          </div>
          <div className="flex flex-col items-center justify-center border-t border-[var(--md-outline-variant)]/30 px-3 py-4 text-center sm:border-t-0">
            <PegiBadge system={app.ageRatingSystem} value={app.ageRatingValue} size="lg" />
            <span className="mt-1.5 text-[11px] text-[var(--md-on-surface-variant)]">
              {ageLabel}
            </span>
          </div>
          <div className="flex flex-col items-center justify-center border-t border-[var(--md-outline-variant)]/30 px-3 py-4 text-center sm:border-t-0">
            <span className="text-base font-bold text-[var(--md-on-surface)] font-sans tabular-nums">
              {app.fileSize}
            </span>
            <span className="mt-0.5 text-[11px] text-[var(--md-on-surface-variant)]">
              v{app.currentVersion}
            </span>
          </div>
        </section>

        {/* Screenshot Gallery */}
        {screenshots.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-bold text-[var(--md-on-surface)]">{t.screenshots}</h2>
            <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar snap-x snap-mandatory">
              {screenshots.map((shot, idx) =>
                failedShots[idx] ? null : (
                  <button
                    key={`${shot.slice(0, 24)}-${idx}`}
                    type="button"
                    onClick={() => setLightboxIdx(idx)}
                    className="group relative h-52 sm:h-64 w-auto min-w-[240px] shrink-0 snap-start overflow-hidden rounded-[20px] bg-[var(--md-surface-container-high)] ring-1 ring-black/5 dark:ring-white/10"
                  >
                    <img
                      src={resolveImageUrl(shot)}
                      alt={`${app.title} screenshot ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedShots((prev) => ({ ...prev, [idx]: true }))}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </button>
                )
              )}
            </div>
          </section>
        )}

        {/* What's New */}
        {app.changelog && (
          <section className="rounded-[24px] bg-[var(--md-surface-container)] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--md-on-surface)]">{t.whatsNew}</h2>
              <span className="font-sans tabular-nums text-xs font-medium text-[var(--md-on-surface-variant)]">
                {app.releaseDate}
              </span>
            </div>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--md-on-surface-variant)]">
              {app.changelog}
            </p>
          </section>
        )}

        {/* About this app & Tags */}
        <section className="rounded-[24px] bg-[var(--md-surface-container)] p-5 space-y-4">
          <h2 className="text-base font-bold text-[var(--md-on-surface)]">{t.aboutThis}</h2>
          <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--md-on-surface-variant)]">
            {app.description}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--md-secondary-container)] px-3 py-1 text-xs font-semibold text-[var(--md-on-secondary-container)]">
              {CATEGORY_LABELS[app.category]}
            </span>
            {tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  onSearchTag?.(tag);
                  onClose();
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--md-surface-container-high)] px-3 py-1 text-xs font-medium text-[var(--md-on-surface-variant)] transition hover:bg-[var(--md-primary-container)] hover:text-[var(--md-on-primary-container)]"
              >
                <Tag className="h-3 w-3" />
                {tag}
              </button>
            ))}
          </div>
        </section>

        {/* What users commented on (Repositioned prominently in the middle) */}
        {topAppReviews.length > 0 && (
          <section className="rounded-[24px] bg-[var(--md-surface-container)] p-5">
            <TopCommentsSlider
              variant="app"
              title="What users commented on"
              subtitle="Featured feedback & reviews from Studio Store users"
              items={topAppReviews.map((review) => ({ review }))}
              currentUserId={user?.uid}
              currentUserPassActive={passActive}
              passGoldBadge={passGoldBadge}
              passCommentFrame={passCommentFrame}
            />
          </section>
        )}

        {/* Technical App Info */}
        <section className="rounded-[24px] bg-[var(--md-surface-container)] p-5">
          <h2 className="mb-3 text-base font-bold text-[var(--md-on-surface)]">{t.appInfo}</h2>
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--md-on-surface-variant)]">
                Version
              </p>
              <p className="mt-0.5 font-sans tabular-nums font-semibold text-[var(--md-on-surface)]">
                {app.currentVersion}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--md-on-surface-variant)]">
                Updated on
              </p>
              <p className="mt-0.5 font-sans tabular-nums font-semibold text-[var(--md-on-surface)]">
                {app.releaseDate}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--md-on-surface-variant)]">
                Download size
              </p>
              <p className="mt-0.5 font-sans tabular-nums font-semibold text-[var(--md-on-surface)]">
                {app.fileSize}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--md-on-surface-variant)]">
                Requires Android
              </p>
              <p className="mt-0.5 flex items-center gap-1 font-semibold text-[var(--md-on-surface)]">
                <Smartphone className="h-3.5 w-3.5 opacity-70" />
                {app.minAndroid || 'Android 8.0+'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--md-on-surface-variant)]">
                Architecture
              </p>
              <p className="mt-0.5 font-sans font-semibold text-[var(--md-on-surface)]">
                {app.apkArch || 'universal'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--md-on-surface-variant)]">
                License
              </p>
              <p className="mt-0.5 font-semibold text-[var(--md-on-surface)]">{app.license}</p>
            </div>
            {pkgName && (
              <div className="col-span-2 sm:col-span-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--md-on-surface-variant)]">
                  Package name
                </p>
                <p className="mt-0.5 break-all font-mono text-xs text-[var(--md-on-surface)]">
                  {pkgName}
                </p>
              </div>
            )}
            {app.sha256 && (
              <div className="col-span-2 sm:col-span-3">
                <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--md-on-surface-variant)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  SHA-256 Checksum
                </p>
                <div className="mt-1 flex items-center gap-2 rounded-xl bg-[var(--md-surface-container-high)] px-3 py-2">
                  <code className="flex-1 truncate font-mono text-[11px] text-[var(--md-on-surface)]">
                    {app.sha256}
                  </code>
                  <button
                    type="button"
                    onClick={copySha}
                    className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--md-surface)] px-2.5 text-[11px] font-semibold text-[var(--md-on-surface)]"
                  >
                    {copiedSha ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    {copiedSha ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Ratings & Reviews */}
        <section className="rounded-[24px] bg-[var(--md-surface-container)] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[var(--md-on-surface)]">
              {t.ratingsAndReviews}
            </h2>
            {!app.isSamplePreview && (
              user ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraftRating(myReview?.rating ?? 5);
                    setDraftComment(myReview?.comment ?? '');
                    setEditingReview(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D91E18] px-4 text-xs font-semibold text-white transition hover:bg-[#B81D18]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {myReview ? t.editReview : t.writeReview}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-surface-container-high)] px-4 text-xs font-semibold text-[var(--md-on-surface)]"
                >
                  {t.signInToReview}
                </button>
              )
            )}
          </div>

          {/* Distribution Histogram */}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex flex-col items-center justify-center sm:w-32">
              <span className="font-display text-4xl font-bold text-[var(--md-on-surface)]">
                {ratingStats.total > 0 ? ratingStats.avg.toFixed(1) : '0.0'}
              </span>
              <div className="mt-1 flex items-center gap-0.5 text-amber-500">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className="h-4 w-4"
                    fill={star <= Math.round(ratingStats.avg) ? 'currentColor' : 'none'}
                  />
                ))}
              </div>
              <span className="mt-1 text-xs text-[var(--md-on-surface-variant)]">
                {ratingStats.total} {ratingStats.total === 1 ? 'review' : 'reviews'}
              </span>
            </div>

            <div className="flex-1 space-y-1.5">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = ratingStats.counts[star - 1] || 0;
                const pct = ratingStats.total > 0 ? Math.round((count / ratingStats.total) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2.5 text-xs">
                    <span className="w-3 font-mono font-semibold text-[var(--md-on-surface)]">
                      {star}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--md-surface-container-high)]">
                      <div
                        className="h-full rounded-full bg-[#D91E18]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-7 text-end font-mono text-[11px] text-[var(--md-on-surface-variant)]">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Review Editor */}
          {editingReview && (
            <div className="rounded-2xl bg-[var(--md-surface)] p-4 space-y-3 ring-1 ring-[var(--md-outline-variant)]/40">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-[var(--md-on-surface)]">
                  {myReview ? t.editReview : t.writeReview}
                </p>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setDraftRating(s)}
                      aria-label={`Rate ${s} stars`}
                      className="p-0.5 text-amber-500 transition hover:scale-110"
                    >
                      <Star className="h-6 w-6" fill={s <= draftRating ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                value={draftComment}
                onChange={(e) => setDraftComment(e.target.value)}
                rows={3}
                maxLength={1200}
                placeholder="Share your experience with performance, stability, and updates..."
                className="w-full rounded-xl border border-[var(--md-outline-variant)]/60 bg-transparent px-3 py-2 text-sm text-[var(--md-on-surface)] focus:border-[#D91E18] focus:outline-none"
              />
              {reviewError && <p className="text-xs text-rose-600">{reviewError}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  {myReview && (
                    <button
                      type="button"
                      disabled={savingReview}
                      onClick={handleDeleteReview}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t.deleteReview}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingReview(false)}
                    className="h-9 rounded-full px-4 text-xs font-semibold text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={savingReview}
                    onClick={handleSaveReview}
                    className="h-9 rounded-full bg-[#D91E18] px-5 text-xs font-semibold text-white hover:bg-[#B81D18] disabled:opacity-60"
                  >
                    {savingReview ? 'Saving…' : t.save}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Review List */}
          {loadingReviews ? (
            <p className="text-xs text-[var(--md-on-surface-variant)]">Loading reviews…</p>
          ) : reviewsLoadFailed ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
              <span>{t.reviewsLoadError}</span>
              <button
                type="button"
                onClick={() => loadReviews(app)}
                className="rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                {t.retry}
              </button>
            </div>
          ) : orderedReviews.length === 0 ? (
            <p className="text-sm text-[var(--md-on-surface-variant)]">{t.noReviewsYet}</p>
          ) : (
            <div className="space-y-3">
              {orderedReviews.map((rev) => {
                const isMine = Boolean(user && rev.userId === user.uid);
                const isPassMember = Boolean(rev.isPassSubscriber || (isMine && passActive));
                const showGoldRing = isPassMember && (!isMine || passGoldBadge);
                const showGoldFrame = isPassMember && (!isMine || passCommentFrame);
                const showPhoto = Boolean(rev.userPhoto) && !failedAvatars[rev.id];
                return (
                  <div
                    key={rev.id}
                    className={`rounded-2xl p-3.5 transition-colors ${
                      showGoldFrame
                        ? 'bg-gradient-to-br from-amber-500/10 via-[var(--md-surface)] to-orange-500/10 border border-amber-500/40'
                        : 'bg-[var(--md-surface)]/70 border border-[var(--md-outline-variant)]/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          {showPhoto ? (
                            <img
                              src={rev.userPhoto}
                              alt={rev.userName}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedAvatars((prev) => ({ ...prev, [rev.id]: true }))
                              }
                              className={`h-8 w-8 rounded-full object-cover ${
                                showGoldRing
                                  ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-[var(--md-surface)]'
                                  : ''
                              }`}
                            />
                          ) : (
                            <div
                              className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                                showGoldRing
                                  ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 ring-2 ring-amber-300/70'
                                  : 'bg-[#D91E18]/15 text-[#B81D18] dark:text-[#FF8A80]'
                              }`}
                            >
                              {rev.userName.charAt(0).toUpperCase()}
                            </div>
                          )}
                          {showGoldRing && (
                            <span
                              title="Studio Store Pass Member"
                              className="absolute -bottom-0.5 -end-0.5 w-3.5 h-3.5 rounded-full bg-amber-400 text-slate-950 ring-1 ring-[var(--md-surface)] flex items-center justify-center"
                            >
                              <Crown className="w-2.5 h-2.5" strokeWidth={2.8} />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                            {rev.userName}
                          </span>
                          {isPassMember && (
                            <PassMemberBadge label="Pass" className="shrink-0" />
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-0.5 text-amber-500">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className="h-3.5 w-3.5"
                              fill={s <= rev.rating ? 'currentColor' : 'none'}
                            />
                          ))}
                        </div>
                        {!isMine && !app.isSamplePreview && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!user) {
                                onSignIn();
                                return;
                              }
                              setReportTargetReview(rev);
                              setReportReason('abusive_review');
                              setReportDetails('');
                              setReportSuccess(false);
                              setReportError(null);
                              setReportOpen(true);
                            }}
                            title={t.reportReview}
                            aria-label={t.reportReview}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:bg-rose-100 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 transition-colors"
                          >
                            <Flag className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {rev.comment && (
                      <p className="mt-2 text-sm leading-relaxed text-[var(--md-on-surface-variant)]">
                        {rev.comment}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Version History */}
        <section className="rounded-[24px] bg-[var(--md-surface-container)] p-5 space-y-3">
          <h2 className="text-base font-bold text-[var(--md-on-surface)]">{t.versionHistory}</h2>
          {loadingReleases ? (
            <p className="text-xs text-[var(--md-on-surface-variant)]">Loading versions…</p>
          ) : releases.length === 0 ? (
            <div className="text-sm text-[var(--md-on-surface-variant)]">
              <span className="font-sans tabular-nums font-semibold text-[var(--md-on-surface)]">
                v{app.currentVersion}
              </span>{' '}
              · {app.releaseDate} · {app.fileSize}
            </div>
          ) : (
            <div className="divide-y divide-[var(--md-outline-variant)]/25">
              {releases.map((rel) => (
                <div key={rel.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-sans tabular-nums text-sm font-bold text-[var(--md-on-surface)]">
                      v{rel.version}
                    </span>
                    <span className="font-sans tabular-nums text-xs font-medium text-[var(--md-on-surface-variant)]">
                      {rel.releaseDate} · {rel.fileSize}
                    </span>
                  </div>
                  {rel.notes && (
                    <p className="mt-1 text-xs text-[var(--md-on-surface-variant)]">{rel.notes}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Related Apps */}
        {relatedApps.length > 0 && (
          <section className="space-y-3">
            <h2 className="px-1 text-base font-bold text-[var(--md-on-surface)]">
              {t.relatedApps}
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {relatedApps.map((relApp) => (
                <button
                  key={relApp.id}
                  type="button"
                  onClick={() => onOpenApp?.(relApp)}
                  className="flex items-center gap-3 rounded-2xl bg-[var(--md-surface-container)] p-3 text-start transition hover:bg-[var(--md-surface-container-high)]"
                >
                  <AppIconTile
                    title={relApp.title}
                    category={relApp.category}
                    coverUrl={relApp.coverUrl}
                    coverPreset={relApp.coverPreset}
                    sizeClass="w-12 h-12"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--md-on-surface)]">
                      {relApp.title}
                    </p>
                    <p className="truncate text-xs text-[var(--md-on-surface-variant)]">
                      {relApp.authorName}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Enlargeable Screenshot Lightbox */}
      {lightboxIdx !== null && screenshots[lightboxIdx] && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label={t.close}
            className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          {screenshots.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx - 1 + screenshots.length) % screenshots.length);
                }}
                aria-label="Previous screenshot"
                className="absolute left-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx + 1) % screenshots.length);
                }}
                aria-label="Next screenshot"
                className="absolute right-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}
          <img
            src={resolveImageUrl(screenshots[lightboxIdx])}
            alt={`${app.title} screenshot enlarged`}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain"
          />
        </div>
      )}

      {/* Report App or Review Modal */}
      {reportOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onClick={() => setReportOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-[24px] bg-white p-6 shadow-2xl dark:bg-[#1B1D23]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {reportTargetReview ? t.reportReview : t.reportApp}
            </h3>
            {reportTargetReview && !reportSuccess && (
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Review by {reportTargetReview.userName} ({reportTargetReview.rating}/5)
              </p>
            )}
            {reportSuccess ? (
              <div className="mt-4 space-y-4">
                <p className="text-sm text-emerald-700 dark:text-emerald-300">
                  Thank you. Your report has been added to our moderation queue for review.
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setReportOpen(false);
                      setReportTargetReview(null);
                    }}
                    className="h-10 rounded-full bg-[#D91E18] px-5 text-sm font-semibold text-white"
                  >
                    {t.close}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {!reportTargetReview && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Reason
                    </label>
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value as ReportReason)}
                      className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-white/20 dark:bg-[#23262E] dark:text-white"
                    >
                      {(Object.keys(REPORT_REASON_LABELS) as ReportReason[]).map((key) => (
                        <option key={key} value={key}>
                          {REPORT_REASON_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Details (optional)
                  </label>
                  <textarea
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    rows={3}
                    maxLength={1000}
                    placeholder={
                      reportTargetReview
                        ? 'Why is this review abusive, spam, or misleading?'
                        : 'Describe what seems wrong with this listing or download...'
                    }
                    className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm text-slate-900 dark:border-white/20 dark:text-white"
                  />
                </div>
                {reportError && (
                  <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {reportError}
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReportOpen(false);
                      setReportTargetReview(null);
                    }}
                    className="h-10 rounded-full px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={submittingReport}
                    onClick={handleSubmitReport}
                    className="h-10 rounded-full bg-[#D91E18] px-5 text-sm font-semibold text-white hover:bg-[#B81D18] disabled:opacity-60"
                  >
                    {submittingReport ? 'Submitting…' : 'Submit report'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Developer Portfolio Modal */}
      <DeveloperAppsModal
        open={developerModalOpen}
        developerName={app.authorName}
        onClose={() => setDeveloperModalOpen(false)}
        allApps={allApps}
        onOpenApp={(targetApp) => {
          onOpenApp?.(targetApp);
          setDeveloperModalOpen(false);
        }}
        currentAppId={app.id}
      />
    </div>
  );
}
