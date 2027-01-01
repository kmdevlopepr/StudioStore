import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Folder,
  FolderOpen,
  HardDrive,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import type { DownloadRecord, PendingWifiDownload, StoreApp, UserSettings } from '../types.ts';
import { formatBytes, isSafeDownloadUrl } from '../utils/sqlExport.ts';
import {
  formatEta,
  groupCompletedDownloads,
  normalizeApkDownloadUrl,
  type DownloadGroupKey,
} from '../utils/downloadManager.ts';
import { supportsDirectoryPicker } from '../utils/settingsStorage.ts';
import { AppIconTile } from './AppIconTile.tsx';
import { useLanguage } from '../i18n.tsx';

interface DownloadsPageProps {
  downloads: DownloadRecord[];
  apps: StoreApp[];
  settings: UserSettings;
  highlightedId: string | null;
  onPauseToggle: (id: string) => void;
  onCancel: (id: string) => void;
  onRetry: (record: DownloadRecord) => void;
  onRemove: (id: string) => void;
  onClearCompleted: () => void;
  onOpenFile: (record: DownloadRecord) => void;
  onInstallApk: (record: DownloadRecord) => void;
  onChooseFolder: () => Promise<boolean>;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onSelectApp: (app: StoreApp) => void;
  onDismissHighlight: () => void;
  pendingWifiQueue?: PendingWifiDownload[];
  onDownloadPendingOnData?: (item: PendingWifiDownload) => void;
  onCancelPendingWifi?: (appId: string) => void;
}

const PRESET_DESTINATIONS = [
  'Downloads/StudioStore',
  'Downloads/APKs',
  'Downloads/Games',
  'Downloads',
] as const;

