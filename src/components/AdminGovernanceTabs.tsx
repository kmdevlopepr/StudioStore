import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  CheckCircle2,
  Code2,
  Flag,
  Gift,
  ImagePlus,
  Megaphone,
  Plus,
  Save,
  Send,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  APP_STATUS_LABELS,
  DEFAULT_STORE_CONFIG,
  FEATURED_GRADIENT_PRESETS,
  FIELD_LIMITS,
  REPORT_REASON_LABELS,
  type AppReport,
  type AppReview,
  type DeveloperProfile,
  type OfferBadgeKind,
  type OfferItemKind,
  type ReportStatus,
  type StoreApp,
  type StoreConfig,
  type StoreOfferItem,
  type StoreSectionId,
  type TrendingItem,
} from '../types.ts';
import {
  deleteAppReview,
  fetchAllDeveloperProfiles,
  fetchAllReports,
  fetchAppReviews,
  resolveReport,
  reviewDeveloperProfile,
  saveStoreConfig,
  setAppStatus,
  updateAppFeatured,
} from '../services/storeService.ts';
import { DEFAULT_OFFER_BANNER } from '../data/showcaseOffers.ts';
import { compressUploadedFeaturedBackground } from '../utils/apkValidator.ts';
import { getImageFileAccept } from '../utils/mobileFilePicker.ts';
import {
  computeEndsAtPreset,
  formatOfferEndsLabel,
  toDatetimeLocalValue,
} from '../utils/offerCountdown.ts';
import { AppIconTile } from './AppIconTile.tsx';
import { FilePickerButton } from './FilePickerButton.tsx';
import { TrendingItemPreview } from './TrendingSection.tsx';

const SECTION_LABELS: Record<StoreSectionId, string> = {
  featured: 'Featured carousel banner',
  trending: 'Trending this week spotlight',
  suggested: 'Suggested for you',
  apps: 'Everyday apps',
  tools: 'Tools & utilities',
  games: 'Recommended games',
  recent: 'Recently updated',
};

const resolveConfiguredOffers = (cfg: StoreConfig): StoreOfferItem[] => {
  return Array.isArray(cfg.offers) ? cfg.offers : [];
};

const normalizeSectionOrder = (order: StoreSectionId[]): StoreSectionId[] => {
  const base = order.length > 0 ? [...order] : [...DEFAULT_STORE_CONFIG.sectionOrder];
  if (!base.includes('trending')) {
    const fIdx = base.indexOf('featured');
    if (fIdx >= 0) base.splice(fIdx + 1, 0, 'trending');
    else base.unshift('trending');
  }
  return base;
};

