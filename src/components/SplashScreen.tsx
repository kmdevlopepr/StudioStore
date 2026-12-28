import { useEffect, useRef, useState } from 'react';
import { Package } from 'lucide-react';

const PUBLIC_BASE = (import.meta.env.BASE_URL || './').replace(/\/?$/, '/');

export const BRAND_ICON_SRC = `${PUBLIC_BASE}assets/aistudio/file_00000000891491fdb599d49ec7319b0d_89221359.png`;
export const BRAND_SPLASH_SRC = `${PUBLIC_BASE}assets/aistudio/file_00000000891491fdb599d49ec7319b0d_89221359.png`;
export const HEADER_LOGO_SRC = `${PUBLIC_BASE}assets/aistudio/studio_store_s_play_transparent_fd7b1b28.png`;
export const NOTIFICATION_ICON_SRC = `${PUBLIC_BASE}assets/aistudio/file_00000000a81c91f4988d0bee0c4b982a_db7ef862.png`;

interface SplashScreenProps {
  onDone: () => void;
}

export function SplashScreen({ onDone }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const exitTimer = window.setTimeout(() => setExiting(true), 950);
    const doneTimer = window.setTimeout(() => onDoneRef.current(), 1320);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  return (
    <div
      role="status"
      aria-label="Loading Studio Store"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[var(--md-surface)] transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-72 h-72 rounded-full bg-[var(--md-primary-container)]/50 blur-3xl"
      />

      <div className="relative flex flex-col items-center animate-splash-pop">
        <div className="w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center">
          {logoFailed ? (
            <div className="w-28 h-28 rounded-[28%] bg-[var(--md-primary)] text-[var(--md-on-primary)] flex items-center justify-center shadow-[0_18px_36px_rgba(184,29,24,0.22)]">
              <Package className="w-14 h-14" strokeWidth={1.9} />
            </div>
          ) : (
            <img
              src={BRAND_SPLASH_SRC}
              alt="Studio Store"
              onError={() => setLogoFailed(true)}
              className="w-full h-full object-contain drop-shadow-[0_18px_36px_rgba(184,29,24,0.18)]"
            />
          )}
        </div>

        <h1 className="mt-4 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--md-on-surface)]">
          Studio <span className="text-[var(--md-primary)]">Store</span>
        </h1>
        <p className="mt-1.5 text-sm font-medium text-[var(--md-on-surface-variant)]">
          Apps, Tools &amp; Games for Android
        </p>

        <div className="mt-8 w-36 h-1.5 rounded-full bg-[var(--md-surface-container-highest)] overflow-hidden">
          <div className="w-full h-full rounded-full bg-[var(--md-primary)] animate-splash-progress" />
        </div>
      </div>
    </div>
  );
}
