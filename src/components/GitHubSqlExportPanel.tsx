import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  FileCode2,
  FileJson,
  FileText,
  RefreshCw,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type { Release, StoreApp } from '../types.ts';
import {
  downloadSqliteDatabaseFile,
  getDatabaseStats,
  importSqliteBytes,
  resetSqliteDatabase,
  syncFromRepositoryDatabase,
  type DatabaseStats,
} from '../db/sqliteEngine.ts';
import { fetchAppReleases } from '../services/storeService.ts';
import {
  formatBytes,
  generateCatalogJson,
  generateGithubReadme,
  generateSchemaSql,
  generateSeedSql,
  triggerTextDownload,
} from '../utils/sqlExport.ts';
import { getReadableErrorMessage } from '../utils/errors.ts';
import { getSqliteFileAccept } from '../utils/mobileFilePicker.ts';

type ExportTab = 'seed' | 'schema' | 'json' | 'readme';

interface GitHubSqlExportPanelProps {
  apps: StoreApp[];
  onNotify: (message: string) => void;
  onDatabaseChanged?: () => void;
}

const SOURCE_LABELS: Record<DatabaseStats['source'], string> = {
  indexeddb: 'Browser SQLite (IndexedDB)',
  repo: 'Repository store.sqlite',
  fresh: 'Starter SQLite Catalog',
  imported: 'Imported .sqlite File',
};

