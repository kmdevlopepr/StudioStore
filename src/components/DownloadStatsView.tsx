import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpDown,
  BarChart3,
  Download,
  RefreshCw,
  Search,
  Star,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  APP_STATUS_LABELS,
  CATEGORY_LABELS,
  type AppCategory,
  type DownloadStatisticsReport,
  type StoreApp,
} from '../types.ts';
import { fetchDownloadStatistics } from '../services/storeService.ts';
import { AppIconTile } from './AppIconTile.tsx';
import { CATEGORY_VISUALS } from './StoreIcons.tsx';

type RangeDays = 7 | 14 | 30;
type SortKey = 'total' | 'last7d' | 'last30d' | 'today' | 'avgRating' | 'title';

interface DownloadStatsViewProps {
  scope: 'admin' | 'developer';
  apps: StoreApp[];
  initialAppFilterId?: string | null;
  onClearAppFilter?: () => void;
  onNotify?: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function DownloadStatsView({
  scope,
  apps,
  initialAppFilterId = null,
  onClearAppFilter,
  onNotify,
}: DownloadStatsViewProps) {
  const [rangeDays, setRangeDays] = useState<RangeDays>(14);
  const [selectedAppId, setSelectedAppId] = useState<string>(initialAppFilterId || 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('total');
  const [sortAsc, setSortAsc] = useState(false);
  const [report, setReport] = useState<DownloadStatisticsReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  useEffect(() => {
    if (initialAppFilterId) {
      setSelectedAppId(initialAppFilterId);
      onClearAppFilter?.();
    }
  }, [initialAppFilterId, onClearAppFilter]);

  useEffect(() => {
    if (selectedAppId !== 'all' && !apps.some((a) => a.id === selectedAppId)) {
      setSelectedAppId('all');
    }
  }, [apps, selectedAppId]);

  const realApps = useMemo(() => apps.filter((a) => !a.isSamplePreview), [apps]);

  const loadStats = useCallback(async () => {
    if (realApps.length === 0) {
      setReport(null);
      return;
    }
    setLoading(true);
    try {
      const next = await fetchDownloadStatistics(realApps, { days: 30 });
      setReport(next);
    } catch {
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [realApps]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const activeApp = useMemo(
    () => (selectedAppId === 'all' ? null : realApps.find((a) => a.id === selectedAppId) || null),
    [realApps, selectedAppId]
  );

  // Build chart series & KPI summary respecting app filter and date range
  const summary = useMemo(() => {
    const fullSeries = report?.dailySeries || [];
    const slicedFull = fullSeries.slice(-rangeDays);

    const series = activeApp
      ? slicedFull.map((pt) => ({
          ...pt,
          downloads: report?.perApp[activeApp.id]?.daily[pt.date] || 0,
        }))
      : slicedFull;

    const rangeTotal = series.reduce((sum, pt) => sum + pt.downloads, 0);
    const avgPerDay = series.length > 0 ? rangeTotal / series.length : 0;
    const maxDayVal = Math.max(1, ...series.map((pt) => pt.downloads));
    const peakPoint = series.reduce<(typeof series)[number] | null>(
      (best, pt) => (!best || pt.downloads > best.downloads ? pt : best),
      null
    );

    const scopedStats = activeApp ? report?.perApp[activeApp.id] : null;
    const totalAllTime = activeApp
      ? Math.max(0, Math.floor(activeApp.downloadCount || 0))
      : realApps.reduce((sum, a) => sum + Math.max(0, Math.floor(a.downloadCount || 0)), 0);
    const today = scopedStats ? scopedStats.today : report?.totalToday || 0;
    const yesterday = scopedStats ? scopedStats.yesterday : report?.totalYesterday || 0;
    const totalReviews = scopedStats ? scopedStats.reviewCount : report?.totalReviews || 0;
    const avgRating = scopedStats ? scopedStats.avgRating : report?.averageRating || 0;

    return {
      series,
      rangeTotal,
      avgPerDay,
      maxDayVal,
      peakPoint,
      totalAllTime,
      today,
      yesterday,
      deltaToday: today - yesterday,
      totalReviews,
      avgRating,
    };
  }, [activeApp, rangeDays, realApps, report]);

  const byCategory = useMemo(() => {
    const totals: Record<AppCategory, { count: number; downloads: number }> = {
      apps: { count: 0, downloads: 0 },
      tools: { count: 0, downloads: 0 },
      games: { count: 0, downloads: 0 },
    };
    for (const app of realApps) {
      totals[app.category].count += 1;
      totals[app.category].downloads += Math.max(0, Math.floor(app.downloadCount || 0));
    }
    return totals;
  }, [realApps]);

  const byDeveloper = useMemo(() => {
    if (scope !== 'admin') return [];
    const map = new Map<
      string,
      { key: string; authorName: string; ownerId: string; appCount: number; downloads: number; last30d: number }
    >();
    for (const app of realApps) {
      const key = app.ownerId || app.authorName || 'unknown';
      const existing = map.get(key) || {
        key,
        authorName: app.authorName || 'Unknown publisher',
        ownerId: app.ownerId || '',
        appCount: 0,
        downloads: 0,
        last30d: 0,
      };
      existing.appCount += 1;
      existing.downloads += Math.max(0, Math.floor(app.downloadCount || 0));
      existing.last30d += report?.perApp[app.id]?.last30d || 0;
      map.set(key, existing);
    }
    return Array.from(map.values())
      .sort((a, b) => b.downloads - a.downloads)
      .slice(0, 8);
  }, [realApps, report, scope]);

  const allTimeGrandTotal = useMemo(
    () => realApps.reduce((sum, a) => sum + Math.max(0, Math.floor(a.downloadCount || 0)), 0),
    [realApps]
  );

  const tableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = realApps.filter((app) => {
      if (!q) return true;
      return (
        app.title.toLowerCase().includes(q) ||
        app.authorName.toLowerCase().includes(q) ||
        app.currentVersion.toLowerCase().includes(q) ||
        (app.packageName || '').toLowerCase().includes(q)
      );
    });

    const rows = filtered.map((app) => {
      const st = report?.perApp[app.id];
      const total = Math.max(0, Math.floor(app.downloadCount || 0));
      return {
        app,
        today: st?.today || 0,
        last7d: st?.last7d || 0,
        last30d: st?.last30d || 0,
        total,
        reviewCount: st?.reviewCount || 0,
        avgRating: st?.avgRating || 0,
        sharePct: allTimeGrandTotal > 0 ? Math.round((total / allTimeGrandTotal) * 100) : 0,
      };
    });

    rows.sort((a, b) => {
      let diff = 0;
      if (sortKey === 'title') {
        diff = a.app.title.localeCompare(b.app.title);
      } else {
        diff = a[sortKey] - b[sortKey];
      }
      return sortAsc ? diff : -diff;
    });

    return rows;
  }, [allTimeGrandTotal, realApps, report, searchQuery, sortAsc, sortKey]);

  const toggleSort = (nextKey: SortKey) => {
    if (sortKey === nextKey) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(nextKey);
      setSortAsc(nextKey === 'title');
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'App ID',
      'Title',
      ...(scope === 'admin' ? ['Publisher'] : []),
      'Category',
      'Version',
      'Status',
      'Today',
      'Last 7 Days',
      'Last 30 Days',
      'All-Time Downloads',
      'Share %',
      'Average Rating',
      'Reviews',
    ];
    const csvLines = [
      headers.map(escapeCsvCell).join(','),
      ...tableRows.map((row) =>
        [
          row.app.id,
          row.app.title,
          ...(scope === 'admin' ? [row.app.authorName] : []),
          CATEGORY_LABELS[row.app.category],
          row.app.currentVersion,
          APP_STATUS_LABELS[row.app.status],
          row.today,
          row.last7d,
          row.last30d,
          row.total,
          row.sharePct,
          row.avgRating || '',
          row.reviewCount,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${scope === 'admin' ? 'store' : 'developer'}-download-stats-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onNotify?.('Statistics exported to CSV.', 'success');
  };

  const maxDevDownloads = Math.max(1, ...byDeveloper.map((d) => d.downloads));

  if (realApps.length === 0) {
    return (
      <div className="rounded-[24px] bg-[#F5F1F1] dark:bg-[#15181F] border border-slate-200/80 dark:border-zinc-800 px-6 py-12 text-center space-y-2">
        <div className="mx-auto w-11 h-11 rounded-2xl bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#D91E18] dark:text-[#FF8A85] flex items-center justify-center">
          <BarChart3 className="w-5 h-5" />
        </div>
        <p className="text-sm font-bold text-[#111318] dark:text-white">
          {scope === 'admin' ? 'No published catalog statistics yet' : 'No app statistics yet'}
        </p>
        <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
          {scope === 'admin'
            ? 'Publish apps to start tracking live download counters, daily trends, and publisher breakdowns.'
            : 'Once you submit or publish an app, its download counter, daily chart, and review ratings will appear here.'}
        </p>
      </div>
    );
  }

  const activeHoveredPoint = hoveredDay
    ? summary.series.find((p) => p.date === hoveredDay) || null
    : null;

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-slate-100 dark:bg-zinc-900 p-1 border border-slate-200/80 dark:border-zinc-800">
            {([7, 14, 30] as RangeDays[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                  rangeDays === d
                    ? 'bg-[#D91E18] text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>

          <select
            value={selectedAppId}
            onChange={(e) => setSelectedAppId(e.target.value)}
            aria-label="Filter statistics by app"
            className="h-9 max-w-[220px] rounded-full border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15181F] px-3.5 text-xs font-semibold text-slate-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#D91E18]/40"
          >
            <option value="all">
              {scope === 'admin' ? `All apps (${realApps.length})` : `All my apps (${realApps.length})`}
            </option>
            {realApps.map((app) => (
              <option key={app.id} value={app.id}>
                {app.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadStats()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15181F] px-3.5 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-900 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#111318] dark:bg-white px-3.5 text-xs font-semibold text-white dark:text-[#111318] hover:opacity-90"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800">
          <div className="w-8 h-8 rounded-xl bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#D91E18] dark:text-[#FF8A85] flex items-center justify-center mb-3">
            <ArrowDownToLine className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl font-bold text-[#111318] dark:text-white tabular-nums">
            {summary.totalAllTime.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            {activeApp ? 'App total downloads' : 'All-time downloads'}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800">
          <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center mb-3">
            <BarChart3 className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl font-bold text-[#111318] dark:text-white tabular-nums">
            {loading && !report ? '—' : summary.rangeTotal.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Last {rangeDays} days · avg {summary.avgPerDay.toFixed(1)}/day
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3">
            {summary.deltaToday < 0 ? (
              <TrendingDown className="w-4 h-4" />
            ) : (
              <TrendingUp className="w-4 h-4" />
            )}
          </div>
          <div className="flex items-baseline gap-2">
            <p className="font-display text-2xl font-bold text-[#111318] dark:text-white tabular-nums">
              {loading && !report ? '—' : summary.today.toLocaleString()}
            </p>
            {report && summary.yesterday > 0 && (
              <span
                className={`text-[11px] font-mono font-semibold ${
                  summary.deltaToday > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : summary.deltaToday < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-400'
                }`}
              >
                {summary.deltaToday >= 0 ? '+' : ''}
                {summary.deltaToday} vs yday
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">Downloads today (UTC)</p>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800">
          <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-3">
            <Star className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl font-bold text-[#111318] dark:text-white tabular-nums">
            {summary.totalReviews > 0 ? summary.avgRating.toFixed(1) : '—'}
            <span className="text-sm font-medium text-slate-400 ms-1.5">
              / {summary.totalReviews}
            </span>
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Avg rating · reviews
          </p>
        </div>
      </div>

      {/* Daily Downloads Trend Chart */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#111318] dark:text-white">
              Daily downloads
              {activeApp ? ` · ${activeApp.title}` : ''}
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {activeHoveredPoint
                ? `${activeHoveredPoint.label} (${activeHoveredPoint.date}): ${activeHoveredPoint.downloads.toLocaleString()} downloads`
                : summary.peakPoint && summary.peakPoint.downloads > 0
                ? `Peak day: ${summary.peakPoint.label} (${summary.peakPoint.downloads.toLocaleString()})`
                : 'Daily breakdown logs every download going forward.'}
            </p>
          </div>
          {activeApp && (
            <button
              type="button"
              onClick={() => setSelectedAppId('all')}
              className="text-xs font-semibold text-[#D91E18] hover:underline dark:text-[#FF8A85]"
            >
              Show all apps
            </button>
          )}
        </div>

        {loading && !report ? (
          <div className="h-44 rounded-xl bg-slate-100 dark:bg-zinc-900 animate-pulse" />
        ) : (
          <div className="pt-2">
            <div className="h-44 flex items-end gap-1.5 sm:gap-2">
              {summary.series.map((pt, idx) => {
                const heightPct =
                  pt.downloads > 0 ? Math.max(8, Math.round((pt.downloads / summary.maxDayVal) * 100)) : 2;
                const isActive = hoveredDay === pt.date;
                const showLabel =
                  rangeDays <= 14 || idx === 0 || idx === summary.series.length - 1 || idx % 5 === 0;
                return (
                  <button
                    key={pt.date}
                    type="button"
                    onMouseEnter={() => setHoveredDay(pt.date)}
                    onMouseLeave={() => setHoveredDay(null)}
                    onFocus={() => setHoveredDay(pt.date)}
                    onBlur={() => setHoveredDay(null)}
                    title={`${pt.label}: ${pt.downloads.toLocaleString()} downloads`}
                    aria-label={`${pt.label}: ${pt.downloads} downloads`}
                    className="group flex-1 h-full flex flex-col justify-end items-center gap-1 focus:outline-none min-w-0"
                  >
                    <span
                      className={`text-[10px] font-mono tabular-nums transition-opacity leading-none ${
                        isActive || (rangeDays === 7 && pt.downloads > 0)
                          ? 'opacity-100 text-[#D91E18] dark:text-[#FF8A85] font-semibold'
                          : 'opacity-0 group-hover:opacity-100 text-slate-500'
                      }`}
                    >
                      {pt.downloads > 0 ? pt.downloads : ''}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-md transition-all duration-300 ${
                          pt.downloads === 0
                            ? 'bg-slate-100 dark:bg-zinc-800/80'
                            : isActive
                            ? 'bg-[#B31410] dark:bg-[#FF6A65]'
                            : 'bg-gradient-to-t from-[#D91E18] to-[#FF6A65]'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-mono leading-none truncate max-w-full ${
                        showLabel ? 'text-slate-400 dark:text-zinc-500' : 'text-transparent'
                      }`}
                    >
                      {pt.label.replace(/^[A-Za-z]+\s/, '')}
                    </span>
                  </button>
                );
              })}
            </div>
            {summary.rangeTotal === 0 && summary.totalAllTime > 0 && (
              <p className="mt-3 text-[11px] text-slate-500 dark:text-zinc-400">
                Existing all-time downloads ({summary.totalAllTime.toLocaleString()}) were recorded before daily tracking was enabled. New downloads appear in this daily chart automatically.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Admin-only: Category + Publisher Breakdown */}
      {scope === 'admin' && !activeApp && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800 space-y-3.5">
            <h3 className="font-display text-base font-bold text-[#111318] dark:text-white">
              By category
            </h3>
            <div className="space-y-3">
              {(['apps', 'tools', 'games'] as const).map((cat) => {
                const visual = CATEGORY_VISUALS[cat];
                const Icon = visual.icon;
                const st = byCategory[cat];
                const share =
                  allTimeGrandTotal > 0 ? Math.round((st.downloads / allTimeGrandTotal) * 100) : 0;
                return (
                  <div key={cat} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-[#111318] dark:text-white">
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center ${visual.softBg} ${visual.accentText}`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        {CATEGORY_LABELS[cat]}
                        <span className="font-mono text-[11px] font-normal text-slate-400">
                          ({st.count})
                        </span>
                      </span>
                      <span className="font-mono font-semibold text-[#111318] dark:text-zinc-200 tabular-nums">
                        {st.downloads.toLocaleString()} · {share}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#D91E18] transition-all duration-500"
                        style={{ width: `${share}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800 space-y-3.5">
            <h3 className="font-display text-base font-bold text-[#111318] dark:text-white inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D91E18]" />
              By developer / publisher
            </h3>
            {byDeveloper.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400">No publishers yet.</p>
            ) : (
              <div className="space-y-3">
                {byDeveloper.map((dev) => {
                  const pct = Math.max(
                    dev.downloads > 0 ? 4 : 0,
                    Math.round((dev.downloads / maxDevDownloads) * 100)
                  );
                  return (
                    <div key={dev.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-[#111318] dark:text-zinc-100">
                          {dev.authorName}
                          <span className="ms-1.5 font-mono text-[11px] font-normal text-slate-400">
                            ({dev.appCount} {dev.appCount === 1 ? 'app' : 'apps'})
                          </span>
                        </span>
                        <span className="shrink-0 font-mono font-semibold text-[#111318] dark:text-zinc-200 tabular-nums">
                          {dev.downloads.toLocaleString()}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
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
        </div>
      )}

      {/* Sortable Per-App Breakdown Table */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#15181F] border border-slate-200 dark:border-zinc-800 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-display text-base font-bold text-[#111318] dark:text-white">
            {scope === 'admin' ? 'All apps download breakdown' : 'Your apps download breakdown'}
          </h3>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={scope === 'admin' ? 'Filter apps or publishers…' : 'Filter your apps…'}
              className="h-9 w-full rounded-full border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 pl-8 pr-3 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#D91E18]/40"
            />
          </div>
        </div>

        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-zinc-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                <th className="py-2.5 pr-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('title')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    App
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-2 font-semibold">Status</th>
                <th className="py-2.5 px-2 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('today')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Today
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-2 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('last7d')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    7d
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-2 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('last30d')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    30d
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-2 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('total')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Total
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 pl-2 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('avgRating')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    Rating
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              {tableRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500 dark:text-zinc-400">
                    No matching apps found.
                  </td>
                </tr>
              ) : (
                tableRows.map((row) => {
                  const isFocused = selectedAppId === row.app.id;
                  return (
                    <tr
                      key={row.app.id}
                      onClick={() =>
                        setSelectedAppId((prev) => (prev === row.app.id ? 'all' : row.app.id))
                      }
                      className={`cursor-pointer transition ${
                        isFocused
                          ? 'bg-[#FDECEC]/60 dark:bg-[#D91E18]/15'
                          : 'hover:bg-slate-50 dark:hover:bg-zinc-900/60'
                      }`}
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AppIconTile
                            title={row.app.title}
                            category={row.app.category}
                            coverUrl={row.app.coverUrl}
                            coverPreset={row.app.coverPreset}
                            sizeClass="w-8 h-8"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#111318] dark:text-zinc-100 truncate">
                              {row.app.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                              v{row.app.currentVersion}
                              {scope === 'admin' ? ` · ${row.app.authorName}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            row.app.status === 'published'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : row.app.status === 'pending_review'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300'
                          }`}
                        >
                          {APP_STATUS_LABELS[row.app.status]}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-zinc-300">
                        {row.today.toLocaleString()}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-zinc-300">
                        {row.last7d.toLocaleString()}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-zinc-300">
                        {row.last30d.toLocaleString()}
                      </td>
                      <td className="py-3 px-2 text-right font-mono font-bold tabular-nums text-[#111318] dark:text-white">
                        <div>{row.total.toLocaleString()}</div>
                        <div className="text-[10px] font-normal text-slate-400">
                          {row.sharePct}% share
                        </div>
                      </td>
                      <td className="py-3 pl-2 text-right font-mono tabular-nums text-slate-700 dark:text-zinc-300">
                        {row.reviewCount > 0 ? (
                          <span className="inline-flex items-center justify-end gap-1">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            {row.avgRating.toFixed(1)}
                            <span className="text-[10px] text-slate-400">({row.reviewCount})</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-slate-400 dark:text-zinc-500">
          Tip: Click any row to focus the daily trend chart on that app.
        </p>
      </div>
    </div>
  );
}
