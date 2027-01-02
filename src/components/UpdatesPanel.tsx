import { useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  History,
  Info,
  RefreshCw,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { StoreApp } from '../types.ts';
import {
  getAppPackageName,
  type DeviceUpdateEvaluation,
} from '../utils/deviceUpdates.ts';
import { AppIconTile } from './AppIconTile.tsx';
import { AppUpdateRow } from './AppCard.tsx';
import { InstalledMiniIcon, MetaItem } from './StoreIcons.tsx';
import { useLanguage } from '../i18n.tsx';
import { PlayDownloadButton, type PlayInstallState } from './PlayInstallProgress.tsx';

interface UpdatesPanelProps {
  catalogApps: StoreApp[];
  evaluation: DeviceUpdateEvaluation;
  nativeAvailable: boolean;
  installedMap: Record<string, boolean>;
  installStates?: Record<string, PlayInstallState>;
  lastScanTime: string | null;
  checkingUpdates: boolean;
  onCheckUpdates: () => void;
  onOpenApp: (app: StoreApp) => void;
  onQuickDownload: (app: StoreApp) => void;
  onOpenNativeApp?: (app: StoreApp) => void;
  onUninstallNativeApp?: (app: StoreApp) => void;
}

export function UpdatesPanel({
  catalogApps,
  evaluation,
  nativeAvailable,
  installedMap,
  installStates,
  lastScanTime,
  checkingUpdates,
  onCheckUpdates,
  onOpenApp,
  onQuickDownload,
  onOpenNativeApp,
  onUninstallNativeApp,
}: UpdatesPanelProps) {
  const { t } = useLanguage();

  const updateCount = evaluation.updatesAvailable.length;
  const installedCount = useMemo(() => {
    if (!nativeAvailable) return 0;
    const detected = catalogApps.filter((a) => installedMap[getAppPackageName(a)]).length;
    return Math.max(
      detected,
      evaluation.updatesAvailable.length +
        evaluation.upToDate.length +
        evaluation.ahead.length
    );
  }, [nativeAvailable, catalogApps, installedMap, evaluation]);

  const formattedLastCheck = useMemo(() => {
    if (!lastScanTime) return null;
    try {
      const d = new Date(lastScanTime);
      if (Number.isNaN(d.getTime())) return null;
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return null;
    }
  }, [lastScanTime]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-8 space-y-6">
      {/* Native Detection Summary Card */}
      <section className="p-5 rounded-[28px] bg-[var(--md-surface-container)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <span
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                !nativeAvailable
                  ? 'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)]'
                  : updateCount > 0
                  ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                  : installedCount > 0
                  ? 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)]'
                  : 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
              }`}
            >
              {!nativeAvailable ? (
                <Info className="w-5 h-5" strokeWidth={2.1} />
              ) : updateCount > 0 ? (
                <RefreshCw className="w-5 h-5" strokeWidth={2.2} />
              ) : installedCount > 0 ? (
                <CheckCircle2 className="w-5 h-5" strokeWidth={2.2} />
              ) : (
                <Smartphone className="w-5 h-5" strokeWidth={2.2} />
              )}
            </span>

            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--md-on-surface)] leading-snug">
                {!nativeAvailable
                  ? t.detectionUnavailableTitle
                  : updateCount > 0
                  ? `${updateCount} ${t.updateAvailable}`
                  : installedCount > 0
                  ? t.upToDate
                  : t.updates}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--md-on-surface-variant)] mt-1 leading-relaxed">
                {!nativeAvailable
                  ? t.detectionUnavailableBody
                  : updateCount > 0
                  ? `${updateCount} newer release${updateCount === 1 ? '' : 's'} ready to install${formattedLastCheck ? ` · ${formattedLastCheck}` : ''}.`
                  : installedCount > 0
                  ? `${installedCount} ${t.installedOnDevice.toLowerCase()}${formattedLastCheck ? ` · ${formattedLastCheck}` : ''}.`
                  : 'Installed apps are detected automatically inside the Studio Store Android app and refreshed when you return.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={checkingUpdates}
            onClick={onCheckUpdates}
            className="shrink-0 min-h-[42px] px-5 rounded-full bg-[var(--md-primary)] hover:bg-[var(--md-primary-hover)] text-[var(--md-on-primary)] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${checkingUpdates ? 'animate-spin' : ''}`} />
            {checkingUpdates ? 'Checking…' : t.refreshStatus}
          </button>
        </div>
      </section>

      {/* Native Updates Available */}
      {nativeAvailable && evaluation.updatesAvailable.length > 0 && (
        <section className="space-y-3">
          <h3 className="px-1 font-display text-sm font-bold text-[var(--md-primary)]">
            {t.updateAvailable} ({evaluation.updatesAvailable.length})
          </h3>

          <div className="rounded-[28px] bg-[var(--md-surface-container)] divide-y divide-[var(--md-outline-variant)]/25 overflow-hidden">
            {evaluation.updatesAvailable.map(({ app, installed }) => (
              <div
                key={app.id}
                onClick={() => onOpenApp(app)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenApp(app);
                  }
                }}
                className="flex items-start gap-3.5 p-4 hover:bg-[var(--md-surface-container-high)] transition-colors cursor-pointer"
              >
                <div className="relative shrink-0 mt-0.5">
                  <AppIconTile
                    title={app.title}
                    category={app.category}
                    coverUrl={app.coverUrl}
                    coverPreset={app.coverPreset}
                    sizeClass="w-12 h-12"
                  />
                  <InstalledMiniIcon
                    size="xs"
                    className="pointer-events-none absolute -bottom-1 -end-1 w-4 h-4 rounded-[5px]"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[var(--md-on-surface)] truncate">
                        {app.title}
                      </h4>
                      <div className="mt-1 inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[var(--md-primary)]">
                        <span>v{installed.version}</span>
                        <ArrowRight className="w-3 h-3 shrink-0 rtl:rotate-180" strokeWidth={2.4} />
                        <span>v{app.currentVersion}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-[var(--md-on-surface-variant)]">
                        <MetaItem kind="size" value={app.fileSize} />
                        <MetaItem kind="date" value={app.releaseDate} />
                      </div>
                    </div>

                    <PlayDownloadButton
                      phase={installStates?.[app.id]?.phase || 'idle'}
                      progress={installStates?.[app.id]?.progress || 0}
                      isInstalled={false}
                      hasUpdate
                      onAction={() => onQuickDownload(app)}
                      onOpenApp={onOpenNativeApp ? () => onOpenNativeApp(app) : undefined}
                      size="md"
                    />
                  </div>
                  <p className="mt-2 text-xs text-[var(--md-on-surface-variant)] line-clamp-2 leading-relaxed">
                    {app.changelog || app.tagline}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Up-to-date Installed Apps (only shown when native detection confirmed them) */}
      {nativeAvailable && (evaluation.upToDate.length > 0 || evaluation.ahead.length > 0) && (
        <section className="space-y-3">
          <h3 className="px-1 font-display text-sm font-bold text-[var(--md-on-surface)] inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[var(--md-tertiary)]" />
            {t.installedOnDevice} ({evaluation.upToDate.length + evaluation.ahead.length})
          </h3>
          <div className="rounded-[28px] bg-[var(--md-surface-container)] divide-y divide-[var(--md-outline-variant)]/25 overflow-hidden">
            {[...evaluation.upToDate, ...evaluation.ahead].map(({ app, installed, status }) => (
              <div
                key={app.id}
                className="flex items-center gap-3.5 px-4 py-3.5 hover:bg-[var(--md-surface-container-high)] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenApp(app)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-start"
                >
                  <div className="relative shrink-0">
                    <AppIconTile
                      title={app.title}
                      category={app.category}
                      coverUrl={app.coverUrl}
                      coverPreset={app.coverPreset}
                      sizeClass="w-11 h-11"
                    />
                    <InstalledMiniIcon
                      size="xs"
                      className="pointer-events-none absolute -bottom-1 -end-1 w-4 h-4 rounded-[5px]"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                      {app.title}
                    </p>
                    <p className="text-xs font-mono text-[var(--md-on-surface-variant)] truncate">
                      v{installed.version}
                      {status === 'ahead' ? ` · v${app.currentVersion}` : ` · ${t.upToDate}`}
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => (onOpenNativeApp ? onOpenNativeApp(app) : onOpenApp(app))}
                    className="shrink-0 min-h-[38px] px-4 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold transition-all"
                  >
                    {t.open}
                  </button>
                  {onUninstallNativeApp && (
                    <button
                      type="button"
                      onClick={() => onUninstallNativeApp(app)}
                      title={t.uninstall}
                      aria-label={t.uninstall}
                      className="shrink-0 min-h-[38px] px-3 rounded-full border border-rose-500/40 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1 transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t.uninstall}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Latest Store Releases Feed */}
      <section className="space-y-3">
        <div className="px-1 flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-[var(--md-on-surface)] inline-flex items-center gap-2">
            <History className="w-4 h-4 text-[var(--md-primary)]" />
            {t.recentlyUpdated}
          </h3>
          <span className="text-xs text-[var(--md-on-surface-variant)]">
            {catalogApps.length} {t.appsCount}
          </span>
        </div>

        {catalogApps.length === 0 ? (
          <div className="rounded-[24px] bg-[var(--md-surface-container)] p-8 text-center text-sm text-[var(--md-on-surface-variant)]">
            No app releases published yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {catalogApps.map((app) => (
              <AppUpdateRow
                key={app.id}
                app={app}
                deviceMatch={nativeAvailable ? evaluation.byAppId[app.id] : undefined}
                isNativeInstalled={nativeAvailable ? Boolean(installedMap[getAppPackageName(app)]) : false}
                nativeAvailable={nativeAvailable}
                installState={installStates?.[app.id]}
                onOpenNativeApp={onOpenNativeApp}
                onOpen={onOpenApp}
                onQuickDownload={onQuickDownload}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
