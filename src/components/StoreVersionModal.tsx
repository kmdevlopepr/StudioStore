import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Globe,
  MessageCircle,
  Package,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  User,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  STORE_DEVELOPER_INFO,
  STORE_RELEASE_CHANNEL,
  STORE_RELEASE_DATE,
  STORE_VERSION,
} from '../types.ts';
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
    stage: STORE_RELEASE_CHANNEL,
    notes:
      'Graduated from beta to Final Release (v3.1.0): Supreme Owner database and store administration, hardened Firestore image and link publishing, unified app deletion cleanup, and improved Android APK release delivery.',
  },
  {
    version: '3.0.0',
    date: '2026-12-27',
    current: false,
    notes:
      'Added Google Sign-In alongside email accounts, streamlined the storefront catalog for published apps, enforced biometric verification for Diamond purchases and downloads, and polished Material Design 3 visuals.',
  },
  {
    version: '2.4.0',
    date: '2026-12-26',
    current: false,
    notes:
      'Added Arabic RTL language support, offline browsing mode, app update alerts, and enhanced store security checks.',
  },
  {
    version: '2.3.0',
    date: '2026-12-22',
    current: false,
    notes:
      'Added automatic installed-app detection on Android and live update badges on the Updates tab.',
  },
  {
    version: '2.2.0',
    date: '2026-12-18',
    current: false,
    notes:
      'Added touch-draggable featured slider, crisp Android app icons, and unified Crimson/Obsidian theme.',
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
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <p className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[11.5px] font-mono font-semibold text-[#B31410] dark:text-[#FF8A85]">
                  v{STORE_VERSION}
                </p>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                  {lang === 'ar' ? 'الإصدار النهائي' : STORE_RELEASE_CHANNEL}
                </span>
              </div>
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
                ? 'يتزامن ستوديو ستور مباشرة مع السحابة لعرض أحدث التطبيقات المنشورة، ويدعم التحقق بالبصمة لحماية تنزيلاتك ومشتريات الألماس.'
                : 'Studio Store stays synced across devices so everyone sees the latest published apps, with optional fingerprint protection for downloads and Diamond unlocks.'}
            </p>
          </div>

          {/* Developer & Company Info */}
          <div className="p-4 rounded-[22px] bg-[#F7F8FA] dark:bg-[#191D25] border border-slate-200/80 dark:border-zinc-800 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#D91E18] dark:text-[#FF8A85] flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    {lang === 'ar' ? 'الشركة المطوّرة' : 'Publisher & Company'}
                  </p>
                  <p className="font-display text-sm font-extrabold text-[#111318] dark:text-white tracking-tight truncate">
                    {STORE_DEVELOPER_INFO.company}
                  </p>
                </div>
              </div>
              <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#232833] border border-slate-200/80 dark:border-zinc-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                <User className="w-3 h-3 text-[#D91E18] dark:text-[#FF8A85]" />
                {STORE_DEVELOPER_INFO.developer}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <a
                href={STORE_DEVELOPER_INFO.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-between gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span className="truncate font-mono">{STORE_DEVELOPER_INFO.whatsappDisplay}</span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
              </a>

              <a
                href={STORE_DEVELOPER_INFO.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-between gap-2 rounded-xl bg-[#1877F2] hover:bg-[#1465D1] px-3.5 py-2.5 text-xs font-semibold text-white transition-colors"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Globe className="w-4 h-4 shrink-0" />
                  <span className="truncate">Facebook</span>
                </span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />
              </a>
            </div>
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
