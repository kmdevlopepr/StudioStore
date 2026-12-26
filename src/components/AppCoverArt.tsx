import { useEffect, useState } from 'react';
import { AppWindow, Gamepad2, Wrench } from 'lucide-react';
import type { AppCategory } from '../types.ts';
import { COVER_PRESETS } from '../data/showcaseCatalog.ts';
import { resolveImageUrl } from '../utils/imageUrl.ts';

interface AppCoverArtProps {
  title: string;
  category: AppCategory;
  coverUrl: string;
  coverPreset?: string;
  aspectClass?: string;
  className?: string;
}

export function AppCoverArt({
  title,
  category,
  coverUrl,
  coverPreset,
  aspectClass = 'aspect-[4/3]',
  className = '',
}: AppCoverArtProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [coverUrl]);

  const preset = COVER_PRESETS.find((p) => p.id === coverPreset);
  const gradient =
    preset?.gradient ||
    'from-slate-100 via-slate-200 to-blue-50 dark:from-slate-800 dark:via-slate-900 dark:to-blue-950';

  const Icon =
    category === 'games' ? Gamepad2 : category === 'tools' ? Wrench : AppWindow;

  const showImage = Boolean(coverUrl) && !failed;

  return (
    <div
      className={`relative w-full overflow-hidden bg-slate-100 dark:bg-slate-900 ${aspectClass} ${className}`}
    >
      {showImage ? (
        <img
          src={resolveImageUrl(coverUrl)}
          alt={`${title} cover artwork`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      ) : (
        <div
          className={`w-full h-full bg-gradient-to-br ${gradient} flex flex-col items-center justify-center p-6 text-center`}
        >
          <div className="w-12 h-12 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center text-slate-700 dark:text-slate-200 shadow-sm">
            <Icon className="w-6 h-6" strokeWidth={1.6} />
          </div>
          <p className="mt-4 font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100 max-w-[16ch] truncate">
            {title}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-400">
            {category === 'games' ? 'Game' : category === 'tools' ? 'Tool' : 'App'}
          </p>
        </div>
      )}
    </div>
  );
}
