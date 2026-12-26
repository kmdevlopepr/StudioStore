import { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  BadgeCheck,
  Bookmark,
  Calendar,
  Check,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileBox,
  HardDrive,
  History,
  Package,
  Pencil,
  Scale,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, type Release, type StoreApp } from '../types.ts';
import { fetchAppReleases } from '../services/storeService.ts';
import { SHOWCASE_RELEASES } from '../data/showcaseCatalog.ts';
import {
  buildReleaseManifestText,
  isSafeDownloadUrl,
  isSafeGithubUrl,
  triggerTextDownload,
} from '../utils/sqlExport.ts';
import { AppIconTile } from './AppIconTile.tsx';
import { CATEGORY_VISUALS, formatDownloads, MetaItem } from './StoreIcons.tsx';

interface AppDetailModalProps {
  app: StoreApp;
  relatedApps?: StoreApp[];
  onSelectApp?: (app: StoreApp) => void;
  onClose: () => void;
  onDownload: (app: StoreApp, release?: Release) => void;
  isBookmarked: boolean;
  onToggleBookmark: (app: StoreApp) => void;
  isSignedIn: boolean;
  isAdmin: boolean;
  onEditApp: (app: StoreApp) => void;
  onNewRelease: (app: StoreApp) => void;
  onNotify: (message: string) => void;
}

