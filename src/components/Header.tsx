import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Bookmark,
  Code2,
  Crown,
  Download,
  Gamepad2,
  Gem,
  Globe,
  Grid2x2,
  History,
  Info,
  LogOut,
  Package,
  Search,
  Settings,
  Shield,
  UserCircle2,
  Wrench,
} from 'lucide-react';
import { STORE_RELEASE_CHANNEL, STORE_VERSION, type StaffAccess, type StoreUser } from '../types.ts';
import { useLanguage } from '../i18n.tsx';
import { HEADER_LOGO_SRC } from './SplashScreen.tsx';
import { PassMemberBadge } from './StoreIcons.tsx';

export type NavSection =
  | 'apps'
  | 'games'
  | 'tools'
  | 'updates'
  | 'downloads'
  | 'offers'
  | 'settings'
  | 'developer'
  | 'admin'
  | 'portal';

interface HeaderProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  user: StoreUser | null;
  staffAccess: StaffAccess;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenLibrary: () => void;
  onOpenSearch: () => void;
  updateCount?: number;
  activeDownloadCount?: number;
  unreadOfferCount?: number;
  onOpenVersion?: () => void;
  diamonds: number;
  diamondPulse?: number;
  isPassSubscriber?: boolean;
  passGoldBadge?: boolean;
}

const BOTTOM_TABS: { id: NavSection; icon: typeof Grid2x2 }[] = [
  { id: 'apps', icon: Grid2x2 },
  { id: 'games', icon: Gamepad2 },
  { id: 'tools', icon: Wrench },
  { id: 'updates', icon: History },
  { id: 'downloads', icon: Download },
];

const PUBLIC_RAIL_TABS: { id: NavSection; icon: typeof Grid2x2 }[] = [
  { id: 'apps', icon: Grid2x2 },
  { id: 'games', icon: Gamepad2 },
  { id: 'tools', icon: Wrench },
  { id: 'updates', icon: History },
  { id: 'downloads', icon: Download },
  { id: 'offers', icon: Bell },
  { id: 'portal', icon: Globe },
  { id: 'developer', icon: Code2 },
];

const ROLE_LABELS: Record<NonNullable<StaffAccess['role']>, string> = {
  owner: 'Supreme Owner',
  admin: 'Administrator',
  moderator: 'Moderator',
  developer: 'Developer',
};