export function GitHubSqlExportPanel({
  apps,
  onNotify,
  onDatabaseChanged,
}: GitHubSqlExportPanelProps) {
  const [activeTab, setActiveTab] = useState<ExportTab>('seed');
  const [releasesByApp, setReleasesByApp] = useState<Record<string, Release[]>>({});
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [stats, setStats] = useState<DatabaseStats | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const loadStats = useCallback(async () => {
    try {
      const next = await getDatabaseStats();
      setStats(next);
    } catch {
      // Ignore stats error
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [apps, loadStats]);

  useEffect(() => {
    let active = true;
    async function loadAllReleases() {
      setLoading(true);
      const map: Record<string, Release[]> = {};
      await Promise.all(
        apps.slice(0, 60).map(async (app) => {
          try {
            map[app.id] = await fetchAppReleases(app.id);
          } catch {
            map[app.id] = [];
          }
        })
      );
      if (active) {
        setReleasesByApp(map);
        setLoading(false);
      }
    }
    loadAllReleases();
    return () => {
      active = false;
    };
  }, [apps]);

  const exportsMap = useMemo(() => {
    return {
      schema: {
        filename: 'schema.sql',
        mime: 'application/sql',
        label: 'SQL Schema',
        content: generateSchemaSql(),
      },
      seed: {
        filename: 'seed.sql',
        mime: 'application/sql',
        label: 'SQL Data Dump',
        content: generateSeedSql(apps, releasesByApp),
      },
      json: {
        filename: 'catalog.json',
        mime: 'application/json',
        label: 'Catalog JSON',
        content: generateCatalogJson(apps, releasesByApp),
      },
      readme: {
        filename: 'README.md',
        mime: 'text/markdown',
        label: 'GitHub README',
        content: generateGithubReadme(apps),
      },
    };
  }, [apps, releasesByApp]);

  const current = exportsMap[activeTab];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(current.content);
      setCopied(true);
      onNotify(`${current.filename} copied to clipboard.`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Unable to copy in this browser.');
    }
  };

  const handleDownload = () => {
    triggerTextDownload(current.filename, current.content, current.mime);
    onNotify(`Downloaded ${current.filename}.`);
  };

  const handleDownloadSqlite = async () => {
    setBusyAction('export');
    try {
      await downloadSqliteDatabaseFile('store.sqlite');
      onNotify('Exported store.sqlite. Commit it to public/database/store.sqlite on GitHub.');
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not export SQLite database.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportSqlite = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyAction('import');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const nextStats = await importSqliteBytes(bytes);
      setStats(nextStats);
      onDatabaseChanged?.();
      onNotify(`Imported ${file.name} (${nextStats.counts.apps} apps loaded).`);
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not import that SQLite file.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncRepoDb = async () => {
    setBusyAction('sync');
    try {
      const { loaded, stats: nextStats } = await syncFromRepositoryDatabase();
      setStats(nextStats);
      if (loaded) {
        onDatabaseChanged?.();
        onNotify(`Loaded repository public/database/store.sqlite (${nextStats.counts.apps} apps).`);
      } else {
        onNotify('No public/database/store.sqlite found on this host yet.');
      }
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Unable to read repository SQLite file.'));
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetDb = async () => {
    setBusyAction('reset');
    try {
      const nextStats = await resetSqliteDatabase(true);
      setStats(nextStats);
      setConfirmReset(false);
      onDatabaseChanged?.();
      onNotify('SQLite database reset to the starter catalog.');
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Failed to reset SQLite database.'));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
          <Database className="w-5 h-5 text-[#D91E18]" />
          SQLite Database &amp; GitHub Publishing
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
          Studio Store runs independently on a real embedded SQLite WebAssembly database saved locally in your browser. Export <strong className="font-semibold text-slate-900 dark:text-white">store.sqlite</strong> and commit it to <strong className="font-semibold text-slate-900 dark:text-white">public/database/store.sqlite</strong> in your GitHub repo so every visitor automatically receives your updated catalog.
        </p>
      </div>

      {/* Live SQLite Database Control Card */}
      <div className="rounded-[24px] border border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/50 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
              Active SQLite engine
            </p>
            <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
              {stats ? SOURCE_LABELS[stats.source] : 'Loading SQLite...'}
              {stats ? ` · ${formatBytes(stats.sizeBytes)}` : ''}
            </p>
          </div>
          {stats && !stats.persistenceAvailable && (
            <span className="px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold">
              In-memory session only
            </span>
          )}
        </div>

        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Apps', value: stats.counts.apps },
              { label: 'Releases', value: stats.counts.releases },
              { label: 'Reviews', value: stats.counts.reviews },
              { label: 'Accounts', value: stats.counts.users },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl bg-white dark:bg-[#111318] border border-slate-200/70 dark:border-zinc-800 px-3.5 py-2.5"
              >
                <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  {item.label}
                </p>
                <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleDownloadSqlite}
            className="min-h-[40px] px-4 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            {busyAction === 'export' ? 'Exporting...' : 'Download store.sqlite'}
          </button>

          <label
            className={`relative overflow-hidden min-h-[40px] px-4 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#111318] text-slate-800 dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
              busyAction !== null ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{busyAction === 'import' ? 'Importing...' : 'Import .sqlite file'}</span>
            <input
              type="file"
              accept={getSqliteFileAccept()}
              disabled={busyAction !== null}
              onChange={handleImportSqlite}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 disabled:cursor-not-allowed"
            />
          </label>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleSyncRepoDb}
            className="min-h-[40px] px-4 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#111318] text-slate-800 dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'sync' ? 'animate-spin' : ''}`} />
            Load GitHub store.sqlite
          </button>

          {!confirmReset ? (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setConfirmReset(true)}
              className="min-h-[40px] px-3.5 rounded-full text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset database
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-full bg-red-500/12 px-3 py-1">
              <span className="text-xs font-semibold text-red-700 dark:text-red-300">
                Reset all local data?
              </span>
              <button
                type="button"
                onClick={handleResetDb}
                className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-semibold"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-zinc-300"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Quick 3-step GitHub Pages Hosting Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-y border-slate-200 dark:border-slate-800 py-5">
        <div>
          <p className="text-xs font-semibold text-[#D91E18]">01. Store APK files</p>
          <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
            Upload .apk builds to GitHub Releases and paste their HTTPS links into apps.
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold text-[#D91E18]">02. Edit locally</p>
          <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
            Every change saves instantly to your SQLite database with zero API limits.
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold text-[#D91E18]">03. Publish to GitHub</p>
          <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
            Commit store.sqlite to public/database/store.sqlite so GitHub Pages serves it live.
          </p>
        </div>
      </div>

      {/* Segmented File Tabs + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          {(
            [
              { id: 'seed', label: 'seed.sql', icon: FileCode2 },
              { id: 'schema', label: 'schema.sql', icon: FileCode2 },
              { id: 'json', label: 'catalog.json', icon: FileJson },
              { id: 'readme', label: 'README.md', icon: FileText },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="px-4 py-2 text-xs font-semibold rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download {current.filename}
          </button>
        </div>
      </div>

      {/* Output Viewer */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>database/{current.filename}</span>
          <span className="tabular-nums">
            {loading ? 'Syncing releases...' : `${current.content.split('\n').length} lines`}
          </span>
        </div>
        <pre className="p-4 text-xs leading-relaxed overflow-x-auto max-h-[420px] overflow-y-auto">
          <code>{current.content}</code>
        </pre>
      </div>
    </div>
  );
}
