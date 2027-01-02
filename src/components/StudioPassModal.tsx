import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Crown, Gem, Gift, Lock, MessageSquareQuote, ShieldCheck, Sparkles, X, Zap } from 'lucide-react';
import {
  DIAMONDS_DAILY_BONUS,
  STUDIO_PASS_DAILY_BONUS,
  STUDIO_PASS_DIAMOND_PRICE,
  STUDIO_PASS_DURATION_DAYS,
  STUDIO_PASS_MONTHLY_GIFT,
  type DiamondClaim,
  type StoreApp,
} from '../types.ts';
import {
  getStudioPassDaysRemaining,
  hasClaimedPassGiftThisMonth,
  isStudioPassActive,
} from '../utils/diamonds.ts';
import { formatDurationRemaining } from '../utils/offerCountdown.ts';
import { AppIconTile } from './AppIconTile.tsx';
import {
  DownloadMilestoneBadge,
  PassExclusiveBadge,
  PassMemberBadge,
  PegiBadge,
  StudioPassBadge,
} from './StoreIcons.tsx';

interface StudioPassModalProps {
  open: boolean;
  onClose: () => void;
  diamonds: number;
  passExpiresAt: string | null;
  passApps: StoreApp[];
  claims: DiamondClaim[];
  purchasing: boolean;
  claimingGift: boolean;
  goldBadgeEnabled: boolean;
  commentFrameEnabled?: boolean;
  memberName?: string;
  memberPhoto?: string;
  onPurchase: () => Promise<void>;
  onClaimMonthlyGift: () => Promise<void>;
  onToggleGoldBadge: (enabled: boolean) => void;
  onToggleCommentFrame?: (enabled: boolean) => void;
  onOpenApp: (app: StoreApp) => void;
  isSignedIn: boolean;
  onRequireAuth: () => void;
}

