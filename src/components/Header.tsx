import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Code2,
  Download,
  Gamepad2,
  Gem,
  Globe,
  Grid2x2,
  History,
  Info,
  LogOut,
  Moon,
  Package,
  Search,
  Settings,
  Shield,
  Sun,
  UserCircle2,
  Wrench,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { STORE_VERSION, type StaffAccess } from '../types.ts';
import { useLanguage } from '../i18n.tsx';
import { HEADER_LOGO_SRC } from './SplashScreen.tsx';

export type NavSection =
  | 'apps'
  | 'games'
  | 'tools'
  | 'updates'
  | 'downloads'
  | 'settings'
  | 'developer'
  | 'admin';

interface HeaderProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  user: User | null;
  staffAccess: StaffAccess;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenLibrary: () => void;
  onOpenSearch: () => void;
  darkMode: boolean;
  onToggleTheme: () => void;
  updateCount?: number;
  activeDownloadCount?: number;
  onOpenVersion?: () => void;
  diamonds: number;
  diamondPulse?: number;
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
];

const ROLE_LABELS: Record<NonNullable<StaffAccess['role']>, string> = {
  owner: 'Owner',
  admin: 'Administrator',
  moderator: 'Moderator',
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
  darkMode,
  onToggleTheme,
  updateCount = 0,
  activeDownloadCount = 0,
  onOpenVersion,
  diamonds,
  diamondPulse = 0,
}: HeaderProps) {
  const { t, toggleLang } = useLanguage();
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
    settings: t.settings,
    developer: t.developerPortal,
    admin: t.adminPanel,
  };

  const tabLabels: Record<NavSection, string> = {
    apps: t.apps,
    games: t.games,
    tools: t.tools,
    updates: t.updates,
    downloads: t.downloads,
    settings: t.settings,
    developer: t.developer,
    admin: t.admin,
  };

  const railTabs = staffAccess.isStaff
    ? [...PUBLIC_RAIL_TABS, { id: 'admin' as NavSection, icon: Shield }]
    : PUBLIC_RAIL_TABS;

  return (
    <>
      {/* Material Design 3 Navigation Rail / Drawer (mirrors automatically in RTL) */}
      <aside className="hidden md:flex fixed top-0 start-0 bottom-0 w-24 lg:w-64 flex-col bg-[var(--md-surface-container-low)] z-40 px-3 lg:px-4 py-5">
        {/* Top-left standalone PNG brand mark — no text beside picture */}
        <button
          type="button"
          onClick={() => onSelectSection('apps')}
          aria-label="BuildShelf Home"
          className="flex items-center justify-center lg:justify-start px-2 mb-6 group focus-visible:outline-2 rounded-2xl min-h-[48px]"
        >
          {logoFailed ? (
            <span className="w-11 h-11 rounded-[24%] bg-[var(--md-primary)] text-[var(--md-on-primary)] flex items-center justify-center shrink-0">
              <Package className="w-6 h-6" strokeWidth={2} />
            </span>
          ) : (
            <img
              src={HEADER_LOGO_SRC}
              alt="BuildShelf"
              onError={() => setLogoFailed(true)}
              className="h-12 w-auto max-w-[140px] object-contain shrink-0 transition-transform duration-200 group-hover:scale-105 dark:drop-shadow-[0_2px_10px_rgba(255,255,255,0.14)]"
            />
          )}
        </button>

        <nav aria-label="Store navigation" className="flex-1 space-y-1">
          {railTabs.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const badgeCount =
              item.id === 'updates'
                ? updateCount
                : item.id === 'downloads'
                  ? activeDownloadCount
                  : 0;
            const showBadge = badgeCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative w-full flex flex-col lg:flex-row items-center lg:gap-3.5 py-2.5 lg:py-3 px-2 lg:px-4 rounded-full transition-colors duration-200 ${
                  active
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] font-semibold'
                    : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] font-medium'
                }`}
              >
                <span className="relative inline-flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.85} />
                  {showBadge && (
                    <span
                      aria-label={
                        item.id === 'downloads'
                          ? `${badgeCount} active download${badgeCount === 1 ? '' : 's'}`
                          : `${badgeCount} update${badgeCount === 1 ? '' : 's'} available`
                      }
                      className="lg:hidden absolute -top-1.5 -end-2 min-w-[16px] h-4 px-1 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[10px] font-bold leading-none flex items-center justify-center"
                    >
                      {badgeCount > 9 ? '9+' : badgeCount}
                    </span>
                  )}
                </span>
                <span className="text-[11px] lg:text-sm mt-1 lg:mt-0 whitespace-nowrap flex-1 text-start">
                  {tabLabels[item.id]}
                </span>
                {showBadge && (
                  <span
                    aria-label={
                      item.id === 'downloads'
                        ? `${badgeCount} active download${badgeCount === 1 ? '' : 's'}`
                        : `${badgeCount} update${badgeCount === 1 ? '' : 's'} available`
                    }
                    className="hidden lg:inline-flex min-w-[22px] h-5 px-1.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[11px] font-bold leading-none items-center justify-center tabular-nums"
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-[var(--md-outline-variant)]/40 space-y-1">
          <button
            type="button"
            onClick={() => onSelectSection('settings')}
            className={`w-full flex flex-col lg:flex-row items-center lg:gap-3.5 py-2.5 px-2 lg:px-4 rounded-full transition-colors ${
              activeSection === 'settings'
                ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] font-semibold'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
            }`}
          >
            <Settings className="w-5 h-5" strokeWidth={activeSection === 'settings' ? 2.3 : 1.85} />
            <span className="text-[11px] lg:text-sm mt-1 lg:mt-0 whitespace-nowrap">
              {t.settings}
            </span>
          </button>
          <button
            type="button"
            onClick={toggleLang}
            className="w-full flex flex-col lg:flex-row items-center lg:gap-3.5 py-2.5 px-2 lg:px-4 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] transition-colors"
          >
            <Globe className="w-5 h-5" />
            <span className="text-[11px] lg:text-sm mt-1 lg:mt-0 whitespace-nowrap">
              {t.languageLabel}
            </span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full flex flex-col lg:flex-row items-center lg:gap-3.5 py-2.5 px-2 lg:px-4 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] transition-colors"
          >
            {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            <span className="text-[11px] lg:text-sm mt-1 lg:mt-0 whitespace-nowrap">
              {darkMode ? t.lightMode : t.darkMode}
            </span>
          </button>
          {onOpenVersion && (
            <button
              type="button"
              onClick={onOpenVersion}
              className="w-full hidden lg:flex items-center gap-3 px-4 py-2 rounded-full text-[11px] font-mono text-[var(--md-on-surface-variant)]/80 hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-high)] transition-colors"
            >
              <Info className="w-3.5 h-3.5" />
              <span>v{STORE_VERSION}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Material Design 3 Top App Bar */}
      <header className="sticky top-0 z-30 md:ps-24 lg:ps-64 h-16 bg-[var(--md-surface)]/92 backdrop-blur-md">
        <div className="h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left slot: standalone PNG on mobile (no text beside it); section title on desktop */}
          <div className="flex items-center min-w-0">
            <button
              type="button"
              onClick={() => onSelectSection('apps')}
              aria-label="BuildShelf Home"
              className="md:hidden inline-flex items-center justify-center min-h-[44px] py-1 shrink-0 active:scale-95 transition-transform"
            >
              {logoFailed ? (
                <span className="w-9 h-9 rounded-[24%] bg-[var(--md-primary)] text-[var(--md-on-primary)] flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" strokeWidth={2} />
                </span>
              ) : (
                <img
                  src={HEADER_LOGO_SRC}
                  alt="BuildShelf"
                  onError={() => setLogoFailed(true)}
                  className="h-10 w-auto max-w-[96px] object-contain dark:drop-shadow-[0_2px_8px_rgba(255,255,255,0.14)]"
                />
              )}
            </button>
            <h1 className="hidden md:block font-display text-[22px] lg:text-[24px] font-bold tracking-tight text-[var(--md-on-surface)] truncate">
              {sectionTitles[activeSection]}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2" ref={menuRef}>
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
                {user?.photoURL && !avatarFailed ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Account avatar'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-8 h-8 rounded-full object-cover ring-2 ring-[var(--md-primary-container)]"
                  />
                ) : (
                  <UserCircle2 className="w-[24px] h-[24px]" strokeWidth={1.85} />
                )}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="fixed top-[68px] end-3 sm:absolute sm:top-auto sm:end-0 sm:mt-2 w-[min(17.5rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-160px)] md:max-h-[calc(100dvh-96px)] overflow-y-auto overscroll-contain rounded-[24px] bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/40 shadow-xl py-2 z-50 animate-modal-reveal"
                >
                  {user ? (
                    <div className="px-4 py-2.5 border-b border-[var(--md-outline-variant)]/30">
                      <p className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                        {user.displayName || 'Member'}
                      </p>
                      <p className="text-xs text-[var(--md-on-surface-variant)] truncate mt-0.5">
                        {user.email}
                      </p>
                      {staffAccess.isStaff && staffAccess.role && (
                        <p className="text-xs font-semibold text-[var(--md-primary)] mt-1">
                          {ROLE_LABELS[staffAccess.role]}
                        </p>
                      )}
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
                    <span className="w-8 h-8 rounded-full bg-[var(--md-tertiary-container)] text-[var(--md-on-tertiary-container)] flex items-center justify-center shrink-0">
                      <Gem className="w-4 h-4" strokeWidth={2.2} />
                    </span>
                    <span className="flex-1 truncate">{t.diamonds}</span>
                    <span className="font-sans text-xs font-bold tabular-nums text-[var(--md-tertiary)]">
                      {diamonds.toLocaleString()}
                    </span>
                  </button>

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
                      onSelectSection('settings');
                    }}
                    className="w-full px-3.5 py-2.5 text-start text-sm font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] flex items-center gap-3"
                  >
                    <span className="w-8 h-8 rounded-full bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] flex items-center justify-center shrink-0">
                      <Settings className="w-4 h-4" strokeWidth={2.1} />
                    </span>
                    {t.settings}
                  </button>

                  {staffAccess.isStaff && (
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

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      toggleLang();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2.5 text-start text-sm font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] flex items-center gap-3"
                  >
                    <span className="w-8 h-8 rounded-full bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] flex items-center justify-center shrink-0">
                      <Globe className="w-4 h-4" strokeWidth={2.1} />
                    </span>
                    {t.languageLabel}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleTheme();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2.5 text-start text-sm font-medium text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] flex items-center gap-3"
                  >
                    <span className="w-8 h-8 rounded-full bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] flex items-center justify-center shrink-0">
                      {darkMode ? (
                        <Sun className="w-4 h-4" strokeWidth={2.1} />
                      ) : (
                        <Moon className="w-4 h-4" strokeWidth={2.1} />
                      )}
                    </span>
                    {darkMode ? t.lightMode : t.darkMode}
                  </button>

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
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--md-surface-container)] pb-safe"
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
                  className={`relative flex items-center justify-center w-14 h-8 rounded-full transition-all duration-200 ${
                    active
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.85} />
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
