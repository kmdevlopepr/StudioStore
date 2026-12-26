import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Download,
  Gamepad2,
  Grid2x2,
  History,
  LogOut,
  Moon,
  Shield,
  Sun,
  UserCircle2,
  Wrench,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { StaffAccess } from '../types.ts';
import { BRAND_ICON_SRC } from './SplashScreen.tsx';

export type NavSection = 'apps' | 'games' | 'tools' | 'updates' | 'admin';

interface HeaderProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  user: User | null;
  staffAccess: StaffAccess;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenLibrary: () => void;
  darkMode: boolean;
  onToggleTheme: () => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  apps: 'Apps',
  games: 'Games',
  tools: 'Tools',
  updates: 'Updates',
  admin: 'Admin Panel',
};

const BOTTOM_TABS: { id: NavSection; label: string; icon: typeof Grid2x2 }[] = [
  { id: 'apps', label: 'Apps', icon: Grid2x2 },
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'tools', label: 'Tools', icon: Wrench },
  { id: 'updates', label: 'Updates', icon: History },
];

const PUBLIC_RAIL_TABS: { id: NavSection; label: string; icon: typeof Grid2x2 }[] = [
  { id: 'apps', label: 'Apps', icon: Grid2x2 },
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'tools', label: 'Tools', icon: Wrench },
  { id: 'updates', label: 'Updates', icon: History },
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
  darkMode,
  onToggleTheme,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const railTabs = staffAccess.isStaff
    ? [...PUBLIC_RAIL_TABS, { id: 'admin' as NavSection, label: 'Admin', icon: Shield }]
    : PUBLIC_RAIL_TABS;

  return (
    <>
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex fixed top-0 left-0 bottom-0 w-24 lg:w-60 flex-col bg-[#F7F8FA] dark:bg-[#15181F] border-r border-slate-200/80 dark:border-zinc-800/80 z-40 px-2.5 lg:px-4 py-5">
        <button
          type="button"
          onClick={() => onSelectSection('apps')}
          className="flex items-center justify-center lg:justify-start gap-3 px-1.5 lg:px-2.5 mb-7 text-left group"
        >
          <img
            src={BRAND_ICON_SRC}
            alt="BuildShelf"
            className="w-10 h-10 rounded-[24%] object-cover shadow-sm shrink-0 transition-transform group-hover:scale-105"
          />
          <div className="hidden lg:block min-w-0">
            <span className="block font-display text-xl font-extrabold tracking-tight text-[#111318] dark:text-white leading-none">
              Build<span className="text-[#D91E18]">Shelf</span>
            </span>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mt-1">
              Android Store
            </span>
          </div>
        </button>

        <nav aria-label="Store navigation" className="flex-1 space-y-1.5">
          {railTabs.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`w-full flex flex-col lg:flex-row items-center lg:gap-3.5 py-2.5 px-2 lg:px-4 rounded-full transition-colors ${
                  active
                    ? 'bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#B31410] dark:text-[#FF8A85] font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-200/60 dark:hover:bg-zinc-800/60 font-medium'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" strokeWidth={active ? 2.2 : 1.8} />
                <span className="text-[11px] lg:text-sm mt-1 lg:mt-0 whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-200/80 dark:border-zinc-800 space-y-1">
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full flex flex-col lg:flex-row items-center lg:gap-3.5 py-2.5 px-2 lg:px-4 rounded-full text-slate-600 dark:text-zinc-400 hover:bg-slate-200/60 dark:hover:bg-zinc-800/60 transition-colors"
          >
            {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            <span className="text-[11px] lg:text-sm mt-1 lg:mt-0 whitespace-nowrap">
              {darkMode ? 'Light mode' : 'Dark mode'}
            </span>
          </button>
        </div>
      </aside>

      {/* Top App Bar */}
      <header className="sticky top-0 z-30 md:pl-24 lg:pl-60 h-14 sm:h-16 bg-white/95 dark:bg-[#0F1115]/95 backdrop-blur-md">
        <div className="h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={BRAND_ICON_SRC}
              alt="BuildShelf"
              className="md:hidden w-8 h-8 rounded-[24%] object-cover shadow-sm shrink-0"
            />
            <h1 className="font-display text-[21px] sm:text-2xl font-bold tracking-tight text-[#111318] dark:text-white truncate">
              {SECTION_TITLES[activeSection]}
            </h1>
          </div>

          <div className="flex items-center gap-1" ref={menuRef}>
            <button
              type="button"
              onClick={onOpenLibrary}
              aria-label="Downloads and saved apps"
              title="Downloads & Library"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <Download className="w-[21px] h-[21px]" strokeWidth={1.9} />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
                title="Account"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
              >
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Account avatar'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover ring-2 ring-[#FDECEC] dark:ring-[#D91E18]/50"
                  />
                ) : (
                  <UserCircle2 className="w-[23px] h-[23px]" strokeWidth={1.85} />
                )}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-64 rounded-2xl bg-white dark:bg-[#191D25] border border-slate-200 dark:border-zinc-800 shadow-xl py-2 z-50 animate-modal-reveal"
                >
                  {user ? (
                    <div className="px-4 py-2.5 border-b border-slate-100 dark:border-zinc-800">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {user.displayName || 'Member'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                        {user.email}
                      </p>
                      {staffAccess.isStaff && staffAccess.role && (
                        <p className="text-xs font-semibold text-[#D91E18] dark:text-[#FF8A85] mt-1">
                          {ROLE_LABELS[staffAccess.role]}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="px-3 pb-2 border-b border-slate-100 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onSignIn();
                        }}
                        className="w-full py-2.5 px-4 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-sm font-semibold transition-colors"
                      >
                        Sign in with Google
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
                    className="w-full px-4 py-2.5 text-left text-sm text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center gap-3"
                  >
                    <Bookmark className="w-4 h-4 text-slate-400" />
                    My library &amp; downloads
                  </button>

                  {staffAccess.isStaff && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onSelectSection('admin');
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm font-medium text-[#B31410] dark:text-[#FF8A85] hover:bg-[#FDECEC]/60 dark:hover:bg-[#D91E18]/15 flex items-center gap-3"
                    >
                      <Shield className="w-4 h-4" />
                      Admin Panel
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleTheme();
                      setMenuOpen(false);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center gap-3"
                  >
                    {darkMode ? (
                      <Sun className="w-4 h-4 text-slate-400" />
                    ) : (
                      <Moon className="w-4 h-4 text-slate-400" />
                    )}
                    {darkMode ? 'Light theme' : 'Dark theme'}
                  </button>

                  {user && (
                    <>
                      <div className="my-1 border-t border-slate-100 dark:border-zinc-800" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onSignOut();
                        }}
                        className="w-full px-4 py-2.5 text-left text-sm text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center gap-3"
                      >
                        <LogOut className="w-4 h-4 text-slate-400" />
                        Sign out
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Material 3 Bottom Navigation Bar */}
      <nav
        aria-label="Mobile store navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#F7F8FA] dark:bg-[#15181F] border-t border-slate-200/80 dark:border-zinc-800 pb-safe"
      >
        <div className={`grid ${staffAccess.isStaff ? 'grid-cols-5' : 'grid-cols-4'} h-[72px]`}>
          {(staffAccess.isStaff
            ? [...BOTTOM_TABS, { id: 'admin' as NavSection, label: 'Admin', icon: Shield }]
            : BOTTOM_TABS
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSection(tab.id)}
                className="flex flex-col items-center justify-center gap-1.5 min-h-[44px]"
              >
                <span
                  className={`flex items-center justify-center w-14 h-8 rounded-full transition-colors ${
                    active
                      ? 'bg-[#FDECEC] dark:bg-[#D91E18]/25 text-[#B31410] dark:text-[#FF8A85]'
                      : 'text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.8} />
                </span>
                <span
                  className={`text-[11px] leading-none ${
                    active
                      ? 'font-semibold text-[#111318] dark:text-white'
                      : 'font-medium text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
