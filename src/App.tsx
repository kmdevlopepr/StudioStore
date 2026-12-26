import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ChevronRight,
  Clock,
  Flame,
  Gamepad2,
  Grid2x2,
  History,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './firebase.ts';
import {
  CATEGORY_LABELS,
  type AppCategory,
  type StaffAccess,
  type StoreApp,
  type UserBookmark,
  type UserDownload,
} from './types.ts';
import { SHOWCASE_APPS } from './data/showcaseCatalog.ts';
import {
  checkStaffAccess,
  fetchStoreApps,
  fetchUserLibrary,
  recordUserDownload,
  syncUserProfile,
  toggleBookmark,
} from './services/storeService.ts';
import {
  buildReleaseManifestText,
  isSafeDownloadUrl,
  triggerTextDownload,
} from './utils/sqlExport.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { SplashScreen } from './components/SplashScreen.tsx';
import { Header, type NavSection } from './components/Header.tsx';
import {
  AppCarouselBanner,
  AppChartRow,
  AppGroupedShelf,
  AppShelf,
  AppUpdateRow,
} from './components/AppCard.tsx';
import { AppIconTile } from './components/AppIconTile.tsx';
import { CATEGORY_VISUALS, CategoryIconBadge } from './components/StoreIcons.tsx';
import { AppDetailModal } from './components/AppDetailModal.tsx';
import { LibraryDrawer } from './components/LibraryDrawer.tsx';
import { SearchOverlay } from './components/SearchOverlay.tsx';
import { AdminStudio } from './components/AdminStudio.tsx';

type BrowseTab = 'for-you' | 'top-charts' | 'categories';
type ChartSort = 'popular' | 'newest' | 'lightweight';

const NO_STAFF_ACCESS: StaffAccess = {
  isStaff: false,
  isFullAdmin: false,
  isOwner: false,
  role: null,
};

