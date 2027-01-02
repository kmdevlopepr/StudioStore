import {
  Award,
  BookOpen,
  Briefcase,
  Car,
  Clapperboard,
  Crown,
  Flame,
  GraduationCap,
  Grid2x2,
  HeartPulse,
  ListChecks,
  MessageCircle,
  Music2,
  Palette,
  Star,
  TrendingUp,
  Trophy,
  Users,
  Wrench,
  Gamepad2,
  type LucideIcon,
} from 'lucide-react';
import type { AppCategory, ListingCategoryId } from '../types.ts';

export type M3Tone = 'primary' | 'secondary' | 'tertiary' | 'neutral';

export const M3_TONE_CLASSES: Record<M3Tone, string> = {
  primary: 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]',
  secondary: 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]',
  tertiary: 'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)]',
  neutral: 'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface)]',
};

export interface CategoryVisual {
  label: string;
  labelAr: string;
  subtitle: string;
  subtitleAr: string;
  icon: LucideIcon;
  tone: M3Tone;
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
    icon: Grid2x2,
    tone: 'primary',
    gradient: 'from-[#FF5A4E] via-[#EA2B24] to-[#B91C1C]',
    softBg: 'bg-[var(--md-primary-container)]',
    accentText: 'text-[var(--md-on-primary-container)]',
  },
  games: {
    label: 'Games',
    labelAr: 'الألعاب',
    subtitle: 'Racing, tactics, arcade, puzzle',
    subtitleAr: 'سباق، استراتيجية، آركيد، ألغاز',
    icon: Gamepad2,
    tone: 'secondary',
    gradient: 'from-[#FFA043] via-[#F97316] to-[#C2410C]',
    softBg: 'bg-[var(--md-secondary-container)]',
    accentText: 'text-[var(--md-on-secondary-container)]',
  },
  tools: {
    label: 'Tools',
    labelAr: 'الأدوات',
    subtitle: 'Terminals, developer helpers, utilities',
    subtitleAr: 'أدوات المطورين، النظام، المساعدة',
    icon: Wrench,
    tone: 'tertiary',
    gradient: 'from-[#60A5FA] via-[#2563EB] to-[#1D4ED8]',
    softBg: 'bg-[var(--md-tertiary-container)]',
    accentText: 'text-[var(--md-on-tertiary-container)]',
  },
  art_design: {
    label: 'Art & Design',
    labelAr: 'الفن والتصميم',
    subtitle: 'Drawing, photography, creative',
    subtitleAr: 'الرسم، التصوير، الإبداع',
    icon: Palette,
    tone: 'primary',
    gradient: 'from-[#A78BFA] via-[#7C3AED] to-[#5B21B6]',
    softBg: 'bg-[var(--md-primary-container)]',
    accentText: 'text-[var(--md-on-primary-container)]',
  },
  auto_vehicles: {
    label: 'Auto & Vehicles',
    labelAr: 'السيارات والمركبات',
    subtitle: 'Navigation, maps, diagnostics',
    subtitleAr: 'الملاحة، الخرائط، الفحص',
    icon: Car,
    tone: 'neutral',
    gradient: 'from-[#94A3B8] via-[#475569] to-[#1E293B]',
    softBg: 'bg-[var(--md-surface-container-highest)]',
    accentText: 'text-[var(--md-on-surface)]',
  },
  books_reference: {
    label: 'Books & Reference',
    labelAr: 'الكتب والمراجع',
    subtitle: 'E-books, dictionaries, guides',
    subtitleAr: 'كتب إلكترونية، قواميس، أدلة',
    icon: BookOpen,
    tone: 'tertiary',
    gradient: 'from-[#34D399] via-[#059669] to-[#047857]',
    softBg: 'bg-[var(--md-tertiary-container)]',
    accentText: 'text-[var(--md-on-tertiary-container)]',
  },
  business: {
    label: 'Business',
    labelAr: 'الأعمال',
    subtitle: 'Finance, management, office',
    subtitleAr: 'المالية، الإدارة، المكتب',
    icon: Briefcase,
    tone: 'secondary',
    gradient: 'from-[#FBBF24] via-[#D97706] to-[#B45309]',
    softBg: 'bg-[var(--md-secondary-container)]',
    accentText: 'text-[var(--md-on-secondary-container)]',
  },
  communication: {
    label: 'Communication',
    labelAr: 'التواصل',
    subtitle: 'Chat, social, messaging',
    subtitleAr: 'الدردشة، المكالمات، الرسائل',
    icon: MessageCircle,
    tone: 'primary',
    gradient: 'from-[#E879F9] via-[#C026D3] to-[#86198F]',
    softBg: 'bg-[var(--md-primary-container)]',
    accentText: 'text-[var(--md-on-primary-container)]',
  },
  dating_social: {
    label: 'Dating & Social',
    labelAr: 'التعارف والمجتمع',
    subtitle: 'Connect, community, meetings',
    subtitleAr: 'التواصل، المجتمعات، اللقاءات',
    icon: Users,
    tone: 'secondary',
    gradient: 'from-[#FB7185] via-[#E11D48] to-[#9F1239]',
    softBg: 'bg-[var(--md-secondary-container)]',
    accentText: 'text-[var(--md-on-secondary-container)]',
  },
  education: {
    label: 'Education',
    labelAr: 'التعليم',
    subtitle: 'Courses, languages, study tools',
    subtitleAr: 'دورات، لغات، أدوات دراسية',
    icon: GraduationCap,
    tone: 'tertiary',
    gradient: 'from-[#38BDF8] via-[#0284C7] to-[#0369A1]',
    softBg: 'bg-[var(--md-tertiary-container)]',
    accentText: 'text-[var(--md-on-tertiary-container)]',
  },
  entertainment: {
    label: 'Entertainment',
    labelAr: 'الترفيه',
    subtitle: 'Streaming, video, cinema, events',
    subtitleAr: 'البث، الفيديو، السينما، الفعاليات',
    icon: Clapperboard,
    tone: 'primary',
    gradient: 'from-[#F472B6] via-[#DB2777] to-[#9D174D]',
    softBg: 'bg-[var(--md-primary-container)]',
    accentText: 'text-[var(--md-on-primary-container)]',
  },
  health_fitness: {
    label: 'Health & Fitness',
    labelAr: 'الصحة واللياقة',
    subtitle: 'Workouts, wellness, tracking',
    subtitleAr: 'التمارين، العافية، المتابعة',
    icon: HeartPulse,
    tone: 'tertiary',
    gradient: 'from-[#2DD4BF] via-[#0D9488] to-[#0F766E]',
    softBg: 'bg-[var(--md-tertiary-container)]',
    accentText: 'text-[var(--md-on-tertiary-container)]',
  },
  music_audio: {
    label: 'Music & Audio',
    labelAr: 'الموسيقى والصوتيات',
    subtitle: 'Players, podcasts, recording',
    subtitleAr: 'مشغلات، بودكاست، تسجيل',
    icon: Music2,
    tone: 'secondary',
    gradient: 'from-[#818CF8] via-[#4F46E5] to-[#3730A3]',
    softBg: 'bg-[var(--md-secondary-container)]',
    accentText: 'text-[var(--md-on-secondary-container)]',
  },
  productivity: {
    label: 'Productivity',
    labelAr: 'الإنتاجية',
    subtitle: 'Tasks, calendars, documents',
    subtitleAr: 'المهام، التقاويم، المستندات',
    icon: ListChecks,
    tone: 'neutral',
    gradient: 'from-[#4ADE80] via-[#16A34A] to-[#15803D]',
    softBg: 'bg-[var(--md-surface-container-highest)]',
    accentText: 'text-[var(--md-on-surface)]',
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
      ? 'w-11 h-11 rounded-[14px]'
      : size === 'sm'
      ? 'w-7 h-7 rounded-[9px]'
      : 'w-9 h-9 rounded-[12px]';
  const iconSize = size === 'lg' ? 'w-[22px] h-[22px]' : size === 'sm' ? 'w-4 h-4' : 'w-[18px] h-[18px]';

  return (
    <span
      className={`shrink-0 inline-flex items-center justify-center ring-1 ring-inset ring-[var(--md-outline-variant)]/35 transition-colors ${M3_TONE_CLASSES[visual.tone]} ${dims}`}
    >
      <Icon className={iconSize} strokeWidth={2.1} />
    </span>
  );
}

