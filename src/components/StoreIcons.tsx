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

export function SectionIconBadge({
  icon: Icon,
  gradient = 'from-[#FF5A4E] via-[#EA2B24] to-[#B91C1C]',
}: {
  icon: LucideIcon;
  gradient?: string;
}) {
  return (
    <span
      className={`relative shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-[11px] bg-gradient-to-br ${gradient} text-white shadow-[0_5px_14px_-4px_rgba(15,23,42,0.45)] ring-1 ring-inset ring-white/25`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[radial-gradient(circle_at_30%_18%,rgba(255,255,255,0.34),transparent_58%)]"
      />
      <Icon
        className="w-[17px] h-[17px] relative drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.2)]"
        strokeWidth={2.2}
      />
    </span>
  );
}

function MiniSizeIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M12 2.5 3.75 7.1 12 11.7l8.25-4.6L12 2.5Z"
        fill="currentColor"
        opacity="0.95"
      />
      <path
        d="M3.75 7.1v9.8L12 21.5v-9.8L3.75 7.1Z"
        fill="currentColor"
        opacity="0.30"
      />
      <path
        d="M20.25 7.1v9.8L12 21.5v-9.8l8.25-4.6Z"
        fill="currentColor"
        opacity="0.58"
      />
    </svg>
  );
}

function MiniVersionIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <circle cx="12" cy="12" r="9.5" fill="currentColor" opacity="0.22" />
      <path
        d="M12 6.8a1.1 1.1 0 0 1 .78.32l3.8 3.8a1.1 1.1 0 0 1-1.56 1.56L13.1 10.56V16a1.1 1.1 0 1 1-2.2 0v-5.44l-1.92 1.92a1.1 1.1 0 1 1-1.56-1.56l3.8-3.8A1.1 1.1 0 0 1 12 6.8Z"
        fill="currentColor"
      />
    </svg>
  );
}

function MiniDownloadIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <circle cx="12" cy="12" r="9.5" fill="currentColor" opacity="0.22" />
      <path
        d="M12 6.75a1.1 1.1 0 0 1 1.1 1.1v5.6l2.05-2.05a1.1 1.1 0 1 1 1.55 1.56l-3.92 3.92a1.1 1.1 0 0 1-1.56 0l-3.92-3.92a1.1 1.1 0 1 1 1.56-1.56l2.04 2.05v-5.6a1.1 1.1 0 0 1 1.1-1.1Z"
        fill="currentColor"
      />
    </svg>
  );
}

function MiniDateIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect x="3" y="4.5" width="18" height="16.5" rx="4" fill="currentColor" opacity="0.22" />
      <path
        d="M3 8.5a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4V10H3V8.5Z"
        fill="currentColor"
        opacity="0.92"
      />
      <rect x="7.4" y="2.2" width="2.2" height="4" rx="1.1" fill="currentColor" />
      <rect x="14.4" y="2.2" width="2.2" height="4" rx="1.1" fill="currentColor" />
      <circle cx="8" cy="15" r="1.45" fill="currentColor" />
      <circle cx="12" cy="15" r="1.45" fill="currentColor" />
      <circle cx="16" cy="15" r="1.45" fill="currentColor" opacity="0.6" />
    </svg>
  );
}

function MiniAndroidIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M7.8 6.4 6.1 4.1a.9.9 0 1 1 1.44-1.08l1.94 2.58a8.9 8.9 0 0 1 5.04 0l1.94-2.58a.9.9 0 1 1 1.44 1.08l-1.7 2.3A8.2 8.2 0 0 1 20.5 13.8V16a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-2.2a8.2 8.2 0 0 1 4.3-7.4Z"
        fill="currentColor"
        opacity="0.28"
      />
      <path
        d="M12 6.8c-3.87 0-7 2.95-7 6.6v1.1h14v-1.1c0-3.65-3.13-6.6-7-6.6Z"
        fill="currentColor"
      />
      <circle cx="9.2" cy="11.6" r="1.15" fill="white" />
      <circle cx="14.8" cy="11.6" r="1.15" fill="white" />
    </svg>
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
  const defaultTint =
    kind === 'version'
      ? 'text-violet-600 dark:text-violet-400'
      : kind === 'size'
      ? 'text-sky-600 dark:text-sky-400'
      : kind === 'downloads'
      ? 'text-emerald-600 dark:text-emerald-400'
      : kind === 'android'
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-amber-600 dark:text-amber-400';

  const hasSizeOverride = /\bw-/.test(iconClassName);
  const iconCls = `${hasSizeOverride ? '' : 'w-[15px] h-[15px] '}${iconClassName || defaultTint}`;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap font-sans font-medium tracking-[-0.005em] ${className}`}
    >
      {kind === 'version' ? (
        <MiniVersionIcon className={iconCls} />
      ) : kind === 'size' ? (
        <MiniSizeIcon className={iconCls} />
      ) : kind === 'downloads' ? (
        <MiniDownloadIcon className={iconCls} />
      ) : kind === 'android' ? (
        <MiniAndroidIcon className={iconCls} />
      ) : (
        <MiniDateIcon className={iconCls} />
      )}
      <span className="tabular-nums">{value}</span>
    </span>
  );
}
