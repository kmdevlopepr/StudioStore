import {
  BookOpen,
  Briefcase,
  Car,
  Clapperboard,
  GraduationCap,
  HeartPulse,
  Layers,
  ListChecks,
  MessageCircle,
  Music2,
  Palette,
  Users,
  Wrench,
  Gamepad2,
  type LucideIcon,
} from 'lucide-react';
import type { AppCategory, ListingCategoryId } from '../types.ts';

export interface CategoryVisual {
  label: string;
  labelAr: string;
  subtitle: string;
  subtitleAr: string;
  icon: LucideIcon;
  gradient: string;
  softBg: string;
  accentText: string;
}

export const LISTING_CATEGORY_VISUALS: Record<ListingCategoryId, CategoryVisual> = {
  apps: {
    label: 'Apps',
    labelAr: 'التطبيقات',
    subtitle: 'Messaging, notes, media, privacy',
    subtitleAr: 'المراسلة، الملاحظات، الوسائط، الخصوصية',
    icon: Layers,
    gradient: 'from-[#FF5A4E] via-[#EA2B24] to-[#B91C1C]',
    softBg: 'bg-[#FDECEC] dark:bg-[#D91E18]/20',
    accentText: 'text-[#B81D18] dark:text-[#FF8A85]',
  },
  games: {
    label: 'Games',
    labelAr: 'الألعاب',
    subtitle: 'Racing, tactics, arcade, puzzle',
    subtitleAr: 'سباق، استراتيجية، آركيد، ألغاز',
    icon: Gamepad2,
    gradient: 'from-[#FFA043] via-[#F97316] to-[#C2410C]',
    softBg: 'bg-orange-50 dark:bg-orange-950/40',
    accentText: 'text-orange-700 dark:text-orange-300',
  },
  tools: {
    label: 'Tools',
    labelAr: 'الأدوات',
    subtitle: 'Terminals, developer helpers, utilities',
    subtitleAr: 'أدوات المطورين، النظام، المساعدة',
    icon: Wrench,
    gradient: 'from-[#60A5FA] via-[#2563EB] to-[#1D4ED8]',
    softBg: 'bg-blue-50 dark:bg-blue-950/40',
    accentText: 'text-blue-700 dark:text-blue-300',
  },
  art_design: {
    label: 'Art & Design',
    labelAr: 'الفن والتصميم',
    subtitle: 'Drawing, photography, creative',
    subtitleAr: 'الرسم، التصوير، الإبداع',
    icon: Palette,
    gradient: 'from-[#A78BFA] via-[#7C3AED] to-[#5B21B6]',
    softBg: 'bg-violet-50 dark:bg-violet-950/40',
    accentText: 'text-violet-700 dark:text-violet-300',
  },
  auto_vehicles: {
    label: 'Auto & Vehicles',
    labelAr: 'السيارات والمركبات',
    subtitle: 'Navigation, maps, diagnostics',
    subtitleAr: 'الملاحة، الخرائط، الفحص',
    icon: Car,
    gradient: 'from-[#94A3B8] via-[#475569] to-[#1E293B]',
    softBg: 'bg-slate-100 dark:bg-zinc-800',
    accentText: 'text-slate-700 dark:text-zinc-200',
  },
  books_reference: {
    label: 'Books & Reference',
    labelAr: 'الكتب والمراجع',
    subtitle: 'E-books, dictionaries, guides',
    subtitleAr: 'كتب إلكترونية، قواميس، أدلة',
    icon: BookOpen,
    gradient: 'from-[#34D399] via-[#059669] to-[#047857]',
    softBg: 'bg-emerald-50 dark:bg-emerald-950/40',
    accentText: 'text-emerald-700 dark:text-emerald-300',
  },
  business: {
    label: 'Business',
    labelAr: 'الأعمال',
    subtitle: 'Finance, management, office',
    subtitleAr: 'المالية، الإدارة، المكتب',
    icon: Briefcase,
    gradient: 'from-[#FBBF24] via-[#D97706] to-[#B45309]',
    softBg: 'bg-amber-50 dark:bg-amber-950/40',
    accentText: 'text-amber-700 dark:text-amber-300',
  },
  communication: {
    label: 'Communication',
    labelAr: 'التواصل',
    subtitle: 'Chat, social, messaging',
    subtitleAr: 'الدردشة، المكالمات، الرسائل',
    icon: MessageCircle,
    gradient: 'from-[#E879F9] via-[#C026D3] to-[#86198F]',
    softBg: 'bg-fuchsia-50 dark:bg-fuchsia-950/40',
    accentText: 'text-fuchsia-700 dark:text-fuchsia-300',
  },
  dating_social: {
    label: 'Dating & Social',
    labelAr: 'التعارف والمجتمع',
    subtitle: 'Connect, community, meetings',
    subtitleAr: 'التواصل، المجتمعات، اللقاءات',
    icon: Users,
    gradient: 'from-[#FB7185] via-[#E11D48] to-[#9F1239]',
    softBg: 'bg-rose-50 dark:bg-rose-950/40',
    accentText: 'text-rose-700 dark:text-rose-300',
  },
  education: {
    label: 'Education',
    labelAr: 'التعليم',
    subtitle: 'Courses, languages, study tools',
    subtitleAr: 'دورات، لغات، أدوات دراسية',
    icon: GraduationCap,
    gradient: 'from-[#38BDF8] via-[#0284C7] to-[#0369A1]',
    softBg: 'bg-sky-50 dark:bg-sky-950/40',
    accentText: 'text-sky-700 dark:text-sky-300',
  },
  entertainment: {
    label: 'Entertainment',
    labelAr: 'الترفيه',
    subtitle: 'Streaming, video, cinema, events',
    subtitleAr: 'البث، الفيديو، السينما، الفعاليات',
    icon: Clapperboard,
    gradient: 'from-[#F472B6] via-[#DB2777] to-[#9D174D]',
    softBg: 'bg-pink-50 dark:bg-pink-950/40',
    accentText: 'text-pink-700 dark:text-pink-300',
  },
  health_fitness: {
    label: 'Health & Fitness',
    labelAr: 'الصحة واللياقة',
    subtitle: 'Workouts, wellness, tracking',
    subtitleAr: 'التمارين، العافية، المتابعة',
    icon: HeartPulse,
    gradient: 'from-[#2DD4BF] via-[#0D9488] to-[#0F766E]',
    softBg: 'bg-teal-50 dark:bg-teal-950/40',
    accentText: 'text-teal-700 dark:text-teal-300',
  },
  music_audio: {
    label: 'Music & Audio',
    labelAr: 'الموسيقى والصوتيات',
    subtitle: 'Players, podcasts, recording',
    subtitleAr: 'مشغلات، بودكاست، تسجيل',
    icon: Music2,
    gradient: 'from-[#818CF8] via-[#4F46E5] to-[#3730A3]',
    softBg: 'bg-indigo-50 dark:bg-indigo-950/40',
    accentText: 'text-indigo-700 dark:text-indigo-300',
  },
  productivity: {
    label: 'Productivity',
    labelAr: 'الإنتاجية',
    subtitle: 'Tasks, calendars, documents',
    subtitleAr: 'المهام، التقاويم، المستندات',
    icon: ListChecks,
    gradient: 'from-[#4ADE80] via-[#16A34A] to-[#15803D]',
    softBg: 'bg-green-50 dark:bg-green-950/40',
    accentText: 'text-green-700 dark:text-green-300',
  },
};

