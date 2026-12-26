import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ChevronRight,
  Clock,
  Feather,
  Flame,
  Gamepad2,
  Gem,
  Grid2x2,
  History,
  Search,
  Shapes,
  Sparkles,
  TrendingUp,
  Trophy,
  WifiOff,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { auth, getReadableErrorMessage, signInWithGoogle, signOutUser } from './firebase.ts';
import {
  CATEGORY_LABELS,
  DIAMONDS_PER_DOWNLOAD,
  type AppCategory,
  type DiamondClaim,
  type StaffAccess,
  type StoreApp,
  type UserBookmark,
  type UserDownload,
} from './types.ts';
import { SHOWCASE_APPS } from './data/showcaseCatalog.ts';
import {
  awardDownloadDiamonds,
  checkStaffAccess,
  fetchStoreApps,
  fetchUserDiamonds,
  fetchUserLibrary,
  recordUserDownload,
  syncUserProfile,
  toggleBookmark,
} from './services/storeService.ts';
import {
  awardGuestDiamonds,
  buildDiamondClaimId,
  loadGuestDiamonds,
} from './utils/diamonds.ts';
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
} from './components/AppCard.tsx';
import { AppIconTile } from './components/AppIconTile.tsx';
import { CATEGORY_VISUALS, CategoryIconBadge } from './components/StoreIcons.tsx';
import { AppDetailModal } from './components/AppDetailModal.tsx';
import { LibraryDrawer } from './components/LibraryDrawer.tsx';
import { SearchOverlay } from './components/SearchOverlay.tsx';
import { AdminStudio } from './components/AdminStudio.tsx';
import { UpdatesPanel } from './components/UpdatesPanel.tsx';
import { StoreVersionModal } from './components/StoreVersionModal.tsx';
import { useLanguage } from './i18n.tsx';
import {
  clearDeviceScanStorage,
  evaluateDeviceUpdates,
  getAppPackageName,
  loadInstalledApps,
  loadLastScanTime,
  mergeScannedApps,
  parseSyncAppsFromHash,
  saveInstalledApps,
  saveLastScanTime,
  upsertInstalledApp,
  type InstalledDeviceApp,
  type ParsedPhoneApp,
} from './utils/deviceUpdates.ts';
import {
  NATIVE_INSTALLED_APPS_EVENT,
  normalizeInstalledAppsMap,
  requestNativeInstalledApps,
  type InstalledAppsMap,
} from './utils/nativeInstalledApps.ts';

type BrowseTab = 'for-you' | 'top-charts' | 'categories';
type ChartSort = 'popular' | 'newest' | 'lightweight';

const NO_STAFF_ACCESS: StaffAccess = {
  isStaff: false,
  isFullAdmin: false,
  isOwner: false,
  role: null,
};

