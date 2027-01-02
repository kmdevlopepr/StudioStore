import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Gem,
  RefreshCw,
  type LucideIcon,
} from 'lucide-react';
import { CATEGORY_LABELS, type StoreApp } from '../types.ts';
import { getAppPackageName, type DeviceUpdateMatch } from '../utils/deviceUpdates.ts';
import { getAppListingCategory } from '../utils/countryAvailability.ts';
import { AppIconTile } from './AppIconTile.tsx';
import {
  DownloadMilestoneBadge,
  InstalledMiniIcon,
  LISTING_CATEGORY_VISUALS,
  M3Badge,
  PassExclusiveBadge,
  PegiBadge,
  SectionIconBadge,
  StarRatingBadge,
  StudioPassBadge,
  MetaItem,
  type M3Tone,
} from './StoreIcons.tsx';
import { resolveImageUrl } from '../utils/imageUrl.ts';
import { extractYouTubeVideoId } from '../utils/youtube.ts';
import { RawYouTubeBackground } from './RawYouTubeBackground.tsx';
import { useLanguage } from '../i18n.tsx';
import { PlayDownloadButton, type PlayInstallState } from './PlayInstallProgress.tsx';

interface AppCardProps {
  app: StoreApp;
  onOpen: (app: StoreApp) => void;
  onQuickDownload?: (app: StoreApp) => void;
}

/** Play-style squircle tile with app name and crisp icon-paired size caption */
export function AppCard({
  app,
  onOpen,
  isUnlocked,
  isInstalled = false,
}: AppCardProps & { isUnlocked?: boolean; isInstalled?: boolean }) {
  const { t } = useLanguage();
  const price = Math.max(0, Math.floor(app.diamondPrice || 0));
  const reward = Math.max(0, Math.floor(app.downloadRewardDiamonds || 0));
  return (
    <button
      type="button"
      onClick={() => onOpen(app)}
      aria-label={`${app.title}, version ${app.currentVersion}, ${app.fileSize}`}
      title={`${app.title} · v${app.currentVersion} · ${app.fileSize}`}
      className="group flex flex-col items-start text-left w-full h-full shrink-0 rounded-[22px] bg-[var(--md-surface-container)] ring-1 ring-[var(--md-outline-variant)]/25 p-2.5 sm:p-3 transition-all hover:bg-[var(--md-surface-container-high)] hover:ring-[var(--md-outline-variant)]/45 active:scale-[0.97]"
    >
      <div className="relative w-full aspect-square rounded-[18px] bg-[var(--md-surface-container-lowest)]/90 dark:bg-white/[0.04] p-1 shadow-xs ring-1 ring-black/[0.04] dark:ring-white/[0.06] transition-transform duration-200 ease-out group-hover:-translate-y-0.5 group-hover:scale-[1.03]">
        <AppIconTile
          title={app.title}
          category={app.category}
          coverUrl={app.coverUrl}
          coverPreset={app.coverPreset}
          sizeClass="w-full h-full"
        />
        {(app.passExclusive || app.inStudioPass) && (
          <span className="pointer-events-none absolute top-1.5 start-1.5">
            {app.passExclusive ? (
              <PassExclusiveBadge label="Exclusive" />
            ) : (
              <StudioPassBadge label="Pass" />
            )}
          </span>
        )}
        {isInstalled && (
          <InstalledMiniIcon
            size="sm"
            className="pointer-events-none absolute bottom-1 end-1 shadow-md"
          />
        )}
      </div>
      <span className="mt-2.5 text-[12.5px] sm:text-[13px] font-semibold text-[var(--md-on-surface)] leading-[1.28] line-clamp-2 w-full">
        {app.title}
      </span>
      {app.releaseAvailability === 'coming_soon' ? (
        <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400 truncate w-full">
          <Clock className="w-3 h-3 shrink-0" />
          {t.comingSoon}
        </span>
      ) : reward > 0 ? (
        <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums truncate w-full">
          <Gem className="w-3 h-3 shrink-0" />
          +{reward.toLocaleString()}
        </span>
      ) : price > 0 ? (
        <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--md-tertiary)] tabular-nums truncate w-full">
          <Gem className="w-3 h-3 shrink-0" />
          {isUnlocked ? t.unlockedBadge : `${price}`}
        </span>
      ) : (
        <MetaItem
          kind="size"
          value={app.fileSize}
          className="mt-0.5 text-[11px] text-[var(--md-on-surface-variant)] truncate w-full"
          iconClassName="w-[12.5px] h-[12.5px] text-[var(--md-on-surface-variant)]/80"
        />
      )}
    </button>
  );
}