export function Header({
  activeSection,
  onSelectSection,
  user,
  staffAccess,
  onSignIn,
  onSignOut,
  onOpenLibrary,
  onOpenSearch,
  updateCount = 0,
  activeDownloadCount = 0,
  unreadOfferCount = 0,
  onOpenVersion,
  diamonds,
  diamondPulse = 0,
  isPassSubscriber = false,
  passGoldBadge = true,
}: HeaderProps) {
  const { t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.photoURL]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false);
    }
    if (menuOpen) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('keydown', handleKey);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const sectionTitles: Record<NavSection, string> = {
    apps: t.apps,
    games: t.games,
    tools: t.tools,
    updates: t.updates,
    downloads: t.downloads,
    offers: t.notificationsAndOffers,
    settings: t.settings,
    developer: t.developerPortal,
    admin: t.adminPanel,
    portal: 'Web Portal & APK Download',
  };

  const tabLabels: Record<NavSection, string> = {
    apps: t.apps,
    games: t.games,
    tools: t.tools,
    updates: t.updates,
    downloads: t.downloads,
    offers: t.notificationsAndOffers,
    settings: t.settings,
    developer: t.developer,
    admin: t.admin,
    portal: 'Web Portal',
  };

  const canAccessAdmin = Boolean(
    user &&
      staffAccess.isStaff &&
      (staffAccess.isOwner ||
        staffAccess.isFullAdmin ||
        staffAccess.role === 'owner' ||
        staffAccess.role === 'admin' ||
        staffAccess.role === 'moderator')
  );

  const railTabs = canAccessAdmin
    ? [...PUBLIC_RAIL_TABS, { id: 'admin' as NavSection, icon: Shield }]
    : PUBLIC_RAIL_TABS;

  return (
    <>
      {/* Material Design 3 Navigation Rail / Drawer (mirrors automatically in RTL) */}
      <aside className="hidden md:flex fixed top-0 start-0 bottom-0 w-24 lg:w-64 flex-col bg-[var(--md-surface-container-low)] z-40 px-3 lg:px-4 pt-6 pb-[calc(env(safe-area-inset-bottom,0px)+16px)]">
        {/* Top-left standalone PNG brand mark — no text beside picture */}
        <button
          type="button"
          onClick={() => onSelectSection('apps')}
          aria-label="Studio Store Home"
          className="flex items-center justify-center lg:justify-start px-2 mb-4 group focus-visible:outline-2 rounded-2xl min-h-[40px]"
        >
          {logoFailed ? (
            <span className="w-9 h-9 rounded-[24%] bg-[var(--md-primary)] text-[var(--md-on-primary)] flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" strokeWidth={2} />
            </span>
          ) : (
            <img
              src={HEADER_LOGO_SRC}
              alt="Studio Store"
              onError={() => setLogoFailed(true)}
              className="h-9 w-auto max-w-[96px] object-contain shrink-0 transition-transform duration-200 group-hover:scale-105 dark:drop-shadow-[0_2px_10px_rgba(255,255,255,0.14)]"
            />
          )}
        </button>

        <nav aria-label="Store navigation" className="flex-1 space-y-1 overflow-y-auto no-scrollbar">
          {railTabs.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const badgeCount =
              item.id === 'updates'
                ? updateCount
                : item.id === 'downloads'
                  ? activeDownloadCount
                  : item.id === 'offers'
                    ? unreadOfferCount
                    : 0;
            const showBadge = badgeCount > 0;
            const badgeLabel =
              item.id === 'downloads'
                ? `${badgeCount} active download${badgeCount === 1 ? '' : 's'}`
                : item.id === 'offers'
                  ? `${badgeCount} unread offer${badgeCount === 1 ? '' : 's'}`
                  : `${badgeCount} update${badgeCount === 1 ? '' : 's'} available`;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`group relative w-full flex flex-col lg:flex-row items-center lg:gap-3.5 py-2.5 lg:py-3 px-2 lg:px-4 rounded-full transition-colors duration-200 active:scale-[0.98] ${
                  active
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] font-semibold animate-nav-pill'
                    : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] font-medium'
                } ${item.id === 'offers' ? 'hover-bell' : ''}`}
              >
                <span className="relative inline-flex items-center justify-center shrink-0">
                  <Icon
                    className={`w-5 h-5 transition-transform duration-200 group-hover:scale-110 ${
                      active ? 'animate-icon-pop' : ''
                    }`}
                    strokeWidth={active ? 2.3 : 1.85}
                  />
                  {showBadge && (
                    <span
                      aria-label={badgeLabel}
                      className="lg:hidden absolute -top-1.5 -end-2 min-w-[16px] h-4 px-1 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[10px] font-bold leading-none flex items-center justify-center tabular-nums"
                    >
                      {badgeCount > 9 ? '9+' : badgeCount}
                    </span>
                  )}
                </span>
                <span className="text-[11px] lg:text-sm mt-1 lg:mt-0 whitespace-nowrap truncate flex-1 text-start">
                  {tabLabels[item.id]}
                </span>
                {showBadge && (
                  <span
                    aria-label={badgeLabel}
                    className="hidden lg:inline-flex min-w-[22px] h-5 px-1.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[11px] font-bold leading-none items-center justify-center tabular-nums"
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-3 border-t border-[var(--md-outline-variant)]/40 space-y-1">
          <button
            type="button"
            onClick={onOpenLibrary}
            className="group w-full flex flex-col lg:flex-row items-center lg:gap-3.5 py-2.5 px-2 lg:px-4 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] transition-colors active:scale-[0.98]"
          >
            <Bookmark className="w-5 h-5 transition-transform duration-200 group-hover:scale-110" strokeWidth={1.85} />
            <span className="text-[11px] lg:text-sm mt-1 lg:mt-0 whitespace-nowrap">
              {t.myLibrary}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('settings')}
            className={`group w-full flex flex-col lg:flex-row items-center lg:gap-3.5 py-2.5 px-2 lg:px-4 rounded-full transition-colors active:scale-[0.98] ${
              activeSection === 'settings'
                ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] font-semibold animate-nav-pill'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
            }`}
          >
            <Settings
              className={`w-5 h-5 transition-transform duration-200 group-hover:rotate-45 ${
                activeSection === 'settings' ? 'animate-icon-pop' : ''
              }`}
              strokeWidth={activeSection === 'settings' ? 2.3 : 1.85}
            />
            <span className="text-[11px] lg:text-sm mt-1 lg:mt-0 whitespace-nowrap">
              {t.settings}
            </span>
          </button>
          {onOpenVersion && (
            <button
              type="button"
              onClick={onOpenVersion}
              title={`KM TECHNOLOGIES · Studio Store v${STORE_VERSION} (${STORE_RELEASE_CHANNEL})`}
              className="w-full hidden lg:flex items-center gap-3 px-4 py-2 rounded-full text-[11px] font-mono text-[var(--md-on-surface-variant)]/80 hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] transition-colors"
            >
              <Info className="w-3.5 h-3.5" />
              <span>v{STORE_VERSION}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Material Design 3 Top App Bar */}
      <header
        className={`sticky top-0 ${
          menuOpen ? 'z-[45]' : 'z-40'
        } md:ps-24 lg:ps-64 pt-[calc(env(safe-area-inset-top,0px)+10px)] h-[calc(env(safe-area-inset-top,0px)+74px)]`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[var(--md-surface)]/92 backdrop-blur-md -z-10"
        />
        <div className="h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left slot: standalone PNG on mobile (no text beside it); section title on desktop */}
          <div className="flex items-center min-w-0">
            <button
              type="button"
              onClick={() => onSelectSection('apps')}
              aria-label="Studio Store Home"
              className="md:hidden inline-flex items-center justify-center min-h-[36px] py-0.5 shrink-0 active:scale-95 transition-transform"
            >
              {logoFailed ? (
                <span className="w-7 h-7 rounded-[24%] bg-[var(--md-primary)] text-[var(--md-on-primary)] flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" strokeWidth={2} />
                </span>
              ) : (
                <img
                  src={HEADER_LOGO_SRC}
                  alt="Studio Store"
                  onError={() => setLogoFailed(true)}
                  className="h-8 w-auto max-w-[72px] object-contain dark:drop-shadow-[0_2px_8px_rgba(255,255,255,0.14)]"
                />
              )}
            </button>
            <h1
              key={activeSection}
              className="hidden md:block font-display text-[22px] lg:text-[24px] font-bold tracking-tight text-[var(--md-on-surface)] truncate animate-page-enter"
            >
              {sectionTitles[activeSection]}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2" ref={menuRef}>
            {/* Quick Download APK Portal Button */}
            <button
              type="button"
              onClick={() => onSelectSection('portal')}
              title="Official Web Portal & Download APK"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--md-outline-variant)]/40 hover:bg-[var(--md-surface-container-high)] text-xs font-semibold text-[var(--md-on-surface)] transition-all active:scale-95 shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#D91E18]" />
              <span>Download APK</span>
            </button>

            {/* Clean Top-Bar Search Action (replaces overlapping FAB) */}
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label={t.searchApps}
              title={t.searchApps}
              className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-primary-container)] hover:text-[var(--md-on-primary-container)] active:scale-95 transition-all"
            >
              <Search className="w-[19px] h-[19px]" strokeWidth={2.1} />
            </button>

            {/* M3 Tertiary Diamond Points Balance */}
            <button
              key={diamondPulse}
              type="button"
              onClick={onOpenLibrary}
              aria-label={`${diamonds} ${t.diamonds}`}
              title={`${diamonds} ${t.diamonds} · ${t.diamondsHint}`}
              className={`min-h-[40px] px-3 rounded-full bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] hover:brightness-95 dark:hover:brightness-110 active:scale-95 inline-flex items-center gap-1.5 text-xs font-bold tabular-nums transition-all shrink-0 ${
                diamondPulse > 0 ? 'animate-diamond-pop' : ''
              }`}
            >
              <Gem className="w-4 h-4 shrink-0" strokeWidth={2.2} />
              <span>{diamonds.toLocaleString()}</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectSection('offers')}
              aria-label={t.notificationsAndOffers}
              title={t.notificationsAndOffers}
              className={`hover-bell relative min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full active:scale-95 transition-all ${
                activeSection === 'offers'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-primary-container)] hover:text-[var(--md-on-primary-container)]'
              }`}
            >
              <Bell className="w-[19px] h-[19px]" strokeWidth={2} />
              {unreadOfferCount > 0 && (
                <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[10px] font-bold leading-none flex items-center justify-center tabular-nums">
                  {unreadOfferCount > 9 ? '9+' : unreadOfferCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSelectSection('downloads')}
              aria-label={t.downloads}
              title={t.downloads}
              className={`relative min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full active:scale-95 transition-all ${
                activeSection === 'downloads'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-primary-container)] hover:text-[var(--md-on-primary-container)]'
              }`}
            >
              <Download className="w-[19px] h-[19px]" strokeWidth={2} />
              {activeDownloadCount > 0 && (
                <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[10px] font-bold leading-none flex items-center justify-center tabular-nums">
                  {activeDownloadCount > 9 ? '9+' : activeDownloadCount}
                </span>
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
                title="Account"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] transition-colors"
              >
                <span className="relative inline-flex items-center justify-center">
                  {user?.photoURL && !avatarFailed ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Account avatar'}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className={`w-8 h-8 rounded-full object-cover ${
                        isPassSubscriber && passGoldBadge
                          ? 'ring-2 ring-amber-400 shadow-[0_0_0_2px_rgba(251,191,36,0.45)]'
                          : 'ring-2 ring-[var(--md-primary-container)]'
                      }`}
                    />
                  ) : (
                    <span
                      className={`inline-flex items-center justify-center rounded-full ${
                        isPassSubscriber && passGoldBadge
                          ? 'p-0.5 ring-2 ring-amber-400 shadow-[0_0_0_2px_rgba(251,191,36,0.35)]'
                          : ''
                      }`}
                    >
                      <UserCircle2 className="w-[24px] h-[24px]" strokeWidth={1.85} />
                    </span>
                  )}
                  {isPassSubscriber && (
                    <span
                      title="Studio Store Pass Subscriber"
                      className="pointer-events-none absolute -bottom-0.5 -end-0.5 w-4 h-4 rounded-full bg-gradient-to-br from-amber-300 via-yellow-400 to-orange-500 text-slate-950 ring-2 ring-[var(--md-surface)] flex items-center justify-center shadow-sm"
                    >
                      <Crown className="w-2.5 h-2.5" strokeWidth={2.8} />
                    </span>
                  )}
                </span>
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="fixed top-[calc(env(safe-area-inset-top,0px)+78px)] end-3 sm:absolute sm:top-auto sm:end-0 sm:mt-2 w-[min(17.5rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-160px)] md:max-h-[calc(100dvh-96px)] overflow-y-auto overscroll-contain rounded-[24px] bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/40 shadow-xl py-2 z-50 animate-modal-reveal"
                >
                  {user ? (
                    <div className="px-4 py-2.5 border-b border-[var(--md-outline-variant)]/30">
                      <p className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                        {user.displayName || 'Member'}
                      </p>
                      <p className="text-xs text-[var(--md-on-surface-variant)] truncate mt-0.5">
                        {user.email}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {staffAccess.role && (
                          <span className="text-xs font-semibold text-[var(--md-primary)]">
                            {ROLE_LABELS[staffAccess.role]}
                          </span>
                        )}
                        {isPassSubscriber && <PassMemberBadge label="Pass Member" size="md" />}
                      </div>
                    </div>
                  ) : (
                    <div className="px-3 pb-2 border-b border-[var(--md-outline-variant)]/30">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onSignIn();
                        }}
                        className="w-full py-2.5 px-4 rounded-full bg-[var(--md-primary)] hover:bg-[var(--md-primary-hover)] text-[var(--md-on-primary)] text-sm font-semibold transition-colors"
                      >
                        {t.signInGoogle}
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenLibrary();
                    }}
                    className="w-full px-3.5 py-2.5 text-start text-sm font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] flex items-center gap-3"
                  >
                    <span className="w-8 h-8 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] flex items-center justify-center shrink-0">
                      <Bookmark className="w-4 h-4" strokeWidth={2.1} />
                    </span>
                    {t.myLibrary}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSelectSection('downloads');
                    }}
                    className="w-full px-3.5 py-2.5 text-start text-sm font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] flex items-center gap-3"
                  >
                    <span className="w-8 h-8 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] flex items-center justify-center shrink-0">
                      <Download className="w-4 h-4" strokeWidth={2.1} />
                    </span>
                    <span className="flex-1 truncate">{t.downloads}</span>
                    {activeDownloadCount > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[11px] font-bold flex items-center justify-center tabular-nums">
                        {activeDownloadCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSelectSection('developer');
                    }}
                    className="w-full px-3.5 py-2.5 text-start text-sm font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] flex items-center gap-3"
                  >
                    <span className="w-8 h-8 rounded-full bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] flex items-center justify-center shrink-0">
                      <Code2 className="w-4 h-4" strokeWidth={2.1} />
                    </span>
                    {t.developerPortal}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSelectSection('portal');
                    }}
                    className="w-full px-3.5 py-2.5 text-start text-sm font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] flex items-center gap-3"
                  >
                    <span className="w-8 h-8 rounded-full bg-[var(--md-surface-container-highest)] text-[#D91E18] flex items-center justify-center shrink-0">
                      <Globe className="w-4 h-4" strokeWidth={2.1} />
                    </span>
                    <span>Web Portal &amp; APK Download</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSelectSection('settings');
                    }}
                    className="w-full px-3.5 py-2.5 text-start text-sm font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] flex items-center gap-3"
                  >
                    <span className="w-8 h-8 rounded-full bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] flex items-center justify-center shrink-0">
                      <Settings className="w-4 h-4" strokeWidth={2.1} />
                    </span>
                    {t.settings}
                  </button>

                  {canAccessAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onSelectSection('admin');
                      }}
                      className="w-full px-3.5 py-2.5 text-start text-sm font-semibold text-[var(--md-on-primary-container)] hover:bg-[var(--md-primary-container)]/50 flex items-center gap-3"
                    >
                      <span className="w-8 h-8 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center shrink-0">
                        <Shield className="w-4 h-4" strokeWidth={2.2} />
                      </span>
                      {t.adminPanel}
                    </button>
                  )}

                  {onOpenVersion && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenVersion();
                      }}
                      className="w-full px-3.5 py-2.5 text-start text-sm font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] flex items-center gap-3"
                    >
                      <span className="w-8 h-8 rounded-full bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] flex items-center justify-center shrink-0">
                        <Info className="w-4 h-4" strokeWidth={2.1} />
                      </span>
                      <span className="flex-1">{t.storeVersion}</span>
                      <span className="font-mono text-[11px] text-[var(--md-on-surface-variant)]">v{STORE_VERSION}</span>
                    </button>
                  )}

                  {user && (
                    <>
                      <div className="my-1 border-t border-[var(--md-outline-variant)]/30" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onSignOut();
                        }}
                        className="w-full px-3.5 py-2.5 text-start text-sm font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] flex items-center gap-3"
                      >
                        <span className="w-8 h-8 rounded-full bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] flex items-center justify-center shrink-0">
                          <LogOut className="w-4 h-4" strokeWidth={2.1} />
                        </span>
                        {t.signOut}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Material Design 3 Bottom Navigation Bar */}
      <nav
        aria-label="Mobile store navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--md-surface-container)] border-t border-[var(--md-outline-variant)]/35 shadow-[0_-4px_18px_rgba(0,0,0,0.10)] pb-safe"
      >
        <div className="grid grid-cols-5 h-[76px]">
          {BOTTOM_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            const badgeCount =
              tab.id === 'updates'
                ? updateCount
                : tab.id === 'downloads'
                  ? activeDownloadCount
                  : 0;
            const showBadge = badgeCount > 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSection(tab.id)}
                className="flex flex-col items-center justify-center gap-1 min-h-[44px]"
              >
                <span
                  className={`relative flex items-center justify-center w-14 h-8 rounded-full transition-colors duration-200 ${
                    active
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] animate-nav-pill'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 transition-transform duration-200 ${
                      active ? 'animate-icon-pop' : ''
                    }`}
                    strokeWidth={active ? 2.3 : 1.85}
                  />
                  {showBadge && (
                    <span
                      aria-label={
                        tab.id === 'downloads'
                          ? `${badgeCount} active download${badgeCount === 1 ? '' : 's'}`
                          : `${badgeCount} update${badgeCount === 1 ? '' : 's'} available`
                      }
                      className="absolute -top-0.5 end-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[10px] font-bold leading-none flex items-center justify-center ring-2 ring-[var(--md-surface-container)] tabular-nums"
                    >
                      {badgeCount > 9 ? '9+' : badgeCount}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[11px] leading-none truncate max-w-[68px] ${
                    active
                      ? 'font-bold text-[var(--md-on-surface)]'
                      : 'font-medium text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {tabLabels[tab.id]}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
