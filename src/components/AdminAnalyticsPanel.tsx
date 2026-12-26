import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  BarChart3,
  Calendar,
  FileBox,
  History,
  Layers,
  Tag,
} from 'lucide-react';
import { CATEGORY_LABELS, type AppCategory, type Release, type StoreApp } from '../types.ts';
import { fetchRecentReleaseActivity } from '../services/storeService.ts';
import { AppIconTile } from './AppIconTile.tsx';
import { CATEGORY_VISUALS } from './StoreIcons.tsx';

interface AdminAnalyticsPanelProps {
  apps: StoreApp[];
  hasCloudApps: boolean;
}

export function AdminAnalyticsPanel({ apps, hasCloudApps }: AdminAnalyticsPanelProps) {
  const [recentReleases, setRecentReleases] = useState<
    { release: Release; appTitle: string; category: AppCategory }[]
  >([]);
  const [loadingReleases, setLoadingReleases] = useState(false);

  useEffect(() => {
    let active = true;
    if (!hasCloudApps) {
      setRecentReleases([]);
      return;
    }
    setLoadingReleases(true);
    fetchRecentReleaseActivity(apps)
      .then((list) => {
        if (active) setRecentReleases(list);
      })
      .catch(() => {
        if (active) setRecentReleases([]);
      })
      .finally(() => {
        if (active) setLoadingReleases(false);
      });
    return () => {
      active = false;
    };
  }, [apps, hasCloudApps]);

  const metrics = useMemo(() => {
    const totalDownloads = apps.reduce((sum, a) => sum + (a.downloadCount || 0), 0);
    const published = apps.filter((a) => a.status === 'published').length;
    const drafts = apps.length - published;
    const withChecksum = apps.filter((a) => a.sha256 && a.sha256.length === 64).length;

    const byCategory: Record<AppCategory, { count: number; downloads: number }> = {
      apps: { count: 0, downloads: 0 },
      tools: { count: 0, downloads: 0 },
      games: { count: 0, downloads: 0 },
    };

    for (const app of apps) {
      byCategory[app.category].count += 1;
      byCategory[app.category].downloads += app.downloadCount || 0;
    }

    const topApps = [...apps]
      .sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0))
      .slice(0, 8);
    const maxDownloads = Math.max(1, ...topApps.map((a) => a.downloadCount || 0));

    return {
      totalDownloads,
      published,
      drafts,
      withChecksum,
      byCategory,
      topApps,
      maxDownloads,
    };
  }, [apps]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#111318] dark:text-white inline-flex items-center gap-2.5">
          <BarChart3 className="w-6 h-6 text-[#D91E18]" />
          Analytics &amp; Release Activity
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Live download totals, category breakdown, checksum coverage, and release history across your catalog.
        </p>
      </div>

      {!hasCloudApps && (
        <div className="px-4 py-3 rounded-2xl bg-[#FDECEC]/50 dark:bg-[#D91E18]/10 border border-[#D91E18]/20 text-xs text-[#B31410] dark:text-[#FF8A85]">
          Preview mode — publish your first APK to track live download counts and release history from Firestore.
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800">
          <div className="w-8 h-8 rounded-xl bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#D91E18] dark:text-[#FF8A85] flex items-center justify-center mb-3">
            <ArrowDownToLine className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl font-bold text-[#111318] dark:text-white tabular-nums">
            {metrics.totalDownloads.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">Total downloads</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800">
          <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center justify-center mb-3">
            <Layers className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl font-bold text-[#111318] dark:text-white tabular-nums">
            {metrics.published}
            <span className="text-sm font-medium text-slate-400 ms-1.5">
              / {metrics.drafts} draft
            </span>
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">Published listings</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3">
            <FileBox className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl font-bold text-[#111318] dark:text-white tabular-nums">
            {metrics.withChecksum}/{apps.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">SHA-256 verified</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800">
          <div className="w-8 h-8 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center mb-3">
            <History className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl font-bold text-[#111318] dark:text-white tabular-nums">
            {hasCloudApps ? recentReleases.length : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">Stored release records</p>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {(['apps', 'tools', 'games'] as const).map((cat) => {
          const visual = CATEGORY_VISUALS[cat];
          const Icon = visual.icon;
          const stats = metrics.byCategory[cat];
          const share =
            metrics.totalDownloads > 0
              ? Math.round((stats.downloads / metrics.totalDownloads) * 100)
              : 0;
          return (
            <div
              key={cat}
              className="p-4 rounded-2xl bg-[#F7F8FA] dark:bg-[#15181F] border border-slate-200/80 dark:border-zinc-800 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#111318] dark:text-white">
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${visual.softBg} ${visual.accentText}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  {CATEGORY_LABELS[cat]}
                </span>
                <span className="text-xs font-mono text-slate-500 dark:text-zinc-400">
                  {stats.count} item{stats.count === 1 ? '' : 's'}
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-lg font-bold text-[#111318] dark:text-white tabular-nums">
                  {stats.downloads.toLocaleString()}
                </span>
                <span className="text-xs font-mono text-slate-500 dark:text-zinc-400">
                  {share}% share
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#D91E18] transition-all duration-500"
                  style={{ width: `${share}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Top Downloads Bar Chart */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800 space-y-4">
        <h3 className="font-display text-base font-bold text-[#111318] dark:text-white">
          Top downloaded APKs
        </h3>
        {metrics.topApps.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-zinc-400">No apps yet.</p>
        ) : (
          <div className="space-y-3">
            {metrics.topApps.map((app) => {
              const pct = Math.max(
                app.downloadCount > 0 ? 4 : 0,
                Math.round(((app.downloadCount || 0) / metrics.maxDownloads) * 100)
              );
              return (
                <div key={app.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AppIconTile
                        title={app.title}
                        category={app.category}
                        coverUrl={app.coverUrl}
                        coverPreset={app.coverPreset}
                        sizeClass="w-7 h-7"
                      />
                      <span className="font-semibold text-[#111318] dark:text-zinc-100 truncate">
                        {app.title}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0">
                        v{app.currentVersion}
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-[#111318] dark:text-zinc-200 tabular-nums shrink-0">
                      {(app.downloadCount || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#D91E18] to-[#FF6A65] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Release Activity Log */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800 space-y-3">
        <h3 className="font-display text-base font-bold text-[#111318] dark:text-white inline-flex items-center gap-2">
          <History className="w-4 h-4 text-[#D91E18]" />
          Recent release activity
        </h3>

        {loadingReleases ? (
          <div className="space-y-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-12 rounded-xl bg-slate-100 dark:bg-zinc-800 animate-pulse" />
            ))}
          </div>
        ) : recentReleases.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            {hasCloudApps
              ? 'No release records found yet.'
              : 'Release activity will populate once apps are published to your live database.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-zinc-800">
            {recentReleases.slice(0, 15).map((item) => (
              <div
                key={`${item.release.appId}-${item.release.id}`}
                className="py-3 flex items-start justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#111318] dark:text-white">
                      {item.appTitle}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[11px] font-mono font-semibold text-[#B31410] dark:text-[#FF8A85]">
                      <Tag className="w-3 h-3" />v{item.release.version}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                      {item.release.fileSize}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400 line-clamp-1">
                    {item.release.notes}
                  </p>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                  <Calendar className="w-3 h-3" />
                  {item.release.releaseDate}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