export function SectionIconBadge({
  icon: Icon,
  tone = 'primary',
}: {
  icon: LucideIcon;
  tone?: M3Tone;
}) {
  return (
    <span
      className={`shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-[12px] ring-1 ring-inset ring-[var(--md-outline-variant)]/35 transition-colors ${M3_TONE_CLASSES[tone]}`}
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

export const INSTALLED_MINI_ICON_SRC = '/assets/aistudio/1798895703705_09d1b178.png';

/** Crisp mini icon marking an app as installed on this device */
export function InstalledMiniIcon({
  size = 'sm',
  className = '',
  title = 'Installed on this device',
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  title?: string;
}) {
  const dims =
    size === 'xs'
      ? 'w-3.5 h-3.5 rounded-[4px] p-[1px]'
      : size === 'lg'
      ? 'w-7 h-7 rounded-[9px] p-[2.5px]'
      : size === 'md'
      ? 'w-6 h-6 rounded-[7px] p-[2px]'
      : 'w-5 h-5 rounded-[6px] p-[1.5px]';

  return (
    <span
      title={title}
      aria-label={title}
      className={`inline-flex items-center justify-center shrink-0 bg-white ring-1 ring-black/15 shadow-sm overflow-hidden select-none ${dims} ${className}`}
    >
      <img
        src={INSTALLED_MINI_ICON_SRC}
        alt="Installed"
        draggable={false}
        className="w-full h-full object-contain"
      />
    </span>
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

function UiDiamondIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path
        d="M6.5 4.5h11l3 4.8L12 19.5 3.5 9.3l3-4.8Z"
        fill="currentColor"
        opacity="0.2"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M3.5 9.3h17" stroke="currentColor" strokeWidth="1.8" />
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
  | 'diamond_price'
  | 'reward_diamonds'
  | 'studio_pass'
  | 'unlocked'
  | 'unavailable'
  | 'neutral';

/** Material Design 3 tonal assistive badge (Installed, PEGI 3, Version, Downloaded, Size, Diamond Price, etc.) */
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
    unlocked:
      'bg-emerald-500/14 text-emerald-700 dark:bg-emerald-400/18 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/20 dark:ring-emerald-400/25',
    diamond_price:
      'bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] ring-1 ring-inset ring-[var(--md-tertiary)]/25',
    reward_diamonds:
      'bg-amber-500/15 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200 ring-1 ring-inset ring-amber-600/25 dark:ring-amber-400/30',
    studio_pass:
      'bg-gradient-to-r from-amber-500 via-orange-500 to-[#D91E18] text-white shadow-xs',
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
      {kind === 'installed' ? (
        <InstalledMiniIcon size="xs" />
      ) : kind === 'downloaded' || kind === 'unlocked' ? (
        <UiInstalledIcon className="w-[12px] h-[12px]" />
      ) : kind === 'diamond_price' || kind === 'reward_diamonds' ? (
        <UiDiamondIcon className="w-[12px] h-[12px]" />
      ) : kind === 'studio_pass' ? (
        <Crown className="w-[11px] h-[11px]" strokeWidth={2.3} />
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

/** Authentic color-coded PEGI / ESRB / IARC age rating badge */
export function PegiBadge({
  system = 'PEGI',
  value = '3',
  size = 'sm',
  className = '',
}: {
  system?: string;
  value?: string;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const sys = (system || 'PEGI').trim().toUpperCase();
  const val = (value || '3').trim();
  const isUnrated = !val || val.toLowerCase() === 'unrated';

  let bg = 'bg-[#65B32E] text-white';
  let shortCode = val;

  if (isUnrated) {
    bg = 'bg-slate-500 text-white';
    shortCode = '?';
  } else if (sys === 'PEGI') {
    if (val === '3' || val === '7') bg = 'bg-[#65B32E] text-white';
    else if (val === '12') bg = 'bg-[#F59C00] text-white';
    else if (val === '16') bg = 'bg-[#EA6A00] text-white';
    else if (val === '18') bg = 'bg-[#E30613] text-white';
    else bg = 'bg-[#1D232A] text-white';
  } else {
    bg = 'bg-[#181B20] text-white';
    if (val === 'Everyone') shortCode = 'E';
    else if (val === 'Everyone 10+') shortCode = 'E10+';
    else if (val === 'Teen') shortCode = 'T';
    else if (val === 'Mature 17+') shortCode = 'M';
  }

  if (size === 'lg') {
    return (
      <span
        title={`${sys} ${val}`}
        className={`inline-flex flex-col items-center justify-center rounded-md border border-black/15 shadow-xs overflow-hidden leading-none select-none ${className}`}
      >
        <span className={`px-2.5 pt-1 pb-0.5 text-[9px] font-black tracking-wider uppercase w-full text-center ${bg}`}>
          {sys}
        </span>
        <span className={`px-2.5 pb-1.5 pt-0.5 text-lg font-black tabular-nums w-full text-center ${bg}`}>
          {shortCode}
        </span>
      </span>
    );
  }

  return (
    <span
      title={`${sys} ${val}`}
      className={`inline-flex items-stretch rounded-[5px] overflow-hidden border border-black/15 leading-none select-none whitespace-nowrap ${className}`}
    >
      <span className="bg-black/85 text-white px-1 py-[3px] text-[8.5px] font-black tracking-wider uppercase flex items-center">
        {sys}
      </span>
      <span className={`px-1.5 py-[3px] text-[10px] font-black tabular-nums flex items-center ${bg}`}>
        {shortCode}
      </span>
    </span>
  );
}

/** Play-Store-style download milestone icon badge (1K+, 10K+, 100K+, 1M+, 10M+) */
export function DownloadMilestoneBadge({
  count,
  size = 'sm',
  className = '',
}: {
  count: number;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const safeCount = Math.max(0, Math.floor(count || 0));
  let label = formatDownloads(safeCount);
  let style =
    'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)]';
  let Icon: LucideIcon | null = null;
  let tierTitle = `${safeCount.toLocaleString()} downloads`;

  if (safeCount >= 10_000_000) {
    label = '10M+';
    style =
      'bg-gradient-to-r from-violet-600 via-fuchsia-600 to-indigo-600 text-white shadow-xs';
    Icon = Crown;
    tierTitle = '10M+ Downloads Milestone';
  } else if (safeCount >= 1_000_000) {
    label = '1M+';
    style =
      'bg-gradient-to-r from-amber-500 via-yellow-500 to-orange-500 text-slate-950 shadow-xs';
    Icon = Trophy;
    tierTitle = '1M+ Downloads Milestone';
  } else if (safeCount >= 100_000) {
    label = '100K+';
    style =
      'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-xs';
    Icon = Award;
    tierTitle = '100K+ Downloads Milestone';
  } else if (safeCount >= 10_000) {
    label = '10K+';
    style =
      'bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-xs';
    Icon = Flame;
    tierTitle = '10K+ Downloads Milestone';
  } else if (safeCount >= 1_000) {
    label = '1K+';
    style =
      'bg-[#D91E18]/14 text-[#B31410] dark:bg-[#D91E18]/25 dark:text-[#FF8A85] ring-1 ring-inset ring-[#D91E18]/30';
    Icon = TrendingUp;
    tierTitle = '1K+ Downloads Milestone';
  }

  const sizeCls =
    size === 'lg'
      ? 'px-2.5 py-1 rounded-[10px] text-xs gap-1.5 font-extrabold'
      : 'px-1.5 py-[2.5px] rounded-[7px] text-[10.5px] gap-1 font-bold';

  return (
    <span
      title={tierTitle}
      className={`inline-flex items-center whitespace-nowrap tabular-nums leading-[1.3] ${sizeCls} ${style} ${className}`}
    >
      {Icon ? (
        <Icon className={size === 'lg' ? 'w-3.5 h-3.5' : 'w-3 h-3'} strokeWidth={2.4} />
      ) : (
        <UiDownloadIcon className={size === 'lg' ? 'w-3.5 h-3.5' : 'w-3 h-3'} />
      )}
      <span>{label}</span>
    </span>
  );
}

/** Crisp Star Rating & Reviews badge */
export function StarRatingBadge({
  rating,
  reviewCount,
  size = 'sm',
  className = '',
}: {
  rating: number;
  reviewCount?: number;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const safeRating = Math.max(0, Math.min(5, rating || 0));
  const sizeCls =
    size === 'lg'
      ? 'px-2.5 py-1 rounded-[10px] text-xs gap-1'
      : 'px-1.5 py-[2.5px] rounded-[7px] text-[10.5px] gap-0.5';

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap font-bold tabular-nums bg-amber-500/14 text-amber-800 dark:bg-amber-400/18 dark:text-amber-200 ring-1 ring-inset ring-amber-500/25 ${sizeCls} ${className}`}
    >
      <Star
        className={size === 'lg' ? 'w-3.5 h-3.5 text-amber-500' : 'w-3 h-3 text-amber-500'}
        fill="currentColor"
      />
      <span>{safeRating > 0 ? safeRating.toFixed(1) : '—'}</span>
      {typeof reviewCount === 'number' && reviewCount > 0 && (
        <span className="font-normal opacity-75">({reviewCount})</span>
      )}
    </span>
  );
}

/** Special Studio Store Pass crown badge */
export function StudioPassBadge({
  label = 'Pass',
  size = 'sm',
  className = '',
}: {
  label?: string;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const sizeCls =
    size === 'lg'
      ? 'px-3 py-1 rounded-full text-xs gap-1.5 font-extrabold'
      : 'px-1.5 py-[2.5px] rounded-[7px] text-[10px] gap-1 font-extrabold tracking-wide uppercase';
  return (
    <span
      title="Included with Studio Store Pass"
      className={`inline-flex items-center whitespace-nowrap leading-none bg-gradient-to-r from-amber-500 via-orange-500 to-[#D91E18] text-white shadow-xs ${sizeCls} ${className}`}
    >
      <Crown className={size === 'lg' ? 'w-3.5 h-3.5' : 'w-2.5 h-2.5'} strokeWidth={2.5} />
      <span>{label}</span>
    </span>
  );
}

/** Special golden verified badge shown on Studio Store Pass subscribers */
export function PassMemberBadge({
  label = 'Pass Member',
  size = 'sm',
  className = '',
}: {
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const sizeCls =
    size === 'md'
      ? 'px-2.5 py-0.5 text-[11px] gap-1 font-extrabold'
      : 'px-1.5 py-[2px] text-[9.5px] gap-1 font-extrabold';
  return (
    <span
      title="Verified Studio Store Pass Subscriber"
      className={`inline-flex items-center whitespace-nowrap rounded-full leading-none tracking-wide uppercase bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 text-slate-950 shadow-xs ring-1 ring-inset ring-amber-700/20 ${sizeCls} ${className}`}
    >
      <Crown className={size === 'md' ? 'w-3 h-3' : 'w-2.5 h-2.5'} strokeWidth={2.6} />
      <span>{label}</span>
    </span>
  );
}

/** Badge marking apps available exclusively to active Studio Store Pass subscribers */
export function PassExclusiveBadge({
  label = 'Subscribers Only',
  size = 'sm',
  className = '',
}: {
  label?: string;
  size?: 'sm' | 'lg';
  className?: string;
}) {
  const sizeCls =
    size === 'lg'
      ? 'px-3 py-1 rounded-full text-xs gap-1.5 font-extrabold'
      : 'px-1.5 py-[2.5px] rounded-[7px] text-[10px] gap-1 font-extrabold tracking-wide uppercase';
  return (
    <span
      title="Exclusive to Studio Store Pass subscribers"
      className={`inline-flex items-center whitespace-nowrap leading-none bg-gradient-to-r from-purple-700 via-fuchsia-600 to-amber-500 text-white shadow-xs ${sizeCls} ${className}`}
    >
      <Crown className={size === 'lg' ? 'w-3.5 h-3.5' : 'w-2.5 h-2.5'} strokeWidth={2.5} />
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
