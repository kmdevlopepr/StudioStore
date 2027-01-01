import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  ChevronRight,
  Download,
  Gamepad2,
  Grid2x2,
  Package,
  Search,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type { AppCategory, StoreApp } from '../types.ts';
import { AppIconTile } from './AppIconTile.tsx';
import { formatDownloads } from './StoreIcons.tsx';

interface DeveloperAppsModalProps {
  open: boolean;
  developerName: string;
  onClose: () => void;
  allApps: StoreApp[];
  onOpenApp: (app: StoreApp) => void;
  onDownload?: (app: StoreApp) => void;
  currentAppId?: string;
}

export function DeveloperAppsModal({
  open,
  developerName,
  onClose,
  allApps,
  onOpenApp,
  onDownload,
  currentAppId,
}: DeveloperAppsModalProps) {
  const [filterCat, setFilterCat] = useState<'all' | AppCategory>('all');
  const [searchFilter, setSearchFilter] = useState('');

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    if (open) {
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  // Reset filters when developer changes or modal opens
  useEffect(() => {
    if (open) {
      setFilterCat('all');
      setSearchFilter('');
    }
  }, [open, developerName]);

  const devApps = useMemo(() => {
    if (!developerName) return [];
    const target = developerName.trim().toLowerCase();
    return allApps.filter(
      (a) =>
        (a.authorName || '').trim().toLowerCase() === target ||
        (target === 'studio store' && !a.authorName)
    );
  }, [allApps, developerName]);

  const totalDownloads = useMemo(() => {
    return devApps.reduce((acc, a) => acc + (a.downloadCount || 0), 0);
  }, [devApps]);

  const categories = useMemo(() => {
    const set = new Set<AppCategory>();
    devApps.forEach((a) => {
      if (a.category) set.add(a.category);
    });
    return Array.from(set);
  }, [devApps]);

  const filteredApps = useMemo(() => {
    let result = devApps;
    if (filterCat !== 'all') {
      result = result.filter((a) => a.category === filterCat);
    }
    if (searchFilter.trim()) {
      const q = searchFilter.trim().toLowerCase();
      result = result.filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.tagline.toLowerCase().includes(q) ||
          (a.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }
    return result.slice().sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0));
  }, [devApps, filterCat, searchFilter]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-5 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Apps by ${developerName}`}
      onClick={onClose}
    >
      <div
        className="relative flex h-full max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[28px] bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/40 shadow-2xl transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header / Developer Hero Banner */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#1E293B] via-[#0F172A] to-[#020617] px-5 py-6 sm:px-8 sm:py-7 text-white">
          {/* Subtle decorative background circles */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-rose-500/10 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-10 -bottom-10 h-40 w-40 rounded-full bg-indigo-500/10 blur-2xl"
          />

          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-rose-600 to-amber-500 shadow-xl ring-2 ring-white/20 text-white font-bold text-xl sm:text-2xl uppercase">
                {developerName.slice(0, 2) || 'SS'}
              </div>
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-rose-300 backdrop-blur-md">
                  <Building2 className="h-3 w-3" />
                  <span>Developer Portfolio</span>
                </div>
                <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                  {developerName}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-white/75">
                  <span className="flex items-center gap-1">
                    <Package className="h-3.5 w-3.5 text-rose-400" />
                    <strong>{devApps.length}</strong> {devApps.length === 1 ? 'app' : 'apps'}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Download className="h-3.5 w-3.5 text-emerald-400" />
                    <strong>{formatDownloads(totalDownloads)}</strong> total downloads
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close developer portfolio"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Filter & Search Bar */}
          <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Category pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
              <button
                type="button"
                onClick={() => setFilterCat('all')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  filterCat === 'all'
                    ? 'bg-white text-slate-900 shadow-md'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                <Grid2x2 className="h-3.5 w-3.5" />
                <span>All ({devApps.length})</span>
              </button>
              {categories.map((cat) => {
                const count = devApps.filter((a) => a.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilterCat(cat)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition ${
                      filterCat === cat
                        ? 'bg-white text-slate-900 shadow-md'
                        : 'bg-white/10 text-white/80 hover:bg-white/20'
                    }`}
                  >
                    {cat === 'games' ? (
                      <Gamepad2 className="h-3.5 w-3.5" />
                    ) : cat === 'tools' ? (
                      <Wrench className="h-3.5 w-3.5" />
                    ) : (
                      <Package className="h-3.5 w-3.5" />
                    )}
                    <span>{cat} ({count})</span>
                  </button>
                );
              })}
            </div>

            {/* In-portfolio search input */}
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/50" />
              <input
                type="search"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter developer's apps..."
                className="w-full rounded-full bg-white/10 pl-8 pr-3 py-1.5 text-xs text-white placeholder-white/50 outline-none focus:bg-white/20 focus:ring-1 focus:ring-rose-400/50"
              />
            </div>
          </div>
        </div>

        {/* Apps List / Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
          {filteredApps.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)]">
                <Search className="h-6 w-6" />
              </div>
              <h3 className="mt-3 font-semibold text-[var(--md-on-surface)] text-sm">
                No matching apps found
              </h3>
              <p className="mt-1 text-xs text-[var(--md-on-surface-variant)]">
                Try clearing your search filter or selecting another category.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredApps.map((item) => {
                const isCurrent = item.id === currentAppId;
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      onOpenApp(item);
                      onClose();
                    }}
                    className={`group relative flex items-center gap-3.5 rounded-2xl p-3 text-left transition-all cursor-pointer ${
                      isCurrent
                        ? 'bg-rose-500/10 ring-2 ring-rose-500/50'
                        : 'bg-[var(--md-surface-container-low)] hover:bg-[var(--md-surface-container-high)] hover:shadow-md'
                    }`}
                  >
                    <div className="shrink-0">
                      <AppIconTile
                        title={item.title}
                        category={item.category}
                        coverUrl={item.coverUrl}
                        coverPreset={item.coverPreset}
                        sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h4 className="font-semibold text-sm text-[var(--md-on-surface)] truncate group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors">
                          {item.title}
                        </h4>
                        {isCurrent && (
                          <span className="shrink-0 rounded-md bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-600 dark:text-rose-300">
                            Current
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--md-on-surface-variant)] line-clamp-1 mt-0.5">
                        {item.tagline}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[var(--md-on-surface-variant)]">
                        <span className="capitalize font-medium">{item.category}</span>
                        <span>•</span>
                        <span>{formatDownloads(item.downloadCount)} downloads</span>
                        {item.fileSize && (
                          <>
                            <span>•</span>
                            <span>{item.fileSize}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--md-on-surface-variant)]/60 group-hover:text-[var(--md-on-surface)] group-hover:translate-x-0.5 transition-all" />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--md-outline-variant)]/30 px-5 py-3.5 bg-[var(--md-surface-container-lowest)] text-xs text-[var(--md-on-surface-variant)]">
          <span>
            Showing <strong>{filteredApps.length}</strong> of {devApps.length} apps by {developerName}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[var(--md-surface-container-high)] hover:bg-[var(--md-surface-container-highest)] px-4 py-1.5 font-semibold text-[var(--md-on-surface)] transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
