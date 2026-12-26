import { useEffect } from 'react';
import { Bookmark, ChevronRight, Download, X } from 'lucide-react';
import { CATEGORY_LABELS, type StoreApp, type UserBookmark, type UserDownload } from '../types.ts';
import { CategoryIconBadge, MetaItem } from './StoreIcons.tsx';

interface LibraryDrawerProps {
  open: boolean;
  onClose: () => void;
  bookmarks: UserBookmark[];
  downloads: UserDownload[];
  apps: StoreApp[];
  onOpenApp: (app: StoreApp) => void;
}

export function LibraryDrawer({
  open,
  onClose,
  bookmarks,
  downloads,
  apps,
  onOpenApp,
}: LibraryDrawerProps) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (open) document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const findApp = (id: string) => apps.find((a) => a.id === id);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="My Library"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-white dark:bg-[#15181F] border-l border-slate-200 dark:border-zinc-800 shadow-2xl flex flex-col animate-drawer-slide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-slate-200/80 dark:border-zinc-800 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#111318] dark:text-white">
            My Library
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close library"
            className="p-2 rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          <section>
            <div className="flex items-center gap-2.5 mb-3">
              <span className="w-7 h-7 rounded-lg bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#D91E18] dark:text-[#FF8A85] flex items-center justify-center">
                <Bookmark className="w-4 h-4" strokeWidth={2.2} />
              </span>
              <h3 className="text-sm font-bold text-[#111318] dark:text-zinc-100">
                Saved apps
              </h3>
            </div>
            {bookmarks.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                Save any app, tool, or game to keep quick access to future updates here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                {bookmarks.map((bm) => {
                  const target = findApp(bm.appId);
                  return (
                    <button
                      key={bm.appId}
                      type="button"
                      disabled={!target}
                      onClick={() => {
                        if (target) {
                          onOpenApp(target);
                          onClose();
                        }
                      }}
                      className="w-full py-3 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-zinc-800/50 rounded-xl px-2 -mx-2 transition-colors disabled:opacity-50"
                    >
                      <CategoryIconBadge category={bm.category} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#111318] dark:text-zinc-100 truncate">
                          {bm.appTitle}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2.5 text-xs text-slate-500 dark:text-zinc-400">
                          <span>{CATEGORY_LABELS[bm.category]}</span>
                          <MetaItem kind="version" value={`v${bm.version}`} className="font-mono text-[11px]" />
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#D91E18] dark:text-[#FF8A85] shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="pt-6 border-t border-slate-100 dark:border-zinc-800">
            <div className="flex items-center gap-2.5 mb-3">
              <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 flex items-center justify-center">
                <Download className="w-4 h-4" strokeWidth={2.2} />
              </span>
              <h3 className="text-sm font-bold text-[#111318] dark:text-zinc-100">
                Recent downloads
              </h3>
            </div>
            {downloads.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                Your downloaded releases will be tracked here automatically.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                {downloads.map((dl) => {
                  const target = findApp(dl.appId);
                  return (
                    <button
                      key={dl.id}
                      type="button"
                      disabled={!target}
                      onClick={() => {
                        if (target) {
                          onOpenApp(target);
                          onClose();
                        }
                      }}
                      className="w-full py-3 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-zinc-800/50 rounded-xl px-2 -mx-2 transition-colors disabled:opacity-50"
                    >
                      <CategoryIconBadge category={dl.category} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#111318] dark:text-zinc-100 truncate">
                          {dl.appTitle}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2.5 text-xs text-slate-500 dark:text-zinc-400">
                          <span>{CATEGORY_LABELS[dl.category]}</span>
                          <MetaItem kind="version" value={`v${dl.version}`} className="font-mono text-[11px]" />
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