export function StorefrontCustomizerTab({
  apps,
  storeConfig,
  onSaveConfig,
  onRefreshStore,
  onNotify,
}: {
  apps: StoreApp[];
  storeConfig: StoreConfig;
  onSaveConfig: (next: StoreConfig) => void;
  onRefreshStore: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [announcementEnabled, setAnnouncementEnabled] = useState(
    storeConfig.announcementEnabled
  );
  const [announcementText, setAnnouncementText] = useState(storeConfig.announcementText);
  const [sectionOrder, setSectionOrder] = useState<StoreSectionId[]>(() =>
    normalizeSectionOrder(storeConfig.sectionOrder)
  );
  const [tagsDraft, setTagsDraft] = useState(storeConfig.defaultTags.join(', '));
  const [trendingItems, setTrendingItems] = useState<TrendingItem[]>(
    () => (Array.isArray(storeConfig.trendingItems) ? storeConfig.trendingItems : [])
  );
  const [offers, setOffers] = useState<StoreOfferItem[]>(() =>
    resolveConfiguredOffers(storeConfig)
  );
  const configSyncToken =
    typeof storeConfig.updatedAt === 'string'
      ? storeConfig.updatedAt
      : storeConfig.updatedAt
      ? String(storeConfig.updatedAt)
      : '';
  const lastConfigSyncRef = useRef<string>(configSyncToken);
  const [uploadingTrendId, setUploadingTrendId] = useState<string | null>(null);
  const [uploadingOfferId, setUploadingOfferId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!configSyncToken || configSyncToken === lastConfigSyncRef.current) return;
    lastConfigSyncRef.current = configSyncToken;
    setAnnouncementEnabled(storeConfig.announcementEnabled);
    setAnnouncementText(storeConfig.announcementText);
    setSectionOrder(normalizeSectionOrder(storeConfig.sectionOrder));
    setTagsDraft(storeConfig.defaultTags.join(', '));
    setTrendingItems(Array.isArray(storeConfig.trendingItems) ? storeConfig.trendingItems : []);
    setOffers(resolveConfiguredOffers(storeConfig));
  }, [configSyncToken, storeConfig]);

  const liveApps = apps.filter((a) => !a.isSamplePreview);

  const addTrendingItem = () => {
    if (trendingItems.length >= FIELD_LIMITS.trendingItemsMax) {
      onNotify(`You can add up to ${FIELD_LIMITS.trendingItemsMax} trending cards.`);
      return;
    }
    const newItem: TrendingItem = {
      id: `trend-${Date.now()}`,
      eyebrow: 'Trending this week',
      title: 'Fresh breakout pick',
      subtitle: 'Highlight a standout release, update, or collection with a custom banner.',
      imageUrl: '',
      appId: liveApps[0]?.id || '',
      ctaLabel: 'Explore now',
      enabled: true,
    };
    setTrendingItems((prev) => [...prev, newItem]);
  };

  const updateTrendingItem = (id: string, patch: Partial<TrendingItem>) => {
    setTrendingItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const moveTrendingItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= trendingItems.length) return;
    setTrendingItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const deleteTrendingItem = (id: string) => {
    setTrendingItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUploadTrendingImage = async (id: string, file?: File | null) => {
    if (!file) return;
    setUploadingTrendId(id);
    try {
      const res = await compressUploadedFeaturedBackground(file);
      updateTrendingItem(id, { imageUrl: res.dataUrl });
      onNotify('Trending image uploaded and compressed. Click Save storefront to publish.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setUploadingTrendId(null);
    }
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sectionOrder.length) return;
    const copy = [...sectionOrder];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    setSectionOrder(copy);
  };

  const addOfferItem = () => {
    if (offers.length >= FIELD_LIMITS.offersMax) {
      onNotify(`You can configure up to ${FIELD_LIMITS.offersMax} offers & notifications.`);
      return;
    }
    const newOffer: StoreOfferItem = {
      id: `offer-${Date.now()}`,
      kind: 'offer',
      badgeKind: 'gift',
      title: 'New Studio Store reward offer',
      summary: 'Save this offer and install an eligible app to claim bonus Diamonds.',
      description:
        'Unlock extra Studio Store Diamonds on selected Android apps. Offer applies immediately once saved.',
      terms: 'Valid once per account or browser profile while the promotion is active.',
      howToUse: [
        'Tap Save & claim on this offer page.',
        'Install or open any eligible app listed below.',
      ],
      endsAtLabel: 'Ends Dec 31, 2027',
      createdAt: new Date().toISOString(),
      appId: liveApps[0]?.id || '',
      eligibleAppIds: liveApps[0] ? [liveApps[0].id] : [],
      rewardDiamonds: 25,
      bannerUrl: DEFAULT_OFFER_BANNER,
      enabled: true,
    };
    setOffers((prev) => [newOffer, ...prev]);
  };

  const updateOfferItem = (id: string, patch: Partial<StoreOfferItem>) => {
    setOffers((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const moveOfferItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= offers.length) return;
    setOffers((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const deleteOfferItem = (id: string) => {
    setOffers((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUploadOfferBanner = async (id: string, file?: File | null) => {
    if (!file) return;
    setUploadingOfferId(id);
    try {
      const res = await compressUploadedFeaturedBackground(file);
      updateOfferItem(id, { bannerUrl: res.dataUrl });
      onNotify('Offer banner uploaded. Click Save storefront to publish.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setUploadingOfferId(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const next: StoreConfig = {
        ...storeConfig,
        announcementEnabled,
        announcementText: announcementText.trim(),
        sectionOrder,
        defaultTags: tagsDraft
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        trendingItems: trendingItems.filter((item) => item.title.trim().length > 0),
        offers: offers.filter((item) => item.title.trim().length > 0),
      };
      await saveStoreConfig(next);
      onSaveConfig(next);
      onNotify('Storefront settings saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save storefront settings.');
    } finally {
      setSaving(false);
    }
  };

  const toggleFeatured = async (app: StoreApp) => {
    try {
      await updateAppFeatured(app.id, !app.featured, app.featuredOrder ?? 0, app.featuredGradient);
      await onRefreshStore();
      onNotify(
        app.featured ? `Removed ${app.title} from featured banner.` : `Featured ${app.title}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update featured banner.');
    }
  };

  const updateOrder = async (app: StoreApp, nextOrder: number, gradient?: string) => {
    try {
      await updateAppFeatured(app.id, app.featured, Math.max(0, nextOrder), gradient);
      await onRefreshStore();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update banner order.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#111318] dark:text-white">
            Storefront Customizer
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            Configure announcements, home section order, featured banners, and default tags without
            editing code.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[#D91E18] px-5 text-sm font-semibold text-white hover:bg-[#B31410] disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving…' : 'Save storefront'}
        </button>
      </div>

      {/* Store Announcement */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#15181F]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#111318] dark:text-white">
            <Megaphone className="h-4 w-4 text-[#D91E18]" />
            Store Announcement Banner
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={announcementEnabled}
              onChange={(e) => setAnnouncementEnabled(e.target.checked)}
              className="h-4 w-4 rounded text-[#D91E18]"
            />
            Visible on home
          </label>
        </div>
        <input
          value={announcementText}
          onChange={(e) => setAnnouncementText(e.target.value)}
          maxLength={240}
          placeholder="e.g. New winter APK releases verified and ready to install."
          className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 dark:border-zinc-700 dark:bg-[#0F1115] dark:text-white"
        />
      </section>

      {/* Section Order */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#15181F]">
        <h3 className="text-sm font-bold text-[#111318] dark:text-white">Home Section Order</h3>
        <div className="space-y-2">
          {sectionOrder.map((sec, idx) => (
            <div
              key={sec}
              className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-[#0F1115]"
            >
              <span className="text-sm font-medium text-slate-800 dark:text-zinc-200">
                {idx + 1}. {SECTION_LABELS[sec]}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveSection(idx, -1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-zinc-800"
                  aria-label="Move section up"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === sectionOrder.length - 1}
                  onClick={() => moveSection(idx, 1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-zinc-800"
                  aria-label="Move section down"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Trending this week Manager */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#15181F]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
              <TrendingUp className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                Trending this week spotlight ({trendingItems.length}/{FIELD_LIMITS.trendingItemsMax})
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Add, edit, upload a big hero image, reorder, or remove spotlight cards shown on Home.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={trendingItems.length >= FIELD_LIMITS.trendingItemsMax}
            onClick={addTrendingItem}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-primary-container)] px-4 text-xs font-semibold text-[var(--md-on-primary-container)] hover:brightness-95 disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            Add trending card
          </button>
        </div>

        {trendingItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-zinc-700 dark:bg-[#0F1115]">
            <p className="text-sm font-semibold text-slate-700 dark:text-zinc-200">
              Using default Trending this week banner
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Click “Add trending card” to customize the headline, image, copy, and linked app, then click Save storefront.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {trendingItems.map((item, idx) => {
              const linked = item.appId
                ? apps.find((a) => a.id === item.appId)
                : undefined;
              return (
                <div
                  key={item.id}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-[#0F1115]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                      Card #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 pe-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(e) =>
                            updateTrendingItem(item.id, { enabled: e.target.checked })
                          }
                          className="h-4 w-4 rounded text-[#D91E18]"
                        />
                        Visible
                      </label>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTrendingItem(idx, -1)}
                        aria-label="Move trending card up"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-zinc-800"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === trendingItems.length - 1}
                        onClick={() => moveTrendingItem(idx, 1)}
                        aria-label="Move trending card down"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-zinc-800"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTrendingItem(item.id)}
                        aria-label="Delete trending card"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-rose-600 hover:bg-rose-100 dark:text-rose-400 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <TrendingItemPreview item={item} linkedApp={linked} />

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                        Eyebrow label
                      </label>
                      <input
                        value={item.eyebrow}
                        maxLength={FIELD_LIMITS.trendingEyebrowMax}
                        onChange={(e) =>
                          updateTrendingItem(item.id, { eyebrow: e.target.value })
                        }
                        placeholder="Trending this week"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                        Button text
                      </label>
                      <input
                        value={item.ctaLabel}
                        maxLength={FIELD_LIMITS.trendingCtaMax}
                        onChange={(e) =>
                          updateTrendingItem(item.id, { ctaLabel: e.target.value })
                        }
                        placeholder="Explore now"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                        Headline
                      </label>
                      <input
                        value={item.title}
                        maxLength={FIELD_LIMITS.trendingTitleMax}
                        onChange={(e) =>
                          updateTrendingItem(item.id, { title: e.target.value })
                        }
                        placeholder="Breakout apps everyone is installing right now"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                        Description text
                      </label>
                      <textarea
                        rows={2}
                        value={item.subtitle}
                        maxLength={FIELD_LIMITS.trendingSubtitleMax}
                        onChange={(e) =>
                          updateTrendingItem(item.id, { subtitle: e.target.value })
                        }
                        placeholder="Short promotional text shown over the banner image."
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                        Linked app (optional)
                      </label>
                      <select
                        value={item.appId}
                        onChange={(e) =>
                          updateTrendingItem(item.id, { appId: e.target.value })
                        }
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                      >
                        <option value="">No linked app (opens Top charts)</option>
                        {apps.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                        Big section image
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          value={item.imageUrl.startsWith('data:') ? '' : item.imageUrl}
                          onChange={(e) =>
                            updateTrendingItem(item.id, { imageUrl: e.target.value.trim() })
                          }
                          placeholder={
                            item.imageUrl.startsWith('data:')
                              ? 'Uploaded image active (paste URL to replace)'
                              : 'Paste HTTPS image URL…'
                          }
                          className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                        />
                        <FilePickerButton
                          accept={getImageFileAccept()}
                          disabled={uploadingTrendId === item.id}
                          onFileSelect={(file) => handleUploadTrendingImage(item.id, file)}
                          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--md-secondary-container)] px-3 text-xs font-semibold text-[var(--md-on-secondary-container)] hover:brightness-95 disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          <ImagePlus className="h-3.5 w-3.5" />
                          {uploadingTrendId === item.id ? '…' : 'Upload'}
                        </FilePickerButton>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Notifications & Offers Manager */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#15181F]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
              <Gift className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#111318] dark:text-white">
                Notifications &amp; offers ({offers.length}/{FIELD_LIMITS.offersMax})
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Publish promotional Diamond offers, app spotlights, terms, and eligible apps to the store feed.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={offers.length >= FIELD_LIMITS.offersMax}
            onClick={addOfferItem}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-primary-container)] px-4 text-xs font-semibold text-[var(--md-on-primary-container)] hover:brightness-95 disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            Add offer / notification
          </button>
        </div>

        {offers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-zinc-700 dark:bg-[#0F1115]">
            <Bell className="mx-auto h-6 w-6 text-slate-400" />
            <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-zinc-200">
              No custom offers configured
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Click “Add offer / notification” to create a promotional offer or store alert, then Save storefront.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {offers.map((offer, idx) => (
              <div
                key={offer.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-[#0F1115]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                    {offer.kind === 'notification' ? 'Notification' : 'Offer'} #{idx + 1}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 pe-2 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={offer.enabled}
                        onChange={(e) =>
                          updateOfferItem(offer.id, { enabled: e.target.checked })
                        }
                        className="h-4 w-4 rounded text-[#D91E18]"
                      />
                      Visible
                    </label>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveOfferItem(idx, -1)}
                      aria-label="Move offer up"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-zinc-800"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === offers.length - 1}
                      onClick={() => moveOfferItem(idx, 1)}
                      aria-label="Move offer down"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-zinc-800"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteOfferItem(offer.id)}
                      aria-label="Delete offer"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-rose-600 hover:bg-rose-100 dark:text-rose-400 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      Type
                    </label>
                    <select
                      value={offer.kind}
                      onChange={(e) =>
                        updateOfferItem(offer.id, { kind: e.target.value as OfferItemKind })
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                    >
                      <option value="offer">Promotional Offer</option>
                      <option value="notification">Store Notification</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      Icon style
                    </label>
                    <select
                      value={offer.badgeKind}
                      onChange={(e) =>
                        updateOfferItem(offer.id, { badgeKind: e.target.value as OfferBadgeKind })
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                    >
                      <option value="gift">Gift badge</option>
                      <option value="diamonds">Diamonds badge</option>
                      <option value="store">Store spotlight</option>
                      <option value="app">Linked app icon</option>
                      <option value="cleanup">Storage cleanup</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      Bonus Diamonds
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      value={offer.rewardDiamonds}
                      onChange={(e) =>
                        updateOfferItem(offer.id, {
                          rewardDiamonds: Math.max(0, Math.min(5000, Number(e.target.value) || 0)),
                        })
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-mono text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      Headline
                    </label>
                    <input
                      value={offer.title}
                      maxLength={FIELD_LIMITS.offerTitleMax}
                      onChange={(e) => updateOfferItem(offer.id, { title: e.target.value })}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      End date label
                    </label>
                    <input
                      value={offer.endsAtLabel}
                      maxLength={60}
                      placeholder="Ends Jan 10, 2027"
                      onChange={(e) => updateOfferItem(offer.id, { endsAtLabel: e.target.value })}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                        Expiration deadline (countdown &amp; auto-lock)
                      </label>
                      <div className="flex flex-wrap items-center gap-1">
                        {[
                          { label: '24h', hours: 24 },
                          { label: '3d', hours: 72 },
                          { label: '7d', hours: 168 },
                          { label: '30d', hours: 720 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              const iso = computeEndsAtPreset(preset.hours);
                              updateOfferItem(offer.id, {
                                endsAt: iso,
                                endsAtLabel: formatOfferEndsLabel(iso),
                              });
                            }}
                            className="rounded-md bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                          >
                            +{preset.label}
                          </button>
                        ))}
                        {offer.endsAt && (
                          <button
                            type="button"
                            onClick={() =>
                              updateOfferItem(offer.id, { endsAt: '', endsAtLabel: '' })
                            }
                            className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-200 dark:bg-rose-950/50 dark:text-rose-300"
                          >
                            No expiry
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="datetime-local"
                      value={toDatetimeLocalValue(offer.endsAt)}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          updateOfferItem(offer.id, { endsAt: '' });
                          return;
                        }
                        const d = new Date(val);
                        if (!Number.isNaN(d.getTime())) {
                          const iso = d.toISOString();
                          updateOfferItem(offer.id, {
                            endsAt: iso,
                            endsAtLabel: formatOfferEndsLabel(iso),
                          });
                        }
                      }}
                      className="h-10 w-full sm:max-w-xs rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-3">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      Feed summary
                    </label>
                    <input
                      value={offer.summary}
                      maxLength={FIELD_LIMITS.offerSummaryMax}
                      onChange={(e) => updateOfferItem(offer.id, { summary: e.target.value })}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-3">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      Full details description
                    </label>
                    <textarea
                      rows={2}
                      value={offer.description}
                      maxLength={FIELD_LIMITS.offerDescMax}
                      onChange={(e) => updateOfferItem(offer.id, { description: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      How to use (one bullet per line)
                    </label>
                    <textarea
                      rows={2}
                      value={offer.howToUse.join('\n')}
                      onChange={(e) =>
                        updateOfferItem(offer.id, {
                          howToUse: e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .slice(0, 6),
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      Terms (expandable)
                    </label>
                    <textarea
                      rows={2}
                      value={offer.terms}
                      maxLength={FIELD_LIMITS.offerTermsMax}
                      onChange={(e) => updateOfferItem(offer.id, { terms: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      Primary linked app
                    </label>
                    <select
                      value={offer.appId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const existing = offer.eligibleAppIds || [];
                        updateOfferItem(offer.id, {
                          appId: nextId,
                          eligibleAppIds: nextId
                            ? Array.from(new Set([nextId, ...existing])).slice(0, 12)
                            : existing,
                        });
                      }}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                    >
                      <option value="">None</option>
                      {apps.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      Hero banner image
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        value={offer.bannerUrl.startsWith('data:') ? '' : offer.bannerUrl}
                        onChange={(e) =>
                          updateOfferItem(offer.id, { bannerUrl: e.target.value.trim() })
                        }
                        placeholder={
                          offer.bannerUrl.startsWith('data:')
                            ? 'Uploaded image active'
                            : 'Default artwork or paste image URL…'
                        }
                        className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-zinc-700 dark:bg-[#15181F] dark:text-white"
                      />
                      <FilePickerButton
                        accept={getImageFileAccept()}
                        disabled={uploadingOfferId === offer.id}
                        onFileSelect={(file) => handleUploadOfferBanner(offer.id, file)}
                        className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--md-secondary-container)] px-3 text-xs font-semibold text-[var(--md-on-secondary-container)] hover:brightness-95 disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        {uploadingOfferId === offer.id ? '…' : 'Upload'}
                      </FilePickerButton>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Featured Carousel Apps & Order */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#15181F]">
        <h3 className="text-sm font-bold text-[#111318] dark:text-white">
          Featured Banner Selection &amp; Order
        </h3>
        {liveApps.length === 0 ? (
          <p className="text-xs text-slate-500">
            Import or publish live apps to customize featured carousel banners.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-zinc-800">
            {liveApps.map((app) => (
              <div
                key={app.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <AppIconTile
                    title={app.title}
                    category={app.category}
                    coverUrl={app.coverUrl}
                    coverPreset={app.coverPreset}
                    sizeClass="w-10 h-10"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {app.title}
                    </p>
                    <p className="text-xs text-slate-500">{APP_STATUS_LABELS[app.status]}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {app.featured && (
                    <>
                      <select
                        value={app.featuredGradient || FEATURED_GRADIENT_PRESETS[0].css}
                        onChange={(e) =>
                          updateOrder(app, app.featuredOrder ?? 0, e.target.value)
                        }
                        className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-zinc-700 dark:bg-[#0F1115]"
                      >
                        {FEATURED_GRADIENT_PRESETS.map((g) => (
                          <option key={g.id} value={g.css}>
                            {g.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        max={999}
                        defaultValue={app.featuredOrder ?? 0}
                        onBlur={(e) =>
                          updateOrder(app, Number(e.target.value) || 0, app.featuredGradient)
                        }
                        title="Order (lower shows first)"
                        className="h-8 w-14 rounded-lg border border-slate-200 bg-white px-2 text-xs font-mono dark:border-zinc-700 dark:bg-[#0F1115]"
                      />
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleFeatured(app)}
                    className={`h-8 rounded-full px-3.5 text-xs font-semibold ${
                      app.featured
                        ? 'bg-[#D91E18] text-white'
                        : 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200'
                    }`}
                  >
                    {app.featured ? 'Featured' : 'Feature'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Default Tags */}
      <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#15181F]">
        <h3 className="text-sm font-bold text-[#111318] dark:text-white">
          Default Discovery Tags
        </h3>
        <input
          value={tagsDraft}
          onChange={(e) => setTagsDraft(e.target.value)}
          placeholder="offline, open-source, privacy, arcade"
          className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-mono text-slate-900 dark:border-zinc-700 dark:bg-[#0F1115] dark:text-white"
        />
        <p className="text-[11px] text-slate-500">Comma-separated tags suggested across the store.</p>
      </section>
    </div>
  );
}

export function AdminOffersAlertsTab({
  apps,
  storeConfig,
  onSaveConfig,
  onNotify,
}: {
  apps: StoreApp[];
  storeConfig: StoreConfig;
  onSaveConfig: (next: StoreConfig) => void;
  onNotify: (msg: string) => void;
}) {
  const [offers, setOffers] = useState<StoreOfferItem[]>(() =>
    resolveConfiguredOffers(storeConfig)
  );
  const configSyncToken =
    typeof storeConfig.updatedAt === 'string'
      ? storeConfig.updatedAt
      : storeConfig.updatedAt
      ? String(storeConfig.updatedAt)
      : '';
  const lastConfigSyncRef = useRef<string>(configSyncToken);
  const [saving, setSaving] = useState(false);
  const [uploadingOfferId, setUploadingOfferId] = useState<string | null>(null);

  useEffect(() => {
    if (!configSyncToken || configSyncToken === lastConfigSyncRef.current) return;
    lastConfigSyncRef.current = configSyncToken;
    setOffers(resolveConfiguredOffers(storeConfig));
  }, [configSyncToken, storeConfig]);

  const addSpecialOffer = () => {
    if (offers.length >= FIELD_LIMITS.offersMax) return;
    const firstEligible = apps.slice(0, 3).map((a) => a.id);
    const newOffer: StoreOfferItem = {
      id: `offer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: '25% off in-app item in eligible apps',
      summary: 'Claim your 25% Play discount on a single in-app item within an eligible app.',
      description:
        'Claim your 25%, up to 50 Diamonds discount on a single in-app item within an eligible app. Offer applied at checkout.',
      howToUse: [
        'Open or download the app through Studio Store.',
        'Pick your favorite in-app item.',
        'Your discount will be applied automatically at checkout.',
      ],
      terms: 'Offer valid on participating items only. One claim per account. Terms apply.',
      endsAtLabel: 'Ends in 14 days',
      badgeKind: 'diamonds',
      bannerUrl: DEFAULT_OFFER_BANNER,
      rewardDiamonds: 100,
      enabled: true,
      kind: 'offer',
      appId: firstEligible[0] || '',
      eligibleAppIds: firstEligible,
      createdAt: new Date().toISOString(),
    };
    setOffers((prev) => [newOffer, ...prev]);
    onNotify('Added special offer draft. Customize details below and click Save & Broadcast.');
  };

  const addBroadcastNotification = () => {
    if (offers.length >= FIELD_LIMITS.offersMax) return;
    const newNotification: StoreOfferItem = {
      id: `notif-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: 'Write like a pro with AI',
      summary: 'Get 20% off your first month of AI writing tools from Studio Store. Terms apply.',
      description:
        'New smart features and writing assistants are now available. Claim your bonus diamonds and start creating today.',
      howToUse: [
        'Tap the linked app or browse the new AI tools category.',
        'Claim bonus diamonds directly in your Diamond wallet.',
      ],
      terms: 'Available for a limited time to all Studio Store registered and guest accounts.',
      endsAtLabel: 'Ends in 7 days',
      badgeKind: 'gift',
      bannerUrl: DEFAULT_OFFER_BANNER,
      rewardDiamonds: 50,
      enabled: true,
      kind: 'notification',
      appId: apps[0]?.id || '',
      eligibleAppIds: apps.slice(0, 2).map((a) => a.id),
      createdAt: new Date().toISOString(),
    };
    setOffers((prev) => [newNotification, ...prev]);
    onNotify('Added store notification draft. Customize message below and click Save & Broadcast.');
  };

  const updateOffer = (id: string, patch: Partial<StoreOfferItem>) => {
    setOffers((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  };

  const moveOffer = (idx: number, delta: number) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= offers.length) return;
    setOffers((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const deleteOffer = (id: string) => {
    setOffers((prev) => prev.filter((o) => o.id !== id));
  };

  const handleUploadBanner = async (offerId: string, file?: File) => {
    if (!file) return;
    setUploadingOfferId(offerId);
    try {
      const res = await compressUploadedFeaturedBackground(file);
      updateOffer(offerId, { bannerUrl: res.dataUrl });
      onNotify('Banner uploaded.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not upload banner.');
    } finally {
      setUploadingOfferId(null);
    }
  };

  const handleSaveAndBroadcast = async () => {
    setSaving(true);
    try {
      const nextConfig: StoreConfig = {
        ...storeConfig,
        offers,
      };
      await saveStoreConfig(nextConfig);
      onSaveConfig(nextConfig);
      onNotify('Broadcasted offers and notifications to all store users!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save offers.');
    } finally {
      setSaving(false);
    }
  };

  const offerCount = offers.filter((o) => o.kind === 'offer').length;
  const notifCount = offers.filter((o) => o.kind === 'notification').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#111318] dark:text-white">
            Offers &amp; Store Notifications
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            Publish special Diamond discounts, Play-style promotions, eligible apps, and broadcast instant alerts to users.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={offers.length >= FIELD_LIMITS.offersMax}
            onClick={addSpecialOffer}
            className="px-4 py-2.5 rounded-full border border-[var(--md-outline-variant)]/50 bg-white dark:bg-[#191D25] text-slate-800 dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
            + Add Special Offer
          </button>
          <button
            type="button"
            disabled={offers.length >= FIELD_LIMITS.offersMax}
            onClick={addBroadcastNotification}
            className="px-4 py-2.5 rounded-full border border-[var(--md-outline-variant)]/50 bg-white dark:bg-[#191D25] text-slate-800 dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Send className="w-4 h-4 text-emerald-500" />
            + Send Store Notification
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveAndBroadcast}
            className="px-5 py-2.5 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60 shadow-sm"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save & Broadcast'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15181F] p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Gift className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#111318] dark:text-white">Active Offers</p>
              <p className="text-xs text-slate-500 dark:text-zinc-400">Play discounts &amp; perks</p>
            </div>
          </div>
          <span className="font-mono text-xl font-bold text-[#111318] dark:text-white">{offerCount}</span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15181F] p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#111318] dark:text-white">Store Notifications</p>
              <p className="text-xs text-slate-500 dark:text-zinc-400">Feed announcements</p>
            </div>
          </div>
          <span className="font-mono text-xl font-bold text-[#111318] dark:text-white">{notifCount}</span>
        </div>
      </div>

      {offers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#15181F] p-12 text-center">
          <Bell className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-3 text-base font-bold text-[#111318] dark:text-white">
            No active offers or notifications
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto">
            Click &ldquo;+ Add Special Offer&rdquo; or &ldquo;+ Send Store Notification&rdquo; above to broadcast promotions to your users.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {offers.map((offer, idx) => {
            const linked = apps.find((a) => a.id === offer.appId);
            return (
              <div
                key={offer.id}
                className="space-y-4 rounded-3xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15181F] p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-zinc-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        offer.kind === 'offer'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {offer.kind === 'offer' ? 'Special Offer' : 'Notification'} #{idx + 1}
                    </span>
                    <span className="text-xs font-mono text-slate-400">ID: {offer.id}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={offer.enabled}
                        onChange={(e) => updateOffer(offer.id, { enabled: e.target.checked })}
                        className="h-4 w-4 rounded text-[#D91E18]"
                      />
                      Active &amp; Visible
                    </label>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveOffer(idx, -1)}
                      aria-label="Move up"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-30"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === offers.length - 1}
                      onClick={() => moveOffer(idx, 1)}
                      aria-label="Move down"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-30"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteOffer(offer.id)}
                      aria-label="Delete"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      Item Kind
                    </label>
                    <select
                      value={offer.kind}
                      onChange={(e) =>
                        updateOffer(offer.id, { kind: e.target.value as OfferItemKind })
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] px-3 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="offer">Promotional Offer (25% off / Perks)</option>
                      <option value="notification">Store Alert / Broadcast</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      Icon Style
                    </label>
                    <select
                      value={offer.badgeKind}
                      onChange={(e) =>
                        updateOffer(offer.id, { badgeKind: e.target.value as OfferBadgeKind })
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] px-3 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="diamonds">Diamonds Badge</option>
                      <option value="gift">Gift Badge</option>
                      <option value="store">Store Spotlight</option>
                      <option value="app">App Icon</option>
                      <option value="cleanup">Cleanup</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      Reward Diamonds (claimable bonus)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      value={offer.rewardDiamonds || 0}
                      onChange={(e) =>
                        updateOffer(offer.id, {
                          rewardDiamonds: Math.max(0, Math.min(5000, Number(e.target.value) || 0)),
                        })
                      }
                      className="h-10 w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] px-3 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      Headline Title
                    </label>
                    <input
                      value={offer.title}
                      maxLength={FIELD_LIMITS.offerTitleMax}
                      onChange={(e) => updateOffer(offer.id, { title: e.target.value })}
                      placeholder="e.g. 25% off on an in-app item"
                      className="h-10 w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] px-3 text-sm font-medium text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      Ends At Label
                    </label>
                    <input
                      value={offer.endsAtLabel}
                      maxLength={60}
                      onChange={(e) => updateOffer(offer.id, { endsAtLabel: e.target.value })}
                      placeholder="e.g. Ends on 1/10/27"
                      className="h-10 w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] px-3 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                        Expiration Deadline (Live Countdown &amp; Auto-Lock)
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { label: '24h', hours: 24 },
                          { label: '3d', hours: 72 },
                          { label: '7d', hours: 168 },
                          { label: '30d', hours: 720 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              const iso = computeEndsAtPreset(preset.hours);
                              updateOffer(offer.id, {
                                endsAt: iso,
                                endsAtLabel: formatOfferEndsLabel(iso),
                              });
                            }}
                            className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                          >
                            +{preset.label}
                          </button>
                        ))}
                        {offer.endsAt && (
                          <button
                            type="button"
                            onClick={() => updateOffer(offer.id, { endsAt: '', endsAtLabel: '' })}
                            className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300"
                          >
                            No expiry
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="datetime-local"
                      value={toDatetimeLocalValue(offer.endsAt)}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          updateOffer(offer.id, { endsAt: '' });
                          return;
                        }
                        const d = new Date(val);
                        if (!Number.isNaN(d.getTime())) {
                          const iso = d.toISOString();
                          updateOffer(offer.id, {
                            endsAt: iso,
                            endsAtLabel: formatOfferEndsLabel(iso),
                          });
                        }
                      }}
                      className="h-10 w-full sm:max-w-xs rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] px-3 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-3">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      Feed Summary Text
                    </label>
                    <input
                      value={offer.summary}
                      maxLength={FIELD_LIMITS.offerSummaryMax}
                      onChange={(e) => updateOffer(offer.id, { summary: e.target.value })}
                      placeholder="Short summary shown in notifications feed list"
                      className="h-10 w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] px-3 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-3">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      Full Details Description
                    </label>
                    <textarea
                      rows={2}
                      value={offer.description}
                      maxLength={FIELD_LIMITS.offerDescMax}
                      onChange={(e) => updateOffer(offer.id, { description: e.target.value })}
                      placeholder="Detailed explanation of the offer"
                      className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      How to use (one bullet per line)
                    </label>
                    <textarea
                      rows={3}
                      value={offer.howToUse.join('\n')}
                      onChange={(e) =>
                        updateOffer(offer.id, {
                          howToUse: e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .slice(0, 6),
                        })
                      }
                      placeholder="Step 1&#10;Step 2&#10;Step 3"
                      className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      Terms (terms &amp; conditions)
                    </label>
                    <textarea
                      rows={3}
                      value={offer.terms}
                      maxLength={FIELD_LIMITS.offerTermsMax}
                      onChange={(e) => updateOffer(offer.id, { terms: e.target.value })}
                      placeholder="Terms and eligibility conditions"
                      className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-3">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      Hero Banner Image (Artwork)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        value={offer.bannerUrl.startsWith('data:') ? '' : offer.bannerUrl}
                        onChange={(e) => updateOffer(offer.id, { bannerUrl: e.target.value.trim() })}
                        placeholder={
                          offer.bannerUrl.startsWith('data:')
                            ? 'Uploaded banner active (paste URL to replace)'
                            : 'Paste HTTPS image URL or upload below'
                        }
                        className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] px-3 text-xs text-slate-900 dark:text-white"
                      />
                      <FilePickerButton
                        accept={getImageFileAccept()}
                        disabled={uploadingOfferId === offer.id}
                        onFileSelect={(file) => handleUploadBanner(offer.id, file)}
                        className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--md-secondary-container)] px-3 text-xs font-semibold text-[var(--md-on-secondary-container)] hover:brightness-95 disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <ImagePlus className="h-4 w-4" />
                        {uploadingOfferId === offer.id ? '…' : 'Upload'}
                      </FilePickerButton>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      Primary Linked App
                    </label>
                    <select
                      value={offer.appId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const existing = offer.eligibleAppIds || [];
                        updateOffer(offer.id, {
                          appId: nextId,
                          eligibleAppIds: nextId
                            ? Array.from(new Set([nextId, ...existing])).slice(0, 12)
                            : existing,
                        });
                      }}
                      className="h-10 w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] px-3 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="">None (open store top charts)</option>
                      {apps.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} ({a.category})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      Eligible Apps ({offer.eligibleAppIds?.length || 0} selected)
                    </label>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-[#0F1115]">
                      {apps.map((a) => {
                        const selected = (offer.eligibleAppIds || []).includes(a.id);
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => {
                              const curr = offer.eligibleAppIds || [];
                              const next = selected ? curr.filter((id) => id !== a.id) : [...curr, a.id];
                              updateOffer(offer.id, { eligibleAppIds: next });
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                              selected
                                ? 'bg-[#D91E18] text-white'
                                : 'bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700'
                            }`}
                          >
                            {a.title}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DeveloperApprovalsTab({
  reviewerUid,
  onNotify,
}: {
  reviewerUid: string;
  onNotify: (msg: string) => void;
}) {
  const [profiles, setProfiles] = useState<DeveloperProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    try {
      const list = await fetchAllDeveloperProfiles();
      setProfiles(list);
    } catch {
      setProfiles([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const act = async (uid: string, status: DeveloperProfile['status'], name: string) => {
    try {
      await reviewDeveloperProfile(uid, status, notes[uid] || '', reviewerUid);
      await load();
      onNotify(`${name} marked as ${status}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update developer status.');
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#111318] dark:text-white">
          Developer Requests
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Approve, reject, or revoke developer publishing accounts. Approved developers can only
          edit their own listings and submit them for review.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading developer requests…</p>
      ) : profiles.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-[#15181F]">
          <Code2 className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-zinc-200">
            No developer applications yet
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {profiles.map((dev) => (
            <div
              key={dev.uid}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#15181F]"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {dev.studioName}{' '}
                    <span className="font-normal text-slate-500">({dev.displayName})</span>
                  </p>
                  <p className="text-xs text-slate-500">{dev.email} · Contact: {dev.contactEmail}</p>
                  {dev.website && (
                    <p className="text-xs font-mono text-[#B81D18] dark:text-[#FF8A80]">
                      {dev.website}
                    </p>
                  )}
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                    dev.status === 'approved'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : dev.status === 'pending'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      : 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                  }`}
                >
                  {dev.status}
                </span>
              </div>
              {dev.bio && <p className="text-xs text-slate-600 dark:text-zinc-400">{dev.bio}</p>}
              <input
                value={notes[dev.uid] ?? dev.adminNote}
                onChange={(e) => setNotes((prev) => ({ ...prev, [dev.uid]: e.target.value }))}
                placeholder="Optional note to developer..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-transparent px-3 text-xs dark:border-zinc-700"
              />
              <div className="flex flex-wrap gap-2">
                {dev.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={() => act(dev.uid, 'approved', dev.studioName)}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve
                  </button>
                )}
                {dev.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => act(dev.uid, 'rejected', dev.studioName)}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                )}
                {dev.status === 'approved' && (
                  <button
                    type="button"
                    onClick={() => act(dev.uid, 'revoked', dev.studioName)}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Revoke access
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ModerationQueueTab({
  apps,
  reviewerUid,
  onRefreshStore,
  onNotify,
}: {
  apps: StoreApp[];
  reviewerUid: string;
  onRefreshStore: () => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [reports, setReports] = useState<AppReport[]>([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [reviewNoteMap, setReviewNoteMap] = useState<Record<string, string>>({});
  const [selectedReviewAppId, setSelectedReviewAppId] = useState<string>('');
  const [appReviews, setAppReviews] = useState<AppReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  const pendingApps = apps.filter(
    (a) => !a.isSamplePreview && a.status === 'pending_review'
  );
  const liveApps = apps.filter((a) => !a.isSamplePreview);

  const loadReports = async () => {
    setLoadingReports(true);
    try {
      const list = await fetchAllReports();
      setReports(list);
    } catch {
      setReports([]);
    } finally {
      setLoadingReports(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  useEffect(() => {
    if (!selectedReviewAppId) {
      setAppReviews([]);
      return;
    }
    setLoadingReviews(true);
    fetchAppReviews(selectedReviewAppId)
      .then(setAppReviews)
      .finally(() => setLoadingReviews(false));
  }, [selectedReviewAppId]);

  const handleReportAction = async (
    rep: AppReport,
    status: ReportStatus,
    alsoUnpublish?: boolean
  ) => {
    try {
      await resolveReport(rep.id, status, reviewNoteMap[rep.id] || '', reviewerUid);
      if (alsoUnpublish) {
        await setAppStatus(
          rep.appId,
          'unpublished',
          reviewNoteMap[rep.id] || 'Unpublished following moderation report.'
        );
        await onRefreshStore();
      }
      await loadReports();
      onNotify(
        alsoUnpublish
          ? `Unpublished ${rep.appTitle} and updated report.`
          : `Report marked as ${status.replace('_', ' ')}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update report.');
    }
  };

  const handleAppApproval = async (
    app: StoreApp,
    nextStatus: 'published' | 'draft' | 'unpublished'
  ) => {
    try {
      await setAppStatus(app.id, nextStatus, reviewNoteMap[app.id] || '');
      await onRefreshStore();
      onNotify(`${app.title} is now ${APP_STATUS_LABELS[nextStatus]}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update listing status.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#111318] dark:text-white">
          Moderation &amp; Approvals
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Review pending app submissions, user reports, and public reviews.
        </p>
      </div>

      {/* Pending App Approvals */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#15181F]">
        <h3 className="text-sm font-bold text-[#111318] dark:text-white">
          Awaiting Approval ({pendingApps.length})
        </h3>
        {pendingApps.length === 0 ? (
          <p className="text-xs text-slate-500">No listings currently waiting for approval.</p>
        ) : (
          <div className="space-y-3">
            {pendingApps.map((app) => (
              <div
                key={app.id}
                className="space-y-2.5 rounded-xl bg-slate-50 p-4 dark:bg-[#0F1115]"
              >
                <div className="flex items-center gap-3">
                  <AppIconTile
                    title={app.title}
                    category={app.category}
                    coverUrl={app.coverUrl}
                    coverPreset={app.coverPreset}
                    sizeClass="w-10 h-10"
                  />
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {app.title} v{app.currentVersion}
                    </p>
                    <p className="text-xs text-slate-500">{app.authorName}</p>
                  </div>
                </div>
                <input
                  value={reviewNoteMap[app.id] || ''}
                  onChange={(e) =>
                    setReviewNoteMap((prev) => ({ ...prev, [app.id]: e.target.value }))
                  }
                  placeholder="Optional feedback note..."
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-zinc-700 dark:bg-[#15181F]"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleAppApproval(app, 'published')}
                    className="h-8 rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white"
                  >
                    Approve &amp; publish
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAppApproval(app, 'draft')}
                    className="h-8 rounded-full bg-amber-600 px-3.5 text-xs font-semibold text-white"
                  >
                    Request changes
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* User Reports */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#15181F]">
        <div className="flex items-center gap-2 text-sm font-bold text-[#111318] dark:text-white">
          <Flag className="h-4 w-4 text-[#D91E18]" />
          User Reports ({reports.length})
        </div>
        {loadingReports ? (
          <p className="text-xs text-slate-500">Loading reports…</p>
        ) : reports.length === 0 ? (
          <p className="text-xs text-slate-500">No reports in the moderation queue.</p>
        ) : (
          <div className="space-y-3">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="space-y-2.5 rounded-xl bg-slate-50 p-4 dark:bg-[#0F1115]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {rep.appTitle} — {REPORT_REASON_LABELS[rep.reason]}
                  </span>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10.5px] font-semibold uppercase text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                    {rep.status.replace('_', ' ')}
                  </span>
                </div>
                {rep.details && (
                  <p className="text-xs text-slate-600 dark:text-zinc-300">{rep.details}</p>
                )}
                <p className="text-[11px] text-slate-500">Reported by {rep.reporterEmail || 'User'}</p>
                <input
                  value={reviewNoteMap[rep.id] ?? rep.resolutionNote}
                  onChange={(e) =>
                    setReviewNoteMap((prev) => ({ ...prev, [rep.id]: e.target.value }))
                  }
                  placeholder="Resolution note..."
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-zinc-700 dark:bg-[#15181F]"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleReportAction(rep, 'changes_requested')}
                    className="h-8 rounded-full bg-amber-600 px-3 text-xs font-semibold text-white"
                  >
                    Request changes
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReportAction(rep, 'resolved', true)}
                    className="h-8 rounded-full bg-rose-600 px-3 text-xs font-semibold text-white"
                  >
                    Unpublish app
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReportAction(rep, 'dismissed')}
                    className="h-8 rounded-full bg-slate-200 px-3 text-xs font-semibold text-slate-800 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Review Moderation */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#15181F]">
        <h3 className="text-sm font-bold text-[#111318] dark:text-white">Review Moderation</h3>
        <select
          value={selectedReviewAppId}
          onChange={(e) => setSelectedReviewAppId(e.target.value)}
          className="h-10 w-full max-w-sm rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-[#0F1115]"
        >
          <option value="">Select a live app to moderate reviews…</option>
          {liveApps.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
        </select>
        {loadingReviews ? (
          <p className="text-xs text-slate-500">Loading reviews…</p>
        ) : selectedReviewAppId && appReviews.length === 0 ? (
          <p className="text-xs text-slate-500">No reviews posted for this app yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-zinc-800">
            {appReviews.map((r) => (
              <div key={r.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                    <span>{r.userName}</span>
                    <span className="inline-flex items-center gap-0.5 text-amber-500">
                      <Star className="h-3 w-3" fill="currentColor" />
                      {r.rating}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
                    {r.comment || '(Rating only)'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await deleteAppReview(r.appId, r.userId);
                      setAppReviews((prev) => prev.filter((item) => item.id !== r.id));
                      onNotify('Review removed.');
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'Could not delete review.');
                    }
                  }}
                  aria-label="Delete review"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
