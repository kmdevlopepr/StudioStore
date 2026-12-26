import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  HardDrive,
  RefreshCw,
  Tag,
  type LucideIcon,
} from 'lucide-react';
import { CATEGORY_LABELS, type StoreApp } from '../types.ts';
import { AppIconTile } from './AppIconTile.tsx';
import { CATEGORY_VISUALS, formatDownloads, MetaItem } from './StoreIcons.tsx';

interface AppCardProps {
  app: StoreApp;
  onOpen: (app: StoreApp) => void;
  onQuickDownload?: (app: StoreApp) => void;
}

/** Play-style squircle tile with app name and crisp icon-paired size caption */
export function AppCard({ app, onOpen }: AppCardProps) {
  return (
    <button
      type="button"
      onClick={() => onOpen(app)}
      aria-label={`${app.title}, version ${app.currentVersion}, ${app.fileSize}`}
      title={`${app.title} · v${app.currentVersion} · ${app.fileSize}`}
      className="group flex flex-col items-start text-left w-full shrink-0 rounded-2xl p-1.5 -m-1.5 transition-all hover:bg-slate-100/80 dark:hover:bg-zinc-800/50 active:scale-[0.98]"
    >
      <div className="w-full aspect-square transition-transform duration-150 ease-out group-hover:-translate-y-0.5">
        <AppIconTile
          title={app.title}
          category={app.category}
          coverUrl={app.coverUrl}
          coverPreset={app.coverPreset}
          sizeClass="w-full h-full"
        />
      </div>
      <span className="mt-2 text-[12.5px] sm:text-[13px] font-semibold text-[#111318] dark:text-zinc-100 leading-[1.28] line-clamp-2 w-full">
        {app.title}
      </span>
      <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums truncate w-full">
        <HardDrive className="w-3 h-3 shrink-0 opacity-70" strokeWidth={2} />
        <span className="truncate">{app.fileSize}</span>
      </span>
    </button>
  );
}