export function DownloadsPage({
  downloads,
  apps,
  settings,
  highlightedId,
  onPauseToggle,
  onCancel,
  onRetry,
  onRemove,
  onClearCompleted,
  onOpenFile,
  onInstallApk,
  onChooseFolder,
  onUpdateSettings,
  onSelectApp,
  onDismissHighlight,
  pendingWifiQueue = [],
  onDownloadPendingOnData,
  onCancelPendingWifi,
}: DownloadsPageProps) {
  const { t } = useLanguage();
  const [confirmDelete, setConfirmDelete] = useState<DownloadRecord | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [locationDialog, setLocationDialog] = useState<DownloadRecord | null>(null);
  const [folderBusy, setFolderBusy] = useState(false);
  const [editingFolder, setEditingFolder] = useState(false);
  const [folderDraft, setFolderDraft] = useState(settings.downloadFolderLabel);
  const canPickFolder = supportsDirectoryPicker();

  const activeItems = useMemo(
    () => downloads.filter((d) => d.status === 'downloading' || d.status === 'paused'),
    [downloads]
  );

  const failedItems = useMemo(
    () => downloads.filter((d) => d.status === 'failed' || d.status === 'cancelled'),
    [downloads]
  );

  const completedItems = useMemo(
    () => downloads.filter((d) => d.status === 'completed'),
    [downloads]
  );

  const groupedCompleted = useMemo(
    () => groupCompletedDownloads(completedItems),
    [completedItems]
  );

  const groupLabels: Record<DownloadGroupKey, string> = {
    justNow: t.justNow,
    today: t.today,
    yesterday: t.yesterday,
    lastWeek: t.lastWeek,
    older: t.older,
  };

  const handleOpenFolderEditor = () => {
    setFolderDraft(settings.downloadFolderLabel);
    setEditingFolder((prev) => !prev);
  };

  const handlePickNativeFolder = async () => {
    setFolderBusy(true);
    try {
      const picked = await onChooseFolder();
      if (picked) {
        setEditingFolder(false);
      }
    } finally {
      setFolderBusy(false);
    }
  };

  const handleSaveDestination = (nextPath?: string) => {
    const clean = (nextPath ?? folderDraft).trim().slice(0, 120) || 'Downloads/StudioStore';
    onUpdateSettings({ downloadFolderLabel: clean });
    setFolderDraft(clean);
    setEditingFolder(false);
  };

  const openAppListing = (appId: string) => {
    const match = apps.find((a) => a.id === appId);
    if (match) onSelectApp(match);
  };

  const formatDate = (ts?: number) => {
    if (!ts) return '';
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header & Destination Folder Bar */}
      <div className="rounded-[24px] bg-[#F5F1F1] p-5 dark:bg-[#1B1D23]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.downloads}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {activeItems.length > 0
                ? `${activeItems.length} active · ${completedItems.length} completed`
                : `${completedItems.length} completed ${completedItems.length === 1 ? 'file' : 'files'}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {completedItems.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear history
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 rounded-2xl bg-white p-3.5 dark:bg-[#23262E]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCE8E6] text-[#B81D18] dark:bg-[#D91E18]/20 dark:text-[#FF8A80]">
                <Folder className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {t.defaultFolder}
                </p>
                <p className="truncate font-mono text-sm font-medium text-slate-900 dark:text-white">
                  {settings.downloadFolderLabel}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleOpenFolderEditor}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#ECE7E7] px-4 text-xs font-semibold text-slate-900 transition hover:bg-[#E2DBDB] dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {editingFolder ? t.close : t.changeFolder}
            </button>
          </div>

          {editingFolder && (
            <div className="mt-3.5 space-y-3 border-t border-slate-200/80 pt-3.5 dark:border-white/10">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveDestination();
                }}
                className="flex flex-col gap-2 sm:flex-row sm:items-center"
              >
                <input
                  type="text"
                  value={folderDraft}
                  maxLength={120}
                  onChange={(e) => setFolderDraft(e.target.value)}
                  placeholder="Downloads/StudioStore"
                  aria-label={t.defaultFolder}
                  className="h-10 flex-1 rounded-xl border border-slate-300 bg-transparent px-3 font-mono text-xs text-slate-900 focus:border-[#D91E18] focus:outline-none dark:border-white/20 dark:text-white"
                />
                <div className="flex items-center gap-2 shrink-0">
                  {canPickFolder && (
                    <button
                      type="button"
                      disabled={folderBusy}
                      onClick={handlePickNativeFolder}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-300 px-3.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60 dark:border-white/15 dark:text-slate-100 dark:hover:bg-white/10"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      {folderBusy ? 'Opening…' : 'Browse folder'}
                    </button>
                  )}
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center rounded-full bg-[#D91E18] px-4 text-xs font-semibold text-white transition hover:bg-[#B81D18]"
                  >
                    {t.save}
                  </button>
                </div>
              </form>

              <div className="flex flex-wrap items-center gap-1.5">
                {PRESET_DESTINATIONS.map((preset) => {
                  const isCurrent = settings.downloadFolderLabel === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleSaveDestination(preset)}
                      className={`rounded-full px-3 py-1 font-mono text-[11px] font-medium transition ${
                        isCurrent
                          ? 'bg-[#D91E18] text-white'
                          : 'bg-[#F5F1F1] text-slate-700 hover:bg-[#EAE3E3] dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/15'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Waiting for Wi-Fi Queue */}
      {pendingWifiQueue.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2 px-1">
            <Wifi className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {t.waitingForWifi}
            </h2>
            <span className="rounded-full bg-sky-500/12 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
              {pendingWifiQueue.length}
            </span>
          </div>

          <div className="space-y-2.5">
            {pendingWifiQueue.map((queued) => {
              const matchedApp = apps.find((a) => a.id === queued.appId);
              return (
                <div
                  key={queued.appId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[22px] bg-[#F5F1F1] p-4 dark:bg-[#1B1D23]"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <AppIconTile
                      title={matchedApp?.title || queued.appTitle}
                      category={matchedApp?.category || 'apps'}
                      coverUrl={matchedApp?.coverUrl || ''}
                      coverPreset={matchedApp?.coverPreset || ''}
                      sizeClass="w-12 h-12"
                    />
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {matchedApp?.title || queued.appTitle}
                      </h3>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-sky-700 dark:text-sky-300 font-medium">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {t.waitingForWifi}
                          {matchedApp?.fileSize ? ` · ${matchedApp.fileSize}` : ''}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {onDownloadPendingOnData && (
                      <button
                        type="button"
                        onClick={() => onDownloadPendingOnData(queued)}
                        className="h-9 rounded-full bg-[#D91E18] px-4 text-xs font-semibold text-white hover:bg-[#B81D18] transition"
                      >
                        {t.downloadNowMobileData}
                      </button>
                    )}
                    {onCancelPendingWifi && (
                      <button
                        type="button"
                        onClick={() => onCancelPendingWifi(queued.appId)}
                        className="h-9 rounded-full border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-200/60 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10 transition"
                      >
                        {t.cancel}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Downloads */}
      {activeItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2 px-1">
            <Download className="h-4 w-4 text-[#D91E18] dark:text-[#FF8A80]" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {t.activeDownloads}
            </h2>
          </div>

          <div className="space-y-3">
            {activeItems.map((item) => {
              const eta = formatEta(item.etaSeconds);
              const isPaused = item.status === 'paused';
              return (
                <div
                  key={item.id}
                  className="rounded-[22px] bg-[#F5F1F1] p-4 dark:bg-[#1B1D23]"
                >
                  <div className="flex items-start gap-3.5">
                    <AppIconTile
                      title={item.appTitle}
                      category={item.category}
                      coverUrl={item.coverUrl}
                      coverPreset={item.coverPreset}
                      sizeClass="w-12 h-12"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {item.appTitle}
                          </h3>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {item.fileName} · v{item.version}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-sm font-bold text-[#B81D18] dark:text-[#FF8A80]">
                          {item.progress}%
                        </span>
                      </div>

                      {/* Progress track */}
                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${
                            isPaused ? 'bg-amber-500' : 'bg-[#D91E18]'
                          }`}
                          style={{ width: `${Math.max(4, item.progress)}%` }}
                        />
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                        <span className="font-mono">
                          {formatBytes(item.downloadedBytes)}
                          {item.totalBytes > 0 ? ` / ${formatBytes(item.totalBytes)}` : ''}
                        </span>
                        <span>
                          {isPaused
                            ? 'Paused'
                            : eta || (item.progress > 0 ? 'Downloading…' : 'Starting…')}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onPauseToggle(item.id)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
                        >
                          {isPaused ? (
                            <>
                              <Play className="h-3.5 w-3.5" />
                              {t.resume}
                            </>
                          ) : (
                            <>
                              <Pause className="h-3.5 w-3.5" />
                              {t.pause}
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onCancel(item.id)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-950/40"
                        >
                          <X className="h-3.5 w-3.5" />
                          {t.cancel}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Failed / Cancelled Downloads */}
      {failedItems.length > 0 && (
        <section className="space-y-3">
          <h2 className="px-1 text-sm font-bold text-slate-900 dark:text-white">
            Interrupted
          </h2>
          <div className="space-y-2.5">
            {failedItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-[20px] bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:bg-rose-950/25"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {item.appTitle}
                    </p>
                    <p className="truncate text-xs text-rose-700 dark:text-rose-300">
                      {item.error || (item.status === 'cancelled' ? 'Cancelled' : t.downloadFailed)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRetry(item)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#D91E18] px-3.5 text-xs font-semibold text-white transition hover:bg-[#B81D18]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t.retry}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-black/5 dark:text-slate-400 dark:hover:bg-white/10"
                    aria-label={t.remove}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Completed Downloads grouped by date */}
      {groupedCompleted.length > 0 ? (
        <section className="space-y-5">
          <h2 className="px-1 text-sm font-bold text-slate-900 dark:text-white">
            {t.completedDownloads}
          </h2>
          {groupedCompleted.map((group) => (
            <div key={group.key} className="space-y-2.5">
              <h3 className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {groupLabels[group.key]}
              </h3>
              <div className="space-y-2.5">
                {group.items.map((item) => {
                  const isHighlighted = item.id === highlightedId;
                  const liveApp = apps.find((a) => a.id === item.appId);
                  const liveUrl = liveApp
                    ? normalizeApkDownloadUrl(
                        liveApp.downloadUrl,
                        liveApp.fileName || `${liveApp.id}-${liveApp.currentVersion}.apk`
                      )
                    : '';
                  const hasUpgradedApk = Boolean(
                    item.isManifestFallback && liveUrl && isSafeDownloadUrl(liveUrl)
                  );
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        if (isHighlighted) onDismissHighlight();
                      }}
                      className={`rounded-[22px] p-4 transition-all ${
                        isHighlighted
                          ? 'bg-[#FCE8E6] ring-2 ring-[#D91E18] dark:bg-[#3A1918] dark:ring-[#FF8A80]'
                          : 'bg-[#F5F1F1] dark:bg-[#1B1D23]'
                      }`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <button
                          type="button"
                          onClick={() => openAppListing(item.appId)}
                          className="flex min-w-0 items-center gap-3.5 text-start"
                        >
                          <AppIconTile
                            title={item.appTitle}
                            category={item.category}
                            coverUrl={item.coverUrl}
                            coverPreset={item.coverPreset}
                            sizeClass="w-12 h-12"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                                {item.appTitle}
                              </span>
                              {isHighlighted && (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#D91E18] px-2 py-0.5 text-[10px] font-semibold text-white">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Ready
                                </span>
                              )}
                            </div>
                            <p className="truncate font-mono text-xs text-slate-600 dark:text-slate-400">
                              {hasUpgradedApk && liveApp?.fileName ? liveApp.fileName : item.fileName}
                            </p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span>
                                {item.totalBytes > 0
                                  ? formatBytes(item.totalBytes)
                                  : item.fileSizeLabel}
                              </span>
                              <span>·</span>
                              <span>{formatDate(item.completedAt || item.startedAt)}</span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                <HardDrive className="h-3 w-3" />
                                {item.destinationFolder}
                              </span>
                            </p>
                          </div>
                        </button>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {hasUpgradedApk ? (
                            <button
                              type="button"
                              onClick={() => onRetry(item)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D91E18] px-4 text-xs font-semibold text-white transition hover:bg-[#B81D18]"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download APK
                            </button>
                          ) : item.isApk ? (
                            <button
                              type="button"
                              onClick={() => onInstallApk(item)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D91E18] px-4 text-xs font-semibold text-white transition hover:bg-[#B81D18]"
                            >
                              <Download className="h-3.5 w-3.5" />
                              {t.install}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onOpenFile(item)}
                              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D91E18] px-4 text-xs font-semibold text-white transition hover:bg-[#B81D18]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              {t.open}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setLocationDialog(item)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/15"
                          >
                            <Folder className="h-3.5 w-3.5" />
                            {t.viewLocation}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(item)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-rose-100 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                            aria-label={t.remove}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      ) : (
        activeItems.length === 0 &&
        failedItems.length === 0 &&
        pendingWifiQueue.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-[24px] bg-[#F5F1F1] px-6 py-16 text-center dark:bg-[#1B1D23]">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FCE8E6] text-[#B81D18] dark:bg-[#D91E18]/20 dark:text-[#FF8A80]">
              <Download className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
              {t.noDownloadsTitle}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-400">
              {t.noDownloadsBody}
            </p>
          </div>
        )
      )}

      {/* Location Info Dialog */}
      {locationDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setLocationDialog(null)}
        >
          <div
            className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-2xl dark:bg-[#1B1D23]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">File location</h3>
            <div className="mt-4 space-y-2 rounded-2xl bg-[#F5F1F1] p-4 text-xs dark:bg-[#23262E]">
              <p className="font-semibold text-slate-500 dark:text-slate-400">File name</p>
              <p className="break-all font-mono text-slate-900 dark:text-white">
                {locationDialog.fileName}
              </p>
              <p className="pt-2 font-semibold text-slate-500 dark:text-slate-400">Folder</p>
              <p className="font-mono text-slate-900 dark:text-white">
                {locationDialog.destinationFolder}
              </p>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              On Android devices, files are stored in your browser or WebView Downloads directory.
              Open your device Files app to browse or share the saved package directly.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLocationDialog(null)}
                className="inline-flex h-10 items-center rounded-full bg-[#D91E18] px-5 text-sm font-semibold text-white hover:bg-[#B81D18]"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Remove Single Item */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-2xl dark:bg-[#1B1D23]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Remove download record?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              This removes <strong>{confirmDelete.fileName}</strong> from your Studio Store download
              history. If your device saved a local copy in Downloads, delete that file separately
              from your Files app.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onRemove(confirmDelete.id);
                  setConfirmDelete(null);
                }}
                className="inline-flex h-10 items-center rounded-full bg-[#D91E18] px-5 text-sm font-semibold text-white hover:bg-[#B81D18]"
              >
                {t.remove}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Clear History */}
      {confirmClearAll && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setConfirmClearAll(false)}
        >
          <div
            className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-2xl dark:bg-[#1B1D23]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Clear completed history?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              All {completedItems.length} completed entries will be cleared from Studio Store. Files
              already saved to your device storage remain untouched.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearCompleted();
                  setConfirmClearAll(false);
                }}
                className="inline-flex h-10 items-center rounded-full bg-[#D91E18] px-5 text-sm font-semibold text-white hover:bg-[#B81D18]"
              >
                Clear all
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