export function StudioPassModal({
  open,
  onClose,
  diamonds,
  passExpiresAt,
  passApps,
  claims,
  purchasing,
  claimingGift,
  goldBadgeEnabled,
  commentFrameEnabled = true,
  memberName = 'Studio Member',
  memberPhoto = '',
  onPurchase,
  onClaimMonthlyGift,
  onToggleGoldBadge,
  onToggleCommentFrame,
  onOpenApp,
  isSignedIn,
  onRequireAuth,
}: StudioPassModalProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!open || !passExpiresAt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [open, passExpiresAt]);

  if (!open) return null;

  const active = isSignedIn && isStudioPassActive(passExpiresAt);
  const daysLeft = active ? getStudioPassDaysRemaining(passExpiresAt) : 0;
  const passCountdown = formatDurationRemaining(passExpiresAt, nowMs, 'en');
  const canAfford = isSignedIn && diamonds >= STUDIO_PASS_DIAMOND_PRICE;
  const giftClaimedThisMonth = isSignedIn && hasClaimedPassGiftThisMonth(claims);
  const exclusiveAppsCount = passApps.filter((a) => Boolean(a.passExclusive)).length;
  const progressPct = Math.min(
    100,
    Math.round((Math.max(0, diamonds) / STUDIO_PASS_DIAMOND_PRICE) * 100)
  );
  const expiryLabel = passExpiresAt
    ? new Date(passExpiresAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-pass-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-surface)] shadow-2xl border border-[var(--md-outline-variant)]/35"
      >
        {/* Hero Banner */}
        <div className="relative overflow-hidden bg-gradient-to-br from-amber-500 via-orange-600 to-[#B91C1C] px-6 py-7 text-white">
          <div className="pointer-events-none absolute -top-12 -right-10 h-44 w-44 rounded-full bg-white/15 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-yellow-300/20 blur-2xl" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Studio Store Pass"
            className="absolute top-4 end-4 w-9 h-9 rounded-full bg-black/20 hover:bg-black/35 flex items-center justify-center text-white transition"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative flex flex-wrap items-center gap-2 mb-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 backdrop-blur px-3 py-1 text-xs font-extrabold uppercase tracking-wider">
              <Crown className="w-3.5 h-3.5" />
              Studio Store Pass
            </span>
            {active && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/95 text-emerald-950 px-2.5 py-1 text-[11px] font-bold tabular-nums">
                <Clock className="w-3 h-3" />
                Active · {passCountdown.hasDeadline ? passCountdown.label : `${daysLeft}d left`}
              </span>
            )}
          </div>

          <h2 id="studio-pass-title" className="relative font-display text-2xl sm:text-3xl font-extrabold leading-tight">
            Unlock Pass apps &amp; exclusives for{' '}
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Gem className="w-6 h-6 inline" />
              {STUDIO_PASS_DIAMOND_PRICE}
            </span>{' '}
            / month
          </h2>
          <p className="relative mt-2 text-sm text-white/90 max-w-lg">
            Get subscribers-only apps, your golden Pass Member badge, 2× daily Diamonds, +50% download rewards, and a monthly +{STUDIO_PASS_MONTHLY_GIFT} Diamond gift for {STUDIO_PASS_DURATION_DAYS} days.
          </p>
        </div>

        <div className="p-6 space-y-6">
          {/* Subscription Status & Purchase Card */}
          <div className="rounded-2xl bg-[var(--md-surface-container)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                  Your balance
                </p>
                <p className="mt-0.5 font-display text-2xl font-extrabold text-[var(--md-on-surface)] inline-flex items-center gap-1.5 tabular-nums">
                  <Gem className="w-5 h-5 text-[var(--md-tertiary)]" />
                  {diamonds.toLocaleString()}
                  <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                    / {STUDIO_PASS_DIAMOND_PRICE} diamonds
                  </span>
                </p>
              </div>

              {!isSignedIn ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequireAuth();
                  }}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold bg-[var(--md-primary)] text-[var(--md-on-primary)] shadow-md hover:brightness-105 active:scale-[0.98]"
                >
                  <Lock className="w-4 h-4" />
                  Sign in to subscribe
                </button>
              ) : (
                <button
                  type="button"
                  disabled={purchasing || !canAfford}
                  onClick={() => void onPurchase()}
                  className={`inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold transition active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed ${
                    canAfford
                      ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-[#D91E18] text-white shadow-md hover:brightness-105'
                      : 'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  <Crown className="w-4 h-4" />
                  {purchasing
                    ? 'Activating…'
                    : active
                    ? `Extend +${STUDIO_PASS_DURATION_DAYS} days (${STUDIO_PASS_DIAMOND_PRICE})`
                    : `Get Pass (${STUDIO_PASS_DIAMOND_PRICE} Diamonds)`}
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-[var(--md-outline-variant)]/30 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-[#D91E18] transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                {!isSignedIn
                  ? 'Sign in with Google or email to save Diamonds in the cloud and activate Studio Store Pass across reinstalls.'
                  : active
                  ? `Your Studio Store Pass is active until ${expiryLabel}. Extending adds ${STUDIO_PASS_DURATION_DAYS} more days.`
                  : canAfford
                  ? 'You have enough Diamonds to activate Studio Store Pass right now!'
                  : `Collect ${(STUDIO_PASS_DIAMOND_PRICE - diamonds).toLocaleString()} more Diamonds by downloading apps and claiming daily bonuses.`}
              </p>
            </div>
          </div>

          {/* Subscriber-Only Exclusives & Perks */}
          <div className="space-y-3">
            <h3 className="font-display text-base font-bold text-[var(--md-on-surface)] inline-flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-500" />
              Subscriber-Only Exclusives &amp; Perks
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Monthly Gift */}
              <div className="rounded-2xl bg-gradient-to-br from-amber-500/12 via-orange-500/10 to-[#D91E18]/10 border border-amber-500/25 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Gift className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--md-on-surface)]">
                      Monthly Diamond Gift
                    </p>
                    <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                      Claim +{STUDIO_PASS_MONTHLY_GIFT} bonus Diamonds every calendar month.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!active || giftClaimedThisMonth || claimingGift}
                  onClick={() => void onClaimMonthlyGift()}
                  className={`w-full h-9 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 transition active:scale-[0.98] disabled:cursor-not-allowed ${
                    active && !giftClaimedThisMonth
                      ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-sm hover:brightness-105'
                      : 'bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] opacity-80'
                  }`}
                >
                  {!active ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      Subscribers Only
                    </>
                  ) : giftClaimedThisMonth ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Claimed this month
                    </>
                  ) : claimingGift ? (
                    'Claiming…'
                  ) : (
                    <>
                      <Gem className="w-3.5 h-3.5" />
                      Claim +{STUDIO_PASS_MONTHLY_GIFT} Diamonds
                    </>
                  )}
                </button>
              </div>

              {/* Verified Pass Member Badge + Gold Ring Style Toggle */}
              <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/35 p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[var(--md-on-surface)]">
                      Pass Member Badge
                    </p>
                    <PassMemberBadge label="Pass Member" />
                  </div>
                  <p className="text-xs text-[var(--md-on-surface-variant)]">
                    Golden crown badge shown on your profile, library, and app reviews.
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-semibold text-[var(--md-on-surface)]">
                    Gold Crown Avatar Ring
                  </span>
                  <button
                    type="button"
                    role="switch"
                    disabled={!active}
                    aria-checked={active && goldBadgeEnabled}
                    aria-label="Toggle Gold Crown Avatar Ring"
                    onClick={() => onToggleGoldBadge(!goldBadgeEnabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      active && goldBadgeEnabled
                        ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                        : 'bg-slate-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                        active && goldBadgeEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* 2x Daily Diamonds */}
              <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/35 p-4 flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Gem className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--md-on-surface)]">
                    2× Daily Diamonds
                  </p>
                  <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 tabular-nums">
                    Earn +{STUDIO_PASS_DAILY_BONUS} Diamonds every day instead of +{DIAMONDS_DAILY_BONUS}.
                  </p>
                </div>
              </div>

              {/* +50% Download Bonus */}
              <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/35 p-4 flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--md-on-surface)]">
                    +50% Download Rewards
                  </p>
                  <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                    Every app download awards 1.5× more Diamonds while your Pass is active.
                  </p>
                </div>
              </div>

              {/* Priority Featured Comments & Golden Frame */}
              <div className="rounded-2xl bg-gradient-to-br from-amber-500/10 via-[var(--md-surface-container)] to-orange-500/10 border border-amber-500/35 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <MessageSquareQuote className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--md-on-surface)]">
                      Priority Featured Comments
                    </p>
                    <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                      Your reviews are pinned first in the community slider with a Pass crown icon &amp; golden frame.
                    </p>
                  </div>
                </div>
                {onToggleCommentFrame && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs font-semibold text-[var(--md-on-surface)]">
                      Golden Comment Frame
                    </span>
                    <button
                      type="button"
                      role="switch"
                      disabled={!active}
                      aria-checked={active && commentFrameEnabled}
                      aria-label="Toggle Golden Comment Frame"
                      onClick={() => onToggleCommentFrame(!commentFrameEnabled)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                        active && commentFrameEnabled
                          ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                          : 'bg-slate-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          active && commentFrameEnabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                )}
              </div>

              {/* VIP Direct Downloads & Early Access */}
              <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/35 p-4 flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <Zap className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--md-on-surface)]">
                    Priority Direct Downloads
                  </p>
                  <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                    Unlock Pass apps &amp; exclusive releases with zero extra Diamond cost and direct APK streaming.
                  </p>
                </div>
              </div>
            </div>

            {/* Live Pass Comment Preview */}
            <div className={`rounded-2xl p-4 space-y-2 transition-colors ${
              commentFrameEnabled
                ? 'bg-gradient-to-br from-amber-500/10 via-[var(--md-surface-container)] to-orange-500/10 border border-amber-500/45'
                : 'bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/35'
            }`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    {memberPhoto ? (
                      <img
                        src={memberPhoto}
                        alt={memberName}
                        referrerPolicy="no-referrer"
                        className={`w-8 h-8 rounded-full object-cover ${
                          goldBadgeEnabled ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-[var(--md-surface-container)]' : ''
                        }`}
                      />
                    ) : (
                      <span className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center ${
                        goldBadgeEnabled
                          ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 ring-2 ring-amber-300/70'
                          : 'bg-[#D91E18]/15 text-[#D91E18] dark:text-[#FF8A85]'
                      }`}>
                        {(memberName || 'M').trim().charAt(0).toUpperCase()}
                      </span>
                    )}
                    {goldBadgeEnabled && (
                      <span className="absolute -bottom-0.5 -end-0.5 w-3.5 h-3.5 rounded-full bg-amber-400 text-slate-950 ring-1 ring-[var(--md-surface-container)] flex items-center justify-center">
                        <Crown className="w-2.5 h-2.5" strokeWidth={2.8} />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-[var(--md-on-surface)] truncate">
                        {memberName}
                      </span>
                      <PassMemberBadge label="Pass" className="shrink-0" />
                    </div>
                    <p className="text-[10.5px] text-[var(--md-on-surface-variant)]">
                      Preview on app comments &amp; slider
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  VIP Spot
                </span>
              </div>
              <p className="text-xs text-[var(--md-on-surface)]/85">
                &ldquo;Your reviews stand out with your Pass crown icon and appear first in the community comments slider!&rdquo;
              </p>
            </div>
          </div>

          {/* Included Apps Grid */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[var(--md-on-surface)] inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                Included in Studio Store Pass ({passApps.length})
              </h3>
              {exclusiveAppsCount > 0 && (
                <PassExclusiveBadge label={`${exclusiveAppsCount} Exclusive`} />
              )}
            </div>

            {passApps.length === 0 ? (
              <div className="rounded-2xl bg-[var(--md-surface-container)] px-5 py-8 text-center">
                <StudioPassBadge label="Coming Soon" size="lg" className="mb-2" />
                <p className="text-sm font-semibold text-[var(--md-on-surface)]">
                  No apps added to Studio Store Pass yet
                </p>
                <p className="mt-1 text-xs text-[var(--md-on-surface-variant)]">
                  Store administrators can add apps or subscribers-only exclusives from the Admin Panel.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {passApps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenApp(app);
                    }}
                    className="flex items-center gap-3 rounded-2xl bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] p-3 text-left transition"
                  >
                    <AppIconTile
                      title={app.title}
                      category={app.category}
                      coverUrl={app.coverUrl}
                      coverPreset={app.coverPreset}
                      sizeClass="w-12 h-12 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-bold text-[var(--md-on-surface)] truncate">
                        {app.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-1">
                        {app.passExclusive ? (
                          <PassExclusiveBadge label="Subscribers Only" />
                        ) : (
                          <StudioPassBadge label="Pass" />
                        )}
                        <PegiBadge
                          system={app.ageRatingSystem}
                          value={app.ageRatingValue}
                        />
                        <DownloadMilestoneBadge count={app.downloadCount} />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