export function AppDetailModal({
  app,
  relatedApps = [],
  onSelectApp,
  onClose,
  onDownload,
  isBookmarked,
  onToggleBookmark,
  isSignedIn,
  isAdmin,
  onEditApp,
  onNewRelease,
  onNotify,
}: AppDetailModalProps) {
  const [releases, setReleases] = useState<Release[]>([]);
  const [loadingReleases, setLoadingReleases] = useState(true);
  const [copiedHash, setCopiedHash] = useState(false);

  const catVisual = CATEGORY_VISUALS[app.category];
  const CatIcon = catVisual.icon;

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingReleases(true);
      if (app.isSamplePreview) {
        const list = SHOWCASE_RELEASES[app.id] || [
          {
            id: `v-${app.currentVersion}`,
            appId: app.id,
            version: app.currentVersion,
            releaseDate: app.releaseDate,
            notes: app.changelog,
            fileName: app.fileName,
            fileSize: app.fileSize,
            downloadUrl: app.downloadUrl,
            sha256: app.sha256,
            ownerId: app.ownerId,
          },
        ];
        if (active) {
          setReleases(list);
          setLoadingReleases(false);
        }
        return;
      }
      try {
        const list = await fetchAppReleases(app.id);
        if (active) setReleases(list);
      } catch (err) {
        console.warn('Could not load releases:', err);
        if (active) setReleases([]);
      } finally {
        if (active) setLoadingReleases(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [
    app.id,
    app.isSamplePreview,
    app.currentVersion,
    app.releaseDate,
    app.changelog,
    app.fileName,
    app.fileSize,
    app.downloadUrl,
    app.sha256,
    app.ownerId,
  ]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleCopyHash = async () => {
    if (!app.sha256) return;
    try {
      await navigator.clipboard.writeText(app.sha256);
      setCopiedHash(true);
      onNotify('SHA-256 checksum copied.');
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      onNotify('Unable to copy checksum.');
    }
  };

  const handleDownloadClick = (targetRelease?: Release) => {
    const url = targetRelease ? targetRelease.downloadUrl : app.downloadUrl;
    const targetFile = targetRelease ? targetRelease.fileName : app.fileName;
    if (isSafeDownloadUrl(url)) {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.download = targetFile;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotify(`Downloading ${targetFile}`);
    } else {
      const manifest = buildReleaseManifestText(app);
      triggerTextDownload(
        `${app.id}-v${targetRelease ? targetRelease.version : app.currentVersion}-info.txt`,
        manifest,
        'text/plain'
      );
      onNotify(
        `Saved info sheet for ${app.title} v${
          targetRelease ? targetRelease.version : app.currentVersion
        }.`
      );
    }
    onDownload(app, targetRelease);
  };

  const handleShare = async () => {
    const shareText = `${app.title} v${app.currentVersion} (${app.fileSize}) on BuildShelf`;
    try {
      await navigator.clipboard.writeText(`${shareText} — ${window.location.href}`);
      onNotify('App link copied to clipboard.');
    } catch {
      onNotify('Could not copy share link.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-6 bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] md:max-h-[86vh] overflow-y-auto bg-white dark:bg-[#15181F] border-t md:border border-slate-200 dark:border-zinc-800 rounded-t-3xl md:rounded-3xl shadow-2xl animate-sheet-up md:animate-modal-reveal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-zinc-600" />
        </div>

        <div className="sticky top-0 z-10 flex items-center justify-between px-5 sm:px-6 py-3 bg-white/95 dark:bg-[#15181F]/95 backdrop-blur-sm border-b border-slate-100 dark:border-zinc-800">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-zinc-300">
            <CatIcon className={`w-3.5 h-3.5 ${catVisual.accentText}`} strokeWidth={2.2} />
            {CATEGORY_LABELS[app.category]}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleShare}
              aria-label="Share app"
              title="Copy link"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              <Share2 className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close app details"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {/* App Header */}
          <div className="flex items-start gap-4">
            <AppIconTile
              title={app.title}
              category={app.category}
              coverUrl={app.coverUrl}
              coverPreset={app.coverPreset}
              sizeClass="w-[76px] h-[76px] sm:w-[84px] sm:h-[84px]"
            />
            <div className="min-w-0 flex-1">
              <h2
                id="detail-modal-title"
                className="font-display text-2xl font-bold tracking-tight text-[#111318] dark:text-white leading-tight"
              >
                {app.title}
              </h2>
              <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-[#D91E18] dark:text-[#FF8A85]">
                {app.authorName}
                <BadgeCheck className="w-4 h-4 shrink-0" aria-label="Verified developer" />
              </p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400 font-mono truncate max-w-full">
                <Package className="w-3.5 h-3.5 shrink-0 opacity-75" />
                <span className="truncate">
                  {app.packageName || `com.buildshelf.${app.id.replace(/[^a-z0-9]/gi, '')}`}
                </span>
              </p>
            </div>
          </div>

          {/* Icon-Backed 4-Column Store Spec Strip */}
          <div className="grid grid-cols-4 divide-x divide-slate-200/80 dark:divide-zinc-800 py-3.5 rounded-2xl bg-[#F7F8FA] dark:bg-[#0F1115] border border-slate-200/60 dark:border-zinc-800/80 text-center">
            <div className="px-1.5 flex flex-col items-center">
              <Tag className="w-4 h-4 text-[#D91E18] dark:text-[#FF8A85] mb-1" strokeWidth={2.1} />
              <p className="font-mono text-[13px] font-semibold text-[#111318] dark:text-white tabular-nums">
                v{app.currentVersion}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">Version</p>
            </div>
            <div className="px-1.5 flex flex-col items-center">
              <HardDrive className="w-4 h-4 text-slate-600 dark:text-zinc-300 mb-1" strokeWidth={2.1} />
              <p className="font-mono text-[13px] font-semibold text-[#111318] dark:text-white tabular-nums">
                {app.fileSize}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">Size</p>
            </div>
            <div className="px-1.5 flex flex-col items-center">
              <Smartphone className="w-4 h-4 text-slate-600 dark:text-zinc-300 mb-1" strokeWidth={2.1} />
              <p className="text-[13px] font-semibold text-[#111318] dark:text-white truncate max-w-full">
                {(app.minAndroid || 'Android 8.0+').replace('Android ', '')}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">Android</p>
            </div>
            <div className="px-1.5 flex flex-col items-center">
              <ArrowDownToLine className="w-4 h-4 text-slate-600 dark:text-zinc-300 mb-1" strokeWidth={2.1} />
              <p className="font-mono text-[13px] font-semibold text-[#111318] dark:text-white tabular-nums">
                {formatDownloads(app.downloadCount)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">Downloads</p>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleDownloadClick()}
              className="flex-1 min-w-[200px] min-h-[46px] px-5 py-2.5 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.99] shadow-sm"
            >
              <Download className="w-4 h-4" strokeWidth={2.2} />
              {isSafeDownloadUrl(app.downloadUrl)
                ? `Install APK (${app.fileSize})`
                : `Download info`}
            </button>

            <button
              type="button"
              onClick={() => onToggleBookmark(app)}
              disabled={app.isSamplePreview || !isSignedIn}
              title={
                !isSignedIn
                  ? 'Sign in to save to library'
                  : app.isSamplePreview
                  ? 'Available once published'
                  : ''
              }
              className={`min-h-[46px] px-4 rounded-full border text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                isBookmarked
                  ? 'border-[#D91E18] text-[#B31410] dark:text-[#FF8A85] bg-[#FDECEC] dark:bg-[#D91E18]/20'
                  : 'border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
              }`}
            >
              <Bookmark className="w-4 h-4" />
              {isBookmarked ? 'Saved' : 'Save'}
            </button>

            {isSafeGithubUrl(app.githubRepoUrl) && (
              <a
                href={app.githubRepoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[46px] px-4 rounded-full border border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Source
              </a>
            )}
          </div>

          {/* Store Preview Artwork Banner */}
          {app.coverUrl && (
            <div className="relative h-36 sm:h-44 rounded-2xl overflow-hidden border border-slate-200/70 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-900">
              <img
                src={app.coverUrl}
                alt={`${app.title} preview banner`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
              <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between text-xs text-white/95 font-medium">
                <span className="truncate">{app.tagline}</span>
              </div>
            </div>
          )}

          {/* Direct APK Trust Strip */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3.5 py-2.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-200/60 dark:border-emerald-900/40 text-xs text-emerald-800 dark:text-emerald-300">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              {app.sha256 ? 'Checksum verified APK' : 'Direct Android package'}
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-700/90 dark:text-emerald-300/80">
              <Cpu className="w-3.5 h-3.5 shrink-0" />
              {app.apkArch || 'universal'}
            </span>
          </div>

          {/* About */}
          <div>
            <h3 className="font-display text-base font-bold text-[#111318] dark:text-white">
              About this {app.category === 'games' ? 'game' : app.category === 'tools' ? 'tool' : 'app'}
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed whitespace-pre-line">
              {app.description}
            </p>
          </div>

          {/* What's new */}
          <div className="pt-4 border-t border-slate-100 dark:border-zinc-800">
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-display text-base font-bold text-[#111318] dark:text-white inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#D91E18] dark:text-[#FF8A85]" />
                What&apos;s new
              </h3>
              <MetaItem kind="date" value={app.releaseDate} className="text-xs font-mono text-slate-500 dark:text-zinc-400" />
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed whitespace-pre-line">
              {app.changelog || 'Initial release.'}
            </p>
          </div>

          {/* Technical App Info with icons */}
          <div className="pt-4 border-t border-slate-100 dark:border-zinc-800">
            <h3 className="font-display text-base font-bold text-[#111318] dark:text-white mb-2">
              App info
            </h3>
            <dl className="divide-y divide-slate-100 dark:divide-zinc-800 text-sm">
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="inline-flex items-center gap-2 text-slate-500 dark:text-zinc-400">
                  <FileBox className="w-4 h-4 opacity-80" />
                  APK file
                </dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-zinc-200 truncate max-w-[240px]">
                  {app.fileName}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="inline-flex items-center gap-2 text-slate-500 dark:text-zinc-400">
                  <Cpu className="w-4 h-4 opacity-80" />
                  Architecture
                </dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-zinc-200">
                  {app.apkArch || 'universal'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="inline-flex items-center gap-2 text-slate-500 dark:text-zinc-400">
                  <Scale className="w-4 h-4 opacity-80" />
                  License
                </dt>
                <dd className="text-slate-900 dark:text-zinc-200">{app.license}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="inline-flex items-center gap-2 text-slate-500 dark:text-zinc-400">
                  <Calendar className="w-4 h-4 opacity-80" />
                  Updated on
                </dt>
                <dd className="font-mono text-xs text-slate-900 dark:text-zinc-200 tabular-nums">
                  {app.releaseDate}
                </dd>
              </div>
            </dl>

            {app.sha256 && (
              <div className="mt-3">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="w-4 h-4" />
                    SHA-256 verified signature
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyHash}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#D91E18] dark:text-[#FF8A85] hover:underline"
                  >
                    {copiedHash ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedHash ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="font-mono text-[11px] text-slate-600 dark:text-zinc-400 break-all bg-[#F7F8FA] dark:bg-[#0F1115] border border-slate-200/80 dark:border-zinc-800 rounded-xl p-3">
                  {app.sha256}
                </p>
              </div>
            )}
          </div>

          {/* Version History */}
          <div className="pt-4 border-t border-slate-100 dark:border-zinc-800">
            <h3 className="font-display text-base font-bold text-[#111318] dark:text-white inline-flex items-center gap-2 mb-2">
              <History className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
              Version history
            </h3>
            {loadingReleases ? (
              <div className="h-12 rounded-xl bg-slate-100 dark:bg-zinc-800 animate-pulse" />
            ) : releases.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                v{app.currentVersion} is the latest release.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                {releases.map((rel) => (
                  <div key={rel.id} className="py-3 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-mono text-slate-900 dark:text-zinc-100 font-semibold">
                        <MetaItem kind="version" value={`v${rel.version}`} iconClassName="text-[#D91E18] dark:text-[#FF8A85]" />
                        <MetaItem kind="size" value={rel.fileSize} className="text-slate-600 dark:text-zinc-300 font-normal" />
                        <MetaItem kind="date" value={rel.releaseDate} className="text-slate-500 dark:text-zinc-400 font-normal" />
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                        {rel.notes}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadClick(rel)}
                      className="shrink-0 px-3.5 py-1.5 text-xs font-semibold rounded-full bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#B31410] dark:text-[#FF8A85] hover:bg-[#D91E18] hover:text-white inline-flex items-center gap-1 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Get
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {relatedApps.length > 0 && onSelectApp && (
            <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 space-y-3">
              <h3 className="font-display text-base font-bold text-[#111318] dark:text-white">
                More {CATEGORY_LABELS[app.category].toLowerCase()}
              </h3>
              <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
                {relatedApps.slice(0, 5).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectApp(item)}
                    className="w-[74px] shrink-0 text-left group"
                  >
                    <AppIconTile
                      title={item.title}
                      category={item.category}
                      coverUrl={item.coverUrl}
                      coverPreset={item.coverPreset}
                      sizeClass="w-[74px] h-[74px]"
                    />
                    <span className="mt-1.5 block text-[11.5px] font-medium text-[#111318] dark:text-zinc-200 line-clamp-2 leading-tight group-hover:text-[#D91E18]">
                      {item.title}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {isAdmin && !app.isSamplePreview && (
            <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 flex gap-2.5">
              <button
                type="button"
                onClick={() => onEditApp(app)}
                className="flex-1 min-h-[42px] px-3 rounded-full border border-slate-300 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 inline-flex items-center justify-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit listing
              </button>
              <button
                type="button"
                onClick={() => onNewRelease(app)}
                className="flex-1 min-h-[42px] px-3 rounded-full border border-slate-300 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 inline-flex items-center justify-center gap-1.5"
              >
                <Tag className="w-3.5 h-3.5" />
                Push update
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
