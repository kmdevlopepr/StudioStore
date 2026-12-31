import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import type { StoreApp, TrendingItem } from '../types.ts';
import { getAppPackageName } from '../utils/deviceUpdates.ts';
import { resolveImageUrl } from '../utils/imageUrl.ts';
import { useLanguage } from '../i18n.tsx';
import { AppIconTile } from './AppIconTile.tsx';
import { M3Badge, SectionIconBadge } from './StoreIcons.tsx';

export const trendingDefaultBanner = '/src/assets/images/trending_hero_banner_1798399907160.jpg';

interface TrendingSectionProps {
  items: TrendingItem[];
  apps: StoreApp[];
  installedMap?: Record<string, boolean>;
  onOpenApp: (app: StoreApp) => void;
  onSeeAll?: () => void;
}

export function TrendingSection({
  items,
  apps,
  installedMap,
  onOpenApp,
  onSeeAll,
}: TrendingSectionProps) {
  const { t } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const enabledItems = items.filter((item) => item.enabled && item.title.trim().length > 0);
  const topApp = [...apps].sort((a, b) => b.downloadCount - a.downloadCount)[0];

  const effectiveItems: TrendingItem[] =
    enabledItems.length > 0
      ? enabledItems
      : [
          {
            id: 'default-trending',
            eyebrow: t.trendingThisWeek,
            title: t.trendingHeadlineDefault,
            subtitle: t.trendingSubtitleDefault,
            imageUrl: trendingDefaultBanner,
            appId: topApp?.id || '',
            ctaLabel: t.exploreNow,
            enabled: true,
          },
        ];

  useEffect(() => {
    if (activeIndex >= effectiveItems.length) setActiveIndex(0);
  }, [activeIndex, effectiveItems.length]);

  useEffect(() => {
    if (effectiveItems.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % effectiveItems.length);
    }, 7500);
    return () => window.clearInterval(timer);
  }, [effectiveItems.length]);

  const current = effectiveItems[activeIndex] || effectiveItems[0];
  const linkedApp = current.appId
    ? apps.find((a) => a.id === current.appId)
    : undefined;
  const isInstalled = linkedApp
    ? Boolean(installedMap?.[getAppPackageName(linkedApp)])
    : false;
  const ageText = linkedApp
    ? `${linkedApp.ageRatingSystem || 'PEGI'} ${linkedApp.ageRatingValue || '3'}`
    : '';

  const resolvedImg =
    current.imageUrl && !failedImages[current.id]
      ? resolveImageUrl(current.imageUrl)
      : resolveImageUrl(trendingDefaultBanner);

  const handleAction = () => {
    if (linkedApp) {
      onOpenApp(linkedApp);
    } else if (onSeeAll) {
      onSeeAll();
    } else if (topApp) {
      onOpenApp(topApp);
    }
  };

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5 min-w-0">
          <SectionIconBadge icon={TrendingUp} tone="primary" />
          <h2 className="font-display text-[17.5px] sm:text-[18.5px] font-bold tracking-[-0.015em] text-[var(--md-on-surface)] truncate">
            {t.trendingThisWeek}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {effectiveItems.length > 1 && (
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous trending story"
                onClick={() =>
                  setActiveIndex((prev) => (prev - 1 + effectiveItems.length) % effectiveItems.length)
                }
                className="w-8 h-8 rounded-full bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
              </button>
              <button
                type="button"
                aria-label="Next trending story"
                onClick={() => setActiveIndex((prev) => (prev + 1) % effectiveItems.length)}
                className="w-8 h-8 rounded-full bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] flex items-center justify-center transition-colors"
              >
                <ChevronRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            </div>
          )}
          {onSeeAll && (
            <button
              type="button"
              onClick={onSeeAll}
              aria-label={`View all ${t.trendingThisWeek}`}
              className="min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center rounded-full text-[var(--md-primary)] hover:bg-[var(--md-primary-container)]/55 transition-colors shrink-0"
            >
              <ChevronRight className="w-5 h-5 rtl:rotate-180" strokeWidth={2.2} />
            </button>
          )}
        </div>
      </div>

      <div className="px-4 sm:px-6 lg:px-8">
        <div
          role="button"
          tabIndex={0}
          onClick={handleAction}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleAction();
            }
          }}
          className="group relative overflow-hidden rounded-[30px] bg-[#181212] text-white min-h-[300px] sm:min-h-[340px] lg:min-h-[380px] p-5 sm:p-7 lg:p-8 flex flex-col justify-between gap-6 shadow-sm cursor-pointer ring-1 ring-inset ring-white/10"
        >
          <img
            src={resolvedImg}
            alt={current.title}
            referrerPolicy="no-referrer"
            onError={() =>
              setFailedImages((prev) =>
                prev[current.id] ? prev : { ...prev, [current.id]: true }
              )
            }
            className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />

          {/* Smooth MD3 contrast scrim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/92 via-black/52 to-black/22"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/68 via-black/22 to-transparent rtl:bg-gradient-to-l"
          />

          {/* Top row in normal flow: eyebrow + slide indicators (prevents overlap) */}
          <div className="relative z-10 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 backdrop-blur-md px-3 py-1 text-[11px] font-semibold text-white ring-1 ring-inset ring-white/25 max-w-full truncate">
              <TrendingUp className="w-3.5 h-3.5 text-[#FFB4AB] shrink-0" strokeWidth={2.3} />
              <span className="truncate">{current.eyebrow || t.trendingThisWeek}</span>
            </span>

            {effectiveItems.length > 1 && (
              <div className="flex items-center gap-1.5 shrink-0 rounded-full bg-black/35 backdrop-blur-md px-2.5 py-1.5 ring-1 ring-inset ring-white/15">
                {effectiveItems.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    aria-label={`Show trending item ${idx + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveIndex(idx);
                    }}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      idx === activeIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/45 hover:bg-white/75'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Bottom row in normal flow: headline, copy, linked app badges, and CTA */}
          <div
            key={current.id}
            className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-5 animate-page-enter"
          >
            <div className="max-w-2xl min-w-0 space-y-2.5">
              <h3 className="font-display text-[22px] sm:text-[28px] lg:text-[32px] font-bold tracking-[-0.02em] leading-[1.26] text-white break-words">
                {current.title}
              </h3>
              {current.subtitle && (
                <p className="text-[13px] sm:text-sm text-white/85 leading-[1.55] line-clamp-3 max-w-xl break-words">
                  {current.subtitle}
                </p>
              )}

              {linkedApp && (
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-2 rounded-2xl bg-black/45 backdrop-blur-md pe-3 ps-1.5 py-1.5 ring-1 ring-inset ring-white/15 max-w-full">
                    <AppIconTile
                      title={linkedApp.title}
                      category={linkedApp.category}
                      coverUrl={linkedApp.coverUrl}
                      coverPreset={linkedApp.coverPreset}
                      sizeClass="w-8 h-8 ring-white/20"
                    />
                    <span className="text-xs font-semibold text-white truncate max-w-[160px]">
                      {linkedApp.title}
                    </span>
                  </div>
                  {isInstalled && (
                    <M3Badge
                      kind="installed"
                      label={t.installedBadge}
                      className="bg-emerald-500/28 text-emerald-100 ring-emerald-300/35"
                    />
                  )}
                  <M3Badge
                    kind="age"
                    label={ageText}
                    className="bg-white/16 text-white ring-white/25"
                  />
                  <M3Badge
                    kind="version"
                    label={`v${linkedApp.currentVersion}`}
                    className="bg-white/16 text-white ring-0"
                  />
                  <M3Badge
                    kind="size"
                    label={linkedApp.fileSize}
                    className="bg-white/16 text-white ring-0"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-start lg:justify-end shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAction();
                }}
                className="group/cta min-h-[44px] px-6 rounded-full bg-white text-[#1E1B1A] hover:bg-white/92 text-sm font-semibold inline-flex items-center gap-2 shadow-lg transition-all active:scale-[0.97] whitespace-nowrap"
              >
                <span>{current.ctaLabel || t.exploreNow}</span>
                <ArrowRight
                  className="w-4 h-4 transition-transform duration-200 group-hover/cta:translate-x-0.5 rtl:rotate-180 rtl:group-hover/cta:-translate-x-0.5"
                  strokeWidth={2.3}
                />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Compact live preview card used inside the Admin Dashboard Trending editor */
export function TrendingItemPreview({
  item,
  linkedApp,
}: {
  item: TrendingItem;
  linkedApp?: StoreApp;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [item.imageUrl]);

  const imgSrc =
    item.imageUrl && !failed
      ? resolveImageUrl(item.imageUrl)
      : resolveImageUrl(trendingDefaultBanner);

  return (
    <div className="relative min-h-[200px] w-full overflow-hidden rounded-[22px] bg-[#181212] text-white p-4 flex flex-col justify-between gap-4 ring-1 ring-inset ring-black/10">
      <img
        src={imgSrc}
        alt={item.title || 'Trending preview'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/92 via-black/50 to-black/20"
      />
      <div className="relative z-10">
        <span className="inline-flex items-center rounded-full bg-white/18 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-semibold text-white ring-1 ring-inset ring-white/25 max-w-full truncate">
          {item.eyebrow || 'Trending this week'}
        </span>
      </div>
      <div className="relative z-10 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-display text-base sm:text-lg font-bold leading-snug text-white break-words line-clamp-2">
            {item.title || 'Trending headline'}
          </p>
          <p className="text-[11.5px] text-white/82 leading-relaxed line-clamp-2 break-words">
            {item.subtitle || 'Short promotional description shown below the headline.'}
          </p>
          {linkedApp && (
            <p className="text-[10.5px] font-semibold text-white/90 truncate">
              Linked app: {linkedApp.title}
            </p>
          )}
        </div>
        <span className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-semibold text-[#1E1B1A] whitespace-nowrap">
          {item.ctaLabel || 'Explore now'}
        </span>
      </div>
    </div>
  );
}
