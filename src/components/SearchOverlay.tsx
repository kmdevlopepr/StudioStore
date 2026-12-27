import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, Gamepad2, Grid2x2, Search, Wrench, X } from 'lucide-react';
import { type AppCategory, type StoreApp } from '../types.ts';
import { AppIconTile } from './AppIconTile.tsx';
import { formatDownloads, MetaItem } from './StoreIcons.tsx';

interface SearchOverlayProps {
  open: boolean;
  query: string;
  onChangeQuery: (q: string) => void;
  onClose: () => void;
  apps: StoreApp[];
  onOpenApp: (app: StoreApp) => void;
  onQuickDownload: (app: StoreApp) => void;
}

export function SearchOverlay({
  open,
  query,
  onChangeQuery,
  onClose,
  apps,
  onOpenApp,
  onQuickDownload,
}: SearchOverlayProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [filterCat, setFilterCat] = useState<'all' | AppCategory>('all');

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (open) document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const trimmed = query.trim().toLowerCase();
  const base = filterCat === 'all' ? apps : apps.filter((a) => a.category === filterCat);
  const matches = trimmed
    ? base.filter((a) =>
        `${a.title} ${a.tagline} ${a.packageName || ''} ${a.category} ${a.authorName} ${(a.tags || []).join(' ')}`
          .toLowerCase()
          .includes(trimmed)
      )
    : base.slice().sort((a, b) => b.downloadCount - a.downloadCount).slice(0, 8);

  const filterOptions: { id: 'all' | AppCategory; label: string; icon: typeof Search }[] = [
    { id: 'all', label: 'All', icon: Search },
    { id: 'apps', label: 'Apps', icon: Grid2x2 },
    { id: 'tools', label: 'Tools', icon: Wrench },
    { id: 'games', label: 'Games', icon: Gamepad2 },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-start justify-center md:pt-14 md:px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Search apps"
      onClick={onClose}
    >
      <div
        className="w-full h-full md:h-auto md:max-h-[80vh] md:max-w-2xl bg-[var(--md-surface-container-low)] md:rounded-[28px] shadow-2xl flex flex-col overflow-hidden animate-modal-reveal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-2 px-3 py-3 border-b border-[var(--md-outline-variant)]/35">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
          </button>

          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder="Search apps, developers, tags, or packages"
            className="flex-1 bg-transparent text-base text-[#111318] dark:text-white placeholder:text-slate-400 focus:outline-none"
          />

          {query ? (
            <button
              type="button"
              onClick={() => onChangeQuery('')}
              aria-label="Clear search"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <span className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400">
              <Search className="w-4 h-4" />
            </span>
          )}
        </div>

        {/* Category Filter Bar */}
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-100 dark:border-zinc-800/70 overflow-x-auto no-scrollbar">
          {filterOptions.map((opt) => {
            const Icon = opt.icon;
            const active = filterCat === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterCat(opt.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                    : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-highest)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" strokeWidth={2.2} />
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          <p className="px-2 pb-2 text-xs font-semibold text-slate-500 dark:text-zinc-400">
            {trimmed ? `Results (${matches.length})` : 'Popular'}
          </p>

          {matches.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-zinc-300">
                No results for &ldquo;{query.trim()}&rdquo;
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                Try searching by app name, developer, tag, or package ID.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
              {matches.map((app) => (
                <div
                  key={app.id}
                  onClick={() => {
                    onOpenApp(app);
                    onClose();
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenApp(app);
                      onClose();
                    }
                  }}
                  className="flex items-center gap-3.5 px-2 py-2.5 rounded-xl hover:bg-slate-100/80 dark:hover:bg-zinc-800/60 transition-colors cursor-pointer"
                >
                  <AppIconTile
                    title={app.title}
                    category={app.category}
                    coverUrl={app.coverUrl}
                    coverPreset={app.coverPreset}
                    sizeClass="w-12 h-12"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#111318] dark:text-white truncate">
                      {app.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                      {app.authorName}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                      <MetaItem kind="version" value={`v${app.currentVersion}`} />
                      <MetaItem kind="size" value={app.fileSize} />
                      <MetaItem kind="downloads" value={formatDownloads(app.downloadCount)} className="hidden sm:inline-flex" />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickDownload(app);
                    }}
                    className="shrink-0 px-4 py-1.5 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:bg-[var(--md-primary)] hover:text-[var(--md-on-primary)] text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Get
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