/** Touch & pointer draggable Material Design 3 filled featured app card slider */
export function AppCarouselBanner({
  apps,
  onOpen,
  onQuickDownload,
  installedMap,
  updatesMap,
  unlockedMap,
  preRegisteredMap,
  installStates,
  ratingsMap,
  onOpenNativeApp,
  onTogglePreRegister,
}: {
  apps: StoreApp[];
  onOpen: (app: StoreApp) => void;
  onQuickDownload: (app: StoreApp) => void;
  installedMap?: Record<string, boolean>;
  updatesMap?: Record<string, boolean>;
  unlockedMap?: Record<string, boolean>;
  preRegisteredMap?: Record<string, boolean>;
  installStates?: Record<string, PlayInstallState>;
  ratingsMap?: Record<string, { avg: number; count: number }>;
  onOpenNativeApp?: (app: StoreApp) => void;
  onTogglePreRegister?: (app: StoreApp) => void;
}) {
  const { isRtl, t } = useLanguage();
  const slides = apps.slice(0, 5);
  const [index, setIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [failedBgIds, setFailedBgIds] = useState<Record<string, boolean>>({});

  const viewportRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const dragAxisRef = useRef<'none' | 'x' | 'y'>('none');
  const didDragRef = useRef(false);

  useEffect(() => {
    if (index >= slides.length) setIndex(0);
  }, [index, slides.length]);

  const activeSlideVideoId = slides[index]
    ? extractYouTubeVideoId(slides[index].promoVideoUrl)
    : null;

  useEffect(() => {
    if (slides.length <= 1 || isDragging || isPaused) return;
    const delayMs = activeSlideVideoId ? 12000 : 6500;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, delayMs);
    return () => window.clearInterval(timer);
  }, [slides.length, isDragging, isPaused, activeSlideVideoId]);

  if (slides.length === 0) return null;

  const goTo = (nextIdx: number) => {
    const clamped = ((nextIdx % slides.length) + slides.length) % slides.length;
    setIndex(clamped);
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Do not hijack button clicks inside the banner
    if ((e.target as HTMLElement).closest('button')) return;
    if (slides.length <= 1) return;

    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    startTimeRef.current = performance.now();
    dragAxisRef.current = 'none';
    didDragRef.current = false;
    setIsDragging(false);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;

    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;

    if (dragAxisRef.current === 'none') {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dx) >= Math.abs(dy)) {
        dragAxisRef.current = 'x';
        didDragRef.current = true;
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore capture errors on synthetic events
        }
      } else {
        dragAxisRef.current = 'y';
        pointerIdRef.current = null;
        return;
      }
    }

    if (dragAxisRef.current === 'x') {
      // Subtle rubber-band resistance at first / last slide
      const atStart = index === 0 && dx > 0;
      const atEnd = index === slides.length - 1 && dx < 0;
      const adjusted = atStart || atEnd ? dx * 0.28 : dx;
      setDragOffset(adjusted);
    }
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;

    const dx = e.clientX - startXRef.current;
    const elapsed = Math.max(1, performance.now() - startTimeRef.current);
    const velocity = Math.abs(dx) / elapsed; // px per ms
    const width = viewportRef.current?.offsetWidth || 320;
    const threshold = Math.min(90, width * 0.16);

    if (dragAxisRef.current === 'x') {
      if (dx < -threshold || (dx < -28 && velocity > 0.32)) {
        if (index < slides.length - 1) setIndex((prev) => prev + 1);
      } else if (dx > threshold || (dx > 28 && velocity > 0.32)) {
        if (index > 0) setIndex((prev) => prev - 1);
      }
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }

    pointerIdRef.current = null;
    dragAxisRef.current = 'none';
    setIsDragging(false);
    setDragOffset(0);
    if (didDragRef.current) {
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 0);
    }
  };

  const defaultGradientForCategory = (category: StoreApp['category']) =>
    category === 'tools'
      ? 'from-[#0F172A] via-[#1E293B] to-[#334155]'
      : category === 'games'
      ? 'from-[#7C2D12] via-[#B45309] to-[#451A03]'
      : 'from-[#9E1410] via-[#B81D18] to-[#3F0B09]';

  return (
    <div
      className="px-4 sm:px-6 lg:px-8"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div
        ref={viewportRef}
        dir="ltr"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="relative overflow-hidden rounded-[26px] bg-[#1A1C22] shadow-sm touch-pan-y select-none cursor-grab active:cursor-grabbing"
      >
        {/* Sliding Flex Track */}
        <div
          style={{
            transform: `translate3d(calc(-${index * 100}% + ${dragOffset}px), 0, 0)`,
            transition: isDragging
              ? 'none'
              : 'transform 380ms cubic-bezier(0.2, 0, 0, 1)',
          }}
          className="flex will-change-transform"
        >
          {slides.map((app, slideIdx) => {
            const isInstalled = Boolean(installedMap?.[getAppPackageName(app)]);
            const hasUpdate = Boolean(updatesMap?.[app.id]);
            const price = Math.max(0, Math.floor(app.diamondPrice || 0));
            const reward = Math.max(0, Math.floor(app.downloadRewardDiamonds || 0));
            const needsUnlock = price > 0 && !unlockedMap?.[app.id] && !isInstalled;
            const gradientClass =
              app.featuredGradient || defaultGradientForCategory(app.category);
            const fallbackBg = app.featuredBgUrl || app.screenshots?.[0] || null;
            const showBgImage = Boolean(fallbackBg) && !failedBgIds[app.id];
            const slideVideoId = extractYouTubeVideoId(app.promoVideoUrl);
            const isActiveSlide = slideIdx === index;
            return (
              <div
                key={app.id}
                dir={isRtl ? 'rtl' : 'ltr'}
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (didDragRef.current) {
                    didDragRef.current = false;
                    return;
                  }
                  onOpen(app);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpen(app);
                  }
                }}
                className={`relative w-full shrink-0 overflow-hidden bg-gradient-to-br ${gradientClass} text-white h-[212px] sm:h-[246px] lg:h-[272px] flex items-end`}
              >
                {isActiveSlide && slideVideoId ? (
                  <RawYouTubeBackground
                    videoId={slideVideoId}
                    fallbackImageUrl={fallbackBg}
                    fallbackBlurImageUrl={app.coverUrl || null}
                    gradientClass={gradientClass}
                    alt={app.title}
                    autoplayWithSound={false}
                  />
                ) : (
                  showBgImage && (
                    <img
                      src={resolveImageUrl(fallbackBg!)}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedBgIds((prev) => (prev[app.id] ? prev : { ...prev, [app.id]: true }))
                      }
                      className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center"
                    />
                  )
                )}
                {/* Smooth multi-stop scrim so artwork breathes while text stays effortlessly legible */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/82 via-black/42 to-black/14"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/52 via-transparent to-black/22 rtl:bg-gradient-to-l"
                />

                <div className="relative z-10 flex w-full flex-col sm:flex-row sm:items-end justify-between gap-3 p-4 pb-9 sm:p-6 sm:pb-10">
                  <div className="flex items-end gap-3.5 sm:gap-4 min-w-0 flex-1">
                    <div className="relative shrink-0">
                      <AppIconTile
                        title={app.title}
                        category={app.category}
                        coverUrl={app.coverUrl}
                        coverPreset={app.coverPreset}
                        sizeClass="w-14 h-14 sm:w-[68px] sm:h-[68px] ring-white/30 shadow-lg"
                      />
                      {isInstalled && (
                        <InstalledMiniIcon
                          size="md"
                          className="pointer-events-none absolute -bottom-1 -end-1 ring-2 ring-white shadow-md"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 pb-0.5">
                      <p className="text-[11px] font-semibold text-white/80 truncate">
                        {t.editorsChoice} · {CATEGORY_LABELS[app.category]}
                        {reward > 0 ? ` · +${reward.toLocaleString()} ${t.diamonds}` : ''}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                        <h2 className="font-display text-lg sm:text-[22px] font-bold tracking-tight text-white leading-tight truncate">
                          {app.title}
                        </h2>
                        <BadgeCheck
                          className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-white/90 shrink-0"
                          aria-label="Verified"
                        />
                      </div>
                      <p className="text-xs font-medium text-white/85 truncate">
                        {app.authorName}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <StarRatingBadge
                          rating={ratingsMap?.[app.id]?.avg || 0}
                          reviewCount={ratingsMap?.[app.id]?.count}
                          size="sm"
                          className="!bg-black/45 !text-amber-300 !ring-white/20 backdrop-blur-xs"
                        />
                        <DownloadMilestoneBadge
                          count={app.downloadCount}
                          size="sm"
                          className={
                            (app.downloadCount || 0) < 1000
                              ? '!bg-black/45 !text-white/95 ring-1 ring-inset ring-white/20 backdrop-blur-xs'
                              : 'shadow-sm'
                          }
                        />
                        <PegiBadge
                          system={app.ageRatingSystem}
                          value={app.ageRatingValue}
                          size="sm"
                          className="shadow-sm"
                        />
                      </div>
                      <p className="mt-1 hidden sm:block text-[13px] text-white/80 line-clamp-1 max-w-xl">
                        {app.tagline}
                      </p>
                    </div>
                  </div>

                  <PlayDownloadButton
                    phase={installStates?.[app.id]?.phase || 'idle'}
                    progress={installStates?.[app.id]?.progress || 0}
                    isInstalled={isInstalled}
                    hasUpdate={hasUpdate}
                    needsUnlock={needsUnlock}
                    price={price}
                    comingSoon={app.releaseAvailability === 'coming_soon'}
                    isPreRegistered={Boolean(preRegisteredMap?.[app.id])}
                    onPreRegister={
                      onTogglePreRegister ? () => onTogglePreRegister(app) : undefined
                    }
                    onAction={() => onQuickDownload(app)}
                    onOpenApp={onOpenNativeApp ? () => onOpenNativeApp(app) : undefined}
                    variant="white"
                    size="md"
                    className="self-start sm:self-end shrink-0 shadow-md"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Overlay Indicators + Desktop Arrow Controls */}
        {slides.length > 1 && (
          <div className="absolute bottom-2.5 left-4 right-4 sm:left-6 sm:right-6 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-1.5 pointer-events-auto">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Show featured item ${s.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    goTo(idx);
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === index
                      ? 'w-7 bg-[var(--md-primary)]'
                      : 'w-1.5 bg-[var(--md-outline-variant)] hover:bg-[var(--md-outline)]'
                  }`}
                />
              ))}
            </div>

            <div className="hidden sm:flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                aria-label="Previous featured app"
                onClick={(e) => {
                  e.stopPropagation();
                  goTo(index - 1);
                }}
                className="w-8 h-8 rounded-full bg-[var(--md-surface-container-lowest)]/85 hover:bg-[var(--md-surface-container-lowest)] text-[var(--md-on-surface)] flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next featured app"
                onClick={(e) => {
                  e.stopPropagation();
                  goTo(index + 1);
                }}
                className="w-8 h-8 rounded-full bg-[var(--md-surface-container-lowest)]/85 hover:bg-[var(--md-surface-container-lowest)] text-[var(--md-on-surface)] flex items-center justify-center transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Signature Google Play 3-row grouped horizontal shelf (swipeable columns of 3 compact rows) */
export function AppGroupedShelf({
  title,
  icon: Icon,
  tone = 'primary',
  apps,
  onOpenApp,
  onQuickDownload,
  onSeeAll,
  installedMap,
  updatesMap,
  unlockedMap,
  preRegisteredMap,
  installStates,
  onOpenNativeApp,
  onTogglePreRegister,
}: {
  title: string;
  icon?: LucideIcon;
  tone?: M3Tone;
  apps: StoreApp[];
  onOpenApp: (app: StoreApp) => void;
  onQuickDownload: (app: StoreApp) => void;
  onSeeAll?: () => void;
  installedMap?: Record<string, boolean>;
  updatesMap?: Record<string, boolean>;
  unlockedMap?: Record<string, boolean>;
  preRegisteredMap?: Record<string, boolean>;
  installStates?: Record<string, PlayInstallState>;
  onOpenNativeApp?: (app: StoreApp) => void;
  onTogglePreRegister?: (app: StoreApp) => void;
}) {
  const { isRtl, t } = useLanguage();
  if (apps.length === 0) return null;

  const columns: StoreApp[][] = [];
  for (let i = 0; i < Math.min(apps.length, 9); i += 3) {
    columns.push(apps.slice(i, i + 3));
  }

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && <SectionIconBadge icon={Icon} tone={tone} />}
          <h2 className="font-display text-[17.5px] sm:text-[18.5px] font-bold tracking-[-0.015em] text-[var(--md-on-surface)] truncate">
            {title}
          </h2>
        </div>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            aria-label={`View all ${title}`}
            className="min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center rounded-full text-[var(--md-primary)] hover:bg-[var(--md-primary-container)]/55 transition-colors shrink-0"
          >
            <ChevronRight className="w-5 h-5 rtl:rotate-180" strokeWidth={2.2} />
          </button>
        )}
      </div>

      <div className="flex xl:grid xl:grid-cols-3 gap-4 overflow-x-auto xl:overflow-visible no-scrollbar overscroll-x-contain px-4 sm:px-6 lg:px-8 pb-1 snap-x snap-mandatory scroll-pl-4 sm:scroll-pl-6">
        {columns.map((col, colIdx) => (
          <div
            key={colIdx}
            className="w-[86vw] max-w-[380px] xl:w-auto xl:max-w-none shrink-0 snap-start rounded-[28px] bg-[var(--md-surface-container)] divide-y divide-[var(--md-outline-variant)]/25 overflow-hidden"
          >
            {col.map((app) => {
              const listingCat = getAppListingCategory(app);
              const catVisual = LISTING_CATEGORY_VISUALS[listingCat] || LISTING_CATEGORY_VISUALS.apps;
              const catLabel = isRtl ? catVisual.labelAr : catVisual.label;
              const isInstalled = Boolean(installedMap?.[getAppPackageName(app)]);
              const price = Math.max(0, Math.floor(app.diamondPrice || 0));
              const reward = Math.max(0, Math.floor(app.downloadRewardDiamonds || 0));
              const isUnlocked = Boolean(unlockedMap?.[app.id]);
              const needsUnlock = price > 0 && !isUnlocked && !isInstalled;
              return (
                <div
                  key={app.id}
                  onClick={() => onOpenApp(app)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenApp(app);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className="flex items-center gap-3.5 p-3.5 hover:bg-[var(--md-surface-container-high)] transition-colors cursor-pointer"
                >
                  <div className="relative shrink-0">
                    <AppIconTile
                      title={app.title}
                      category={app.category}
                      coverUrl={app.coverUrl}
                      coverPreset={app.coverPreset}
                      sizeClass="w-[54px] h-[54px]"
                    />
                    {isInstalled && (
                      <InstalledMiniIcon
                        size="xs"
                        className="pointer-events-none absolute -bottom-1 -end-1 w-4.5 h-4.5 rounded-[5px]"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-display text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--md-on-surface)] truncate leading-snug">
                      {app.title}
                    </p>
                    <p className="text-[11px] font-medium text-[var(--md-on-surface-variant)] truncate">
                      {catLabel}
                    </p>
                    <div className="flex flex-wrap items-center gap-1">
                      {app.passExclusive ? (
                        <PassExclusiveBadge label="Exclusive" />
                      ) : app.inStudioPass ? (
                        <StudioPassBadge label="Pass" />
                      ) : null}
                      {isInstalled && <M3Badge kind="installed" label={t.installedBadge} />}
                      {reward > 0 && (
                        <M3Badge
                          kind="reward_diamonds"
                          label={`+${reward.toLocaleString()}`}
                        />
                      )}
                      {price > 0 && (
                        <M3Badge
                          kind={isUnlocked ? 'unlocked' : 'diamond_price'}
                          label={isUnlocked ? t.unlockedBadge : `${price}`}
                        />
                      )}
                      <M3Badge kind="version" label={`v${app.currentVersion}`} />
                      <M3Badge kind="size" label={app.fileSize} />
                      <PegiBadge system={app.ageRatingSystem} value={app.ageRatingValue} />
                      <DownloadMilestoneBadge count={app.downloadCount} />
                    </div>
                  </div>
                  <PlayDownloadButton
                    phase={installStates?.[app.id]?.phase || 'idle'}
                    progress={installStates?.[app.id]?.progress || 0}
                    isInstalled={isInstalled}
                    hasUpdate={Boolean(updatesMap?.[app.id])}
                    needsUnlock={needsUnlock}
                    price={price}
                    comingSoon={app.releaseAvailability === 'coming_soon'}
                    isPreRegistered={Boolean(preRegisteredMap?.[app.id])}
                    onPreRegister={
                      onTogglePreRegister ? () => onTogglePreRegister(app) : undefined
                    }
                    onAction={() => onQuickDownload(app)}
                    onOpenApp={onOpenNativeApp ? () => onOpenNativeApp(app) : undefined}
                    size="sm"
                  />
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Horizontal peek-scrolling shelf on mobile/tablet; crisp expanded grid on desktop */
export function AppShelf({
  title,
  icon: Icon,
  tone = 'primary',
  apps,
  onOpenApp,
  onSeeAll,
  unlockedMap,
  installedMap,
}: {
  title: string;
  icon?: LucideIcon;
  tone?: M3Tone;
  apps: StoreApp[];
  onOpenApp: (app: StoreApp) => void;
  onSeeAll?: () => void;
  unlockedMap?: Record<string, boolean>;
  installedMap?: Record<string, boolean>;
}) {
  if (apps.length === 0) return null;

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && <SectionIconBadge icon={Icon} tone={tone} />}
          <h2 className="font-display text-[17.5px] sm:text-[18.5px] font-bold tracking-[-0.015em] text-[var(--md-on-surface)] truncate">
            {title}
          </h2>
        </div>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            aria-label={`View all ${title}`}
            className="min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center rounded-full text-[var(--md-primary)] hover:bg-[var(--md-primary-container)]/55 transition-colors shrink-0"
          >
            <ChevronRight className="w-5 h-5 rtl:rotate-180" strokeWidth={2.2} />
          </button>
        )}
      </div>

      <div className="flex lg:grid lg:grid-cols-6 xl:grid-cols-7 gap-3 sm:gap-3.5 overflow-x-auto lg:overflow-visible no-scrollbar overscroll-x-contain px-4 sm:px-6 lg:px-8 pb-1 snap-x snap-mandatory scroll-pl-4 sm:scroll-pl-6">
        {apps.map((app) => (
          <div
            key={app.id}
            className="w-[104px] sm:w-[118px] lg:w-auto shrink-0 snap-start flex"
          >
            <AppCard
              app={app}
              onOpen={onOpenApp}
              isUnlocked={Boolean(unlockedMap?.[app.id])}
              isInstalled={Boolean(installedMap?.[getAppPackageName(app)])}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Ranked list row for Top charts with podium rank styling and metadata icons */
export function AppChartRow({
  app,
  rank,
  onOpen,
  onQuickDownload,
  isInstalled,
  isUnlocked,
  hasUpdate,
  installState,
  onOpenNativeApp,
  unavailableLabel,
  isComingSoon,
  isPreRegistered,
  onPreRegister,
}: AppCardProps & {
  rank: number;
  isInstalled?: boolean;
  isUnlocked?: boolean;
  hasUpdate?: boolean;
  installState?: PlayInstallState;
  onOpenNativeApp?: (app: StoreApp) => void;
  unavailableLabel?: string;
  isComingSoon?: boolean;
  isPreRegistered?: boolean;
  onPreRegister?: (app: StoreApp) => void;
}) {
  const { isRtl, t } = useLanguage();
  const listingCat = getAppListingCategory(app);
  const catVisual = LISTING_CATEGORY_VISUALS[listingCat] || LISTING_CATEGORY_VISUALS.apps;
  const catLabel = isRtl ? catVisual.labelAr : catVisual.label;
  const price = Math.max(0, Math.floor(app.diamondPrice || 0));
  const reward = Math.max(0, Math.floor(app.downloadRewardDiamonds || 0));
  const needsUnlock = price > 0 && !isUnlocked && !isInstalled;

  const rankBadge =
    rank === 1
      ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
      : rank === 2
      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
      : rank === 3
      ? 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)]'
      : 'text-[var(--md-on-surface-variant)]';

  return (
    <div
      onClick={() => onOpen(app)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(app);
        }
      }}
      tabIndex={0}
      role="button"
      className="group flex items-center gap-3.5 px-3.5 py-3.5 rounded-[24px] bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] transition-colors cursor-pointer"
    >
      <span
        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold tabular-nums shrink-0 ${rankBadge}`}
      >
        {rank}
      </span>

      <div className="relative shrink-0">
        <AppIconTile
          title={app.title}
          category={app.category}
          coverUrl={app.coverUrl}
          coverPreset={app.coverPreset}
          sizeClass="w-14 h-14"
        />
        {isInstalled && (
          <InstalledMiniIcon
            size="xs"
            className="pointer-events-none absolute -bottom-1 -end-1 w-4.5 h-4.5 rounded-[5px]"
          />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="font-display text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--md-on-surface)] truncate leading-snug">
          {app.title}
        </h3>
        <p className="text-[11px] font-medium text-[var(--md-on-surface-variant)] truncate">
          {catLabel}
        </p>
        <div className="flex flex-wrap items-center gap-1">
          {app.passExclusive ? (
            <PassExclusiveBadge label="Exclusive" />
          ) : app.inStudioPass ? (
            <StudioPassBadge label="Pass" />
          ) : null}
          {isInstalled && <M3Badge kind="installed" label={t.installedBadge} />}
          {reward > 0 && (
            <M3Badge
              kind="reward_diamonds"
              label={`+${reward.toLocaleString()}`}
            />
          )}
          {price > 0 && (
            <M3Badge
              kind={isUnlocked ? 'unlocked' : 'diamond_price'}
              label={isUnlocked ? t.unlockedBadge : `${price}`}
            />
          )}
          <M3Badge kind="version" label={`v${app.currentVersion}`} />
          <M3Badge kind="size" label={app.fileSize} />
          <PegiBadge system={app.ageRatingSystem} value={app.ageRatingValue} />
          <DownloadMilestoneBadge count={app.downloadCount} className="hidden sm:inline-flex" />
        </div>
      </div>

      {app.releaseAvailability === 'coming_soon' || isComingSoon ? (
        <PlayDownloadButton
          comingSoon
          isPreRegistered={isPreRegistered}
          onPreRegister={() => {
            if (onPreRegister) onPreRegister(app);
            else if (onQuickDownload) onQuickDownload(app);
            else onOpen(app);
          }}
          size="md"
        />
      ) : unavailableLabel ? (
        <span className="shrink-0 max-w-[140px] truncate px-3 py-1.5 rounded-full bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] text-[11px] font-semibold">
          {unavailableLabel}
        </span>
      ) : (
        <PlayDownloadButton
          phase={installState?.phase || 'idle'}
          progress={installState?.progress || 0}
          isInstalled={isInstalled}
          hasUpdate={hasUpdate}
          needsUnlock={needsUnlock}
          price={price}
          onAction={() => {
            if (onQuickDownload) onQuickDownload(app);
            else onOpen(app);
          }}
          onOpenApp={onOpenNativeApp ? () => onOpenNativeApp(app) : undefined}
          size="md"
        />
      )}
    </div>
  );
}

/** Storefront shelf highlighting apps with admin-configured bonus diamond rewards on download. */
export function DownloadEarnSection({
  apps,
  onOpenApp,
  onQuickDownload,
  claimedAppIds,
  installedMap,
  installStates,
  onOpenNativeApp,
}: {
  apps: StoreApp[];
  onOpenApp: (app: StoreApp) => void;
  onQuickDownload: (app: StoreApp) => void;
  claimedAppIds?: Record<string, boolean>;
  installedMap?: Record<string, boolean>;
  installStates?: Record<string, PlayInstallState>;
  onOpenNativeApp?: (app: StoreApp) => void;
}) {
  const { isRtl, t } = useLanguage();
  if (apps.length === 0) return null;

  return (
    <section className="space-y-3.5">
      <div className="flex items-start justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <SectionIconBadge icon={Gem} tone="tertiary" />
          <div className="min-w-0">
            <h2 className="font-display text-[17px] sm:text-[19px] font-bold tracking-[-0.015em] text-[var(--md-on-surface)] truncate">
              {t.downloadAndEarnTitle}
            </h2>
            <p className="text-[12px] text-[var(--md-on-surface-variant)] line-clamp-1">
              {t.downloadAndEarnSubtitle}
            </p>
          </div>
        </div>
      </div>

      <div className="px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {apps.map((app) => {
          const reward = Math.max(0, Math.floor(app.downloadRewardDiamonds || 0));
          const listingCat = getAppListingCategory(app);
          const catVisual = LISTING_CATEGORY_VISUALS[listingCat] || LISTING_CATEGORY_VISUALS.apps;
          const catLabel = isRtl ? catVisual.labelAr : catVisual.label;
          const isClaimed = Boolean(claimedAppIds?.[app.id]);
          const isInstalled = Boolean(installedMap?.[getAppPackageName(app)]);

          return (
            <div
              key={app.id}
              role="button"
              tabIndex={0}
              onClick={() => onOpenApp(app)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenApp(app);
                }
              }}
              className="flex items-center gap-3.5 p-3.5 rounded-[22px] bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] transition-colors cursor-pointer"
            >
              <div className="relative shrink-0">
                <AppIconTile
                  title={app.title}
                  category={app.category}
                  coverUrl={app.coverUrl}
                  coverPreset={app.coverPreset}
                  sizeClass="w-14 h-14"
                />
                {isInstalled && (
                  <InstalledMiniIcon
                    size="xs"
                    className="pointer-events-none absolute -bottom-1 -end-1 w-4.5 h-4.5 rounded-[5px]"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-display text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--md-on-surface)] truncate leading-snug">
                  {app.title}
                </p>
                <p className="text-[11px] font-medium text-[var(--md-on-surface-variant)] truncate">
                  {catLabel} · {app.fileSize}
                </p>
                <div className="flex flex-wrap items-center gap-1">
                  {isClaimed ? (
                    <M3Badge kind="unlocked" label={t.rewardClaimed} />
                  ) : (
                    <M3Badge
                      kind="reward_diamonds"
                      label={`+${reward.toLocaleString()} ${t.diamonds}`}
                    />
                  )}
                </div>
              </div>
              <PlayDownloadButton
                phase={installStates?.[app.id]?.phase || 'idle'}
                progress={installStates?.[app.id]?.progress || 0}
                isInstalled={isInstalled}
                reward={reward}
                isClaimed={isClaimed}
                variant="amber"
                onAction={() => onQuickDownload(app)}
                onOpenApp={onOpenNativeApp ? () => onOpenNativeApp(app) : undefined}
                size="md"
              />
            </div>
          );
        })}
        </div>
      </div>
    </section>
  );
}