function BuildShelfApp() {
  const [showSplash, setShowSplash] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [staffAccess, setStaffAccess] = useState<StaffAccess>(NO_STAFF_ACCESS);

  const [activeSection, setActiveSection] = useState<NavSection>('apps');
  const [browseTab, setBrowseTab] = useState<BrowseTab>('for-you');
  const [chartSort, setChartSort] = useState<ChartSort>('popular');
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [cloudApps, setCloudApps] = useState<StoreApp[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [bookmarks, setBookmarks] = useState<UserBookmark[]>([]);
  const [downloads, setDownloads] = useState<UserDownload[]>([]);
  const [libraryOpen, setLibraryOpen] = useState(false);

  const [selectedApp, setSelectedApp] = useState<StoreApp | null>(null);
  const [adminEditApp, setAdminEditApp] = useState<StoreApp | null>(null);
  const [adminReleaseApp, setAdminReleaseApp] = useState<StoreApp | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('buildshelf-theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('buildshelf-theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage restrictions
    }
  }, [darkMode]);

  const showToast = useCallback((message: string) => setToast(message), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const access = await checkStaffAccess(currentUser);
        setStaffAccess(access);
        if (!access.isStaff) {
          setActiveSection((prev) => (prev === 'admin' ? 'apps' : prev));
        }
        syncUserProfile(currentUser).catch((err) => console.warn('Profile sync skipped:', err));
        fetchUserLibrary(currentUser.uid)
          .then((lib) => {
            setBookmarks(lib.bookmarks);
            setDownloads(lib.downloads);
          })
          .catch((err) => console.warn('Library fetch skipped:', err));
      } else {
        setStaffAccess(NO_STAFF_ACCESS);
        setActiveSection((prev) => (prev === 'admin' ? 'apps' : prev));
        setBookmarks([]);
        setDownloads([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshApps = useCallback(async () => {
    setLoadingApps(true);
    setLoadError('');
    try {
      const list = await fetchStoreApps(staffAccess.isStaff);
      setCloudApps(list);
    } catch (err) {
      console.warn('Failed to fetch cloud catalog:', err);
      setLoadError('Unable to reach the store right now. Please try again shortly.');
    } finally {
      setLoadingApps(false);
    }
  }, [staffAccess.isStaff]);

  useEffect(() => {
    if (!authReady) return;
    refreshApps();
  }, [authReady, refreshApps]);

  const hasCloudApps = cloudApps.length > 0;
  const displayApps = hasCloudApps ? cloudApps : SHOWCASE_APPS;
  const publicApps = useMemo(
    () => displayApps.filter((a) => a.status === 'published'),
    [displayApps]
  );

  const handleSelectSection = (section: NavSection) => {
    if (section === 'admin' && !staffAccess.isStaff) {
      setActiveSection('apps');
      return;
    }
    setActiveSection(section);
    if (section === 'apps' || section === 'games' || section === 'tools') {
      setBrowseTab('for-you');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in successfully.');
    } catch {
      showToast('Sign-in was not completed.');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setActiveSection('apps');
    showToast('Signed out.');
  };

  const handleRecordDownload = async (app: StoreApp) => {
    if (user && !app.isSamplePreview) {
      await recordUserDownload(app, user);
      setCloudApps((prev) =>
        prev.map((item) =>
          item.id === app.id ? { ...item, downloadCount: item.downloadCount + 1 } : item
        )
      );
      setSelectedApp((prev) =>
        prev && prev.id === app.id ? { ...prev, downloadCount: prev.downloadCount + 1 } : prev
      );
      fetchUserLibrary(user.uid)
        .then((lib) => {
          setBookmarks(lib.bookmarks);
          setDownloads(lib.downloads);
        })
        .catch(() => {});
    }
  };

  const handleQuickDownload = (app: StoreApp) => {
    if (isSafeDownloadUrl(app.downloadUrl)) {
      const a = document.createElement('a');
      a.href = app.downloadUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.download = app.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`Downloading ${app.fileName}`);
      handleRecordDownload(app);
    } else {
      triggerTextDownload(
        `${app.id}-v${app.currentVersion}-info.txt`,
        buildReleaseManifestText(app),
        'text/plain'
      );
      showToast(`Saved release info for ${app.title}.`);
      handleRecordDownload(app);
    }
  };

  const handleToggleBookmark = async (app: StoreApp) => {
    if (!user) {
      showToast('Sign in to save apps.');
      return;
    }
    const isSaved = bookmarks.some((b) => b.appId === app.id);
    try {
      await toggleBookmark(app, user, isSaved);
      const lib = await fetchUserLibrary(user.uid);
      setBookmarks(lib.bookmarks);
      setDownloads(lib.downloads);
      showToast(isSaved ? `Removed ${app.title} from saved apps.` : `Saved ${app.title}.`);
    } catch {
      showToast('Could not update saved apps.');
    }
  };

  const clearAdminIntent = useCallback(() => {
    setAdminEditApp(null);
    setAdminReleaseApp(null);
  }, []);

  const scopedApps = useMemo(() => {
    if (activeSection === 'games' || activeSection === 'tools') {
      return publicApps.filter((a) => a.category === activeSection);
    }
    return publicApps;
  }, [publicApps, activeSection]);

  const sortedCharts = useMemo(() => {
    const list = [...scopedApps];
    if (chartSort === 'newest') {
      return list.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
    }
    if (chartSort === 'lightweight') {
      return list.sort((a, b) => (a.fileSizeBytes || 0) - (b.fileSizeBytes || 0));
    }
    return list.sort((a, b) => b.downloadCount - a.downloadCount);
  }, [scopedApps, chartSort]);

  const sortedByNewest = useMemo(
    () => [...publicApps].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)),
    [publicApps]
  );

  const featuredSlides = useMemo(() => {
    const pool = activeSection === 'games' || activeSection === 'tools' ? scopedApps : publicApps;
    const featured = pool.filter((a) => a.featured);
    const rest = pool.filter((a) => !a.featured);
    return [...featured, ...rest].slice(0, 4);
  }, [activeSection, scopedApps, publicApps]);

  const suggestedForYou = useMemo(() => {
    return [...scopedApps].sort((a, b) => b.downloadCount - a.downloadCount).slice(0, 9);
  }, [scopedApps]);

  const handleCheckUpdates = async () => {
    setCheckingUpdates(true);
    await refreshApps();
    window.setTimeout(() => {
      setCheckingUpdates(false);
      showToast('You are viewing the latest releases.');
    }, 450);
  };

  const shelves: { title: string; icon: LucideIcon; apps: StoreApp[]; onSeeAll?: () => void }[] = useMemo(() => {
    if (activeSection === 'games') {
      const games = publicApps.filter((a) => a.category === 'games');
      return [
        { title: "Editors' Choice games", icon: Sparkles, apps: games },
        { title: 'Most played', icon: Flame, apps: [...games].sort((a, b) => b.downloadCount - a.downloadCount) },
        { title: 'Recently updated', icon: Clock, apps: [...games].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)) },
      ];
    }
    if (activeSection === 'tools') {
      const tools = publicApps.filter((a) => a.category === 'tools');
      return [
        { title: 'Essential tools', icon: Wrench, apps: tools },
        { title: 'Popular utilities', icon: Flame, apps: [...tools].sort((a, b) => b.downloadCount - a.downloadCount) },
        { title: 'Recently updated', icon: Clock, apps: [...tools].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)) },
      ];
    }

    const editors = publicApps.filter((a) => a.featured).concat(publicApps.filter((a) => !a.featured)).slice(0, 7);
    const commApps = publicApps.filter((a) => a.category === 'apps');
    const toolsShelf = publicApps.filter((a) => a.category === 'tools');
    const gamesShelf = publicApps.filter((a) => a.category === 'games');
    const recentShelf = [...publicApps].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)).slice(0, 7);

    return [
      { title: "Editors' Choice", icon: Sparkles, apps: editors },
      { title: 'Everyday apps', icon: Grid2x2, apps: commApps, onSeeAll: () => setBrowseTab('top-charts') },
      { title: 'Tools & utilities', icon: Wrench, apps: toolsShelf, onSeeAll: () => handleSelectSection('tools') },
      { title: 'Games', icon: Gamepad2, apps: gamesShelf, onSeeAll: () => handleSelectSection('games') },
      { title: 'Recently updated', icon: History, apps: recentShelf, onSeeAll: () => handleSelectSection('updates') },
    ];
  }, [activeSection, publicApps]);

  const categoryCards: { id: AppCategory; subtitle: string; items: StoreApp[] }[] = useMemo(
    () => [
      {
        id: 'apps',
        subtitle: CATEGORY_VISUALS.apps.subtitle,
        items: publicApps.filter((a) => a.category === 'apps'),
      },
      {
        id: 'tools',
        subtitle: CATEGORY_VISUALS.tools.subtitle,
        items: publicApps.filter((a) => a.category === 'tools'),
      },
      {
        id: 'games',
        subtitle: CATEGORY_VISUALS.games.subtitle,
        items: publicApps.filter((a) => a.category === 'games'),
      },
    ],
    [publicApps]
  );

  const isAdminView = activeSection === 'admin' && Boolean(user) && staffAccess.isStaff;
  const isBrowseSection =
    activeSection === 'apps' || activeSection === 'games' || activeSection === 'tools' || (activeSection === 'admin' && !isAdminView);

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0F1115] text-[#111318] dark:text-[#F1F3F6]">
      {showSplash && <SplashScreen onDone={() => setShowSplash(false)} />}

      <Header
        activeSection={isAdminView ? 'admin' : activeSection === 'admin' ? 'apps' : activeSection}
        onSelectSection={handleSelectSection}
        user={user}
        staffAccess={staffAccess}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onOpenLibrary={() => setLibraryOpen(true)}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((d) => !d)}
      />

      <main className="flex-1 md:pl-24 lg:pl-60 pb-28 md:pb-24">
        {isAdminView && user ? (
          <AdminStudio
            user={user}
            staffAccess={staffAccess}
            apps={displayApps}
            hasCloudApps={hasCloudApps}
            onRefresh={refreshApps}
            onNotify={showToast}
            initialEditApp={adminEditApp}
            initialReleaseApp={adminReleaseApp}
            onClearInitialIntent={clearAdminIntent}
          />
        ) : activeSection === 'updates' ? (
          <div className="max-w-4xl mx-auto px-2 sm:px-6 lg:px-8 pt-2 space-y-2">
            <div className="mx-2 px-4 py-3.5 rounded-2xl bg-[#F7F8FA] dark:bg-[#15181F] border border-slate-200/70 dark:border-zinc-800 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-[#111318] dark:text-white">
                  Latest releases
                </p>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Sorted by newest version date
                </p>
              </div>
              <button
                type="button"
                disabled={checkingUpdates}
                onClick={handleCheckUpdates}
                className="shrink-0 min-h-[38px] px-4 rounded-full bg-white dark:bg-[#1E232D] border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-[#111318] dark:text-zinc-100 hover:border-[#D91E18]/50 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdates ? 'animate-spin text-[#D91E18]' : ''}`} />
                {checkingUpdates ? 'Checking...' : 'Check updates'}
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
              {sortedByNewest.map((app) => (
                <AppUpdateRow
                  key={app.id}
                  app={app}
                  onOpen={(item) => setSelectedApp(item)}
                  onQuickDownload={handleQuickDownload}
                />
              ))}
            </div>
          </div>
        ) : (
          <div>
            {isBrowseSection && (
              <div className="sticky top-14 sm:top-16 z-20 bg-white/95 dark:bg-[#0F1115]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-zinc-800/80">
                <div className="grid grid-cols-3 sm:flex sm:gap-10 px-2 sm:px-6 lg:px-8 max-w-7xl">
                  {(
                    [
                      { id: 'for-you', label: 'For you' },
                      { id: 'top-charts', label: 'Top charts' },
                      { id: 'categories', label: 'Categories' },
                    ] as const
                  ).map((tab) => {
                    const active = browseTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setBrowseTab(tab.id)}
                        className={`relative py-3.5 text-sm font-semibold text-center whitespace-nowrap transition-colors ${
                          active
                            ? 'text-[#D91E18] dark:text-[#FF8A85]'
                            : 'text-slate-600 dark:text-zinc-400 hover:text-[#111318] dark:hover:text-zinc-100'
                        }`}
                      >
                        {tab.label}
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-14 sm:w-full h-[3px] rounded-t-full bg-[#D91E18] dark:bg-[#FF8A85]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {loadError && (
              <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 px-4 py-3 rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 text-sm text-amber-800 dark:text-amber-200">
                {loadError}
              </div>
            )}

            {loadingApps && !hasCloudApps ? (
              <div className="p-4 sm:p-6 lg:p-8 space-y-8 max-w-7xl">
                <div className="h-36 rounded-3xl bg-slate-100 dark:bg-zinc-800 animate-pulse" />
                {Array.from({ length: 2 }).map((_, row) => (
                  <div key={row} className="space-y-3">
                    <div className="h-5 w-44 rounded bg-slate-100 dark:bg-zinc-800 animate-pulse" />
                    <div className="flex gap-4 overflow-hidden">
                      {Array.from({ length: 6 }).map((__, col) => (
                        <div key={col} className="w-[78px] sm:w-[92px] shrink-0 space-y-2">
                          <div className="aspect-square rounded-[24%] bg-slate-100 dark:bg-zinc-800 animate-pulse" />
                          <div className="h-3 w-full rounded bg-slate-100 dark:bg-zinc-800 animate-pulse" />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : browseTab === 'for-you' ? (
              <div className="py-5 sm:py-7 space-y-7 sm:space-y-9 max-w-7xl">
                {featuredSlides.length > 0 && (
                  <AppCarouselBanner
                    apps={featuredSlides}
                    onOpen={(item) => setSelectedApp(item)}
                    onQuickDownload={handleQuickDownload}
                  />
                )}

                {/* Quick App Store Category Bar */}
                {activeSection === 'apps' && (
                  <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-8">
                    {(
                      [
                        { id: 'apps', label: 'Apps', onClick: () => setBrowseTab('categories'), icon: Grid2x2, tint: 'bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#B31410] dark:text-[#FF8A85]' },
                        { id: 'tools', label: 'Tools', onClick: () => handleSelectSection('tools'), icon: Wrench, tint: 'bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200' },
                        { id: 'games', label: 'Games', onClick: () => handleSelectSection('games'), icon: Gamepad2, tint: 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300' },
                        { id: 'charts', label: 'Top Charts', onClick: () => setBrowseTab('top-charts'), icon: Trophy, tint: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300' },
                        { id: 'updates', label: 'Updates', onClick: () => handleSelectSection('updates'), icon: History, tint: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' },
                      ]
                    ).map((shortcut) => {
                      const SIcon = shortcut.icon;
                      return (
                        <button
                          key={shortcut.id}
                          type="button"
                          onClick={shortcut.onClick}
                          className="shrink-0 inline-flex items-center gap-2 pl-2 pr-4 py-2 rounded-2xl bg-[#F7F8FA] dark:bg-[#15181F] border border-slate-200/80 dark:border-zinc-800 hover:border-[#D91E18]/40 text-xs sm:text-sm font-semibold text-[#111318] dark:text-zinc-100 transition-colors"
                        >
                          <span className={`w-7 h-7 rounded-xl flex items-center justify-center ${shortcut.tint}`}>
                            <SIcon className="w-4 h-4" strokeWidth={2.2} />
                          </span>
                          {shortcut.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Signature Google Play 3-row grouped shelf */}
                <AppGroupedShelf
                  title={
                    activeSection === 'games'
                      ? 'Recommended games'
                      : activeSection === 'tools'
                      ? 'Top utilities'
                      : 'Suggested for you'
                  }
                  icon={Trophy}
                  apps={suggestedForYou}
                  onOpenApp={(item) => setSelectedApp(item)}
                  onQuickDownload={handleQuickDownload}
                  onSeeAll={() => setBrowseTab('top-charts')}
                />

                {shelves.map((shelf) => (
                  <AppShelf
                    key={shelf.title}
                    title={shelf.title}
                    icon={shelf.icon}
                    apps={shelf.apps}
                    onOpenApp={(item) => setSelectedApp(item)}
                    onSeeAll={shelf.onSeeAll || (() => setBrowseTab('top-charts'))}
                  />
                ))}
              </div>
            ) : browseTab === 'top-charts' ? (
              <div className="max-w-5xl px-2 sm:px-6 lg:px-8 py-4 space-y-3">
                <div className="px-2 flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: 'popular', label: 'Most downloaded' },
                      { id: 'newest', label: 'Newest updates' },
                      { id: 'lightweight', label: 'Smallest size' },
                    ] as const
                  ).map((opt) => {
                    const active = chartSort === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setChartSort(opt.id)}
                        className={`shrink-0 px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#D91E18] text-white'
                            : 'bg-[#F7F8FA] dark:bg-[#15181F] text-slate-600 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-800 hover:border-[#D91E18]/40'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {sortedCharts.map((app, index) => (
                    <AppChartRow
                      key={app.id}
                      app={app}
                      rank={index + 1}
                      onOpen={(item) => setSelectedApp(item)}
                      onQuickDownload={handleQuickDownload}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="max-w-5xl px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {categoryCards.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectSection(cat.id)}
                    className="group p-5 rounded-3xl bg-[#F7F8FA] dark:bg-[#15181F] border border-slate-200/80 dark:border-zinc-800 text-left hover:border-[#D91E18]/50 hover:shadow-[0_8px_24px_rgba(15,23,42,0.06)] transition-all"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <CategoryIconBadge category={cat.id} size="lg" />
                      <span className="w-8 h-8 rounded-full bg-white dark:bg-[#1E232D] border border-slate-200/70 dark:border-zinc-700 flex items-center justify-center text-[#D91E18] dark:text-[#FF8A85] transition-transform group-hover:translate-x-0.5">
                        <ChevronRight className="w-4 h-4" strokeWidth={2.4} />
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-lg font-bold text-[#111318] dark:text-white">
                      {CATEGORY_LABELS[cat.id]}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                      {cat.subtitle}
                    </p>
                    <div className="mt-4 flex items-center gap-2.5">
                      {cat.items.slice(0, 4).map((item) => (
                        <AppIconTile
                          key={item.id}
                          title={item.title}
                          category={item.category}
                          coverUrl={item.coverUrl}
                          coverPreset={item.coverPreset}
                          sizeClass="w-11 h-11"
                        />
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Floating Rounded-Square Search FAB */}
      {!isAdminView && (
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Search apps"
          title="Search"
          className="fixed bottom-[88px] md:bottom-7 right-4 sm:right-6 z-30 w-14 h-14 rounded-2xl bg-[#D91E18] hover:bg-[#B31410] text-white shadow-[0_6px_18px_rgba(217,30,24,0.34)] hover:scale-[1.03] active:scale-[0.97] flex items-center justify-center transition-all"
        >
          <Search className="w-6 h-6" strokeWidth={2.2} />
        </button>
      )}

      <SearchOverlay
        open={searchOpen}
        query={searchQuery}
        onChangeQuery={setSearchQuery}
        onClose={() => setSearchOpen(false)}
        apps={publicApps}
        onOpenApp={(item) => setSelectedApp(item)}
        onQuickDownload={handleQuickDownload}
      />

      {selectedApp && (
        <AppDetailModal
          app={selectedApp}
          relatedApps={publicApps.filter(
            (a) => a.category === selectedApp.category && a.id !== selectedApp.id
          )}
          onSelectApp={(item) => setSelectedApp(item)}
          onClose={() => setSelectedApp(null)}
          onDownload={handleRecordDownload}
          isBookmarked={bookmarks.some((b) => b.appId === selectedApp.id)}
          onToggleBookmark={handleToggleBookmark}
          isSignedIn={Boolean(user)}
          isAdmin={staffAccess.isStaff}
          onEditApp={(app) => {
            setSelectedApp(null);
            setAdminEditApp(app);
            setActiveSection('admin');
          }}
          onNewRelease={(app) => {
            setSelectedApp(null);
            setAdminReleaseApp(app);
            setActiveSection('admin');
          }}
          onNotify={showToast}
        />
      )}

      <LibraryDrawer
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        bookmarks={bookmarks}
        downloads={downloads}
        apps={displayApps}
        onOpenApp={(app) => setSelectedApp(app)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-full bg-[#111318] dark:bg-zinc-100 text-white dark:text-[#111318] text-sm font-medium shadow-lg animate-toast-up max-w-[90vw] text-center"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BuildShelfApp />
    </ErrorBoundary>
  );
}
