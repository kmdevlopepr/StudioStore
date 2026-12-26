import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  History,
  Pencil,
  RefreshCw,
  Search,
  Smartphone,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { StoreApp } from '../types.ts';
import {
  ADB_ALL_APPS_COMMAND,
  buildAdbBashCommand,
  buildAdbPowerShellCommand,
  buildDetectAppsShellScript,
  compareVersions,
  getAppPackageName,
  normalizeVersion,
  parsePhoneScanInput,
  type DeviceUpdateEvaluation,
  type InstalledDeviceApp,
  type ParsedPhoneApp,
} from '../utils/deviceUpdates.ts';
import { triggerTextDownload } from '../utils/sqlExport.ts';
import { AppIconTile } from './AppIconTile.tsx';
import { AppUpdateRow } from './AppCard.tsx';
import { MetaItem } from './StoreIcons.tsx';

type ScannerTab = 'import' | 'script' | 'manual';

interface UpdatesPanelProps {
  catalogApps: StoreApp[];
  installedApps: InstalledDeviceApp[];
  evaluation: DeviceUpdateEvaluation;
  lastScanTime: string | null;
  checkingUpdates: boolean;
  onCheckUpdates: () => void;
  onImportScan: (parsed: ParsedPhoneApp[]) => void;
  onTrackManual: (app: StoreApp, version: string) => void;
  onRemoveInstalled: (packageName: string, appId?: string) => void;
  onClearAllInstalled: () => void;
  onOpenApp: (app: StoreApp) => void;
  onQuickDownload: (app: StoreApp) => void;
  onNotify: (message: string) => void;
}

