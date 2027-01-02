import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Crown, MessageSquareQuote, Star } from 'lucide-react';
import type { AppReview, StoreApp } from '../types.ts';
import { AppIconTile } from './AppIconTile.tsx';
import { PassMemberBadge } from './StoreIcons.tsx';

export interface TopCommentSlideItem {
  review: AppReview;
  app?: StoreApp;
}

interface TopCommentsSliderProps {
  items: TopCommentSlideItem[];
  title?: string;
  subtitle?: string;
  variant?: 'store' | 'app';
  onOpenApp?: (app: StoreApp) => void;
  currentUserId?: string;
  currentUserPassActive?: boolean;
  passGoldBadge?: boolean;
  passCommentFrame?: boolean;
}

function formatReviewDate(val: unknown): string {
  if (!val) return '';
  const date = new Date(String(val));
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function TopCommentsSlider({
  items,
  title = 'What users commented on',
  subtitle,
  variant = 'store',
  onOpenApp,
  currentUserId,
  currentUserPassActive = false,
  passGoldBadge = true,
  passCommentFrame = true,
}: TopCommentsSliderProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [paused, setPaused] = useState(false);

  const visibleItems = useMemo(() => {
    const withText = items.filter((it) => (it.review.comment || '').trim().length > 0);
    return [...withText].sort((a, b) => {
      const aPass = Boolean(
        a.review.isPassSubscriber || (currentUserId && a.review.userId === currentUserId && currentUserPassActive)
      );
      const bPass = Boolean(
        b.review.isPassSubscriber || (currentUserId && b.review.userId === currentUserId && currentUserPassActive)
      );
      if (aPass !== bPass) return bPass ? 1 : -1;
      if (b.review.rating !== a.review.rating) return b.review.rating - a.review.rating;
      return (b.review.comment || '').length - (a.review.comment || '').length;
    });
  }, [items, currentUserId, currentUserPassActive]);

  const scrollByCard = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.78));
    if (dir === 1 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 8) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
    } else if (dir === -1 && el.scrollLeft <= 8) {
      el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
    } else {
      el.scrollBy({ left: dir * step, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (paused || visibleItems.length <= 1) return;
    const timer = window.setInterval(() => {
      scrollByCard(1);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [paused, visibleItems.length]);

  if (visibleItems.length === 0) return null;

  return (
    <section
      className="space-y-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold text-[var(--md-on-surface)] inline-flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 inline-flex items-center justify-center shrink-0">
              <MessageSquareQuote className="w-4 h-4" />
            </span>
            <span>{title}</span>
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[var(--md-on-surface-variant)]">{subtitle}</p>
          )}
        </div>

        {visibleItems.length > 1 && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => scrollByCard(-1)}
              aria-label="Previous top comment"
              className="w-8 h-8 rounded-full bg-[var(--md-surface-container-high)] hover:bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface)] flex items-center justify-center transition"
            >
              <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => scrollByCard(1)}
              aria-label="Next top comment"
              className="w-8 h-8 rounded-full bg-[var(--md-surface-container-high)] hover:bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface)] flex items-center justify-center transition"
            >
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
        )}
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-3 overflow-x-auto pb-2 no-scrollbar snap-x snap-mandatory scroll-smooth"
      >
        {visibleItems.map((item) => {
          const { review, app } = item;
          const initial = (review.userName || 'U').trim().charAt(0).toUpperCase();
          const stars = Math.max(1, Math.min(5, Math.round(review.rating || 5)));
          const dateLabel = formatReviewDate(review.updatedAt || review.createdAt);
          const isMine = Boolean(currentUserId && review.userId === currentUserId);
          const isPassMember = Boolean(review.isPassSubscriber || (isMine && currentUserPassActive));
          const showGoldFrame = isPassMember && (!isMine || passCommentFrame);
          const showGoldRing = isPassMember && (!isMine || passGoldBadge);

          return (
            <article
              key={`${review.appId}-${review.id}`}
              className={`snap-start shrink-0 rounded-[20px] p-4 flex flex-col justify-between gap-3 transition-colors ${
                showGoldFrame
                  ? 'bg-gradient-to-br from-amber-500/10 via-[var(--md-surface-container)] to-orange-500/10 border border-amber-500/45 shadow-sm shadow-amber-500/10'
                  : 'bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/25'
              } ${variant === 'store' ? 'w-[285px] sm:w-[330px]' : 'w-[260px] sm:w-[300px]'}`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative shrink-0">
                      {review.userPhoto ? (
                        <img
                          src={review.userPhoto}
                          alt={review.userName}
                          className={`w-8 h-8 rounded-full object-cover ${
                            showGoldRing
                              ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-[var(--md-surface-container)]'
                              : ''
                          }`}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span
                          className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center ${
                            showGoldRing
                              ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 ring-2 ring-amber-300/70'
                              : 'bg-[#D91E18]/15 text-[#D91E18] dark:text-[#FF8A85]'
                          }`}
                        >
                          {initial}
                        </span>
                      )}
                      {showGoldRing && (
                        <span
                          title="Studio Store Pass Member"
                          className="absolute -bottom-0.5 -end-0.5 w-3.5 h-3.5 rounded-full bg-amber-400 text-slate-950 ring-1 ring-[var(--md-surface-container)] flex items-center justify-center"
                        >
                          <Crown className="w-2.5 h-2.5" strokeWidth={2.8} />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-xs font-bold text-[var(--md-on-surface)] truncate">
                          {review.userName}
                        </p>
                        {isPassMember && (
                          <PassMemberBadge label="Pass" className="shrink-0" />
                        )}
                      </div>
                      {dateLabel && (
                        <p className="text-[10.5px] text-[var(--md-on-surface-variant)]">
                          {dateLabel}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0" aria-label={`${stars} out of 5 stars`}>
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star
                        key={idx}
                        className={`w-3.5 h-3.5 ${
                          idx < stars
                            ? 'text-amber-500'
                            : 'text-[var(--md-outline-variant)]/50'
                        }`}
                        fill={idx < stars ? 'currentColor' : 'none'}
                      />
                    ))}
                  </div>
                </div>

                <p className="text-xs sm:text-[13px] leading-relaxed text-[var(--md-on-surface)]/90 line-clamp-3">
                  &ldquo;{review.comment}&rdquo;
                </p>
              </div>

              {variant === 'store' && app && (
                <button
                  type="button"
                  onClick={() => onOpenApp?.(app)}
                  className="pt-2.5 border-t border-[var(--md-outline-variant)]/25 flex items-center gap-2.5 text-left group"
                >
                  <AppIconTile
                    title={app.title}
                    category={app.category}
                    coverUrl={app.coverUrl}
                    coverPreset={app.coverPreset}
                    sizeClass="w-7 h-7 shrink-0"
                  />
                  <span className="min-w-0 flex-1 text-xs font-semibold text-[var(--md-on-surface-variant)] group-hover:text-[var(--md-primary)] truncate transition-colors">
                    {app.title}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0 rtl:rotate-180" />
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