export const CATEGORY_VISUALS: Record<AppCategory, CategoryVisual> = {
  apps: LISTING_CATEGORY_VISUALS.apps,
  tools: LISTING_CATEGORY_VISUALS.tools,
  games: LISTING_CATEGORY_VISUALS.games,
};

export function formatDownloads(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(count >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M+`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(count >= 10_000 ? 0 : 1).replace(/\.0$/, '')}K+`;
  }
  return count.toLocaleString();
}

export function CategoryIconBadge({
  category,
  size = 'md',
}: {
  category: ListingCategoryId;
  size?: 'sm' | 'md' | 'lg';
}) {
  const visual = LISTING_CATEGORY_VISUALS[category] || LISTING_CATEGORY_VISUALS.apps;
  const Icon = visual.icon;
  const dims =
    size === 'lg'
      ? 'w-12 h-12 rounded-[16px]'
      : size === 'sm'
      ? 'w-7 h-7 rounded-[9px]'
      : 'w-11 h-11 rounded-[14px]';
  const iconSize = size === 'lg' ? 'w-6 h-6' : size === 'sm' ? 'w-4 h-4' : 'w-[22px] h-[22px]';

  return (
    <span
      className={`relative shrink-0 inline-flex items-center justify-center bg-gradient-to-br ${visual.gradient} text-white shadow-[0_6px_16px_-4px_rgba(15,23,42,0.35)] ring-1 ring-inset ring-white/25 ${dims}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.28),transparent_58%)]"
      />
      <Icon className={`${iconSize} relative drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.18)]`} strokeWidth={2} />
    </span>
  );
}

export type M3Tone = 'primary' | 'secondary' | 'tertiary' | 'neutral';

export function SectionIconBadge({
  icon: Icon,
  tone = 'primary',
}: {
  icon: LucideIcon;
  tone?: M3Tone;
}) {
  const toneClasses =
    tone === 'secondary'
      ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
      : tone === 'tertiary'
      ? 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)]'
      : tone === 'neutral'
      ? 'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface)]'
      : 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]';

  return (
    <span
      className={`shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-[12px] ring-1 ring-inset ring-[var(--md-outline-variant)]/35 transition-colors ${toneClasses}`}
    >
      <Icon className="w-[18px] h-[18px]" strokeWidth={2.1} />
    </span>
  );
}

/** Crisp Material 3 UI/UX mini icon glyphs (single optical weight, geometric, legible at 13-15px) */
function UiSizeIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect x="4" y="4" width="16" height="16" rx="4.5" stroke="currentColor" strokeWidth="2" />
      <path d="M4 13.5h16" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="8.5" cy="16.75" r="1.2" fill="currentColor" />
      <path d="M12.5 16.75h3.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

function UiVersionIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect x="3.5" y="4" width="17" height="16" rx="5" fill="currentColor" opacity="0.16" />
      <path
        d="M12 8.2v7.6M8.5 11.7 12 8.2l3.5 3.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function UiDownloadIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path
        d="M12 4.5v10.2m0 0 4-3.9m-4 3.9-4-3.9M5 18.5h14"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function UiDateIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="4" stroke="currentColor" strokeWidth="2" />
      <path d="M3.5 10h17M8 3.2v3.3M16 3.2v3.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="9" cy="14.75" r="1.25" fill="currentColor" />
      <circle cx="14.5" cy="14.75" r="1.25" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

function UiAndroidIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path
        d="M7.6 7.5 5.9 5m10.5 2.5L18.1 5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M4.5 14.2a7.5 7.5 0 0 1 15 0v2.1a1.7 1.7 0 0 1-1.7 1.7H6.2a1.7 1.7 0 0 1-1.7-1.7v-2.1Z"
        fill="currentColor"
        opacity="0.2"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle cx="9.4" cy="13.2" r="1.15" fill="currentColor" />
      <circle cx="14.6" cy="13.2" r="1.15" fill="currentColor" />
    </svg>
  );
}

function UiInstalledIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="12" cy="12" r="9.2" fill="currentColor" opacity="0.18" />
      <path
        d="m8.3 12.2 2.4 2.4 5-5.1"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function UiShieldIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path
        d="M12 3.2 5 6.2v5.4c0 4.4 2.9 8.1 7 9.2 4.1-1.1 7-4.8 7-9.2V6.2l-7-3Z"
        fill="currentColor"
        opacity="0.15"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="m9.1 12.1 2 2 3.8-3.9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export type M3BadgeKind =
  | 'installed'
  | 'update'
  | 'age'
  | 'version'
  | 'size'
  | 'downloads'
  | 'downloaded'
  | 'date'
  | 'android'
  | 'unavailable'
  | 'neutral';

/** Material Design 3 tonal assistive badge (Installed, PEGI 3, Version, Downloaded, Size, etc.) */
export function M3Badge({
  kind,
  label,
  className = '',
}: {
  kind: M3BadgeKind;
  label: string;
  className?: string;
}) {
  const styles: Record<M3BadgeKind, string> = {
    installed:
      'bg-emerald-500/14 text-emerald-700 dark:bg-emerald-400/18 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/20 dark:ring-emerald-400/25',
    downloaded:
      'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
    update:
      'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]',
    age:
      'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface)] ring-1 ring-inset ring-[var(--md-outline-variant)]/70',
    version:
      'bg-[var(--md-tertiary-container)]/75 text-[var(--md-on-tertiary-container)]',
    size:
      'bg-[var(--md-secondary-container)]/85 text-[var(--md-on-secondary-container)]',
    downloads:
      'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)]',
    date:
      'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)]',
    android:
      'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/16 dark:text-emerald-300',
    unavailable:
      'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] ring-1 ring-inset ring-[var(--md-outline-variant)]/50',
    neutral:
      'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[8px] px-1.5 py-[2px] text-[10.5px] leading-[1.35] font-sans font-semibold tracking-[0.01em] whitespace-nowrap tabular-nums ${styles[kind]} ${className}`}
    >
      {kind === 'installed' || kind === 'downloaded' ? (
        <UiInstalledIcon className="w-[12px] h-[12px]" />
      ) : kind === 'version' || kind === 'update' ? (
        <UiVersionIcon className="w-[12px] h-[12px]" />
      ) : kind === 'size' ? (
        <UiSizeIcon className="w-[12px] h-[12px]" />
      ) : kind === 'downloads' ? (
        <UiDownloadIcon className="w-[12px] h-[12px]" />
      ) : kind === 'age' ? (
        <UiShieldIcon className="w-[12px] h-[12px]" />
      ) : kind === 'android' ? (
        <UiAndroidIcon className="w-[12px] h-[12px]" />
      ) : kind === 'date' ? (
        <UiDateIcon className="w-[12px] h-[12px]" />
      ) : null}
      <span>{label}</span>
    </span>
  );
}

export function MetaItem({
  kind,
  value,
  className = '',
  iconClassName = '',
}: {
  kind: 'version' | 'size' | 'downloads' | 'android' | 'date';
  value: string;
  className?: string;
  iconClassName?: string;
}) {
  const hasSizeOverride = /\bw-/.test(iconClassName);
  const iconCls = `${hasSizeOverride ? '' : 'w-[13.5px] h-[13.5px] '}${
    iconClassName || 'text-[var(--md-on-surface-variant)]/85'
  }`;

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap font-sans font-medium tracking-[-0.005em] ${className}`}
    >
      {kind === 'version' ? (
        <UiVersionIcon className={iconCls} />
      ) : kind === 'size' ? (
        <UiSizeIcon className={iconCls} />
      ) : kind === 'downloads' ? (
        <UiDownloadIcon className={iconCls} />
      ) : kind === 'android' ? (
        <UiAndroidIcon className={iconCls} />
      ) : (
        <UiDateIcon className={iconCls} />
      )}
      <span className="tabular-nums">{value}</span>
    </span>
  );
}
