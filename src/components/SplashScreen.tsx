import { useEffect, useState } from 'react';

export const BRAND_ICON_SRC = '/assets/aistudio/file_00000000543091f4be1f8ba78135b8b9_4a550a3b.png';
export const BRAND_SPLASH_SRC = '/assets/aistudio/file_00000000ac7891f4894e9a190f460c84_d77671f9.png';

interface SplashScreenProps {
  onDone: () => void;
}

export function SplashScreen({ onDone }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const exitTimer = window.setTimeout(() => setExiting(true), 950);
    const doneTimer = window.setTimeout(() => onDone(), 1320);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div
      role="status"
      aria-label="Loading BuildShelf"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white dark:bg-[#0F1115] transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle brand ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-72 h-72 rounded-full bg-[#D91E18]/[0.08] dark:bg-[#D91E18]/[0.16] blur-3xl"
      />

      <div className="relative flex flex-col items-center animate-splash-pop">
        <div className="w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center">
          <img
            src={BRAND_SPLASH_SRC}
            alt="BuildShelf Android Store"
            className="w-full h-full object-contain drop-shadow-[0_18px_36px_rgba(217,30,24,0.18)]"
          />
        </div>

        <h1 className="mt-4 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111318] dark:text-white">
          Build<span className="text-[#D91E18]">Shelf</span>
        </h1>
        <p className="mt-1.5 text-sm font-medium text-slate-500 dark:text-zinc-400">
          Apps, Tools &amp; Games for Android
        </p>

        <div className="mt-8 w-36 h-1 rounded-full bg-slate-200/80 dark:bg-zinc-800 overflow-hidden">
          <div className="w-full h-full rounded-full bg-[#D91E18] animate-splash-progress" />
        </div>
      </div>
    </div>
  );
}