/** Signature Android Store featured carousel banner with dots & prev/next controls */
export function AppCarouselBanner({
  apps,
  onOpen,
  onQuickDownload,
}: {
  apps: StoreApp[];
  onOpen: (app: StoreApp) => void;
  onQuickDownload: (app: StoreApp) => void;
}) {
  const slides = apps.slice(0, 4);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (index >= slides.length) setIndex(0);
  }, [index, slides.length]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  if (slides.length === 0) return null;

  const app = slides[index] || slides[0];
  const catVisual = CATEGORY_VISUALS[app.category];
  const CatIcon = catVisual.icon;

  const slideBg =
    app.category === 'games'
      ? 'from-[#181210] via-[#271812] to-[#57200D]'
      : app.category === 'tools'
      ? 'from-[#0F131A] via-[#192231] to-[#273449]'
      : 'from-[#14161C] via-[#1D1B22] to-[#4A1112]';

  return (
    <div className="px-4 sm:px-6 lg:px-8">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(app)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(app);
          }
        }}
        className={`group relative overflow-hidden rounded-[28px] bg-gradient-to-br ${slideBg} text-white p-5 sm:p-7 cursor-pointer shadow-[0_14px_38px_rgba(17,19,24,0.18)] ring-1 ring-white/10 transition-colors duration-300`}
      >
        {/* Subtle decorative blurred artwork backdrop when cover photo exists */}
        {app.coverUrl && (
          <img
            src={app.coverUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.16] scale-110 blur-xl transition-transform duration-500 group-hover:scale-115"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 w-64 h-64 rounded-full bg-[#D91E18]/30 blur-3xl"
        />

        <div className="relative flex flex-col sm:flex-row sm:items-center gap-5 min-h-[124px]">
          <AppIconTile
            title={app.title}
            category={app.category}
            coverUrl={app.coverUrl}
            coverPreset={app.coverPreset}
            sizeClass="w-[72px] h-[72px] sm:w-[92px] sm:h-[92px] ring-2 ring-white/20"
          />

          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#FF9B96]">
              <CatIcon className="w-3.5 h-3.5" strokeWidth={2.2} />
              <span>Featured {CATEGORY_LABELS[app.category]}</span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 min-w-0">
              <h2 className="font-display text-xl sm:text-[26px] font-bold tracking-tight text-white leading-tight truncate">
                {app.title}
              </h2>
              <BadgeCheck className="w-5 h-5 text-[#FF8A85] shrink-0" aria-label="Verified" />
            </div>
            <p className="mt-1 text-sm text-zinc-200/90 line-clamp-2 max-w-xl">
              {app.tagline}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-200 font-mono">
              <MetaItem kind="version" value={`v${app.currentVersion}`} iconClassName="text-[#FF8A85]" />
              <MetaItem kind="size" value={app.fileSize} iconClassName="text-zinc-300" />
              <MetaItem kind="android" value={(app.minAndroid || 'Android 8.0+').replace('Android ', '')} iconClassName="text-zinc-300" />
              <MetaItem kind="downloads" value={formatDownloads(app.downloadCount)} iconClassName="text-zinc-300" />
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickDownload(app);
            }}
            className="self-start sm:self-center shrink-0 min-h-[44px] px-6 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors shadow-lg active:scale-[0.98]"
          >
            <Download className="w-4 h-4" strokeWidth={2.2} />
            Install
          </button>
        </div>

        {/* Bottom Carousel Indicators + Prev/Next Controls */}
        {slides.length > 1 && (
          <div className="relative mt-4 pt-2 flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Show featured item ${s.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIndex(idx);
                  }}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === index
                      ? 'w-6 bg-white'
                      : 'w-1.5 bg-white/35 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>

            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous featured app"
                onClick={(e) => {
                  e.stopPropagation();
                  setIndex((prev) => (prev - 1 + slides.length) % slides.length);
                }}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next featured app"
                onClick={(e) => {
                  e.stopPropagation();
                  setIndex((prev) => (prev + 1) % slides.length);
                }}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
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
  apps,
  onOpenApp,
  onQuickDownload,
  onSeeAll,
}: {
  title: string;
  icon?: LucideIcon;
  apps: StoreApp[];
  onOpenApp: (app: StoreApp) => void;
  onQuickDownload: (app: StoreApp) => void;
  onSeeAll?: () => void;
}) {
  if (apps.length === 0) return null;

  // Group into columns of 3 rows each
  const columns: StoreApp[][] = [];
  for (let i = 0; i < Math.min(apps.length, 9); i += 3) {
    columns.push(apps.slice(i, i + 3));
  }

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && (
            <span className="w-7 h-7 rounded-lg bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#D91E18] dark:text-[#FF8A85] flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" strokeWidth={2.2} />
            </span>
          )}
          <h2 className="font-display text-[17px] sm:text-[18px] font-bold tracking-tight text-[#111318] dark:text-white truncate">
            {title}
          </h2>
        </div>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            aria-label={`View all ${title}`}
            className="min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center rounded-full text-[#D91E18] dark:text-[#FF8A85] hover:bg-[#FDECEC] dark:hover:bg-[#D91E18]/20 transition-colors shrink-0"
          >
            <ChevronRight className="w-5 h-5" strokeWidth={2.2} />
          </button>
        )}
      </div>

      <div className="flex xl:grid xl:grid-cols-3 gap-4 overflow-x-auto xl:overflow-visible no-scrollbar px-4 sm:px-6 lg:px-8 pb-1 snap-x snap-mandatory">
        {columns.map((col, colIdx) => (
          <div
            key={colIdx}
            className="w-[84vw] max-w-[360px] xl:w-auto xl:max-w-none shrink-0 snap-start rounded-2xl bg-[#F7F8FA]/70 dark:bg-[#15181F]/80 border border-slate-200/60 dark:border-zinc-800/70 divide-y divide-slate-200/50 dark:divide-zinc-800/70 overflow-hidden"
          >
            {col.map((app) => {
              const catVisual = CATEGORY_VISUALS[app.category];
              const CatIcon = catVisual.icon;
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
                  className="flex items-center gap-3 p-3 hover:bg-white dark:hover:bg-[#1C2029] transition-colors cursor-pointer"
                >
                  <AppIconTile
                    title={app.title}
                    category={app.category}
                    coverUrl={app.coverUrl}
                    coverPreset={app.coverPreset}
                    sizeClass="w-[52px] h-[52px]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-semibold text-[#111318] dark:text-white truncate">
                      {app.title}
                    </p>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1 truncate">
                        <CatIcon className="w-3 h-3 shrink-0 opacity-80" strokeWidth={2} />
                        {CATEGORY_LABELS[app.category]}
                      </span>
                      <MetaItem kind="size" value={app.fileSize} className="font-mono" />
                    </div>
                    <div className="mt-0.5 flex items-center gap-2.5 text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                      <MetaItem kind="version" value={`v${app.currentVersion}`} />
                      <MetaItem kind="downloads" value={formatDownloads(app.downloadCount)} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickDownload(app);
                    }}
                    className="shrink-0 min-h-[34px] px-3.5 rounded-full bg-white dark:bg-[#232833] text-[#B31410] dark:text-[#FF8A85] border border-slate-200/80 dark:border-zinc-700 hover:bg-[#D91E18] hover:border-[#D91E18] hover:text-white text-xs font-semibold transition-colors"
                  >
                    Get
                  </button>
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
  apps,
  onOpenApp,
  onSeeAll,
}: {
  title: string;
  icon?: LucideIcon;
  apps: StoreApp[];
  onOpenApp: (app: StoreApp) => void;
  onSeeAll?: () => void;
}) {
  if (apps.length === 0) return null;

  return (
    <section className="space-y-3.5">
      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && (
            <span className="w-7 h-7 rounded-lg bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#D91E18] dark:text-[#FF8A85] flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" strokeWidth={2.2} />
            </span>
          )}
          <h2 className="font-display text-[17px] sm:text-[18px] font-bold tracking-tight text-[#111318] dark:text-white truncate">
            {title}
          </h2>
        </div>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            aria-label={`View all ${title}`}
            className="min-w-[36px] min-h-[36px] -mr-2 flex items-center justify-center rounded-full text-[#D91E18] dark:text-[#FF8A85] hover:bg-[#FDECEC] dark:hover:bg-[#D91E18]/20 transition-colors shrink-0"
          >
            <ChevronRight className="w-5 h-5" strokeWidth={2.2} />
          </button>
        )}
      </div>

      <div className="flex lg:grid lg:grid-cols-6 xl:grid-cols-7 gap-3.5 sm:gap-5 overflow-x-auto lg:overflow-visible no-scrollbar px-4 sm:px-6 lg:px-8 pb-1 snap-x snap-mandatory">
        {apps.map((app) => (
          <div
            key={app.id}
            className="w-[80px] sm:w-[94px] lg:w-auto shrink-0 snap-start"
          >
            <AppCard app={app} onOpen={onOpenApp} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Ranked list row for Top charts with crisp size, version, downloads & category icons */
export function AppChartRow({
  app,
  rank,
  onOpen,
  onQuickDownload,
}: AppCardProps & { rank: number }) {
  const catVisual = CATEGORY_VISUALS[app.category];
  const CatIcon = catVisual.icon;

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
      className="group flex items-center gap-3.5 px-3 py-3 rounded-2xl hover:bg-slate-100/80 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer"
    >
      <span
        className={`w-7 text-center text-sm font-bold tabular-nums shrink-0 ${
          rank <= 3
            ? 'text-[#D91E18] dark:text-[#FF8A85]'
            : 'text-slate-400 dark:text-zinc-500'
        }`}
      >
        {rank}
      </span>

      <AppIconTile
        title={app.title}
        category={app.category}
        coverUrl={app.coverUrl}
        coverPreset={app.coverPreset}
        sizeClass="w-14 h-14"
      />

      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold text-[#111318] dark:text-zinc-100 truncate">
          {app.title}
        </h3>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <CatIcon className="w-3.5 h-3.5 shrink-0 opacity-80" strokeWidth={2} />
            {CATEGORY_LABELS[app.category]}
          </span>
          <MetaItem kind="version" value={`v${app.currentVersion}`} className="font-mono text-[11.5px]" />
          <MetaItem kind="size" value={app.fileSize} className="font-mono text-[11.5px]" />
          <MetaItem kind="downloads" value={formatDownloads(app.downloadCount)} className="hidden sm:inline-flex font-mono text-[11.5px]" />
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (onQuickDownload) onQuickDownload(app);
          else onOpen(app);
        }}
        className="shrink-0 min-h-[38px] px-4 py-1.5 rounded-full bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#B31410] dark:text-[#FF8A85] hover:bg-[#D91E18] hover:text-white dark:hover:bg-[#D91E18] dark:hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" strokeWidth={2.2} />
        Install
      </button>
    </div>
  );
}

/** Updates row showing version, size, and date icons plus Update CTA */
export function AppUpdateRow({ app, onOpen, onQuickDownload }: AppCardProps) {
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
      className="flex items-start gap-3.5 px-4 py-3.5 rounded-2xl hover:bg-slate-100/70 dark:hover:bg-zinc-800/50 transition-colors cursor-pointer"
    >
      <AppIconTile
        title={app.title}
        category={app.category}
        coverUrl={app.coverUrl}
        coverPreset={app.coverPreset}
        sizeClass="w-12 h-12 mt-0.5"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#111318] dark:text-white truncate">
              {app.title}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] font-mono text-slate-500 dark:text-zinc-400">
              <MetaItem kind="version" value={`v${app.currentVersion}`} iconClassName="text-[#D91E18] dark:text-[#FF8A85]" />
              <MetaItem kind="size" value={app.fileSize} />
              <MetaItem kind="date" value={app.releaseDate} />
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onQuickDownload) onQuickDownload(app);
              else onOpen(app);
            }}
            className="shrink-0 min-h-[36px] px-4 rounded-full bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#B31410] dark:text-[#FF8A85] hover:bg-[#D91E18] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={2.2} />
            Update
          </button>
        </div>
        <p className="mt-1.5 text-xs text-slate-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
          {app.changelog || app.tagline}
        </p>
      </div>
    </div>
  );
}

/** Compact Preview Banner Card used inside AdminAppForm preview */
export function AppBannerCard({ app, onOpen, onQuickDownload }: AppCardProps) {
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
      className="flex items-center gap-3.5 p-4 rounded-2xl bg-white dark:bg-[#191D25] border border-slate-200/80 dark:border-zinc-800 shadow-sm cursor-pointer"
    >
      <AppIconTile
        title={app.title}
        category={app.category}
        coverUrl={app.coverUrl}
        coverPreset={app.coverPreset}
        sizeClass="w-14 h-14"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[#111318] dark:text-white truncate">
          {app.title}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] font-mono text-slate-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <Tag className="w-3 h-3" />v{app.currentVersion}
          </span>
          <span className="inline-flex items-center gap-1">
            <HardDrive className="w-3 h-3" />{app.fileSize}
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (onQuickDownload) onQuickDownload(app);
          else onOpen(app);
        }}
        className="shrink-0 px-4 py-1.5 rounded-full bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#B31410] dark:text-[#FF8A85] text-xs font-semibold inline-flex items-center gap-1.5"
      >
        <Download className="w-3.5 h-3.5" />
        Install
      </button>
    </div>
  );
}
