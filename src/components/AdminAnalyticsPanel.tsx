import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  FileBox,
  History,
  Layers,
  Tag,
} from 'lucide-react';
import { type AppCategory, type Release, type StoreApp } from '../types.ts';
import { fetchRecentReleaseActivity } from '../services/storeService.ts';
import { DownloadStatsView } from './DownloadStatsView.tsx';

interface AdminAnalyticsPanelProps {
  apps: StoreApp[];
  hasCloudApps: boolean;
  onNotify?: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

export function AdminAnalyticsPanel({ apps, hasCloudApps, onNotify }: AdminAnalyticsPanelProps) {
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

  const catalogHealth = useMemo(() => {
    const published = apps.filter((a) => a.status === 'published').length;
    const drafts = apps.length - published;
    const withChecksum = apps.filter((a) => a.sha256 && a.sha256.length === 64).length;
    return { published, drafts, withChecksum };
  }, [apps]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-[#111318] dark:text-white inline-flex items-center gap-2.5">
          <BarChart3 className="w-6 h-6 text-[#D91E18]" />
          Analytics &amp; Download Statistics
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
          Store-wide download counters, daily trends, publisher &amp; category breakdowns, ratings, and release history across every app.
        </p>
      </div>

      {!hasCloudApps && (
        <div className="px-4 py-3 rounded-2xl bg-[#FDECEC]/50 dark:bg-[#D91E18]/10 border border-[#D91E18]/20 text-xs text-[#B31410] dark:text-[#FF8A85]">
          Publish your first APK to track live download counts and release history.
        </div>
      )}

      {/* Full Admin Statistics Dashboard */}
      <DownloadStatsView scope="admin" apps={apps} onNotify={onNotify} />

      {/* Catalog Health Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800">
          <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center justify-center mb-3">
            <Layers className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl font-bold text-[#111318] dark:text-white tabular-nums">
            {catalogHealth.published}
            <span className="text-sm font-medium text-slate-400 ms-1.5">
              / {catalogHealth.drafts} non-live
            </span>
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">Published listings</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3">
            <FileBox className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl font-bold text-[#111318] dark:text-white tabular-nums">
            {catalogHealth.withChecksum}/{apps.length}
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
