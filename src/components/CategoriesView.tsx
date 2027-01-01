import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { LISTING_CATEGORY_IDS, type ListingCategoryId, type StoreApp } from '../types.ts';
import {
  evaluateAppAvailability,
  getAppListingCategory,
} from '../utils/countryAvailability.ts';
import { getAppPackageName } from '../utils/deviceUpdates.ts';
import { useLanguage } from '../i18n.tsx';
import { AppIconTile } from './AppIconTile.tsx';
import { AppChartRow } from './AppCard.tsx';
import { CategoryIconBadge, LISTING_CATEGORY_VISUALS } from './StoreIcons.tsx';

interface CategoriesViewProps {
  apps: StoreApp[];
  installedMap: Record<string, boolean>;
  unlockedMap?: Record<string, boolean>;
  preRegisteredMap?: Record<string, boolean>;
  userCountry: string;
  onOpenApp: (app: StoreApp) => void;
  onQuickDownload: (app: StoreApp) => void;
  onTogglePreRegister?: (app: StoreApp) => void;
}

export function CategoriesView({
  apps,
  installedMap,
  unlockedMap,
  preRegisteredMap,
  userCountry,
  onOpenApp,
  onQuickDownload,
  onTogglePreRegister,
}: CategoriesViewProps) {
  const { lang, t } = useLanguage();
  const [selectedCategory, setSelectedCategory] = useState<ListingCategoryId | null>(null);

  const grouped = useMemo(() => {
    const map: Record<ListingCategoryId, StoreApp[]> = {
      apps: [],
      games: [],
      tools: [],
      art_design: [],
      auto_vehicles: [],
      books_reference: [],
      business: [],
      communication: [],
      dating_social: [],
      education: [],
      entertainment: [],
      health_fitness: [],
      music_audio: [],
      productivity: [],
    };
    for (const app of apps) {
      const catId = getAppListingCategory(app);
      map[catId].push(app);
    }
    return map;
  }, [apps]);

  const activeCategories = useMemo(
    () =>
      LISTING_CATEGORY_IDS.map((id) => ({ id, items: grouped[id] })).filter(
        (entry) => entry.items.length > 0
      ),
    [grouped]
  );

  if (selectedCategory) {
    const visual = LISTING_CATEGORY_VISUALS[selectedCategory];
    const list = grouped[selectedCategory] || [];
    const title = lang === 'ar' ? visual.labelAr : visual.label;
    const subtitle = lang === 'ar' ? visual.subtitleAr : visual.subtitle;

    return (
      <div
        key={`cat-${selectedCategory}`}
        className="max-w-4xl px-4 sm:px-6 lg:px-8 pt-6 pb-5 space-y-5 animate-page-enter"
      >
        <button
          type="button"
          onClick={() => setSelectedCategory(null)}
          className="inline-flex items-center gap-2 rounded-full bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] px-4 py-2 text-sm font-semibold text-[var(--md-on-surface)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
          {t.allCategories}
        </button>

        <div className="flex items-center gap-4 rounded-[24px] bg-[var(--md-surface-container)] p-5 border border-[var(--md-outline-variant)]/25">
          <CategoryIconBadge category={selectedCategory} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold text-[var(--md-on-surface)] truncate">
              {title}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--md-on-surface-variant)]">{subtitle}</p>
          </div>
          <span className="shrink-0 rounded-full bg-[var(--md-surface-container-high)] px-3 py-1 text-xs font-semibold text-[var(--md-on-surface-variant)] tabular-nums">
            {list.length} {t.appsCount}
          </span>
        </div>

        {list.length === 0 ? (
          <div className="rounded-[24px] bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/25 p-10 text-center space-y-2.5 flex flex-col items-center">
            <CategoryIconBadge category={selectedCategory} size="lg" />
            <p className="text-sm font-semibold text-[var(--md-on-surface)]">
              {t.noAppsInCategory}
            </p>
            <p className="text-xs text-[var(--md-on-surface-variant)]">{subtitle}</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {list.map((app, idx) => {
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
                  isInstalled={Boolean(installedMap[getAppPackageName(app)])}
                  isUnlocked={Boolean(unlockedMap?.[app.id])}
                  isComingSoon={avail.comingSoon}
                  isPreRegistered={Boolean(preRegisteredMap?.[app.id])}
                  onPreRegister={onTogglePreRegister}
                  unavailableLabel={avail.available || avail.comingSoon ? undefined : avail.badge}
                />
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div key="cat-index" className="max-w-3xl px-4 sm:px-6 lg:px-8 pt-6 pb-5 space-y-6 animate-page-enter">
      {/* ACTIVE CATEGORIES */}
      {activeCategories.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)]">
              {t.activeCategories}
            </h2>
          </div>
          <div className="space-y-2.5">
            {activeCategories.slice(0, 3).map(({ id, items }, idx) => {
              const visual = LISTING_CATEGORY_VISUALS[id];
              const title = lang === 'ar' ? visual.labelAr : visual.label;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedCategory(id)}
                  style={{ animationDelay: `${Math.min(idx, 6) * 40}ms` }}
                  className="group hover-lift animate-stagger-in w-full flex items-center gap-3.5 px-4 py-3.5 rounded-[22px] bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/25 text-start transition-colors"
                >
                  <span className="transition-transform duration-200 group-hover:scale-105">
                    <CategoryIconBadge category={id} size="md" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-[15px] font-bold text-[var(--md-on-surface)] truncate">
                      {title}
                    </p>
                    <p className="text-xs text-[var(--md-on-surface-variant)] tabular-nums">
                      {items.length} {t.appsCount}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {items.slice(0, 3).map((item) => (
                      <AppIconTile
                        key={item.id}
                        title={item.title}
                        category={item.category}
                        coverUrl={item.coverUrl}
                        coverPreset={item.coverPreset}
                        sizeClass="w-10 h-10"
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ALL CATEGORIES (14 exact listings in clean grouped list) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)]">
            {t.allCategories}
          </h2>
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)] tabular-nums">
            {LISTING_CATEGORY_IDS.length} {t.categoriesCount}
          </span>
        </div>

        <div className="rounded-[24px] bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/25 divide-y divide-[var(--md-outline-variant)]/25 overflow-hidden">
          {LISTING_CATEGORY_IDS.map((catId, idx) => {
            const visual = LISTING_CATEGORY_VISUALS[catId];
            const count = grouped[catId].length;
            const title = lang === 'ar' ? visual.labelAr : visual.label;
            const subtitle = lang === 'ar' ? visual.subtitleAr : visual.subtitle;
            const showCount = catId === 'apps' || catId === 'games' || catId === 'tools' || count > 0;

            return (
              <button
                key={catId}
                type="button"
                onClick={() => setSelectedCategory(catId)}
                style={{ animationDelay: `${Math.min(idx, 10) * 28}ms` }}
                className="group animate-stagger-in w-full flex items-center gap-3.5 px-4 py-3.5 hover:bg-[var(--md-surface-container-high)] text-start transition-colors"
              >
                <span className="transition-transform duration-200 group-hover:scale-105">
                  <CategoryIconBadge category={catId} size="md" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[15px] font-bold text-[var(--md-on-surface)] truncate leading-snug">
                    {title}
                  </p>
                  <p className="text-xs text-[var(--md-on-surface-variant)] truncate mt-0.5">
                    {subtitle}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {showCount && (
                    <span className="px-2.5 py-1 rounded-full bg-[var(--md-surface-container-highest)] text-[11px] font-semibold text-[var(--md-on-surface-variant)] tabular-nums">
                      {count} {t.appsCount}
                    </span>
                  )}
                  <ChevronRight
                    className="w-4 h-4 text-[var(--md-on-surface-variant)] transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                    strokeWidth={2.2}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
