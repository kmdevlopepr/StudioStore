import {
  ArrowDownToLine,
  Calendar,
  Gamepad2,
  Grid2x2,
  HardDrive,
  Smartphone,
  Tag,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { AppCategory } from '../types.ts';

export interface CategoryVisual {
  label: string;
  subtitle: string;
  icon: LucideIcon;
  gradient: string;
  softBg: string;
  accentText: string;
}

export const CATEGORY_VISUALS: Record<AppCategory, CategoryVisual> = {
  apps: {
    label: 'Apps',
    subtitle: 'Messaging, notes, media, and privacy apps',
    icon: Grid2x2,
    gradient: 'from-[#E53935] via-[#D91E18] to-[#9B110E]',
    softBg: 'bg-[#FDECEC] dark:bg-[#D91E18]/20',
    accentText: 'text-[#B31410] dark:text-[#FF8A85]',
  },
  tools: {
    label: 'Tools',
    subtitle: 'Terminals, developer helpers, and utilities',
    icon: Wrench,
    gradient: 'from-[#334155] via-[#1E293B] to-[#0F172A]',
    softBg: 'bg-slate-100 dark:bg-zinc-800',
    accentText: 'text-slate-700 dark:text-zinc-200',
  },
  games: {
    label: 'Games',
    subtitle: 'Racing, tactics, arcade, and puzzle games',
    icon: Gamepad2,
    gradient: 'from-[#F97316] via-[#EA580C] to-[#C2410C]',
    softBg: 'bg-orange-50 dark:bg-orange-950/40',
    accentText: 'text-orange-700 dark:text-orange-300',
  },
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
  category: AppCategory;
  size?: 'sm' | 'md' | 'lg';
}) {
  const visual = CATEGORY_VISUALS[category];
  const Icon = visual.icon;
  const dims =
    size === 'lg'
      ? 'w-12 h-12 rounded-[26%]'
      : size === 'sm'
      ? 'w-6 h-6 rounded-[28%]'
      : 'w-9 h-9 rounded-[26%]';
  const iconSize = size === 'lg' ? 'w-6 h-6' : size === 'sm' ? 'w-3.5 h-3.5' : 'w-[18px] h-[18px]';

  return (
    <span
      className={`relative shrink-0 inline-flex items-center justify-center bg-gradient-to-br ${visual.gradient} text-white shadow-[0_3px_10px_rgba(15,23,42,0.16)] ring-1 ring-inset ring-white/20 ${dims}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-t-[26%] bg-gradient-to-b from-white/20 to-transparent"
      />
      <Icon className={`${iconSize} relative`} strokeWidth={2.15} />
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
  const Icon =
    kind === 'version'
      ? Tag
      : kind === 'size'
      ? HardDrive
      : kind === 'downloads'
      ? ArrowDownToLine
      : kind === 'android'
      ? Smartphone
      : Calendar;

  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap ${className}`}>
      <Icon className={`w-3.5 h-3.5 shrink-0 opacity-80 ${iconClassName}`} strokeWidth={2} />
      <span className="tabular-nums">{value}</span>
    </span>
  );
}
