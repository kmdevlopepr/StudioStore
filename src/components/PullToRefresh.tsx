import { useCallback, useRef, useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface PullToRefreshProps {
  children: ReactNode;
  onRefresh: () => Promise<void>;
  disabled?: boolean;
  pullLabel?: string;
  releaseLabel?: string;
  refreshingLabel?: string;
}

const TRIGGER_THRESHOLD = 68;
const MAX_PULL_DISTANCE = 108;

function hasScrolledAncestor(target: EventTarget | null): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const isScrollableY =
      (overflowY === 'auto' || overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight + 2;
    if (isScrollableY && node.scrollTop > 2) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

function isInteractiveOverlayTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest('[role="dialog"], [role="menu"], input, textarea, select, [data-no-ptr="true"]')
  );
}

export function PullToRefresh({
  children,
  onRefresh,
  disabled = false,
  pullLabel = 'Pull to refresh',
  releaseLabel = 'Release to refresh',
  refreshingLabel = 'Refreshing…',
}: PullToRefreshProps) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const activeRef = useRef(false);
  const decidedAxisRef = useRef<'none' | 'x' | 'y'>('none');
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const pullDistanceRef = useRef(0);
  const refreshingRef = useRef(false);

  const resetPull = useCallback(() => {
    activeRef.current = false;
    decidedAxisRef.current = 'none';
    pullDistanceRef.current = 0;
    setPullDistance(0);
  }, []);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disabled || refreshingRef.current || e.touches.length !== 1) return;
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    if (scrollTop > 2) return;
    if (isInteractiveOverlayTarget(e.target) || hasScrolledAncestor(e.target)) return;

    const touch = e.touches[0];
    startXRef.current = touch.clientX;
    startYRef.current = touch.clientY;
    decidedAxisRef.current = 'none';
    activeRef.current = true;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!activeRef.current || refreshingRef.current || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const dx = touch.clientX - startXRef.current;
    const dy = touch.clientY - startYRef.current;

    if (decidedAxisRef.current === 'none') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dy > 8 && dy > Math.abs(dx) * 1.35) {
        const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
        if (scrollTop > 2) {
          activeRef.current = false;
          return;
        }
        decidedAxisRef.current = 'y';
      } else {
        decidedAxisRef.current = 'x';
        activeRef.current = false;
        return;
      }
    }

    if (decidedAxisRef.current === 'y') {
      if (dy <= 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }
      // Damped rubber-band pull curve
      const damped = Math.min(MAX_PULL_DISTANCE, Math.pow(dy, 0.84) * 1.25);
      pullDistanceRef.current = damped;
      setPullDistance(damped);
    }
  };

  const handleTouchEnd = async () => {
    if (!activeRef.current) return;
    const pulled = pullDistanceRef.current;
    activeRef.current = false;
    decidedAxisRef.current = 'none';

    if (pulled >= TRIGGER_THRESHOLD && !refreshingRef.current) {
      refreshingRef.current = true;
      setIsRefreshing(true);
      setPullDistance(58);
      const startedAt = Date.now();
      try {
        await onRefresh();
      } finally {
        const elapsed = Date.now() - startedAt;
        if (elapsed < 450) {
          await new Promise((resolve) => window.setTimeout(resolve, 450 - elapsed));
        }
        refreshingRef.current = false;
        setIsRefreshing(false);
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    } else {
      resetPull();
    }
  };

  const progress = Math.min(1, pullDistance / TRIGGER_THRESHOLD);
  const readyToTrigger = pullDistance >= TRIGGER_THRESHOLD;
  const visible = isRefreshing || pullDistance > 4;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => void handleTouchEnd()}
      onTouchCancel={resetPull}
      className="relative"
    >
      {/* Floating Material Design 3 Pull-to-Refresh Indicator (Icon Only) */}
      <div
        aria-live="polite"
        aria-hidden={!visible}
        aria-label={
          isRefreshing
            ? refreshingLabel
            : readyToTrigger
            ? releaseLabel
            : pullLabel
        }
        className="pointer-events-none fixed top-[calc(env(safe-area-inset-top,0px)+82px)] inset-x-0 md:ps-24 lg:ps-64 flex justify-center z-30"
      >
        <div
          style={{
            transform: `translate3d(0, ${
              visible ? Math.max(0, pullDistance - 16) : -56
            }px, 0)`,
            opacity: visible ? Math.min(1, Math.max(0.2, progress * 1.25)) : 0,
            transition:
              activeRef.current && pullDistance > 0
                ? 'none'
                : 'transform 220ms cubic-bezier(0.2, 0, 0, 1), opacity 180ms ease',
          }}
          className={`w-11 h-11 rounded-full border border-[var(--md-outline-variant)]/45 shadow-lg flex items-center justify-center transition-colors duration-150 ${
            readyToTrigger || isRefreshing
              ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
              : 'bg-[var(--md-surface-container-high)] text-[var(--md-primary)]'
          }`}
        >
          <RefreshCw
            style={
              isRefreshing
                ? undefined
                : { transform: `rotate(${Math.round(progress * 270)}deg)` }
            }
            className={`w-5 h-5 ${isRefreshing ? 'animate-spin' : ''}`}
            strokeWidth={2.4}
          />
        </div>
      </div>

      <div
        style={{
          transform:
            pullDistance > 0 ? `translate3d(0, ${Math.round(pullDistance * 0.42)}px, 0)` : undefined,
          transition:
            activeRef.current && pullDistance > 0
              ? 'none'
              : 'transform 240ms cubic-bezier(0.2, 0, 0, 1)',
        }}
      >
        {children}
      </div>
    </div>
  );
}
