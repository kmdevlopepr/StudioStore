import { useEffect, useState } from 'react';
import {
  Activity,
  AppWindow,
  Compass,
  Cpu,
  FileText,
  FolderSync,
  Gamepad2,
  Lock,
  MessageSquare,
  Music,
  Palette,
  Send,
  Shield,
  Terminal,
  Video,
  Wrench,
  Zap,
} from 'lucide-react';
import type { AppCategory } from '../types.ts';
import { resolveImageUrl } from '../utils/imageUrl.ts';

interface VectorPreset {
  gradient: string;
  fg: string;
  icon: typeof AppWindow;
}

export const VECTOR_ICON_MAP: Record<string, VectorPreset> = {
  'vec-chat-green': {
    gradient: 'from-[#2CE06B] via-[#16C652] to-[#0E9F41]',
    fg: 'text-white',
    icon: MessageSquare,
  },
  'vec-send-sky': {
    gradient: 'from-[#45B8F5] via-[#29A8EA] to-[#0284C7]',
    fg: 'text-white',
    icon: Send,
  },
  'vec-video-blue': {
    gradient: 'from-[#3B82F6] via-[#0B5CFF] to-[#1D4ED8]',
    fg: 'text-white',
    icon: Video,
  },
  'vec-lock-obsidian': {
    gradient: 'from-[#272D38] via-[#13171E] to-[#05070A]',
    fg: 'text-[#34D399]',
    icon: Lock,
  },
  'vec-music-amber': {
    gradient: 'from-[#FFD43B] via-[#FFB800] to-[#F59E0B]',
    fg: 'text-[#241A00]',
    icon: Music,
  },
  'vec-term-slate': {
    gradient: 'from-[#334155] via-[#1E293B] to-[#0F172A]',
    fg: 'text-[#38BDF8]',
    icon: Terminal,
  },
  'vec-shield-teal': {
    gradient: 'from-[#2DD4BF] via-[#0D9488] to-[#0F766E]',
    fg: 'text-white',
    icon: Shield,
  },
  'vec-cpu-indigo': {
    gradient: 'from-[#818CF8] via-[#4F46E5] to-[#3730A3]',
    fg: 'text-white',
    icon: Cpu,
  },
  'vec-sync-emerald': {
    gradient: 'from-[#34D399] via-[#059669] to-[#047857]',
    fg: 'text-white',
    icon: FolderSync,
  },
  'vec-pulse-coral': {
    gradient: 'from-[#FB7185] via-[#EF4444] to-[#B91C1C]',
    fg: 'text-white',
    icon: Activity,
  },
  'vec-zap-violet': {
    gradient: 'from-[#A78BFA] via-[#7C3AED] to-[#5B21B6]',
    fg: 'text-white',
    icon: Zap,
  },
  'vec-note-blue': {
    gradient: 'from-[#60A5FA] via-[#1A73E8] to-[#1E40AF]',
    fg: 'text-white',
    icon: FileText,
  },
  'vec-compass-cyan': {
    gradient: 'from-[#22D3EE] via-[#0891B2] to-[#155E75]',
    fg: 'text-white',
    icon: Compass,
  },
  'vec-palette-pink': {
    gradient: 'from-[#F472B6] via-[#DB2777] to-[#9D174D]',
    fg: 'text-white',
    icon: Palette,
  },
};

interface AppIconTileProps {
  title: string;
  category: AppCategory;
  coverUrl: string;
  coverPreset?: string;
  sizeClass?: string;
  className?: string;
}

export function AppIconTile({
  title,
  category,
  coverUrl,
  coverPreset,
  sizeClass = 'w-14 h-14',
  className = '',
}: AppIconTileProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [coverUrl]);

  const vectorPreset = coverPreset ? VECTOR_ICON_MAP[coverPreset] : undefined;
  const fallbackIcon =
    category === 'games' ? Gamepad2 : category === 'tools' ? Wrench : AppWindow;

  const showImage = Boolean(coverUrl) && !failed;
  const Icon = vectorPreset ? vectorPreset.icon : fallbackIcon;

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-[24%] ring-1 ring-inset ring-black/[0.08] dark:ring-white/[0.12] shadow-[0_3px_10px_rgba(15,23,42,0.12)] ${sizeClass} ${className}`}
    >
      {showImage ? (
        <img
          src={resolveImageUrl(coverUrl)}
          alt={`${title} app icon`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div
          className={`relative w-full h-full flex items-center justify-center bg-gradient-to-br ${
            vectorPreset
              ? `${vectorPreset.gradient} ${vectorPreset.fg}`
              : 'from-[#E53935] via-[#D91E18] to-[#8F110D] text-white'
          }`}
        >
          {/* Subtle top glossy sheen like native Android adaptive icons */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.22] to-transparent"
          />
          <Icon className="relative w-[48%] h-[48%] drop-shadow-[0_1px_2px_rgba(0,0,0,0.2)]" strokeWidth={2.1} />
        </div>
      )}
    </div>
  );
}