/** Updates row showing version, size, date icons, and live native Android app status */
export function AppUpdateRow({
  app,
  deviceMatch,
  isNativeInstalled,
  nativeAvailable,
  installState,
  onOpenNativeApp,
  onOpen,
  onQuickDownload,
}: AppCardProps & {
  deviceMatch?: DeviceUpdateMatch;
  isNativeInstalled?: boolean;
  nativeAvailable?: boolean;
  installState?: PlayInstallState;
  onOpenNativeApp?: (app: StoreApp) => void;
}) {
  const { t } = useLanguage();
  const hasUpdate = Boolean(nativeAvailable && deviceMatch?.status === 'update_available');
  const isUpToDate = Boolean(
    nativeAvailable &&
      (isNativeInstalled ||
        deviceMatch?.status === 'up_to_date' ||
        deviceMatch?.status === 'ahead')
  );

  return (
    <div
      onClick={() => onOpen(app)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(app);
        }
      }}
      tabIndex={0}
      role="button"
      className="flex items-start gap-3.5 px-4 py-4 rounded-[24px] bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] transition-colors cursor-pointer"
    >
      <div className="relative shrink-0 mt-0.5">
        <AppIconTile
          title={app.title}
          category={app.category}
          coverUrl={app.coverUrl}
          coverPreset={app.coverPreset}
          sizeClass="w-12 h-12"
        />
        {(isUpToDate || hasUpdate) && (
          <InstalledMiniIcon
            size="xs"
            className="pointer-events-none absolute -bottom-1 -end-1 w-4 h-4 rounded-[5px]"
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h3 className="font-display text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--md-on-surface)] truncate">
                {app.title}
              </h3>
              {hasUpdate && deviceMatch && (
                <span className="shrink-0 inline-flex items-center gap-1 text-[11.5px] font-sans tabular-nums font-semibold text-[var(--md-primary)]">
                  v{deviceMatch.installed.version}
                  <ArrowRight className="w-3 h-3 rtl:rotate-180" strokeWidth={2.5} />
                  v{app.currentVersion}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {hasUpdate && <M3Badge kind="update" label={t.updateAvailable} />}
              {!hasUpdate && isUpToDate && <M3Badge kind="installed" label={t.installedBadge} />}
              <M3Badge kind="version" label={`v${app.currentVersion}`} />
              <M3Badge kind="size" label={app.fileSize} />
              <M3Badge kind="date" label={app.releaseDate} />
            </div>
          </div>
          <PlayDownloadButton
            phase={installState?.phase || 'idle'}
            progress={installState?.progress || 0}
            isInstalled={isUpToDate}
            hasUpdate={hasUpdate}
            onAction={() => {
              if (onQuickDownload) onQuickDownload(app);
              else onOpen(app);
            }}
            onOpenApp={onOpenNativeApp ? () => onOpenNativeApp(app) : undefined}
            size="md"
          />
        </div>
        <p className="mt-1.5 text-xs text-[var(--md-on-surface-variant)] line-clamp-2 leading-relaxed">
          {app.changelog || app.tagline}
        </p>
      </div>
    </div>
  );
}

/** Live Featured Banner preview matching the real store carousel proportions */
export function FeaturedBannerPreview({ app }: { app: StoreApp }) {
  const { t } = useLanguage();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [app.featuredBgUrl]);

  const fallbackGradient =
    app.category === 'tools'
      ? 'from-[#0F172A] via-[#1E293B] to-[#334155]'
      : app.category === 'games'
      ? 'from-[#7C2D12] via-[#B45309] to-[#451A03]'
      : 'from-[#9E1410] via-[#B81D18] to-[#3F0B09]';
  const gradientClass = app.featuredGradient || fallbackGradient;
  const fallbackBg = app.featuredBgUrl || app.screenshots?.[0] || null;
  const previewVideoId = extractYouTubeVideoId(app.promoVideoUrl);
  const showBg = Boolean(fallbackBg) && !imgFailed;

  return (
    <div
      className={`relative w-full h-[180px] sm:h-[200px] rounded-[24px] overflow-hidden bg-gradient-to-br ${gradientClass} text-white flex items-end shadow-sm`}
    >
      {previewVideoId ? (
        <RawYouTubeBackground
          videoId={previewVideoId}
          fallbackImageUrl={fallbackBg}
          fallbackBlurImageUrl={app.coverUrl || null}
          gradientClass={gradientClass}
          alt={app.title || 'Featured banner preview'}
          autoplayWithSound={false}
        />
      ) : (
        showBg && (
          <img
            src={resolveImageUrl(fallbackBg!)}
            alt="Featured banner preview"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        )
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/82 via-black/40 to-black/14"
      />
      <div className="relative z-10 flex w-full items-end justify-between gap-3 p-4">
        <div className="flex items-end gap-3 min-w-0 flex-1">
          <AppIconTile
            title={app.title || 'App'}
            category={app.category}
            coverUrl={app.coverUrl}
            coverPreset={app.coverPreset}
            sizeClass="w-12 h-12 ring-white/30"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[10.5px] font-semibold text-white/80 truncate">
              {t.editorsChoice} · {CATEGORY_LABELS[app.category]}
            </p>
            <p className="font-display text-base font-bold text-white truncate leading-tight">
              {app.title || 'Featured App'}
            </p>
            <p className="text-[11px] text-white/85 truncate">{app.authorName || 'Developer'}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <StarRatingBadge
                rating={0}
                size="sm"
                className="!bg-black/45 !text-amber-300 !ring-white/20 backdrop-blur-xs"
              />
              <DownloadMilestoneBadge
                count={app.downloadCount || 0}
                size="sm"
                className={
                  (app.downloadCount || 0) < 1000
                    ? '!bg-black/45 !text-white/95 ring-1 ring-inset ring-white/20 backdrop-blur-xs'
                    : 'shadow-sm'
                }
              />
              <PegiBadge system={app.ageRatingSystem} value={app.ageRatingValue} size="sm" />
            </div>
          </div>
        </div>
        <span className="shrink-0 px-4 py-1.5 rounded-full bg-white text-[#141519] text-xs font-semibold">
          {t.install}
        </span>
      </div>
    </div>
  );
}

/** Compact Material Design 3 filled preview card used inside AdminAppForm */
export function AppBannerCard({
  app,
  onOpen,
  onQuickDownload,
  isInstalled = false,
  hasUpdate = false,
  installState,
  onOpenNativeApp,
}: AppCardProps & {
  isInstalled?: boolean;
  hasUpdate?: boolean;
  installState?: PlayInstallState;
  onOpenNativeApp?: (app: StoreApp) => void;
}) {
  return (
    <div
      onClick={() => onOpen(app)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(app);
        }
      }}
      className="flex items-center gap-3.5 p-4 rounded-[24px] bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] transition-colors cursor-pointer"
    >
      <div className="relative shrink-0">
        <AppIconTile
          title={app.title}
          category={app.category}
          coverUrl={app.coverUrl}
          coverPreset={app.coverPreset}
          sizeClass="w-14 h-14"
        />
        {isInstalled && (
          <InstalledMiniIcon
            size="xs"
            className="pointer-events-none absolute -bottom-1 -end-1 w-4.5 h-4.5 rounded-[5px]"
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
          {app.title}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {app.passExclusive ? (
            <PassExclusiveBadge label="Exclusive" />
          ) : app.inStudioPass ? (
            <StudioPassBadge label="Pass" />
          ) : null}
          <M3Badge kind="version" label={`v${app.currentVersion}`} />
          <M3Badge kind="size" label={app.fileSize} />
          <PegiBadge system={app.ageRatingSystem} value={app.ageRatingValue} />
        </div>
      </div>
      <PlayDownloadButton
        phase={installState?.phase || 'idle'}
        progress={installState?.progress || 0}
        isInstalled={isInstalled}
        hasUpdate={hasUpdate}
        onAction={() => {
          if (onQuickDownload) onQuickDownload(app);
          else onOpen(app);
        }}
        onOpenApp={onOpenNativeApp ? () => onOpenNativeApp(app) : undefined}
        size="md"
      />
    </div>
  );
}