function BuildShelfApp() {
  const { t } = useLanguage();
  const [showSplash, setShowSplash] = useState(true);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [versionOpen, setVersionOpen] = useState(false);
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

  const [diamonds, setDiamonds] = useState<number>(() => loadGuestDiamonds().diamonds);
  const [totalEarned, setTotalEarned] = useState<number>(() => loadGuestDiamonds().totalEarned);
  const [downloadsRewarded, setDownloadsRewarded] = useState<number>(
    () => loadGuestDiamonds().downloadsRewarded
  );
  const [diamondClaims, setDiamondClaims] = useState<DiamondClaim[]>(
    () => loadGuestDiamonds().claims
  );
  const [diamondPulse, setDiamondPulse] = useState(0);

  const [selectedApp, setSelectedApp] = useState<StoreApp | null>(null);
  const [adminEditApp, setAdminEditApp] = useState<StoreApp | null>(null);
  const [adminReleaseApp, setAdminReleaseApp] = useState<StoreApp | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [installedApps, setInstalledApps] = useState<InstalledDeviceApp[]>(() =>
    loadInstalledApps()
  );
  const installedAppsRef = useRef<InstalledDeviceApp[]>(installedApps);
  installedAppsRef.current = installedApps;
  const authGenRef = useRef(0);
  const [lastScanTime, setLastScanTime] = useState<string | null>(() => loadLastScanTime());
  const [hashHandled, setHashHandled] = useState(false);
  const [nativeInstalledMap, setNativeInstalledMap] = useState<InstalledAppsMap>({});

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
    const timer = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      const gen = ++authGenRef.current;
      setUser(currentUser);
      if (currentUser) {
        const access = await checkStaffAccess(currentUser);
        if (gen !== authGenRef.current) return;
        setStaffAccess(access);
        if (!access.isStaff) {
          setActiveSection((prev) => (prev === 'admin' ? 'apps' : prev));
        }
        syncUserProfile(currentUser).catch((err) => console.warn('Profile sync skipped:', err));
        fetchUserLibrary(currentUser.uid)
          .then((lib) => {
            if (gen !== authGenRef.current) return;
            setBookmarks(lib.bookmarks);
            setDownloads(lib.downloads);
          })
          .catch((err) => console.warn('Library fetch skipped:', err));
        fetchUserDiamonds(currentUser.uid)
          .then((rewards) => {
            if (gen !== authGenRef.current) return;
            setDiamonds(rewards.summary?.diamonds ?? 0);
            setTotalEarned(rewards.summary?.totalEarned ?? 0);
            setDownloadsRewarded(rewards.summary?.downloadsRewarded ?? 0);
            setDiamondClaims(rewards.claims);
          })
          .catch((err) => console.warn('Diamonds fetch skipped:', err));
      } else {
        setStaffAccess(NO_STAFF_ACCESS);
        setActiveSection((prev) => (prev === 'admin' ? 'apps' : prev));
        setBookmarks([]);
        setDownloads([]);
        const guest = loadGuestDiamonds();
        setDiamonds(guest.diamonds);
        setTotalEarned(guest.totalEarned);
        setDownloadsRewarded(guest.downloadsRewarded);
        setDiamondClaims(guest.claims);
      }
      if (gen === authGenRef.current) setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshApps = useCallback(async (): Promise<StoreApp[]> => {
    setLoadingApps(true);
    setLoadError('');
    try {
      const list = await fetchStoreApps(staffAccess.isStaff);
      setCloudApps(list);
      return list;
    } catch (err) {
      console.warn('Failed to fetch cloud catalog:', err);
      setLoadError('Unable to reach the store right now. Please try again shortly.');
      return [];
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

  const deviceEvaluation = useMemo(
    () => evaluateDeviceUpdates(publicApps, installedApps),
    [publicApps, installedApps]
  );

  // Sync installed-app map from Android WebView bridge (`window.BuildShelfNative`) if present
  useEffect(() => {
    const packageNames = publicApps.map(getAppPackageName);
    const runScan = () => {
      const immediate = requestNativeInstalledApps(packageNames);
      if (Object.keys(immediate).length > 0) {
        setNativeInstalledMap((prev) => ({ ...prev, ...immediate }));
      }
    };
    const onNativeResult = (event: Event) => {
      const custom = event as CustomEvent<unknown>;
      const map = normalizeInstalledAppsMap(custom.detail);
      if (Object.keys(map).length > 0) {
        setNativeInstalledMap((prev) => ({ ...prev, ...map }));
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') runScan();
    };

    window.addEventListener(NATIVE_INSTALLED_APPS_EVENT, onNativeResult);
    document.addEventListener('visibilitychange', onVisibility);
    runScan();

    return () => {
      window.removeEventListener(NATIVE_INSTALLED_APPS_EVENT, onNativeResult);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [publicApps]);

  // Automatically import phone scan payload when opened via #sync-apps=<base64url> link
  useEffect(() => {
    if (hashHandled || !authReady || (loadingApps && !hasCloudApps)) return;
    const scanned = parseSyncAppsFromHash(window.location.hash);
    setHashHandled(true);
    if (!scanned) return;

    const now = new Date().toISOString();
    const { nextList, matchedCount, updatedCount } = mergeScannedApps(
      installedAppsRef.current,
      scanned,
      publicApps
    );
    setInstalledApps(nextList);
    installedAppsRef.current = nextList;
    saveInstalledApps(nextList);
    saveLastScanTime(now);
    setLastScanTime(now);
    setActiveSection('updates');
    if (updatedCount > 0) {
      showToast(
        `Detected ${updatedCount} update${updatedCount === 1 ? '' : 's'} from your phone scan.`
      );
    } else if (matchedCount > 0) {
      showToast(`Synced ${matchedCount} app${matchedCount === 1 ? '' : 's'} — all up to date.`);
    } else {
      showToast(`Imported ${scanned.length} app${scanned.length === 1 ? '' : 's'} from scan.`);
    }

    try {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`
      );
    } catch {
      // Ignore history restrictions
    }
  }, [hashHandled, authReady, loadingApps, hasCloudApps, publicApps, showToast]);

  const handleSelectSection = useCallback(
    (section: NavSection) => {
      if (section === 'admin' && !staffAccess.isStaff) {
        setActiveSection('apps');
        return;
      }
      setActiveSection(section);
      if (section === 'apps' || section === 'games' || section === 'tools') {
        setBrowseTab('for-you');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [staffAccess.isStaff]
  );

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in successfully.');
    } catch (err) {
      showToast(getReadableErrorMessage(err, 'Sign-in was not completed.'));
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      setActiveSection('apps');
      showToast('Signed out.');
    } catch (err) {
      showToast(getReadableErrorMessage(err, 'Could not sign out. Please try again.'));
    }
  };

  const handleRecordDownload = async (app: StoreApp, targetVersion?: string) => {
    // Track installed version locally so future store updates trigger the Updates badge
    const ver = targetVersion || app.currentVersion;
    setInstalledApps((prev) => {
      const next = upsertInstalledApp(prev, {
        packageName: getAppPackageName(app),
        version: ver,
        appId: app.id,
        source: 'download',
      });
      saveInstalledApps(next);
      return next;
    });

    // Award +25 Diamonds once per unique appId + version
    if (user && user.emailVerified) {
      const claimPromise = awardDownloadDiamonds(app, ver, user);
      const gen = authGenRef.current;
      claimPromise
        .then((res) => {
          if (!res.awarded || gen !== authGenRef.current) return;
          setDiamonds(res.diamonds);
          setTotalEarned((prev) => prev + DIAMONDS_PER_DOWNLOAD);
          setDownloadsRewarded((prev) => prev + 1);
          setDiamondClaims((prev) => {
            if (prev.some((c) => c.id === res.claimId)) return prev;
            const entry: DiamondClaim = {
              id: res.claimId,
              userId: user.uid,
              appId: app.id,
              appTitle: app.title,
              version: ver,
              amount: DIAMONDS_PER_DOWNLOAD,
              claimedAt: new Date().toISOString(),
            };
            return [entry, ...prev].slice(0, 60);
          });
          setDiamondPulse((p) => p + 1);
          showToast(`+${DIAMONDS_PER_DOWNLOAD} ${t.diamonds} · ${app.title}`);
        })
        .catch(() => {});
    } else if (!user) {
      const { state, awarded } = awardGuestDiamonds(app.id, app.title, ver);
      if (awarded) {
        setDiamonds(state.diamonds);
        setTotalEarned(state.totalEarned);
        setDownloadsRewarded(state.downloadsRewarded);
        setDiamondClaims(state.claims);
        setDiamondPulse((p) => p + 1);
        showToast(`+${DIAMONDS_PER_DOWNLOAD} ${t.diamonds} · ${app.title}`);
      }
    }

    if (user && !app.isSamplePreview) {
      const recorded = await recordUserDownload(app, user);
      if (recorded) {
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
    }
  };

  const handleQuickDownload = (app: StoreApp) => {
    if (nativeInstalledMap[getAppPackageName(app)]) {
      showToast(`${app.title} is installed on this device.`);
      return;
    }
    if (!isOnline && isSafeDownloadUrl(app.downloadUrl)) {
      showToast(t.downloadFailed);
      return;
    }
    try {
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
    } catch {
      showToast(t.downloadFailed);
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
    const freshList = await refreshApps();
    const freshPublic = (freshList.length > 0 ? freshList : SHOWCASE_APPS).filter(
      (a) => a.status === 'published'
    );
    const freshEval = evaluateDeviceUpdates(freshPublic, installedAppsRef.current);
    setCheckingUpdates(false);
    const count = freshEval.updatesAvailable.length;
    showToast(
      count > 0
        ? `${count} update${count === 1 ? '' : 's'} available for your phone.`
        : 'You are viewing the latest releases.'
    );
  };

  const handleImportScan = useCallback(
    (parsed: ParsedPhoneApp[]) => {
      const now = new Date().toISOString();
      const { nextList, matchedCount, updatedCount } = mergeScannedApps(
        installedAppsRef.current,
        parsed,
        publicApps
      );
      installedAppsRef.current = nextList;
      setInstalledApps(nextList);
      saveInstalledApps(nextList);
      setLastScanTime(now);
      saveLastScanTime(now);
      if (updatedCount > 0) {
        showToast(
          `Found ${updatedCount} newer version${updatedCount === 1 ? '' : 's'} available.`
        );
      } else if (matchedCount > 0) {
        showToast(`Matched ${matchedCount} app${matchedCount === 1 ? '' : 's'} — all up to date.`);
      } else {
        showToast(`Saved ${parsed.length} scanned app${parsed.length === 1 ? '' : 's'}.`);
      }
    },
    [publicApps, showToast]
  );

  const handleTrackManual = useCallback(
    (app: StoreApp, version: string) => {
      const now = new Date().toISOString();
      setInstalledApps((prev) => {
        const next = upsertInstalledApp(prev, {
          packageName: getAppPackageName(app),
          version,
          appId: app.id,
          source: 'manual',
          detectedAt: now,
        });
        saveInstalledApps(next);
        return next;
      });
      setLastScanTime(now);
      saveLastScanTime(now);
      showToast(`Tracking ${app.title} v${version}.`);
    },
    [showToast]
  );

  const handleRemoveInstalled = useCallback(
    (packageName: string, appId?: string) => {
      const key = packageName.toLowerCase();
      setInstalledApps((prev) => {
        const next = prev.filter(
          (item) => item.packageName.toLowerCase() !== key && (!appId || item.appId !== appId)
        );
        saveInstalledApps(next);
        return next;
      });
      showToast('Removed from device list.');
    },
    [showToast]
  );

  const handleClearAllInstalled = useCallback(() => {
    setInstalledApps([]);
    setLastScanTime(null);
    clearDeviceScanStorage();
    showToast('Cleared detected device apps.');
  }, [showToast]);

  const shelves: { title: string; icon: LucideIcon; apps: StoreApp[]; onSeeAll?: () => void }[] = useMemo(() => {
    if (activeSection === 'games') {
      const games = publicApps.filter((a) => a.category === 'games');
      return [
        { title: t.editorsChoice, icon: Sparkles, apps: games },
        { title: t.mostPlayed, icon: Flame, apps: [...games].sort((a, b) => b.downloadCount - a.downloadCount) },
        { title: t.recentlyUpdated, icon: Clock, apps: [...games].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)) },
      ];
    }
    if (activeSection === 'tools') {
      const tools = publicApps.filter((a) => a.category === 'tools');
      return [
        { title: t.essentialTools, icon: Wrench, apps: tools },
        { title: t.popularUtilities, icon: Flame, apps: [...tools].sort((a, b) => b.downloadCount - a.downloadCount) },
        { title: t.recentlyUpdated, icon: Clock, apps: [...tools].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)) },
      ];
    }

    const editors = publicApps.filter((a) => a.featured).concat(publicApps.filter((a) => !a.featured)).slice(0, 7);
    const commApps = publicApps.filter((a) => a.category === 'apps');
    const toolsShelf = publicApps.filter((a) => a.category === 'tools');
    const gamesShelf = publicApps.filter((a) => a.category === 'games');
    const recentShelf = [...publicApps].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)).slice(0, 7);

    return [
      { title: t.editorsChoice, icon: Sparkles, apps: editors },
      { title: t.everydayApps, icon: Grid2x2, apps: commApps, onSeeAll: () => setBrowseTab('top-charts') },
      { title: t.toolsAndUtilities, icon: Wrench, apps: toolsShelf, onSeeAll: () => handleSelectSection('tools') },
      { title: t.games, icon: Gamepad2, apps: gamesShelf, onSeeAll: () => handleSelectSection('games') },
      { title: t.recentlyUpdated, icon: History, apps: recentShelf, onSeeAll: () => handleSelectSection('updates') },
    ];
  }, [activeSection, publicApps, handleSelectSection, t]);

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
    <div className="min-h-screen flex flex-col bg-[var(--md-surface)] text-[var(--md-on-surface)] transition-colors duration-200">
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
        updateCount={deviceEvaluation.updatesAvailable.length}
        onOpenVersion={() => setVersionOpen(true)}
        diamonds={diamonds}
        diamondPulse={diamondPulse}
      />

      <main className="flex-1 md:ps-24 lg:ps-64 pb-28 md:pb-24">
        {!isOnline && (
          <div
            role="status"
            className="mx-3 sm:mx-6 lg:mx-8 mt-3 px-4 py-3 rounded-2xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div className="min-w-0">
                <p className="text-xs font-bold">{t.offlineBanner}</p>
                <p className="text-[11px] opacity-85 mt-0.5">{t.offlineSub}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => refreshApps()}
              className="shrink-0 px-3 py-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
            >
              {t.retry}
            </button>
          </div>
        )}
        {isAdminView && user ? (
          <AdminStudio
            user={user}
            staffAccess={staffAccess}
            apps={displayApps}
            hasCloudApps={hasCloudApps}
            onRefresh={async () => {
              await refreshApps();
            }}
            onNotify={showToast}
            initialEditApp={adminEditApp}
            initialReleaseApp={adminReleaseApp}
            onClearInitialIntent={clearAdminIntent}
          />
        ) : activeSection === 'updates' ? (
          <UpdatesPanel
            catalogApps={sortedByNewest}
            installedApps={installedApps}
            evaluation={deviceEvaluation}
            lastScanTime={lastScanTime}
            checkingUpdates={checkingUpdates}
            onCheckUpdates={handleCheckUpdates}
            onImportScan={handleImportScan}
            onTrackManual={handleTrackManual}
            onRemoveInstalled={handleRemoveInstalled}
            onClearAllInstalled={handleClearAllInstalled}
            onOpenApp={(item) => setSelectedApp(item)}
            onQuickDownload={handleQuickDownload}
            onNotify={showToast}
          />
        ) : (
          <div>
            {isBrowseSection && (
              <div className="sticky top-14 sm:top-16 z-20 bg-[var(--md-surface)]/95 backdrop-blur-md border-b border-[var(--md-outline-variant)]/35">
                <div className="grid grid-cols-3 sm:flex sm:gap-10 px-2 sm:px-6 lg:px-8 max-w-7xl">
                  {(
                    [
                      { id: 'for-you', label: t.forYou, icon: Sparkles },
                      { id: 'top-charts', label: t.topCharts, icon: TrendingUp },
                      { id: 'categories', label: t.categories, icon: Shapes },
                    ] as const
                  ).map((tab) => {
                    const TabIcon = tab.icon;
                    const active = browseTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setBrowseTab(tab.id)}
                        className={`relative py-3.5 text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                          active
                            ? 'text-[var(--md-primary)]'
                            : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                        }`}
                      >
                        <TabIcon className="w-4 h-4 shrink-0" strokeWidth={active ? 2.3 : 1.9} />
                        {tab.label}
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-16 sm:w-full h-[3px] rounded-t-full bg-[var(--md-primary)]"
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
                <div className="h-36 rounded-[28px] bg-[var(--md-surface-container)] animate-pulse" />
                {Array.from({ length: 2 }).map((_, row) => (
                  <div key={row} className="space-y-3">
                    <div className="h-5 w-44 rounded bg-[var(--md-surface-container)] animate-pulse" />
                    <div className="flex gap-4 overflow-hidden">
                      {Array.from({ length: 6 }).map((__, col) => (
                        <div key={col} className="w-[78px] sm:w-[92px] shrink-0 space-y-2">
                          <div className="aspect-square rounded-[24%] bg-[var(--md-surface-container)] animate-pulse" />
                          <div className="h-3 w-full rounded bg-[var(--md-surface-container)] animate-pulse" />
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
                    installedMap={nativeInstalledMap}
                  />
                )}

                {/* Quick App Store Category Bar */}
                {activeSection === 'apps' && (
                  <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-8">
                    {(
                      [
                        { id: 'apps', label: t.apps, onClick: () => setBrowseTab('categories'), icon: Grid2x2, tint: 'bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#B31410] dark:text-[#FF8A85]' },
                        { id: 'tools', label: t.tools, onClick: () => handleSelectSection('tools'), icon: Wrench, tint: 'bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200' },
                        { id: 'games', label: t.games, onClick: () => handleSelectSection('games'), icon: Gamepad2, tint: 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300' },
                        { id: 'charts', label: t.topCharts, onClick: () => setBrowseTab('top-charts'), icon: Trophy, tint: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300' },
                        { id: 'updates', label: t.updates, onClick: () => handleSelectSection('updates'), icon: History, tint: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' },
                      ]
                    ).map((shortcut) => {
                      const SIcon = shortcut.icon;
                      const updateBadge =
                        shortcut.id === 'updates' && deviceEvaluation.updatesAvailable.length > 0
                          ? deviceEvaluation.updatesAvailable.length
                          : 0;
                      return (
                        <button
                          key={shortcut.id}
                          type="button"
                          onClick={shortcut.onClick}
                          className="shrink-0 inline-flex items-center gap-2 ps-2 pe-4 py-2 rounded-2xl bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-xs sm:text-sm font-semibold text-[var(--md-on-surface)] transition-colors"
                        >
                          <span className={`w-7 h-7 rounded-xl flex items-center justify-center ${shortcut.tint}`}>
                            <SIcon className="w-4 h-4" strokeWidth={2.2} />
                          </span>
                          <span>{shortcut.label}</span>
                          {updateBadge > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[10px] font-bold flex items-center justify-center tabular-nums">
                              {updateBadge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Signature Google Play 3-row grouped shelf */}
                <AppGroupedShelf
                  title={
                    activeSection === 'games'
                      ? t.recommendedGames
                      : activeSection === 'tools'
                      ? t.topUtilities
                      : t.suggestedForYou
                  }
                  icon={Trophy}
                  apps={suggestedForYou}
                  onOpenApp={(item) => setSelectedApp(item)}
                  onQuickDownload={handleQuickDownload}
                  onSeeAll={() => setBrowseTab('top-charts')}
                  installedMap={nativeInstalledMap}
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
                      { id: 'popular', label: t.mostDownloaded, icon: Flame },
                      { id: 'newest', label: t.newestUpdates, icon: Clock },
                      { id: 'lightweight', label: t.smallestSize, icon: Feather },
                    ] as const
                  ).map((opt) => {
                    const OptIcon = opt.icon;
                    const active = chartSort === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setChartSort(opt.id)}
                        className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                            : 'bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)]'
                        }`}
                      >
                        <OptIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2.5 px-2">
                  {sortedCharts.map((app, index) => (
                    <AppChartRow
                      key={app.id}
                      app={app}
                      rank={index + 1}
                      onOpen={(item) => setSelectedApp(item)}
                      onQuickDownload={handleQuickDownload}
                      isInstalled={Boolean(nativeInstalledMap[getAppPackageName(app)])}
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
                    className="group p-5 rounded-[28px] bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-left transition-colors duration-200"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <CategoryIconBadge category={cat.id} size="lg" />
                      <span className="w-8 h-8 rounded-full bg-[var(--md-surface-container-lowest)] flex items-center justify-center text-[var(--md-primary)] transition-transform group-hover:translate-x-0.5">
                        <ChevronRight className="w-4 h-4" strokeWidth={2.4} />
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-lg font-bold text-[var(--md-on-surface)]">
                      {CATEGORY_LABELS[cat.id]}
                    </h3>
                    <p className="mt-1 text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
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

      {/* Material Design 3 Search FAB */}
      {!isAdminView && (
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label={t.searchApps}
          title={t.searchApps}
          className="fixed bottom-[88px] md:bottom-7 end-4 sm:end-6 z-30 w-14 h-14 rounded-[16px] bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] shadow-[0_6px_18px_rgba(0,0,0,0.16)] hover:brightness-95 active:scale-[0.96] flex items-center justify-center transition-all"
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
          onDownload={(app, rel) => handleRecordDownload(app, rel?.version)}
          isBookmarked={bookmarks.some((b) => b.appId === selectedApp.id)}
          onToggleBookmark={handleToggleBookmark}
          isSignedIn={Boolean(user)}
          isAdmin={staffAccess.isStaff}
          deviceMatch={deviceEvaluation.byAppId[selectedApp.id]}
          isOnline={isOnline}
          diamondClaimed={diamondClaims.some(
            (c) => c.id === buildDiamondClaimId(selectedApp.id, selectedApp.currentVersion)
          )}
          isInstalled={Boolean(nativeInstalledMap[getAppPackageName(selectedApp)])}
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
        diamonds={diamonds}
        totalEarned={totalEarned}
        downloadsRewarded={downloadsRewarded}
        diamondClaims={diamondClaims}
        isSignedIn={Boolean(user)}
        onSignIn={handleSignIn}
      />

      <StoreVersionModal
        open={versionOpen}
        onClose={() => setVersionOpen(false)}
        isOnline={isOnline}
        onNotify={showToast}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl bg-[var(--md-inverse-surface)] text-[var(--md-inverse-on-surface)] text-sm font-medium shadow-lg animate-toast-up max-w-[90vw] inline-flex items-center gap-2 text-center"
        >
          {toast.startsWith('+') && (
            <Gem className="w-4 h-4 shrink-0 text-[#84CFFF]" strokeWidth={2.3} />
          )}
          <span>{toast}</span>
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