export function UpdatesPanel({
  catalogApps,
  installedApps,
  evaluation,
  lastScanTime,
  checkingUpdates,
  onCheckUpdates,
  onImportScan,
  onTrackManual,
  onRemoveInstalled,
  onClearAllInstalled,
  onOpenApp,
  onQuickDownload,
  onNotify,
}: UpdatesPanelProps) {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerTab, setScannerTab] = useState<ScannerTab>('script');
  const [scanText, setScanText] = useState('');
  const [manualQuery, setManualQuery] = useState('');
  const [manualVersions, setManualVersions] = useState<Record<string, string>>({});
  const [editingPkg, setEditingPkg] = useState<string | null>(null);
  const [editingVersion, setEditingVersion] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!scannerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setScannerOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [scannerOpen]);

  const packageNames = useMemo(
    () => catalogApps.map((app) => getAppPackageName(app)),
    [catalogApps]
  );

  const storeUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://your-store-url.example';
    return `${window.location.origin}${window.location.pathname}`;
  }, []);

  const shellScript = useMemo(
    () => buildDetectAppsShellScript(storeUrl, packageNames),
    [storeUrl, packageNames]
  );
  const adbBash = useMemo(() => buildAdbBashCommand(packageNames), [packageNames]);
  const adbPowerShell = useMemo(
    () => buildAdbPowerShellCommand(packageNames),
    [packageNames]
  );

  const previewParsed = useMemo(() => parsePhoneScanInput(scanText), [scanText]);
  const previewStats = useMemo(() => {
    const byPkg = new Map<string, StoreApp>();
    for (const app of catalogApps) {
      byPkg.set(getAppPackageName(app), app);
    }
    let matched = 0;
    let updates = 0;
    for (const entry of previewParsed) {
      const app = byPkg.get(entry.packageName);
      if (app) {
        matched += 1;
        if (compareVersions(app.currentVersion, entry.version) > 0) updates += 1;
      }
    }
    return { total: previewParsed.length, matched, updates };
  }, [previewParsed, catalogApps]);

  const filteredManualApps = useMemo(() => {
    const q = manualQuery.trim().toLowerCase();
    const list = catalogApps.filter((a) => a.status === 'published');
    if (!q) return list;
    return list.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        getAppPackageName(a).toLowerCase().includes(q)
    );
  }, [catalogApps, manualQuery]);

  const handleCopy = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onNotify(`${label} copied.`);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify('Unable to copy to clipboard.');
    }
  };

  const handleDownloadScript = () => {
    triggerTextDownload('detect-apps.sh', shellScript, 'text/x-shellscript');
    onNotify('Downloaded detect-apps.sh');
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setScanText(content);
      setScannerTab('import');
      const parsed = parsePhoneScanInput(content);
      if (parsed.length === 0) {
        onNotify('No valid package versions found in that file.');
      } else {
        onNotify(`Loaded ${parsed.length} detected app${parsed.length === 1 ? '' : 's'}.`);
      }
    };
    reader.onerror = () => onNotify('Could not read that file.');
    reader.readAsText(file);
  };

  const handleApplyScan = () => {
    if (previewParsed.length === 0) {
      onNotify('Paste script output or upload a scan file first.');
      return;
    }
    onImportScan(previewParsed);
    setScanText('');
    setScannerOpen(false);
  };

  const openScanner = (tab: ScannerTab = 'script') => {
    setScannerTab(tab);
    setScannerOpen(true);
  };

  const updateCount = evaluation.updatesAvailable.length;
  const trackedCount =
    evaluation.updatesAvailable.length +
    evaluation.upToDate.length +
    evaluation.ahead.length;

  const formattedLastScan = useMemo(() => {
    if (!lastScanTime) return null;
    try {
      const d = new Date(lastScanTime);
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
    <div className="max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 pt-3 space-y-6">
      {/* Device Update Status Card */}
      <section className="p-4 sm:p-5 rounded-3xl bg-[#F5F6F9] dark:bg-[#15181F] border border-slate-200/80 dark:border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                updateCount > 0
                  ? 'bg-[#D91E18] text-white shadow-[0_6px_16px_rgba(217,30,24,0.28)]'
                  : trackedCount > 0
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#D91E18] dark:text-[#FF8A85]'
              }`}
            >
              {updateCount > 0 ? (
                <RefreshCw className="w-5 h-5" strokeWidth={2.2} />
              ) : trackedCount > 0 ? (
                <CheckCircle2 className="w-5 h-5" strokeWidth={2.2} />
              ) : (
                <Smartphone className="w-5 h-5" strokeWidth={2.2} />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#111318] dark:text-white leading-snug">
                {updateCount > 0
                  ? `${updateCount} update${updateCount === 1 ? '' : 's'} available`
                  : trackedCount > 0
                  ? 'All tracked apps are up to date'
                  : 'Check apps installed on your phone'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                {updateCount > 0
                  ? 'Newer APK versions are ready to download for your device.'
                  : trackedCount > 0
                  ? `${trackedCount} matched app${trackedCount === 1 ? '' : 's'} checked${formattedLastScan ? ` · Last scan ${formattedLastScan}` : ''}.`
                  : 'Run the detection script or download an APK here to automatically flag newer versions.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openScanner('script')}
              className="min-h-[40px] px-4 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Terminal className="w-3.5 h-3.5" strokeWidth={2.2} />
              Scan phone
            </button>
            <button
              type="button"
              disabled={checkingUpdates}
              onClick={onCheckUpdates}
              className="min-h-[40px] px-4 rounded-full bg-white dark:bg-[#1E232D] border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-[#111318] dark:text-zinc-100 hover:border-[#D91E18]/50 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${checkingUpdates ? 'animate-spin text-[#D91E18]' : ''}`}
              />
              {checkingUpdates ? 'Checking...' : 'Refresh'}
            </button>
          </div>
        </div>

        {/* Quick Actions Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/70 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={handleDownloadScript}
            className="px-3 py-1.5 rounded-full bg-white dark:bg-[#1E232D] border border-slate-200/80 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:border-[#D91E18]/40 inline-flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#D91E18] dark:text-[#FF8A85]" />
            Download detect-apps.sh
          </button>
          <button
            type="button"
            onClick={() => openScanner('import')}
            className="px-3 py-1.5 rounded-full bg-white dark:bg-[#1E232D] border border-slate-200/80 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:border-[#D91E18]/40 inline-flex items-center gap-1.5 transition-colors"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
            Paste scan result
          </button>
          <button
            type="button"
            onClick={() => openScanner('manual')}
            className="px-3 py-1.5 rounded-full bg-white dark:bg-[#1E232D] border border-slate-200/80 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:border-[#D91E18]/40 inline-flex items-center gap-1.5 transition-colors"
          >
            <Smartphone className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
            Track installed app
          </button>
          {installedApps.length > 0 && (
            <button
              type="button"
              onClick={onClearAllInstalled}
              className="ms-auto px-3 py-1.5 rounded-full text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-[#D91E18] dark:hover:text-[#FF8A85] inline-flex items-center gap-1 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear device list
            </button>
          )}
        </div>
      </section>

      {/* Detected Updates Available */}
      {evaluation.updatesAvailable.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#B31410] dark:text-[#FF8A85] inline-flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#D91E18] animate-pulse" />
              Updates available ({evaluation.updatesAvailable.length})
            </h3>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#15181F] border border-[#D91E18]/25 dark:border-[#D91E18]/35 divide-y divide-slate-100 dark:divide-zinc-800/80 overflow-hidden shadow-[0_6px_22px_rgba(217,30,24,0.06)]">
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
                className="flex items-start gap-3.5 p-4 hover:bg-[#FDECEC]/30 dark:hover:bg-[#D91E18]/10 transition-colors cursor-pointer"
              >
                <AppIconTile
                  title={app.title}
                  category={app.category}
                  coverUrl={app.coverUrl}
                  coverPreset={app.coverPreset}
                  sizeClass="w-12 h-12 mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[#111318] dark:text-white truncate">
                        {app.title}
                      </h4>
                      <div className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[11.5px] font-mono font-semibold text-[#B31410] dark:text-[#FF8A85]">
                        <span>v{installed.version}</span>
                        <ArrowRight className="w-3 h-3 shrink-0" strokeWidth={2.4} />
                        <span>v{app.currentVersion}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                        <MetaItem kind="size" value={app.fileSize} />
                        <MetaItem kind="date" value={app.releaseDate} />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickDownload(app);
                        }}
                        className="min-h-[38px] px-4 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
                      >
                        <Download className="w-3.5 h-3.5" strokeWidth={2.2} />
                        Update
                      </button>
                      <button
                        type="button"
                        title="Remove from device list"
                        aria-label={`Remove ${app.title} from tracked apps`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveInstalled(installed.packageName, app.id);
                        }}
                        className="w-8 h-8 rounded-full text-slate-400 hover:text-[#D91E18] hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                    {app.changelog || app.tagline}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Up to date tracked apps */}
      {(evaluation.upToDate.length > 0 || evaluation.ahead.length > 0) && (
        <section className="space-y-2.5">
          <h3 className="px-1 font-display text-sm font-bold text-[#111318] dark:text-white inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            On this device ({evaluation.upToDate.length + evaluation.ahead.length})
          </h3>
          <div className="rounded-3xl bg-[#F7F8FA] dark:bg-[#15181F] border border-slate-200/70 dark:border-zinc-800 divide-y divide-slate-200/60 dark:divide-zinc-800/70 overflow-hidden">
            {[...evaluation.upToDate, ...evaluation.ahead].map(({ app, installed, status }) => {
              const isEditing = editingPkg === installed.packageName;
              return (
                <div
                  key={app.id}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-white/70 dark:hover:bg-[#1B1F28] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenApp(app)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-start"
                  >
                    <AppIconTile
                      title={app.title}
                      category={app.category}
                      coverUrl={app.coverUrl}
                      coverPreset={app.coverPreset}
                      sizeClass="w-10 h-10"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111318] dark:text-white truncate">
                        {app.title}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                        Installed v{installed.version}
                        {status === 'ahead'
                          ? ` · Newer than store (v${app.currentVersion})`
                          : ' · Up to date'}
                      </p>
                    </div>
                  </button>

                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const cleaned = normalizeVersion(editingVersion);
                        if (!/^[0-9][0-9a-zA-Z._+-]{0,31}$/.test(cleaned)) {
                          onNotify('Enter a valid version number like 1.2.0.');
                          return;
                        }
                        onTrackManual(app, cleaned);
                        setEditingPkg(null);
                      }}
                      className="flex items-center gap-1.5 shrink-0"
                    >
                      <input
                        type="text"
                        value={editingVersion}
                        onChange={(e) => setEditingVersion(e.target.value)}
                        aria-label="Installed version"
                        placeholder="1.0.0"
                        className="w-20 px-2.5 py-1 rounded-lg bg-white dark:bg-[#0F1115] border border-slate-300 dark:border-zinc-700 text-xs font-mono text-[#111318] dark:text-white"
                      />
                      <button
                        type="submit"
                        className="w-7 h-7 rounded-lg bg-[#D91E18] text-white flex items-center justify-center"
                        aria-label="Save version"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPkg(null)}
                        className="w-7 h-7 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-zinc-800 flex items-center justify-center"
                        aria-label="Cancel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                        <Check className="w-3 h-3" strokeWidth={2.5} />
                        {status === 'ahead' ? 'Newer' : 'Latest'}
                      </span>
                      <button
                        type="button"
                        title="Change installed version"
                        aria-label={`Edit installed version for ${app.title}`}
                        onClick={() => {
                          setEditingPkg(installed.packageName);
                          setEditingVersion(installed.version);
                        }}
                        className="w-8 h-8 rounded-full text-slate-400 hover:text-[#111318] dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-zinc-800 flex items-center justify-center"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Remove"
                        aria-label={`Remove ${app.title} from device list`}
                        onClick={() => onRemoveInstalled(installed.packageName, app.id)}
                        className="w-8 h-8 rounded-full text-slate-400 hover:text-[#D91E18] hover:bg-slate-200/60 dark:hover:bg-zinc-800 flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Latest Store Releases Feed */}
      <section className="space-y-1.5">
        <div className="px-1 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#111318] dark:text-white inline-flex items-center gap-2">
            <History className="w-4 h-4 text-[#D91E18] dark:text-[#FF8A85]" />
            Latest releases
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-zinc-400">
            Newest first
          </span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
          {catalogApps.map((app) => (
            <AppUpdateRow
              key={app.id}
              app={app}
              deviceMatch={evaluation.byAppId[app.id]}
              onOpen={onOpenApp}
              onQuickDownload={onQuickDownload}
            />
          ))}
        </div>
      </section>

      {/* Phone Scanner & Script Modal */}
      {scannerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="phone-scanner-title"
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-6 bg-black/55 backdrop-blur-[2px]"
          onClick={() => setScannerOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-[#15181F] border-t md:border border-slate-200 dark:border-zinc-800 rounded-t-3xl md:rounded-3xl shadow-2xl overflow-hidden animate-sheet-up md:animate-modal-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#D91E18] dark:text-[#FF8A85] flex items-center justify-center shrink-0">
                  <Smartphone className="w-4.5 h-4.5" strokeWidth={2.2} />
                </span>
                <div className="min-w-0">
                  <h2
                    id="phone-scanner-title"
                    className="font-display text-base sm:text-lg font-bold text-[#111318] dark:text-white truncate"
                  >
                    Detect installed phone apps
                  </h2>
                  <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 truncate">
                    Scan via script or ADB — browsers cannot read installed apps directly.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setScannerOpen(false)}
                aria-label="Close scanner"
                className="w-9 h-9 rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scanner Tabs */}
            <div className="grid grid-cols-3 border-b border-slate-200/80 dark:border-zinc-800 px-2 bg-[#FAFAFC] dark:bg-[#12151B]">
              {(
                [
                  { id: 'script', label: 'Phone script', icon: Terminal },
                  { id: 'import', label: 'Paste / import', icon: ClipboardPaste },
                  { id: 'manual', label: 'Track manually', icon: Smartphone },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = scannerTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setScannerTab(tab.id)}
                    className={`relative py-3 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      active
                        ? 'text-[#D91E18] dark:text-[#FF8A85]'
                        : 'text-slate-500 dark:text-zinc-400 hover:text-[#111318] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                    <span>{tab.label}</span>
                    {active && (
                      <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-16 h-[3px] rounded-t-full bg-[#D91E18] dark:bg-[#FF8A85]" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Scanner Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {scannerTab === 'script' ? (
                <>
                  <div className="p-4 rounded-2xl bg-[#FDECEC]/60 dark:bg-[#D91E18]/10 border border-[#D91E18]/20 space-y-2">
                    <p className="text-xs font-semibold text-[#B31410] dark:text-[#FF8A85]">
                      One-tap automatic sync script
                    </p>
                    <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                      Run <span className="font-mono font-semibold">detect-apps.sh</span> via ADB
                      shell or Termux (with Shizuku/root). It reads each app&apos;s installed{' '}
                      <span className="font-mono">versionName</span>, saves{' '}
                      <span className="font-mono">buildshelf-scan.json</span>, and prints a link
                      that opens this tab with all updates detected automatically.
                    </p>
                    <div className="pt-1 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadScript}
                        className="px-4 py-2 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download detect-apps.sh
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy('script', shellScript, 'Shell script')}
                        className="px-4 py-2 rounded-full bg-white dark:bg-[#1E232D] border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-[#111318] dark:text-zinc-100 inline-flex items-center gap-1.5"
                      >
                        {copiedId === 'script' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        Copy script
                      </button>
                    </div>
                  </div>

                  {/* macOS / Linux ADB one-liner */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#111318] dark:text-white">
                        macOS / Linux / Termux (ADB one-liner)
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy('adb-bash', adbBash, 'ADB command')}
                        className="text-xs font-semibold text-[#D91E18] dark:text-[#FF8A85] inline-flex items-center gap-1"
                      >
                        {copiedId === 'adb-bash' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedId === 'adb-bash' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="p-3 rounded-xl bg-[#111318] text-zinc-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
                      {adbBash}
                    </pre>
                  </div>

                  {/* Windows PowerShell one-liner */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#111318] dark:text-white">
                        Windows PowerShell (ADB one-liner)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy('adb-ps', adbPowerShell, 'PowerShell command')
                        }
                        className="text-xs font-semibold text-[#D91E18] dark:text-[#FF8A85] inline-flex items-center gap-1"
                      >
                        {copiedId === 'adb-ps' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedId === 'adb-ps' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="p-3 rounded-xl bg-[#111318] text-zinc-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
                      {adbPowerShell}
                    </pre>
                  </div>

                  {/* Raw dumpsys fallback */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#111318] dark:text-white">
                        Or scan all installed apps via dumpsys
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy('adb-all', ADB_ALL_APPS_COMMAND, 'ADB dumpsys command')
                        }
                        className="text-xs font-semibold text-[#D91E18] dark:text-[#FF8A85] inline-flex items-center gap-1"
                      >
                        {copiedId === 'adb-all' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedId === 'adb-all' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="p-3 rounded-xl bg-[#111318] text-zinc-100 text-[11px] font-mono overflow-x-auto">
                      {ADB_ALL_APPS_COMMAND}
                    </pre>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Already ran the command? Switch to{' '}
                    <button
                      type="button"
                      onClick={() => setScannerTab('import')}
                      className="font-semibold text-[#D91E18] dark:text-[#FF8A85] hover:underline"
                    >
                      Paste / import
                    </button>{' '}
                    to check for updates.
                  </p>
                </>
              ) : scannerTab === 'import' ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-slate-600 dark:text-zinc-400">
                      Paste <span className="font-mono">buildshelf-scan.json</span>,{' '}
                      <span className="font-mono">package=version</span> lines, or raw{' '}
                      <span className="font-mono">adb dumpsys package</span> output.
                    </p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,.txt,.log,text/plain,application/json"
                      className="hidden"
                      onChange={(e) => {
                        handleFileUpload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="shrink-0 px-3.5 py-2 rounded-full bg-[#F5F6F9] dark:bg-[#1E232D] border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-[#111318] dark:text-zinc-100 inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload file
                    </button>
                  </div>

                  <textarea
                    value={scanText}
                    onChange={(e) => setScanText(e.target.value)}
                    rows={8}
                    spellCheck={false}
                    placeholder={`com.buildshelf.folionotes=2.3.0\ncom.buildshelf.alpineapex=1.2.0\n\nOr paste JSON / adb shell dumpsys package output here...`}
                    className="w-full p-3.5 rounded-2xl bg-[#F7F8FA] dark:bg-[#0F1115] border border-slate-200 dark:border-zinc-800 font-mono text-xs text-[#111318] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#D91E18]/40 resize-y"
                  />

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F5F6F9] dark:bg-[#1A1F28] border border-slate-200/70 dark:border-zinc-800">
                    <div className="text-xs text-slate-600 dark:text-zinc-300">
                      {previewStats.total === 0 ? (
                        'Waiting for scan output...'
                      ) : (
                        <>
                          Detected <strong className="text-[#111318] dark:text-white">{previewStats.total}</strong>{' '}
                          package{previewStats.total === 1 ? '' : 's'} ·{' '}
                          <strong className="text-[#111318] dark:text-white">{previewStats.matched}</strong>{' '}
                          in store ·{' '}
                          <strong className="text-[#D91E18] dark:text-[#FF8A85]">
                            {previewStats.updates} update{previewStats.updates === 1 ? '' : 's'}
                          </strong>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={previewStats.total === 0}
                      onClick={handleApplyScan}
                      className="px-5 py-2.5 rounded-full bg-[#D91E18] hover:bg-[#B31410] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Detect updates
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={manualQuery}
                      onChange={(e) => setManualQuery(e.target.value)}
                      placeholder="Search apps by name or package ID..."
                      className="w-full ps-10 pe-4 py-2.5 rounded-full bg-[#F5F6F9] dark:bg-[#0F1115] border border-slate-200 dark:border-zinc-800 text-xs sm:text-sm text-[#111318] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#D91E18]/40"
                    />
                  </div>

                  <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                    Enter the version currently installed on your phone. If the store has a newer
                    release, it will immediately show on the Updates tab badge.
                  </p>

                  <div className="divide-y divide-slate-100 dark:divide-zinc-800/80 border border-slate-200/80 dark:border-zinc-800 rounded-2xl overflow-hidden">
                    {filteredManualApps.map((app) => {
                      const existing = evaluation.byAppId[app.id];
                      const draftVer =
                        manualVersions[app.id] ?? existing?.installed.version ?? '';
                      return (
                        <div
                          key={app.id}
                          className="flex items-center gap-3 p-3 bg-white dark:bg-[#15181F]"
                        >
                          <AppIconTile
                            title={app.title}
                            category={app.category}
                            coverUrl={app.coverUrl}
                            coverPreset={app.coverPreset}
                            sizeClass="w-10 h-10"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-sm font-semibold text-[#111318] dark:text-white truncate">
                              {app.title}
                            </p>
                            <p className="text-[10.5px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                              Store: v{app.currentVersion} · {getAppPackageName(app)}
                            </p>
                          </div>
                          <input
                            type="text"
                            value={draftVer}
                            onChange={(e) =>
                              setManualVersions((prev) => ({
                                ...prev,
                                [app.id]: e.target.value,
                              }))
                            }
                            placeholder={app.currentVersion}
                            aria-label={`Installed version for ${app.title}`}
                            className="w-[74px] px-2.5 py-1.5 rounded-lg bg-[#F5F6F9] dark:bg-[#0F1115] border border-slate-200 dark:border-zinc-700 text-xs font-mono text-[#111318] dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const cleaned = normalizeVersion(
                                draftVer || app.currentVersion
                              );
                              if (!/^[0-9][0-9a-zA-Z._+-]{0,31}$/.test(cleaned)) {
                                onNotify('Enter a valid version number like 1.2.0.');
                                return;
                              }
                              onTrackManual(app, cleaned);
                            }}
                            className="shrink-0 px-3 py-1.5 rounded-full bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#B31410] dark:text-[#FF8A85] hover:bg-[#D91E18] hover:text-white text-xs font-semibold transition-colors"
                          >
                            {existing ? 'Save' : 'Track'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
