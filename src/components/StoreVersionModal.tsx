import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  Package,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { STORE_RELEASE_DATE, STORE_VERSION } from '../types.ts';
import { useLanguage } from '../i18n.tsx';
import { BRAND_ICON_SRC } from './SplashScreen.tsx';

interface StoreVersionModalProps {
  open: boolean;
  onClose: () => void;
  isOnline: boolean;
  onNotify: (message: string) => void;
}

const STORE_RELEASES = [
  {
    version: STORE_VERSION,
    date: STORE_RELEASE_DATE,
    current: true,
    notes:
      'Renamed to Studio Store and upgraded to an independent SQLite WebAssembly database (IndexedDB + GitHub Pages store.sqlite import/export), added local PBKDF2 accounts, fixed Trending banner text overlap, and kept Material Design 3 styling and Diamonds rewards.',
  },
  {
    version: '2.4.0',
    date: '2026-12-26',
    current: false,
    notes:
      'Added app icon upload with HEIC/multi-format support, APK pre-publish scanner, Admin Analytics, Arabic RTL support, offline banner, and store version page.',
  },
  {
    version: '2.3.0',
    date: '2026-12-22',
    current: false,
    notes:
      'Added phone app detection script (detect-apps.sh), ADB scan importer, and live update count badge on the Updates tab.',
  },
  {
    version: '2.2.0',
    date: '2026-12-18',
    current: false,
    notes:
      'Added touch-draggable featured slider, layered Android store icons, and unified Crimson/Obsidian visual theme.',
  },
];

export function StoreVersionModal({
  open,
  onClose,
  isOnline,
  onNotify,
}: StoreVersionModalProps) {
  const { lang, toggleLang, t } = useLanguage();
  const [checking, setChecking] = useState(false);
  const [checkedStatus, setCheckedStatus] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleCheckStoreUpdate = () => {
    setChecking(true);
    setCheckedStatus(null);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setChecking(false);
      if (!isOnline) {
        setCheckedStatus(
          lang === 'ar'
            ? 'تعذّر التحقق — أنت غير متصل بالإنترنت.'
            : 'Unable to check — you appear to be offline.'
        );
      } else {
        setCheckedStatus(
          lang === 'ar'
            ? `أنت تستخدم أحدث إصدار من ستوديو ستور (v${STORE_VERSION}).`
            : `Studio Store is up to date (v${STORE_VERSION}).`
        );
        onNotify(`Studio Store v${STORE_VERSION} is up to date.`);
      }
    }, 550);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="store-version-title"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-6 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88vh] overflow-y-auto bg-[var(--md-surface-container-low)] border-t md:border border-[var(--md-outline-variant)]/30 rounded-t-[28px] md:rounded-[28px] shadow-2xl animate-sheet-up md:animate-modal-reveal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 px-5 py-3.5 bg-[var(--md-surface-container-low)]/95 backdrop-blur-sm border-b border-[var(--md-outline-variant)]/30 flex items-center justify-between">
          <h2
            id="store-version-title"
            className="font-display text-base font-bold text-[#111318] dark:text-white"
          >
            {t.storeVersion}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-9 h-9 rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Brand Header */}
          <div className="flex items-center gap-4 p-4 rounded-[24px] bg-[var(--md-surface-container)]">
            {logoFailed ? (
              <div className="w-16 h-16 rounded-[24%] bg-[var(--md-primary)] text-[var(--md-on-primary)] flex items-center justify-center shadow-md shrink-0">
                <Package className="w-8 h-8" strokeWidth={2} />
              </div>
            ) : (
              <img
                src={BRAND_ICON_SRC}
                alt="Studio Store"
                onError={() => setLogoFailed(true)}
                className="w-16 h-16 rounded-[24%] object-cover shadow-md shrink-0"
              />
            )}
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-xl font-extrabold text-[#111318] dark:text-white leading-none">
                Studio <span className="text-[#D91E18]">Store</span>
              </h3>
              <p className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[11.5px] font-mono font-semibold text-[#B31410] dark:text-[#FF8A85]">
                v{STORE_VERSION}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                {STORE_RELEASE_DATE}
              </p>
            </div>
          </div>

          {/* Update Notice & Status */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={checking}
              onClick={handleCheckStoreUpdate}
              className="w-full min-h-[44px] px-4 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              {checking
                ? lang === 'ar'
                  ? 'جارٍ التحقق...'
                  : 'Checking for store update...'
                : lang === 'ar'
                ? 'التحقق من تحديثات المتجر'
                : 'Check for store update'}
            </button>

            {checkedStatus && (
              <p className="px-3.5 py-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-medium inline-flex items-center gap-2 w-full">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{checkedStatus}</span>
              </p>
            )}
          </div>

          {/* Quick Environment Info */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-2xl bg-[#F7F8FA] dark:bg-[#191D25] border border-slate-200/70 dark:border-zinc-800 flex items-center gap-2.5">
              {isOnline ? (
                <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="font-semibold text-[#111318] dark:text-white truncate">
                  {isOnline
                    ? lang === 'ar'
                      ? 'متصل'
                      : 'Online'
                    : lang === 'ar'
                    ? 'غير متصل'
                    : 'Offline'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {lang === 'ar' ? 'حالة الشبكة' : 'Network'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleLang}
              className="p-3 rounded-2xl bg-[#F7F8FA] dark:bg-[#191D25] border border-slate-200/70 dark:border-zinc-800 hover:border-[#D91E18]/40 flex items-center gap-2.5 text-start transition-colors"
            >
              <Globe className="w-4 h-4 text-[#D91E18] dark:text-[#FF8A85] shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold text-[#111318] dark:text-white truncate">
                  {lang === 'ar' ? 'العربية (RTL)' : 'English (LTR)'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {lang === 'ar' ? 'تبديل إلى English' : 'Switch to العربية'}
                </p>
              </div>
            </button>
          </div>

          {/* Security Notice */}
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/60 dark:border-emerald-900/40 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              {lang === 'ar'
                ? 'يعمل ستوديو ستور بشكل مستقل تماماً باستخدام قاعدة بيانات SQLite داخل المتصفح مع إمكانية التصدير والاستيراد عبر GitHub. كلمات المرور مشفرة محلياً عبر PBKDF2-SHA-256.'
                : 'Studio Store runs independently using an embedded SQLite WebAssembly database persisted in your browser, with .sqlite import/export for GitHub Pages. Passwords are salted and hashed locally with PBKDF2-SHA-256.'}
            </p>
          </div>

          {/* Store Release History */}
          <div className="space-y-2.5">
            <h4 className="font-display text-sm font-bold text-[#111318] dark:text-white inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#D91E18] dark:text-[#FF8A85]" />
              {lang === 'ar' ? 'سجل تحديثات المتجر' : 'Store changelog'}
            </h4>
            <div className="divide-y divide-slate-100 dark:divide-zinc-800 border border-slate-200/70 dark:border-zinc-800 rounded-2xl overflow-hidden">
              {STORE_RELEASES.map((rel) => (
                <div key={rel.version} className="p-3.5 bg-white dark:bg-[#191D25]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#111318] dark:text-white">
                      <Smartphone className="w-3.5 h-3.5 text-[#D91E18] dark:text-[#FF8A85]" />
                      v{rel.version}
                      {rel.current && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#B31410] dark:text-[#FF8A85] text-[10px] font-sans font-semibold">
                          {lang === 'ar' ? 'الحالي' : 'Current'}
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                      {rel.date}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                    {rel.notes}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
