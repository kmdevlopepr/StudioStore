import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Bell,
  Bookmark,
  Clock,
  Code2,
  Crown,
  Feather,
  Flame,
  Gamepad2,
  Gem,
  Grid2x2,
  History,
  Megaphone,
  PackageSearch,
  Shapes,
  Sparkles,
  TrendingUp,
  Trophy,
  Wifi,
  WifiOff,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import { getReadableErrorMessage } from './utils/errors.ts';
import {
  DEFAULT_STORE_CONFIG,
  STUDIO_PASS_DIAMOND_PRICE,
  STUDIO_PASS_MONTHLY_GIFT,
  type DeveloperProfile,
  type DiamondClaim,
  type DiamondRankEntry,
  type DownloadRecord,
  type PendingWifiDownload,
  type PreRegistration,
  type StaffAccess,
  type StoreApp,
  type StoreConfig,
  type StoreOfferItem,
  type StoreUser,
  type UserBookmark,
  type UserDownload,
  type UserOfferState,
  type UserSettings,
} from './types.ts';
import {
  awardDownloadDiamonds,
  checkStaffAccess,
  claimDailyDiamonds,
  claimOfferReward,
  claimStudioPassMonthlyGift,
  fetchAllDeveloperProfiles,
  fetchAppReviews,
  fetchDiamondsLeaderboard,
  fetchMyDeveloperProfile,
  fetchStoreApps,
  fetchStoreConfig,
  fetchTopStoreComments,
  fetchUnlockedAppIds,
  fetchUserDiamonds,
  fetchUserLibrary,
  fetchUserOfferStates,
  fetchUserPreRegistrations,
  fetchUserStudioPassExpiry,
  getCurrentSessionUser,
  getSessionProvider,
  hasCloudAuthSession,
  markAllOffersRead,
  markPreRegistrationTriggered,
  purchaseAppWithDiamonds,
  purchaseStudioStorePass,
  readCachedPublicApps,
  readCachedStoreConfig,
  recordUserDownload,
  setAppPreRegistered,
  setUserOfferState,
  signOutLocalAccount,
  subscribeToLiveCatalog,
  subscribeToLiveStoreConfig,
  syncGoogleUserToSqlite,
  syncUserProfile,
  toggleBookmark,
  type TopStoreComment,
} from './services/storeService.ts';
import {
  isCapacitorAndroidShell,
  onFirebaseAuthChanged,
  reloadFirebaseUser,
} from './firebase.ts';
import {
  buildDiamondClaimId,
  getAppDownloadReward,
  getStudioPassDaysRemaining,
  getTodayDateKey,
  hasClaimedDailyToday,
  isStudioPassActive,
  loadPassCommentFrameEnabled,
  loadPassGoldBadgeEnabled,
  savePassCommentFrameEnabled,
  savePassGoldBadgeEnabled,
} from './utils/diamonds.ts';
import {
  addPendingWifiDownload,
  getDeviceNetworkType,
  loadPendingWifiQueue,
  removePendingWifiDownload,
} from './utils/networkPreference.ts';
import { isSafeDownloadUrl } from './utils/sqlExport.ts';
import {
  applyThemeToDocument,
  loadUserSettings,
  saveUserSettings,
  supportsDirectoryPicker,
} from './utils/settingsStorage.ts';
import {
  clearDownloadHistoryStorage,
  createManagedRecord,
  loadDownloadHistory,
  normalizeApkDownloadUrl,
  pickDownloadFolder,
  resolveHostedApiUrl,
  runManagedTransfer,
  saveDownloadHistory,
  triggerBrowserSave,
} from './utils/downloadManager.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Header, type NavSection } from './components/Header.tsx';
import {
  AppCarouselBanner,
  AppChartRow,
  AppGroupedShelf,
  AppShelf,
  DownloadEarnSection,
} from './components/AppCard.tsx';
import { CategoriesView } from './components/CategoriesView.tsx';
import { TrendingSection } from './components/TrendingSection.tsx';
import { M3_TONE_CLASSES, PassMemberBadge, type M3Tone } from './components/StoreIcons.tsx';
import { AppDetailModal } from './components/AppDetailModal.tsx';
import type { PlayInstallState } from './components/PlayInstallProgress.tsx';
import { LibraryDrawer } from './components/LibraryDrawer.tsx';
import { SearchOverlay } from './components/SearchOverlay.tsx';
import { AdminStudio, type AdminTab } from './components/AdminStudio.tsx';
import { UpdatesPanel } from './components/UpdatesPanel.tsx';
import { StoreVersionModal } from './components/StoreVersionModal.tsx';
import { DownloadsPage } from './components/DownloadsPage.tsx';
import { SettingsPage } from './components/SettingsPage.tsx';
import { DeveloperPortal } from './components/DeveloperPortal.tsx';
import { NotificationsOffersPage } from './components/NotificationsOffersPage.tsx';
import { PortalLandingPage } from './components/PortalLandingPage.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { DiamondsOfferPopupModal } from './components/DiamondsOfferPopupModal.tsx';
import { StudioPassModal } from './components/StudioPassModal.tsx';
import { TopCommentsSlider } from './components/TopCommentsSlider.tsx';
import { FirstRunPermissionsModal } from './components/FirstRunPermissionsModal.tsx';
import { AppIconTile } from './components/AppIconTile.tsx';
import { useLanguage } from './i18n.tsx';
import {
  evaluateDeviceUpdates,
  getAppPackageName,
  loadLastScanTime,
  saveLastScanTime,
  type InstalledDeviceApp,
} from './utils/deviceUpdates.ts';
import { NOTIFICATION_ICON_SRC } from './components/SplashScreen.tsx';
import {
  NATIVE_INSTALLED_APPS_EVENT,
  NATIVE_INSTALL_COMPLETE_EVENT,
  NATIVE_INSTALL_PROGRESS_EVENT,
  NATIVE_UNINSTALL_COMPLETE_EVENT,
  NATIVE_SYSTEM_THEME_EVENT,
  hasNativeAppDetector,
  hasNativeBiometric,
  launchNativeApp,
  normalizeInstalledAppsMap,
  normalizeInstalledVersionsMap,
  notifyNativeAppUpdate,
  notifyNativeNewApp,
  openNativeAppSettings,
  requestNativeBiometric,
  requestNativeInstalledScan,
  requestNativeNotificationPermission,
  requestWebNotificationPermission,
  showWebNotification,
  uninstallNativeApp,
  type InstalledAppsMap,
  type InstalledVersionsMap,
} from './utils/nativeInstalledApps.ts';
import {
  detectCountryAsync,
  detectCountrySync,
  evaluateAppAvailability,
} from './utils/countryAvailability.ts';
import { useBackgroundKeepAlive } from './utils/backgroundKeepAlive.ts';

type BrowseTab = 'for-you' | 'top-charts' | 'categories';
type ChartSort = 'popular' | 'newest' | 'lightweight';

const NO_STAFF_ACCESS: StaffAccess = {
  isStaff: false,
  isFullAdmin: false,
  isOwner: false,
  role: null,
};

function StudioStoreApp() {
  const { t } = useLanguage();
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [versionOpen, setVersionOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [user, setUser] = useState<StoreUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [staffAccess, setStaffAccess] = useState<StaffAccess>(NO_STAFF_ACCESS);

  const [activeSection, setActiveSection] = useState<NavSection>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'portal' || window.location.pathname.startsWith('/portal')) {
        return 'portal';
      }
    }
    return 'apps';
  });
  const [browseTab, setBrowseTab] = useState<BrowseTab>('for-you');
  const [chartSort, setChartSort] = useState<ChartSort>('popular');
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showScrollTop, setShowScrollTop] = useState(false);

  const [cloudApps, setCloudApps] = useState<StoreApp[]>(() => readCachedPublicApps());
  const [cloudCatalogSynced, setCloudCatalogSynced] = useState(false);
  const [loadingApps, setLoadingApps] = useState(() => readCachedPublicApps().length === 0);
  const [loadError, setLoadError] = useState('');

  const [bookmarks, setBookmarks] = useState<UserBookmark[]>([]);
  const [downloads, setDownloads] = useState<UserDownload[]>([]);
  const [libraryOpen, setLibraryOpen] = useState(false);

  const [diamonds, setDiamonds] = useState<number>(0);
  const [totalEarned, setTotalEarned] = useState<number>(0);
  const [downloadsRewarded, setDownloadsRewarded] = useState<number>(0);
  const [diamondClaims, setDiamondClaims] = useState<DiamondClaim[]>([]);
  const [diamondPulse, setDiamondPulse] = useState(0);
  const [preRegistrationsMap, setPreRegistrationsMap] = useState<Record<string, PreRegistration>>({});
  const [pendingWifiQueue, setPendingWifiQueue] = useState<PendingWifiDownload[]>(() =>
    loadPendingWifiQueue()
  );
  const [cellularPromptApp, setCellularPromptApp] = useState<StoreApp | null>(null);

  const [selectedApp, setSelectedApp] = useState<StoreApp | null>(null);
  const [adminEditApp, setAdminEditApp] = useState<StoreApp | null>(null);
  const [adminReleaseApp, setAdminReleaseApp] = useState<StoreApp | null>(null);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab | undefined>(undefined);
  const [pendingDeveloperRequests, setPendingDeveloperRequests] = useState<DeveloperProfile[]>([]);
  const [developerEditApp, setDeveloperEditApp] = useState<StoreApp | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const authGenRef = useRef(0);
  const appliedUidRef = useRef<string | null>(null);
  const appliedVerifiedRef = useRef<boolean | null>(null);
  const cloudAuthAppliedRef = useRef(false);
  const authReadyRef = useRef(false);
  const [cloudAuthReady, setCloudAuthReady] = useState(false);
  const [lastScanTime, setLastScanTime] = useState<string | null>(() => loadLastScanTime());
  const [nativeAvailable, setNativeAvailable] = useState<boolean>(() => hasNativeAppDetector());
  const [nativeInstalledMap, setNativeInstalledMap] = useState<InstalledAppsMap>({});
  const [nativeVersionsMap, setNativeVersionsMap] = useState<InstalledVersionsMap>({});

  const [settings, setSettings] = useState<UserSettings>(() => loadUserSettings());
  const [storeConfig, setStoreConfig] = useState<StoreConfig>(
    () => readCachedStoreConfig() || DEFAULT_STORE_CONFIG
  );
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [developerProfile, setDeveloperProfile] = useState<DeveloperProfile | null>(null);
  const [offerStates, setOfferStates] = useState<Record<string, UserOfferState>>({});
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [unlockedAppIds, setUnlockedAppIds] = useState<Record<string, boolean>>({});
  const [leaderboard, setLeaderboard] = useState<DiamondRankEntry[]>([]);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [offerPopupOpen, setOfferPopupOpen] = useState(false);
  const [studioPassExpiresAt, setStudioPassExpiresAt] = useState<string | null>(null);
  const [studioPassOpen, setStudioPassOpen] = useState(false);
  const [purchasingPass, setPurchasingPass] = useState(false);
  const [claimingPassGift, setClaimingPassGift] = useState(false);
  const [passGoldBadge, setPassGoldBadge] = useState<boolean>(() => loadPassGoldBadgeEnabled());
  const [passCommentFrame, setPassCommentFrame] = useState<boolean>(() => loadPassCommentFrameEnabled());
  const [topComments, setTopComments] = useState<TopStoreComment[]>([]);
  const [featuredRatingsMap, setFeaturedRatingsMap] = useState<
    Record<string, { avg: number; count: number }>
  >({});

  const [managedDownloads, setManagedDownloads] = useState<DownloadRecord[]>(() =>
    loadDownloadHistory()
  );
  const [installStates, setInstallStates] = useState<Record<string, PlayInstallState>>({});
  const [pendingAutoOpen, setPendingAutoOpen] = useState<{
    app: StoreApp;
    secondsLeft: number;
  } | null>(null);
  const [realPkgByAppId, setRealPkgByAppId] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('studiostore-real-pkgs-v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, string>)
        : {};
    } catch {
      return {};
    }
  });
  const [highlightedDownloadId, setHighlightedDownloadId] = useState<string | null>(null);
  const folderHandleRef = useRef<FileSystemDirectoryHandle | null>(null);
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const pausedIdsRef = useRef<Set<string>>(new Set());
  const autoCheckedRef = useRef(false);
  const offerPopupAutoShownRef = useRef(false);
  const lastScanRunRef = useRef(0);
  const installStatesRef = useRef<Record<string, PlayInstallState>>({});
  installStatesRef.current = installStates;
  const autoOpenEnabledRef = useRef(settings.autoOpenAfterInstall);
  autoOpenEnabledRef.current = settings.autoOpenAfterInstall;
  const handleOpenNativeAppRef = useRef<(app: StoreApp) => void>(() => {});
  const managedDownloadsRef = useRef<DownloadRecord[]>([]);
  managedDownloadsRef.current = managedDownloads;
  const startManagedDownloadRef = useRef<
    (app: StoreApp, options?: { forceMobileData?: boolean }) => Promise<void>
  >(async () => {});

  const [detectedCountry, setDetectedCountry] = useState<string>(() =>
    detectCountrySync(loadUserSettings().preferredCountry)
  );
  const userCountry = settings.preferredCountry || detectedCountry;
  const hasActiveDownload = managedDownloads.some(
    (d) => d.status === 'downloading' || d.status === 'paused'
  );

  useBackgroundKeepAlive(settings.backgroundKeepAlive, hasActiveDownload);

  useEffect(() => {
    let active = true;
    detectCountryAsync(settings.preferredCountry)
      .then((code) => {
        if (active && code) setDetectedCountry(code);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [settings.preferredCountry]);

  useEffect(() => {
    applyThemeToDocument(settings.theme);
    saveUserSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (settings.theme !== 'system' || typeof window === 'undefined') {
      return;
    }
    const onChange = () => {
      applyThemeToDocument('system');
    };
    onChange();
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    if (mq) {
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
      else if (typeof mq.addListener === 'function') mq.addListener(onChange);
    }
    window.addEventListener(NATIVE_SYSTEM_THEME_EVENT, onChange);
    return () => {
      if (mq) {
        if (typeof mq.removeEventListener === 'function') mq.removeEventListener('change', onChange);
        else if (typeof mq.removeListener === 'function') mq.removeListener(onChange);
      }
      window.removeEventListener(NATIVE_SYSTEM_THEME_EVENT, onChange);
    };
  }, [settings.theme]);

  useEffect(() => {
    if (settings.saveDownloadHistory) {
      saveDownloadHistory(managedDownloads);
    }
  }, [managedDownloads, settings.saveDownloadHistory]);

  const showToast = useCallback(
    (message: string, _type?: 'info' | 'success' | 'error') => setToast(message),
    []
  );

  useEffect(() => {
    if (!toast) return;
    const duration = toast.length > 90 ? 12000 : 3400;
    const timer = window.setTimeout(() => setToast(null), duration);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    const onGlobalError = (event: ErrorEvent) => {
      console.error('Studio Store runtime error:', event.error || event.message);
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg = reason instanceof Error ? reason.message : String(reason || '');
      const stack = reason instanceof Error ? reason.stack || '' : '';
      if (msg.includes('WebSocket closed without opened') && stack.includes('/@vite/client')) {
        event.preventDefault();
        return;
      }
      console.error('Studio Store unhandled promise rejection:', reason);
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener('error', onGlobalError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('error', onGlobalError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };
  }, []);

  const refreshDeveloperProfile = useCallback(async (uid?: string) => {
    const targetUid = uid || user?.uid;
    if (!targetUid) {
      setDeveloperProfile(null);
      return;
    }
    try {
      const prof = await fetchMyDeveloperProfile(targetUid);
      setDeveloperProfile(prof);
    } catch {
      setDeveloperProfile(null);
    }
  }, [user?.uid]);

  const applyAuthenticatedUser = useCallback(
    async (currentUser: StoreUser | null, options?: { fromFirebase?: boolean }) => {
      const gen = ++authGenRef.current;
      appliedUidRef.current = currentUser?.uid ?? null;
      appliedVerifiedRef.current = currentUser ? currentUser.emailVerified : null;
      if (options?.fromFirebase) {
        cloudAuthAppliedRef.current = Boolean(currentUser);
      } else if (!currentUser) {
        cloudAuthAppliedRef.current = false;
      }
      setUser(currentUser);
      setStaffAccess(NO_STAFF_ACCESS);
      setDeveloperProfile(null);
      setAdminEditApp(null);
      setAdminReleaseApp(null);
      setDeveloperEditApp(null);
      if (currentUser) {
        let access: StaffAccess = NO_STAFF_ACCESS;
        try {
          access = await checkStaffAccess(currentUser);
        } catch {
          access = NO_STAFF_ACCESS;
        }
        if (gen !== authGenRef.current) return;
        setStaffAccess(access);
        if (!access.isStaff) {
          setActiveSection((prev) => (prev === 'admin' ? 'apps' : prev));
        }
        syncUserProfile(currentUser).catch((err) => console.warn('Profile sync skipped:', err));
        fetchMyDeveloperProfile(currentUser.uid)
          .then((prof) => {
            if (gen === authGenRef.current) setDeveloperProfile(prof);
          })
          .catch(() => {});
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
        fetchUserPreRegistrations(currentUser.uid)
          .then((list) => {
            if (gen !== authGenRef.current) return;
            const next: Record<string, PreRegistration> = {};
            for (const reg of list) {
              next[reg.appId] = reg;
            }
            setPreRegistrationsMap(next);
          })
          .catch(() => {});
      } else {
        setStaffAccess(NO_STAFF_ACCESS);
        setDeveloperProfile(null);
        setActiveSection((prev) => (prev === 'admin' ? 'apps' : prev));
        setBookmarks([]);
        setDownloads([]);
        setDiamonds(0);
        setTotalEarned(0);
        setDownloadsRewarded(0);
        setDiamondClaims([]);
        setPreRegistrationsMap({});
      }
      fetchUserOfferStates(currentUser?.uid ?? null)
        .then((states) => {
          if (gen === authGenRef.current) setOfferStates(states);
        })
        .catch(() => {});
      fetchUnlockedAppIds(currentUser?.uid ?? null)
        .then((unlocked) => {
          if (gen === authGenRef.current) setUnlockedAppIds(unlocked);
        })
        .catch(() => {});
      fetchUserStudioPassExpiry(currentUser?.uid ?? null)
        .then((expiresAt) => {
          if (gen === authGenRef.current) setStudioPassExpiresAt(expiresAt);
        })
        .catch(() => {});
      if (gen === authGenRef.current) {
        authReadyRef.current = true;
        setAuthReady(true);
        if (options?.fromFirebase) {
          setCloudAuthReady(Boolean(currentUser));
        } else if (!currentUser) {
          setCloudAuthReady(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    const provider = getSessionProvider();

    if (provider !== 'google') {
      getCurrentSessionUser()
        .then((sessionUser) => {
          if (active) return applyAuthenticatedUser(sessionUser);
        })
        .catch(() => {
          if (active) {
            authReadyRef.current = true;
            setAuthReady(true);
          }
        });
    }

    const fallbackTimer = window.setTimeout(() => {
      if (active && !authReadyRef.current) {
        getCurrentSessionUser()
          .then((sessionUser) => {
            if (active && !authReadyRef.current) {
              return applyAuthenticatedUser(sessionUser);
            }
          })
          .catch(() => {
            if (active) {
              authReadyRef.current = true;
              setAuthReady(true);
            }
          });
      }
    }, 2500);

    const unsubscribe = onFirebaseAuthChanged(async (fbUser) => {
      if (!active) return;
      try {
        if (fbUser) {
          const isGoogle = fbUser.providerData.some((p) => p.providerId === 'google.com');
          const synced = await syncGoogleUserToSqlite(fbUser, isGoogle ? 'google' : 'email');
          if (!active) return;
          if (
            !authReadyRef.current ||
            !cloudAuthAppliedRef.current ||
            appliedUidRef.current !== synced.uid ||
            appliedVerifiedRef.current !== synced.emailVerified
          ) {
            await applyAuthenticatedUser(synced, { fromFirebase: true });
          }
          return;
        }
        const currentProvider = getSessionProvider();
        if (currentProvider === 'google' || currentProvider === 'email') {
          await signOutLocalAccount();
          if (!active) return;
          if (!authReadyRef.current || appliedUidRef.current !== null || cloudAuthAppliedRef.current) {
            await applyAuthenticatedUser(null, { fromFirebase: true });
          }
          return;
        }
        const localUser = await getCurrentSessionUser();
        if (!active) return;
        const nextUid = localUser?.uid ?? null;
        if (!authReadyRef.current || appliedUidRef.current !== nextUid) {
          await applyAuthenticatedUser(localUser);
        }
      } catch {
        if (active) {
          authReadyRef.current = true;
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, [applyAuthenticatedUser]);

  const refreshApps = useCallback(async (forceRefresh = false): Promise<StoreApp[]> => {
    setLoadingApps((prev) => prev || cloudApps.length === 0);
    setLoadError('');
    try {
      const [list, cfg] = await Promise.all([
        fetchStoreApps(staffAccess.isStaff, forceRefresh),
        fetchStoreConfig(forceRefresh),
      ]);
      setCloudApps(list);
      setStoreConfig(cfg);
      setCloudCatalogSynced(true);
      return list;
    } catch (err) {
      console.warn('Failed to load store catalog:', err);
      setLoadError('Could not load the store catalog. Try reloading.');
      return readCachedPublicApps();
    } finally {
      setLoadingApps(false);
    }
  }, [staffAccess.isStaff, cloudApps.length]);

  useEffect(() => {
    if (!authReady) return;
    if (!isOnline) {
      void refreshApps(false);
      return;
    }

    let cancelled = false;
    const includeStaffDrafts = staffAccess.isStaff && hasCloudAuthSession();

    const unsubConfig = subscribeToLiveStoreConfig(
      (cfg) => {
        if (!cancelled) setStoreConfig(cfg);
      },
      (err) => {
        console.warn('Live storefront config listener issue:', err);
      }
    );

    const unsubCatalog = subscribeToLiveCatalog(
      includeStaffDrafts,
      (apps) => {
        if (cancelled) return;
        setCloudApps(apps);
        setCloudCatalogSynced(true);
        setLoadingApps(false);
        setLoadError('');
      },
      (err) => {
        console.warn('Live catalog listener issue, falling back to fetch:', err);
        if (!cancelled) {
          void refreshApps(true);
        }
      }
    );

    return () => {
      cancelled = true;
      unsubConfig();
      unsubCatalog();
    };
  }, [authReady, cloudAuthReady, isOnline, staffAccess.isStaff, user?.uid, user?.emailVerified, refreshApps]);

  const hasCloudApps = cloudApps.length > 0;
  const displayApps = cloudApps;
  const publicApps = useMemo(
    () => displayApps.filter((a) => a.status === 'published'),
    [displayApps]
  );

  const activeOffers = useMemo(
    () => (storeConfig.offers || []).filter((o) => o.enabled),
    [storeConfig.offers]
  );

  const specialDiamondApps = useMemo(
    () => publicApps.filter((a) => Math.max(0, Math.floor(a.diamondPrice || 0)) > 0),
    [publicApps]
  );

  const passActive = isStudioPassActive(studioPassExpiresAt);
  const passDaysLeft = getStudioPassDaysRemaining(studioPassExpiresAt);
  const passApps = useMemo(
    () => publicApps.filter((a) => Boolean(a.inStudioPass || a.passExclusive)),
    [publicApps]
  );
  const effectiveUnlockedMap = useMemo(() => {
    if (!passActive || passApps.length === 0) return unlockedAppIds;
    const next: Record<string, boolean> = { ...unlockedAppIds };
    for (const app of passApps) {
      next[app.id] = true;
    }
    return next;
  }, [unlockedAppIds, passActive, passApps]);

  const preRegisteredBooleanMap = useMemo(() => {
    const out: Record<string, boolean> = {};
    for (const appId of Object.keys(preRegistrationsMap)) {
      if (preRegistrationsMap[appId]) out[appId] = true;
    }
    return out;
  }, [preRegistrationsMap]);

  useEffect(() => {
    if (publicApps.length === 0) {
      setTopComments([]);
      return;
    }
    let active = true;
    fetchTopStoreComments(publicApps, 12)
      .then((rows) => {
        if (active) setTopComments(rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [publicApps]);

  const rewardApps = useMemo(
    () =>
      publicApps
        .filter((a) => Math.max(0, Math.floor(a.downloadRewardDiamonds || 0)) > 0)
        .sort(
          (a, b) =>
            Math.max(0, Math.floor(b.downloadRewardDiamonds || 0)) -
            Math.max(0, Math.floor(a.downloadRewardDiamonds || 0))
        ),
    [publicApps]
  );

  const claimedRewardAppIds = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const app of rewardApps) {
      const claimId = buildDiamondClaimId(app.id, app.currentVersion);
      if (diamondClaims.some((c) => c.id === claimId)) {
        map[app.id] = true;
      }
    }
    return map;
  }, [rewardApps, diamondClaims]);

  const unreadOfferCount = useMemo(
    () =>
      activeOffers.filter((o) => !offerStates[o.id]?.dismissed && !offerStates[o.id]?.read)
        .length,
    [activeOffers, offerStates]
  );

  const pendingDeveloperCount = staffAccess.isFullAdmin ? pendingDeveloperRequests.length : 0;
  const totalUnreadNotifications = unreadOfferCount + pendingDeveloperCount;

  const refreshPendingDeveloperRequests = useCallback(
    async (notifyNew = false) => {
      if (!user || !staffAccess.isFullAdmin) {
        setPendingDeveloperRequests([]);
        return;
      }
      try {
        const list = await fetchAllDeveloperProfiles();
        const pending = list.filter((p) => p.status === 'pending');
        setPendingDeveloperRequests(pending);

        if (notifyNew && pending.length > 0) {
          const NOTIFIED_KEY = 'studiostore-notified-dev-uids-v1';
          let notified: string[] = [];
          try {
            const raw = localStorage.getItem(NOTIFIED_KEY);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) notified = parsed.map(String);
            }
          } catch {
            notified = [];
          }
          const notifiedSet = new Set(notified);
          const fresh = pending.filter((p) => !notifiedSet.has(p.uid));
          if (fresh.length > 0) {
            const first = fresh[0];
            const title =
              fresh.length === 1
                ? 'New Developer Portal request'
                : `${fresh.length} new Developer Portal requests`;
            const body =
              fresh.length === 1
                ? `${first.studioName || first.displayName} (${first.email}) applied for developer access.`
                : `${first.studioName || first.displayName} and ${fresh.length - 1} other applicant(s) are waiting for review.`;
            if (nativeAvailable) {
              requestNativeNotificationPermission();
              notifyNativeNewApp(`dev-req-${first.uid}`, title, body);
            } else {
              requestWebNotificationPermission();
              showWebNotification(title, body, NOTIFICATION_ICON_SRC, `dev-req:${first.uid}`);
            }
            showToast(
              fresh.length === 1
                ? `Developer request from ${first.studioName || first.displayName}. Check Notifications.`
                : `${fresh.length} pending developer requests waiting in Notifications.`
            );
            for (const p of fresh) notifiedSet.add(p.uid);
            try {
              localStorage.setItem(NOTIFIED_KEY, JSON.stringify(Array.from(notifiedSet).slice(-200)));
            } catch {
              // Ignore storage quota errors
            }
          }
        }
      } catch {
        // Non-fatal background check
      }
    },
    [user, staffAccess.isFullAdmin, nativeAvailable, showToast]
  );

  useEffect(() => {
    if (!authReady || !cloudAuthReady) return;
    if (!user || !staffAccess.isFullAdmin) {
      setPendingDeveloperRequests([]);
      return;
    }
    void refreshPendingDeveloperRequests(true);
    const onFocus = () => {
      void refreshPendingDeveloperRequests(true);
    };
    window.addEventListener('focus', onFocus);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshPendingDeveloperRequests(true);
      }
    }, 60000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(intervalId);
    };
  }, [authReady, cloudAuthReady, user, staffAccess.isFullAdmin, refreshPendingDeveloperRequests]);

  useEffect(() => {
    if (!authReady) return;
    fetchDiamondsLeaderboard(user, { diamonds, totalEarned })
      .then((rows) => setLeaderboard(rows))
      .catch(() => {});
  }, [authReady, user, diamonds, totalEarned, libraryOpen]);

  useEffect(() => {
    if (!authReady || loadingApps || offerPopupAutoShownRef.current) return;
    if (specialDiamondApps.length === 0) return;
    const todayKey = getTodayDateKey();
    try {
      if (localStorage.getItem('studiostore-diamond-offer-seen-v1') === todayKey) return;
    } catch {
      // Ignore storage read issues
    }
    offerPopupAutoShownRef.current = true;
    const timer = window.setTimeout(() => {
      setOfferPopupOpen((prev) => prev || (!selectedApp && !authModalOpen && !libraryOpen));
    }, 900);
    return () => window.clearTimeout(timer);
  }, [authReady, loadingApps, specialDiamondApps.length, selectedApp, authModalOpen, libraryOpen]);

  const installedApps = useMemo<InstalledDeviceApp[]>(() => {
    if (!nativeAvailable) return [];
    const now = lastScanTime || new Date().toISOString();
    const list: InstalledDeviceApp[] = [];
    for (const app of publicApps) {
      const pkg = getAppPackageName(app);
      const realPkg = realPkgByAppId[app.id];
      const detectedPkg = nativeInstalledMap[pkg]
        ? pkg
        : realPkg && nativeInstalledMap[realPkg]
        ? realPkg
        : '';
      if (detectedPkg) {
        const version = nativeVersionsMap[detectedPkg] || app.currentVersion;
        list.push({
          packageName: pkg,
          version,
          appId: app.id,
          source: 'native',
          detectedAt: now,
        });
      }
    }
    return list;
  }, [nativeAvailable, publicApps, nativeInstalledMap, nativeVersionsMap, realPkgByAppId, lastScanTime]);

  const deviceEvaluation = useMemo(
    () => evaluateDeviceUpdates(publicApps, installedApps),
    [publicApps, installedApps]
  );

  const updatesMap = useMemo<Record<string, boolean>>(() => {
    if (!nativeAvailable) return {};
    const out: Record<string, boolean> = {};
    for (const match of deviceEvaluation.updatesAvailable) {
      out[match.app.id] = true;
    }
    return out;
  }, [nativeAvailable, deviceEvaluation.updatesAvailable]);

  const updatesMapRef = useRef<Record<string, boolean>>(updatesMap);
  updatesMapRef.current = updatesMap;

  // Automatic update notifications (toast + real Android notifications for followed & installed apps)
  useEffect(() => {
    if (!authReady || loadingApps) return;
    if (!settings.autoUpdateCheck || !settings.updateNotifications) return;

    const NOTIFIED_KEY = 'studiostore-notified-updates-v1';
    let notifiedMap: Record<string, string> = {};
    try {
      const raw = localStorage.getItem(NOTIFIED_KEY);
      if (raw) notifiedMap = JSON.parse(raw) as Record<string, string>;
    } catch {
      notifiedMap = {};
    }

    const followedIds = new Set(bookmarks.map((b) => b.appId));
    let changed = false;

    for (const match of deviceEvaluation.updatesAvailable) {
      const appId = match.app.id;
      const targetVer = match.app.currentVersion;
      if (notifiedMap[appId] === targetVer) continue;
      const title = `${match.app.title} update available`;
      const body = `Version ${targetVer} is ready to install in KM Studio Store.`;
      if (nativeAvailable) {
        requestNativeNotificationPermission();
        notifyNativeAppUpdate(appId, title, body, getAppPackageName(match.app));
      } else {
        requestWebNotificationPermission();
        showWebNotification(title, body, NOTIFICATION_ICON_SRC, `update:${appId}:${targetVer}`);
      }
      notifiedMap[appId] = targetVer;
      changed = true;
    }

    for (const app of publicApps) {
      if (!followedIds.has(app.id)) continue;
      const seenVer = notifiedMap[`follow:${app.id}`];
      if (!seenVer) {
        // Record baseline version when first observed so we only notify on real new updates
        notifiedMap[`follow:${app.id}`] = app.currentVersion;
        changed = true;
      } else if (seenVer !== app.currentVersion) {
        const title = `${app.title} updated to v${app.currentVersion}`;
        const body = 'An app you follow has a new release in KM Studio Store.';
        if (nativeAvailable) {
          requestNativeNotificationPermission();
          notifyNativeAppUpdate(`follow-${app.id}`, title, body, getAppPackageName(app));
        } else {
          requestWebNotificationPermission();
          showWebNotification(title, body, NOTIFICATION_ICON_SRC, `follow:${app.id}:${app.currentVersion}`);
        }
        showToast(`${app.title} updated to v${app.currentVersion}!`);
        notifiedMap[`follow:${app.id}`] = app.currentVersion;
        changed = true;
      }
    }

    if (changed) {
      try {
        localStorage.setItem(NOTIFIED_KEY, JSON.stringify(notifiedMap));
      } catch {
        // Ignore storage quota errors
      }
    }

    if (!autoCheckedRef.current) {
      autoCheckedRef.current = true;
      const count = deviceEvaluation.updatesAvailable.length;
      if (count > 0) {
        showToast(`${count} app update${count === 1 ? '' : 's'} available in Updates.`);
      }
    }
  }, [
    authReady,
    loadingApps,
    nativeAvailable,
    bookmarks,
    publicApps,
    settings.autoUpdateCheck,
    settings.updateNotifications,
    deviceEvaluation.updatesAvailable,
    showToast,
  ]);

  // Automatically download & install updates inside Android shell when autoInstallUpdates is enabled
  useEffect(() => {
    if (!authReady || loadingApps || !isOnline || !nativeAvailable) return;
    if (!settings.autoUpdateCheck || !settings.autoInstallUpdates) return;
    if (settings.requireFingerprintBeforeDownload && hasNativeBiometric()) return;
    if (deviceEvaluation.updatesAvailable.length === 0) return;

    const AUTO_UPDATED_KEY = 'studiostore-auto-updated-v1';
    let attemptedMap: Record<string, string> = {};
    try {
      const raw = localStorage.getItem(AUTO_UPDATED_KEY);
      if (raw) attemptedMap = JSON.parse(raw) as Record<string, string>;
    } catch {
      attemptedMap = {};
    }

    const toUpdate: StoreApp[] = [];
    let changed = false;

    for (const match of deviceEvaluation.updatesAvailable) {
      const app = match.app;
      if (app.isSamplePreview) continue;
      const targetVer = app.currentVersion;
      if (attemptedMap[app.id] === targetVer) continue;

      if (app.passExclusive && !passActive) continue;
      const price = Math.max(0, Math.floor(app.diamondPrice || 0));
      if (price > 0 && !effectiveUnlockedMap[app.id]) continue;

      const availability = evaluateAppAvailability(app, userCountry, {
        notAvailable: t.notAvailable,
        notPublishedYet: t.notPublishedYet,
        notAvailableInCountry: t.notAvailableInCountry,
      });
      if (!availability.available) continue;

      const url = normalizeApkDownloadUrl(
        app.downloadUrl,
        app.fileName || `${app.id}-${app.currentVersion}.apk`
      );
      if (!url || !isSafeDownloadUrl(url)) continue;

      const activeState = installStatesRef.current[app.id];
      const alreadyDownloading =
        Boolean(activeState && (activeState.phase === 'downloading' || activeState.phase === 'installing')) ||
        managedDownloadsRef.current.some(
          (d) => d.appId === app.id && (d.status === 'downloading' || d.status === 'paused')
        );
      if (alreadyDownloading) continue;

      attemptedMap[app.id] = targetVer;
      changed = true;
      toUpdate.push(app);
    }

    if (changed) {
      try {
        localStorage.setItem(AUTO_UPDATED_KEY, JSON.stringify(attemptedMap));
      } catch {
        // Ignore storage quota errors
      }
    }

    if (toUpdate.length > 0) {
      const timer = window.setTimeout(() => {
        for (const app of toUpdate) {
          void startManagedDownloadRef.current(app);
        }
        if (toUpdate.length === 1) {
          showToast(`Auto-updating ${toUpdate[0].title} to v${toUpdate[0].currentVersion}…`);
        } else {
          showToast(`Auto-updating ${toUpdate.length} installed apps…`);
        }
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [
    authReady,
    loadingApps,
    isOnline,
    nativeAvailable,
    settings.autoUpdateCheck,
    settings.autoInstallUpdates,
    settings.requireFingerprintBeforeDownload,
    deviceEvaluation.updatesAvailable,
    effectiveUnlockedMap,
    passActive,
    userCountry,
    t.notAvailable,
    t.notPublishedYet,
    t.notAvailableInCountry,
    showToast,
  ]);

  // Auto-download & install Coming Soon apps once released as Available with a valid APK link
  useEffect(() => {
    if (!authReady || loadingApps || !isOnline || !user || publicApps.length === 0) return;

    const toInstall: StoreApp[] = [];
    for (const app of publicApps) {
      const reg = preRegistrationsMap[app.id];
      if (!reg || reg.autoTriggeredAt) continue;
      if (app.releaseAvailability === 'coming_soon' || app.releaseAvailability === 'not_published') {
        continue;
      }
      const avail = evaluateAppAvailability(app, userCountry, {
        notAvailable: t.notAvailable,
        comingSoon: t.comingSoon,
        notPublishedYet: t.notPublishedYet,
        notAvailableInCountry: t.notAvailableInCountry,
      });
      if (!avail.available) continue;
      const safeUrl = normalizeApkDownloadUrl(app.downloadUrl, app.downloadUrl);
      if (!isSafeDownloadUrl(safeUrl)) continue;

      const pkg = getAppPackageName(app);
      const realPkg = realPkgByAppId[app.id];
      const isAlreadyInstalled = Boolean(
        nativeInstalledMap[pkg] || (realPkg && nativeInstalledMap[realPkg])
      );
      const activeState = installStatesRef.current[app.id];
      const isDownloading =
        Boolean(activeState && (activeState.phase === 'downloading' || activeState.phase === 'installing')) ||
        managedDownloadsRef.current.some(
          (d) => d.appId === app.id && (d.status === 'downloading' || d.status === 'paused')
        );
      if (isAlreadyInstalled || isDownloading) {
        const now = new Date().toISOString();
        setPreRegistrationsMap((prev) =>
          prev[app.id] ? { ...prev, [app.id]: { ...prev[app.id], autoTriggeredAt: now, notified: true } } : prev
        );
        void markPreRegistrationTriggered(user.uid, app.id);
        continue;
      }
      toInstall.push(app);
    }

    if (toInstall.length > 0) {
      const now = new Date().toISOString();
      setPreRegistrationsMap((prev) => {
        const next = { ...prev };
        for (const app of toInstall) {
          if (next[app.id]) {
            next[app.id] = { ...next[app.id], autoTriggeredAt: now, notified: true };
          }
        }
        return next;
      });
      for (const app of toInstall) {
        void markPreRegistrationTriggered(user.uid, app.id);
        const notifTitle = `${app.title} is now available!`;
        const notifBody = 'Starting your pre-registered download and install automatically.';
        if (nativeAvailable) {
          requestNativeNotificationPermission();
          notifyNativeNewApp(app.id, notifTitle, notifBody);
        } else {
          requestWebNotificationPermission();
          showWebNotification(notifTitle, notifBody, NOTIFICATION_ICON_SRC, `prereg:${app.id}`);
        }
        showToast(`${app.title} released — starting pre-registered install…`);
        void startManagedDownloadRef.current(app);
      }
    }
  }, [
    authReady,
    loadingApps,
    isOnline,
    user,
    publicApps,
    preRegistrationsMap,
    userCountry,
    nativeAvailable,
    nativeInstalledMap,
    realPkgByAppId,
    t.notAvailable,
    t.comingSoon,
    t.notPublishedYet,
    t.notAvailableInCountry,
    showToast,
  ]);

  // Auto-resume queued "Waiting for Wi-Fi" downloads when Wi-Fi connects
  useEffect(() => {
    if (pendingWifiQueue.length === 0 || !isOnline || publicApps.length === 0) return;

    const tryResumeWifi = () => {
      if (getDeviceNetworkType() !== 'wifi') return;
      const queued = loadPendingWifiQueue();
      if (queued.length === 0) return;
      const matched: StoreApp[] = [];
      for (const entry of queued) {
        const found = publicApps.find((a) => a.id === entry.appId);
        if (found) matched.push(found);
      }
      if (matched.length === 0) return;

      for (const entry of queued) {
        setPendingWifiQueue(removePendingWifiDownload(entry.appId));
      }
      for (const app of matched) {
        showToast(`Wi-Fi connected — downloading ${app.title}…`);
        void startManagedDownloadRef.current(app, { forceMobileData: true });
      }
    };

    tryResumeWifi();
    window.addEventListener('online', tryResumeWifi);
    window.addEventListener('visibilitychange', tryResumeWifi);
    const navConn = (
      navigator as Navigator & {
        connection?: { addEventListener?: (ev: string, fn: () => void) => void; removeEventListener?: (ev: string, fn: () => void) => void };
      }
    ).connection;
    navConn?.addEventListener?.('change', tryResumeWifi);
    const timer = window.setInterval(tryResumeWifi, 8000);

    return () => {
      window.removeEventListener('online', tryResumeWifi);
      window.removeEventListener('visibilitychange', tryResumeWifi);
      navConn?.removeEventListener?.('change', tryResumeWifi);
      window.clearInterval(timer);
    };
  }, [pendingWifiQueue.length, isOnline, publicApps, showToast]);

  // Push notifications whenever a new published app is uploaded or becomes available
  useEffect(() => {
    if (!authReady || loadingApps || publicApps.length === 0) return;

    const SEEN_APPS_KEY = 'studiostore-seen-apps-v1';
    let seenRaw: string | null = null;
    try {
      seenRaw = localStorage.getItem(SEEN_APPS_KEY);
    } catch {
      return;
    }

    const currentIds = publicApps.map((a) => a.id);
    if (!seenRaw) {
      // Seed baseline silently on first launch so pre-existing apps do not spam notifications
      try {
        localStorage.setItem(SEEN_APPS_KEY, JSON.stringify(currentIds));
      } catch {
        // Ignore storage errors
      }
      return;
    }

    let seenSet: Set<string>;
    try {
      const parsed = JSON.parse(seenRaw);
      seenSet = new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []);
    } catch {
      seenSet = new Set();
    }

    const newlyAvailable = publicApps.filter((a) => !seenSet.has(a.id));
    if (newlyAvailable.length === 0) return;

    for (const app of newlyAvailable) {
      seenSet.add(app.id);
      if (settings.updateNotifications) {
        const title = `New app available: ${app.title}`;
        const body = `${app.title} v${app.currentVersion} is now available on KM Studio Store.`;
        if (nativeAvailable) {
          requestNativeNotificationPermission();
          notifyNativeNewApp(app.id, title, body);
        } else {
          requestWebNotificationPermission();
          showWebNotification(title, body, NOTIFICATION_ICON_SRC, `new-app:${app.id}`);
        }
      }
    }

    if (settings.updateNotifications) {
      if (newlyAvailable.length === 1) {
        const first = newlyAvailable[0];
        showToast(`New app available: ${first.title} v${first.currentVersion}`);
      } else {
        showToast(`${newlyAvailable.length} new apps are now available in Studio Store!`);
      }
    }

    try {
      localStorage.setItem(SEEN_APPS_KEY, JSON.stringify(Array.from(seenSet)));
    } catch {
      // Ignore storage quota errors
    }
  }, [authReady, loadingApps, publicApps, nativeAvailable, settings.updateNotifications, showToast]);

  // Sync installed-app map and versions from Android WebView bridge (`window.StudioStoreNative` / legacy `window.BuildShelfNative`)
  useEffect(() => {
    const packageNames = Array.from(
      new Set([
        ...publicApps.map(getAppPackageName),
        ...Object.values(realPkgByAppId).filter(Boolean),
      ])
    );
    let deferredTimer: number | null = null;

    const runScan = (force = false) => {
      const nowMs = Date.now();
      if (!force && nowMs - lastScanRunRef.current < 3000) return;
      lastScanRunRef.current = nowMs;

      const available = hasNativeAppDetector();
      setNativeAvailable(available);
      if (!available) return;
      const result = requestNativeInstalledScan(packageNames);
      const hasInstalled = Object.keys(result.installed).length > 0;
      const hasVersions = Object.keys(result.versions).length > 0;
      if (hasInstalled) {
        setNativeInstalledMap((prev) => ({ ...prev, ...result.installed }));
      }
      if (hasVersions) {
        setNativeVersionsMap((prev) => ({ ...prev, ...result.versions }));
      }
      if (hasInstalled || hasVersions) {
        const now = new Date().toISOString();
        setLastScanTime(now);
        saveLastScanTime(now);
      }
    };

    const scheduleScan = () => {
      if (deferredTimer !== null) {
        window.clearTimeout(deferredTimer);
      }
      // Yield 280ms so returning from Android's native file/photo picker never freezes on focus
      deferredTimer = window.setTimeout(() => {
        deferredTimer = null;
        runScan(false);
      }, 280);
    };

    const onNativeResult = (event: Event) => {
      setNativeAvailable(true);
      const custom = event as CustomEvent<unknown>;
      const map = normalizeInstalledAppsMap(custom.detail);
      const versions = normalizeInstalledVersionsMap(custom.detail);
      if (Object.keys(map).length > 0) {
        setNativeInstalledMap((prev) => ({ ...prev, ...map }));
      }
      if (Object.keys(versions).length > 0) {
        setNativeVersionsMap((prev) => ({ ...prev, ...versions }));
      }
      if (Object.keys(map).length > 0 || Object.keys(versions).length > 0) {
        const now = new Date().toISOString();
        setLastScanTime(now);
        saveLastScanTime(now);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') scheduleScan();
    };
    const onFocus = () => scheduleScan();

    window.addEventListener(NATIVE_INSTALLED_APPS_EVENT, onNativeResult);
    window.addEventListener('focus', onFocus);
    window.addEventListener('pageshow', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    runScan(true);

    return () => {
      if (deferredTimer !== null) {
        window.clearTimeout(deferredTimer);
      }
      window.removeEventListener(NATIVE_INSTALLED_APPS_EVENT, onNativeResult);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pageshow', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [publicApps]);

  const navHistoryRef = useRef<Array<{ section: NavSection; browseTab: BrowseTab }>>([]);
  const backStateRef = useRef({
    activeSection,
    browseTab,
    selectedOfferId,
    selectedApp,
    searchOpen,
    libraryOpen,
    studioPassOpen,
    offerPopupOpen,
    versionOpen,
    authModalOpen,
    cellularPromptApp,
  });
  backStateRef.current = {
    activeSection,
    browseTab,
    selectedOfferId,
    selectedApp,
    searchOpen,
    libraryOpen,
    studioPassOpen,
    offerPopupOpen,
    versionOpen,
    authModalOpen,
    cellularPromptApp,
  };

  const handleSelectSection = useCallback(
    (section: NavSection) => {
      if (section === 'admin' && !staffAccess.isStaff) {
        setActiveSection('apps');
        return;
      }
      const nextBrowseTab: BrowseTab =
        section === 'apps' || section === 'games' || section === 'tools'
          ? 'for-you'
          : backStateRef.current.browseTab;
      if (
        backStateRef.current.activeSection !== section ||
        backStateRef.current.browseTab !== nextBrowseTab
      ) {
        navHistoryRef.current.push({
          section: backStateRef.current.activeSection,
          browseTab: backStateRef.current.browseTab,
        });
        if (navHistoryRef.current.length > 30) {
          navHistoryRef.current.shift();
        }
      }
      setActiveSection(section);
      if (section === 'apps' || section === 'games' || section === 'tools') {
        setBrowseTab('for-you');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [staffAccess.isStaff]
  );

  useEffect(() => {
    window.__studioStoreHandleBack = () => {
      const s = backStateRef.current;
      // 1. Close topmost open modal, dialog, drawer, or search overlay first
      if (s.cellularPromptApp) {
        setCellularPromptApp(null);
        return 'handled';
      }
      if (s.authModalOpen) {
        setAuthModalOpen(false);
        return 'handled';
      }
      if (s.versionOpen) {
        setVersionOpen(false);
        return 'handled';
      }
      if (s.offerPopupOpen) {
        setOfferPopupOpen(false);
        return 'handled';
      }
      if (s.studioPassOpen) {
        setStudioPassOpen(false);
        return 'handled';
      }
      if (s.libraryOpen) {
        setLibraryOpen(false);
        return 'handled';
      }
      if (s.selectedApp) {
        setSelectedApp(null);
        return 'handled';
      }
      if (s.searchOpen) {
        setSearchOpen(false);
        return 'handled';
      }
      // 2. Step back out of a selected offer detail
      if (s.activeSection === 'offers' && s.selectedOfferId) {
        setSelectedOfferId(null);
        return 'handled';
      }
      // 3. Return from Top Charts / Categories to For You within the current store tab
      if (
        (s.activeSection === 'apps' || s.activeSection === 'games' || s.activeSection === 'tools') &&
        s.browseTab !== 'for-you'
      ) {
        setBrowseTab('for-you');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return 'handled';
      }
      // 4. Pop previous tab/section from in-app navigation history
      while (navHistoryRef.current.length > 0) {
        const prev = navHistoryRef.current.pop()!;
        if (prev.section !== s.activeSection || prev.browseTab !== s.browseTab) {
          setActiveSection(prev.section);
          setBrowseTab(prev.browseTab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return 'handled';
        }
      }
      // 5. Fallback back to home root before allowing app exit/background
      if (s.activeSection !== 'apps' || s.browseTab !== 'for-you') {
        setActiveSection('apps');
        setBrowseTab('for-you');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return 'handled';
      }
      return 'exit';
    };
    return () => {
      delete window.__studioStoreHandleBack;
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 420);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (!isEditable && e.key === '/' && !searchOpen && !selectedApp) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [searchOpen, selectedApp]);

  const handleSignIn = () => {
    setAuthModalOpen(true);
  };

  const refreshAuthenticatedUser = useCallback(async () => {
    try {
      const reloaded = await reloadFirebaseUser();
      if (reloaded) {
        const isGoogle = reloaded.providerData.some((p) => p.providerId === 'google.com');
        const synced = await syncGoogleUserToSqlite(reloaded, isGoogle ? 'google' : 'email');
        await applyAuthenticatedUser(synced, { fromFirebase: true });
      } else if (user?.uid) {
        await refreshDeveloperProfile(user.uid);
      }
    } catch {
      if (user?.uid) {
        await refreshDeveloperProfile(user.uid);
      }
    }
  }, [applyAuthenticatedUser, refreshDeveloperProfile, user?.uid]);

  const handleAuthenticated = async (signedInUser: StoreUser) => {
    await applyAuthenticatedUser(signedInUser, { fromFirebase: hasCloudAuthSession() });
    if (signedInUser.emailVerified === false) {
      showToast(
        `Welcome, ${signedInUser.displayName}. Verify your email inbox to publish apps and unlock full cloud sync.`,
        'info'
      );
    } else {
      showToast(`Welcome, ${signedInUser.displayName}.`, 'success');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutLocalAccount();
      await applyAuthenticatedUser(null);
      setActiveSection('apps');
      showToast('Signed out.');
    } catch (err) {
      showToast(getReadableErrorMessage(err, 'Could not sign out. Please try again.'));
    }
  };

  const handleRecordDownload = async (app: StoreApp, targetVersion?: string) => {
    const ver = targetVersion || app.currentVersion;
    const rewardAmount = getAppDownloadReward(app, passActive);

    // Award Diamonds once per unique appId + version ONLY when signed in
    if (user && user.emailVerified) {
      const claimPromise = awardDownloadDiamonds(app, ver, user);
      const gen = authGenRef.current;
      claimPromise
        .then((res) => {
          if (!res.awarded || gen !== authGenRef.current) return;
          const earned = res.amount || rewardAmount;
          setDiamonds(res.diamonds);
          setTotalEarned((prev) => prev + earned);
          setDownloadsRewarded((prev) => prev + 1);
          setDiamondClaims((prev) => {
            if (prev.some((c) => c.id === res.claimId)) return prev;
            const entry: DiamondClaim = {
              id: res.claimId,
              userId: user.uid,
              appId: app.id,
              appTitle: app.title,
              version: ver,
              amount: earned,
              claimedAt: new Date().toISOString(),
            };
            return [entry, ...prev].slice(0, 60);
          });
          setDiamondPulse((p) => p + 1);
          showToast(`+${earned.toLocaleString()} ${t.diamonds} · ${app.title}`);
        })
        .catch(() => {});
    }

    if (!app.isSamplePreview) {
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
        if (user) {
          fetchUserLibrary(user.uid)
            .then((lib) => {
              setBookmarks(lib.bookmarks);
              setDownloads(lib.downloads);
            })
            .catch(() => {});
        }
      }
    }
  };

  const handleMarkOfferRead = useCallback(
    async (offerId: string, read: boolean) => {
      try {
        const updated = await setUserOfferState(user?.uid ?? null, offerId, { read });
        setOfferStates((prev) => ({ ...prev, [offerId]: updated }));
      } catch {
        // Ignore read state persistence errors
      }
    },
    [user?.uid]
  );

  const handleDismissOffer = useCallback(
    async (offerId: string, dismissed: boolean) => {
      try {
        const updated = await setUserOfferState(user?.uid ?? null, offerId, {
          dismissed,
          read: true,
        });
        setOfferStates((prev) => ({ ...prev, [offerId]: updated }));
      } catch {
        // Ignore dismiss persistence errors
      }
    },
    [user?.uid]
  );

  const handleMarkAllOffersRead = useCallback(async () => {
    const ids = activeOffers
      .filter((o) => !offerStates[o.id]?.dismissed && !offerStates[o.id]?.read)
      .map((o) => o.id);
    if (ids.length === 0) return;
    try {
      await markAllOffersRead(user?.uid ?? null, ids);
      const now = new Date().toISOString();
      setOfferStates((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          const cur = next[id];
          next[id] = {
            offerId: id,
            saved: cur?.saved ?? false,
            read: true,
            dismissed: cur?.dismissed ?? false,
            updatedAt: now,
          };
        }
        return next;
      });
    } catch {
      // Ignore bulk read error
    }
  }, [activeOffers, offerStates, user?.uid]);

  const handleClaimOffer = useCallback(
    async (offer: StoreOfferItem) => {
      if (!user) {
        showToast(t.signInToClaimOffer);
        setAuthModalOpen(true);
        return;
      }
      try {
        const result = await claimOfferReward(offer, user);
        if (result.requiresAuth) {
          showToast(t.signInToClaimOffer);
          setAuthModalOpen(true);
          return;
        }
        if (result.expired) {
          showToast(t.offerExpired);
          return;
        }
        setOfferStates((prev) => ({
          ...prev,
          [offer.id]: {
            offerId: offer.id,
            saved: true,
            read: true,
            dismissed: prev[offer.id]?.dismissed ?? false,
            updatedAt: new Date().toISOString(),
          },
        }));
        if (result.awarded && offer.rewardDiamonds > 0) {
          setDiamonds(result.diamonds);
          setTotalEarned((prev) => prev + offer.rewardDiamonds);
          setDownloadsRewarded((prev) => prev + 1);
          if (result.claim) {
            setDiamondClaims((prev) =>
              prev.some((c) => c.id === result.claim!.id)
                ? prev
                : [result.claim!, ...prev].slice(0, 60)
            );
          }
          setDiamondPulse((p) => p + 1);
          showToast(`+${offer.rewardDiamonds} ${t.diamonds} · ${offer.title}`);
        } else {
          showToast(`${t.savedOffer} · ${offer.title}`);
        }
      } catch {
        showToast('Could not save this offer right now.');
      }
    },
    [user, showToast, t.diamonds, t.savedOffer, t.signInToClaimOffer, t.offerExpired]
  );

  const handleCloseOfferPopup = useCallback(() => {
    setOfferPopupOpen(false);
    try {
      localStorage.setItem('studiostore-diamond-offer-seen-v1', getTodayDateKey());
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleClaimDailyDiamonds = useCallback(async () => {
    if (claimingDaily) return;
    if (!user) {
      showToast(t.signInToEarnDiamonds);
      setAuthModalOpen(true);
      return;
    }
    setClaimingDaily(true);
    try {
      const res = await claimDailyDiamonds(user);
      if (res.requiresAuth) {
        showToast(t.signInToEarnDiamonds);
        setAuthModalOpen(true);
        return;
      }
      setDiamonds(res.diamonds);
      setTotalEarned(res.totalEarned);
      if (res.awarded) {
        setDownloadsRewarded((prev) => prev + 1);
        if (res.claim) {
          setDiamondClaims((prev) =>
            prev.some((c) => c.id === res.claim!.id) ? prev : [res.claim!, ...prev].slice(0, 80)
          );
        }
        setDiamondPulse((p) => p + 1);
        showToast(`+${res.amount} ${t.diamonds} · ${t.dailyDiamondsTitle}`);
      } else {
        showToast(t.dailyClaimedToday);
      }
    } catch {
      showToast('Could not claim daily Diamonds right now.');
    } finally {
      setClaimingDaily(false);
    }
  }, [claimingDaily, user, showToast, t.diamonds, t.dailyDiamondsTitle, t.dailyClaimedToday, t.signInToEarnDiamonds]);

  const handleClaimPassMonthlyGift = useCallback(async () => {
    if (claimingPassGift) return;
    if (!user) {
      showToast(t.signInToEarnDiamonds);
      setAuthModalOpen(true);
      return;
    }
    setClaimingPassGift(true);
    try {
      const res = await claimStudioPassMonthlyGift(user);
      if (res.requiresAuth) {
        showToast(t.signInToEarnDiamonds);
        setAuthModalOpen(true);
        return;
      }
      if (res.notSubscribed) {
        showToast('Activate Studio Store Pass to claim your monthly gift.');
        return;
      }
      setDiamonds(res.diamonds);
      setTotalEarned(res.totalEarned);
      if (res.awarded) {
        if (res.claim) {
          setDiamondClaims((prev) =>
            prev.some((c) => c.id === res.claim!.id) ? prev : [res.claim!, ...prev].slice(0, 80)
          );
        }
        setDiamondPulse((p) => p + 1);
        showToast(`+${res.amount || STUDIO_PASS_MONTHLY_GIFT} ${t.diamonds} · Monthly Pass Gift!`);
      } else {
        showToast('You already claimed this month’s Pass gift.');
      }
    } catch {
      showToast('Could not claim your monthly Pass gift right now.');
    } finally {
      setClaimingPassGift(false);
    }
  }, [claimingPassGift, user, showToast, t.diamonds, t.signInToEarnDiamonds]);

  const handlePurchaseStudioPass = useCallback(async () => {
    if (purchasingPass) return;
    if (!user) {
      showToast(t.signInToEarnDiamonds);
      setAuthModalOpen(true);
      return;
    }
    const inAndroidApk = isCapacitorAndroidShell();
    const canPromptBiometric = hasNativeBiometric();
    if (inAndroidApk || canPromptBiometric) {
      const bio = await requestNativeBiometric(
        'Confirm Studio Store Pass',
        `Spend ${STUDIO_PASS_DIAMOND_PRICE} Diamonds for 30 days of Studio Store Pass`
      );
      if (!bio.success) {
        showToast(
          bio.error || 'Fingerprint verification is required to subscribe with Diamonds.'
        );
        return;
      }
    }
    setPurchasingPass(true);
    try {
      const res = await purchaseStudioStorePass(user);
      if (!res.purchased) {
        if (res.reason === 'auth_required') {
          showToast(t.signInToEarnDiamonds);
          setAuthModalOpen(true);
          return;
        }
        showToast(
          `You need ${STUDIO_PASS_DIAMOND_PRICE} Diamonds to activate Studio Store Pass.`
        );
        return;
      }
      setDiamonds(res.diamonds);
      setStudioPassExpiresAt(res.expiresAt);
      setDiamondPulse((p) => p + 1);
      fetchUserDiamonds(user.uid)
        .then((rewards) => setDiamondClaims(rewards.claims))
        .catch(() => {});
      showToast('Studio Store Pass activated for 30 days!');
    } catch {
      showToast('Could not activate Studio Store Pass right now.');
    } finally {
      setPurchasingPass(false);
    }
  }, [purchasingPass, user, showToast, t.signInToEarnDiamonds]);

  const handleTogglePreRegister = useCallback(
    async (app: StoreApp) => {
      if (!user) {
        showToast(t.signInToEarnDiamonds);
        setAuthModalOpen(true);
        return;
      }
      const currentlyRegistered = Boolean(preRegistrationsMap[app.id]);
      try {
        const res = await setAppPreRegistered(app, user, !currentlyRegistered);
        if (res.requiresAuth) {
          showToast(t.signInToEarnDiamonds);
          setAuthModalOpen(true);
          return;
        }
        setPreRegistrationsMap((prev) => {
          const next = { ...prev };
          if (res.registered && res.record) {
            next[app.id] = res.record;
          } else {
            delete next[app.id];
          }
          return next;
        });
        showToast(
          res.registered
            ? `${app.title}: ${t.preRegistered} (${t.preRegisteredAutoHint})`
            : `Removed pre-registration for ${app.title}.`
        );
      } catch {
        showToast('Could not update pre-registration right now.');
      }
    },
    [
      user,
      preRegistrationsMap,
      showToast,
      t.signInToEarnDiamonds,
      t.preRegistered,
      t.preRegisteredAutoHint,
    ]
  );

  const handleUpdateSettings = useCallback((patch: Partial<UserSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChooseDownloadFolder = useCallback(async (): Promise<boolean> => {
    if (!supportsDirectoryPicker()) {
      return false;
    }
    try {
      const picked = await pickDownloadFolder();
      if (picked) {
        folderHandleRef.current = picked.handle;
        setSettings((prev) => ({ ...prev, downloadFolderLabel: picked.folderName }));
        showToast(`Download folder set to ${picked.folderName}.`);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [showToast]);

  const handleOpenNativeApp = useCallback(
    (app: StoreApp) => {
      const realPkg = realPkgByAppId[app.id];
      const listingPkg = getAppPackageName(app);
      const candidates = Array.from(new Set([realPkg, listingPkg].filter(Boolean) as string[]));
      for (const candidate of candidates) {
        if (launchNativeApp(candidate)) return;
      }
      if (candidates.length > 0 && openNativeAppSettings(candidates[0])) {
        showToast(`Opened app info for ${app.title}. Tap Open there if needed.`);
        return;
      }
      showToast(
        candidates.length > 0
          ? `Could not launch ${app.title} (${candidates[0]}). Install or update the Studio Store Android app to open installed apps.`
          : `Could not launch ${app.title}.`
      );
    },
    [realPkgByAppId, showToast]
  );
  handleOpenNativeAppRef.current = handleOpenNativeApp;

  const handleUninstallNativeApp = useCallback(
    (app: StoreApp) => {
      const realPkg = realPkgByAppId[app.id];
      const listingPkg = getAppPackageName(app);
      const targetPkg = realPkg || listingPkg;
      if (!targetPkg) {
        showToast(`Could not find package ID for ${app.title}.`);
        return;
      }
      if (uninstallNativeApp(targetPkg, app.id)) {
        showToast(`Confirm uninstalling ${app.title}…`);
        return;
      }
      showToast('Uninstall is available inside the Studio Store Android app.');
    },
    [realPkgByAppId, showToast]
  );

  const handleStopAutoOpen = useCallback(() => {
    setPendingAutoOpen(null);
  }, []);

  const handleDisableAutoOpen = useCallback(() => {
    setPendingAutoOpen(null);
    setSettings((prev) => ({ ...prev, autoOpenAfterInstall: false }));
    showToast('Auto-open after install turned off. You can re-enable it in Settings.');
  }, [showToast]);

  useEffect(() => {
    if (!pendingAutoOpen) return;
    if (pendingAutoOpen.secondsLeft <= 0) {
      const targetApp = pendingAutoOpen.app;
      setPendingAutoOpen(null);
      handleOpenNativeAppRef.current(targetApp);
      return;
    }
    const timer = window.setTimeout(() => {
      setPendingAutoOpen((prev) =>
        prev ? { ...prev, secondsLeft: prev.secondsLeft - 1 } : null
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [pendingAutoOpen]);

  const startManagedDownload = async (
    app: StoreApp,
    options?: { forceMobileData?: boolean }
  ) => {
    const availability = evaluateAppAvailability(app, userCountry, {
      notAvailable: t.notAvailable,
      comingSoon: t.comingSoon,
      notPublishedYet: t.notPublishedYet,
      notAvailableInCountry: t.notAvailableInCountry,
    });
    if (!availability.available) {
      if (availability.comingSoon) {
        await handleTogglePreRegister(app);
      } else {
        showToast(availability.message);
      }
      return;
    }
    const pkg = getAppPackageName(app);
    const realPkg = realPkgByAppId[app.id];
    const isAppInstalled = Boolean(nativeInstalledMap[pkg] || (realPkg && nativeInstalledMap[realPkg]));
    if (nativeAvailable && isAppInstalled && !updatesMapRef.current[app.id]) {
      handleOpenNativeApp(app);
      return;
    }
    if (!isOnline && isSafeDownloadUrl(app.downloadUrl)) {
      showToast(t.downloadFailed);
      return;
    }

    if (!options?.forceMobileData) {
      const netKind = getDeviceNetworkType();
      if (netKind === 'cellular') {
        if (settings.downloadNetworkMode === 'wifi_only') {
          setPendingWifiQueue(addPendingWifiDownload(app));
          showToast(`${app.title}: ${t.waitingForWifi}`);
          return;
        }
        if (settings.downloadNetworkMode !== 'wifi_and_data') {
          setCellularPromptApp(app);
          return;
        }
      }
    }

    setPendingWifiQueue(removePendingWifiDownload(app.id));

    let targetFolder = settings.downloadFolderLabel || 'Downloads/StudioStore';
    let targetHandle = folderHandleRef.current;

    if (settings.askFolderPerDownload && supportsDirectoryPicker()) {
      try {
        const picked = await pickDownloadFolder();
        if (picked) {
          targetFolder = picked.folderName;
          targetHandle = picked.handle;
          folderHandleRef.current = picked.handle;
        }
      } catch {
        // Proceed with default destination
      }
    }

    const record = createManagedRecord(app, targetFolder);
    const controller = new AbortController();
    abortControllersRef.current.set(record.id, controller);
    pausedIdsRef.current.delete(record.id);

    setManagedDownloads((prev) => [record, ...prev]);
    setInstallStates((prev) => ({
      ...prev,
      [app.id]: { phase: 'downloading', progress: 0 },
    }));
    if (settings.downloadNotifications) {
      showToast(`Downloading ${record.fileName}…`);
    }

    try {
      const result = await runManagedTransfer({
        record,
        app,
        signal: controller.signal,
        isPaused: () => pausedIdsRef.current.has(record.id),
        directoryHandle: targetHandle,
        onProgress: (patch) => {
          setManagedDownloads((prev) =>
            prev.map((item) => (item.id === record.id ? { ...item, ...patch } : item))
          );
          if (
            typeof patch.progress === 'number' ||
            typeof patch.downloadedBytes === 'number' ||
            typeof patch.speedBps === 'number'
          ) {
            setInstallStates((prev) => {
              const existing = prev[app.id] || { phase: 'downloading' as const, progress: 0 };
              return {
                ...prev,
                [app.id]: {
                  ...existing,
                  phase: 'downloading',
                  progress: patch.progress ?? existing.progress,
                  downloadedBytes: patch.downloadedBytes ?? existing.downloadedBytes,
                  totalBytes: patch.totalBytes ?? existing.totalBytes,
                  speedBps: patch.speedBps ?? existing.speedBps,
                  etaSeconds: patch.etaSeconds !== undefined ? patch.etaSeconds : existing.etaSeconds,
                },
              };
            });
          }
        },
      });

      if (result.mode === 'native_streaming') {
        // Real Android PackageInstaller session is downloading asynchronously.
        // Progress and completion will arrive via studiostore:install-progress / install-complete.
        setHighlightedDownloadId(record.id);
        handleRecordDownload(app, record.version);
        return;
      }

      if (result.mode === 'native_download_manager') {
        setManagedDownloads((prev) =>
          prev.map((item) =>
            item.id === record.id
              ? {
                  ...item,
                  status: 'downloading',
                  progress: 10,
                }
              : item
          )
        );
        setInstallStates((prev) => {
          const next = { ...prev };
          delete next[app.id];
          return next;
        });
        setHighlightedDownloadId(record.id);
        showToast(`Downloading ${record.fileName} to Android Downloads. Tap the notification to install.`);
        handleRecordDownload(app, record.version);
        return;
      }

      if (!result.savedToFolder && result.blob.size > 0) {
        triggerBrowserSave(result.blob, result.fileName);
      }

      setManagedDownloads((prev) =>
        prev.map((item) =>
          item.id === record.id
            ? {
                ...item,
                status: 'completed',
                progress: 100,
                downloadedBytes: result.totalBytes,
                totalBytes: result.totalBytes,
                etaSeconds: 0,
                completedAt: Date.now(),
                objectUrl: result.objectUrl,
                blobStored: result.blob.size > 0,
              }
            : item
        )
      );

      // Clear active progress ring without faking an Android OS install!
      setInstallStates((prev) => {
        const next = { ...prev };
        delete next[app.id];
        return next;
      });

      setHighlightedDownloadId(record.id);
      if (settings.downloadNotifications) {
        if (result.mode === 'manifest_fallback') {
          showToast('No direct APK link is attached to this listing yet — saved release info only.');
        } else if (result.mode === 'browser_redirect') {
          showToast(`Opening download for ${result.fileName}. Open the APK on Android to install.`);
        } else {
          showToast(`Downloaded ${result.fileName}. Open it on Android to install.`);
        }
      }
      handleRecordDownload(app, record.version);
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') {
        setManagedDownloads((prev) =>
          prev.map((item) =>
            item.id === record.id
              ? { ...item, status: 'cancelled', etaSeconds: null, speedBps: 0 }
              : item
          )
        );
        setInstallStates((prev) => {
          const next = { ...prev };
          delete next[app.id];
          return next;
        });
        showToast(`Cancelled ${app.title} download.`);
      } else {
        const message = err instanceof Error ? err.message : t.downloadFailed;
        setManagedDownloads((prev) =>
          prev.map((item) =>
            item.id === record.id
              ? { ...item, status: 'failed', error: message, etaSeconds: null, speedBps: 0 }
              : item
          )
        );
        setInstallStates((prev) => ({
          ...prev,
          [app.id]: { phase: 'failed', progress: 0, message },
        }));
        showToast(message);
      }
    } finally {
      abortControllersRef.current.delete(record.id);
      pausedIdsRef.current.delete(record.id);
    }
  };
  startManagedDownloadRef.current = startManagedDownload;

  const handlePauseToggle = useCallback((id: string) => {
    const paused = pausedIdsRef.current.has(id);
    if (paused) {
      pausedIdsRef.current.delete(id);
      setManagedDownloads((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status: 'downloading' } : item))
      );
    } else {
      pausedIdsRef.current.add(id);
      setManagedDownloads((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, status: 'paused', etaSeconds: null, speedBps: 0 } : item
        )
      );
    }
  }, []);

  const handleCancelDownload = useCallback((id: string) => {
    const ctrl = abortControllersRef.current.get(id);
    if (ctrl) ctrl.abort();
    pausedIdsRef.current.delete(id);
  }, []);

  const handleRetryDownload = (record: DownloadRecord) => {
    const targetApp = displayApps.find((a) => a.id === record.appId);
    if (!targetApp) {
      showToast('Listing is no longer available.');
      return;
    }
    setManagedDownloads((prev) => prev.filter((item) => item.id !== record.id));
    startManagedDownload(targetApp);
  };

  const handleRemoveDownload = useCallback((id: string) => {
    setManagedDownloads((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.objectUrl && target.objectUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.objectUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
    setHighlightedDownloadId((prev) => (prev === id ? null : prev));
  }, []);

  const handleClearCompletedDownloads = useCallback(() => {
    setManagedDownloads((prev) => {
      prev.forEach((item) => {
        if (
          item.status === 'completed' &&
          item.objectUrl &&
          item.objectUrl.startsWith('blob:')
        ) {
          URL.revokeObjectURL(item.objectUrl);
        }
      });
      return prev.filter((item) => item.status === 'downloading' || item.status === 'paused');
    });
    clearDownloadHistoryStorage();
    setHighlightedDownloadId(null);
    showToast('Cleared download history.');
  }, [showToast]);

  const handleOpenDownloadedFile = (record: DownloadRecord) => {
    const liveApp = displayApps.find((a) => a.id === record.appId);
    if (record.isManifestFallback && liveApp) {
      const liveApkName = liveApp.fileName || `${liveApp.id}-${liveApp.currentVersion}.apk`;
      const liveUrl = normalizeApkDownloadUrl(liveApp.downloadUrl, liveApkName);
      if (liveUrl && isSafeDownloadUrl(liveUrl)) {
        handleRetryDownload(record);
        return;
      }
    }
    if (record.objectUrl && record.objectUrl.startsWith('blob:')) {
      const a = document.createElement('a');
      a.href = record.objectUrl;
      a.download = record.fileName;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    if (liveApp && isSafeDownloadUrl(normalizeApkDownloadUrl(liveApp.downloadUrl, liveApp.fileName))) {
      handleRetryDownload(record);
      return;
    }
    const effectiveUrl = record.downloadUrl || '';
    const normalizedUrl = normalizeApkDownloadUrl(effectiveUrl, record.fileName);
    if (normalizedUrl && isSafeDownloadUrl(normalizedUrl)) {
      const resolvedUrl = resolveHostedApiUrl(normalizedUrl);
      const a = document.createElement('a');
      a.href = resolvedUrl;
      a.download = record.fileName;
      if (!normalizedUrl.startsWith('/')) {
        a.target = '_blank';
      }
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    showToast('File is no longer cached in browser memory. Download again to reopen.');
  };

  const handleInstallDownloadedApk = (record: DownloadRecord) => {
    const liveApp = displayApps.find((a) => a.id === record.appId);
    if (record.objectUrl && record.objectUrl.startsWith('blob:')) {
      const a = document.createElement('a');
      a.href = record.objectUrl;
      a.download = record.fileName;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('Open the downloaded APK from your Android notifications to install.');
      return;
    }
    if (liveApp && isSafeDownloadUrl(normalizeApkDownloadUrl(liveApp.downloadUrl, liveApp.fileName))) {
      handleRetryDownload(record);
      return;
    }
    const effectiveUrl = record.downloadUrl || '';
    const normalizedUrl = normalizeApkDownloadUrl(effectiveUrl, record.fileName);
    if (normalizedUrl && isSafeDownloadUrl(normalizedUrl)) {
      const resolvedUrl = resolveHostedApiUrl(normalizedUrl);
      const a = document.createElement('a');
      a.href = resolvedUrl;
      a.download = record.fileName;
      if (!normalizedUrl.startsWith('/')) {
        a.target = '_blank';
      }
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('Open the APK from your Android Downloads folder to install.');
      return;
    }
    showToast('Tap Download again to fetch this APK before installing.');
  };

  const handleUnlockOrDownload = async (app: StoreApp) => {
    if (app.releaseAvailability === 'coming_soon') {
      await handleTogglePreRegister(app);
      return;
    }
    const price = Math.max(0, Math.floor(app.diamondPrice || 0));
    const pkg = getAppPackageName(app);
    const realPkg = realPkgByAppId[app.id];
    const isInstalled = Boolean(nativeInstalledMap[pkg] || (realPkg && nativeInstalledMap[realPkg]));
    if (app.passExclusive && !passActive && !isInstalled) {
      showToast('This app is exclusive to Studio Store Pass subscribers.');
      setStudioPassOpen(true);
      return;
    }
    const isUnlocked = Boolean(effectiveUnlockedMap[app.id]);
    const needsDiamondPurchase = price > 0 && !isUnlocked && !isInstalled;
    const isNativeUpdateReady = nativeAvailable && isInstalled && Boolean(updatesMapRef.current[app.id]);
    const willLaunchOnly = nativeAvailable && isInstalled && !isNativeUpdateReady;

    const inAndroidApk = isCapacitorAndroidShell();
    const canPromptBiometric = hasNativeBiometric();

    if (needsDiamondPurchase) {
      if (!user) {
        showToast(t.signInToEarnDiamonds);
        setAuthModalOpen(true);
        return;
      }
      // Buying content with Diamonds ALWAYS requires fingerprint/device-credential verification on Android.
      if (inAndroidApk || canPromptBiometric) {
        const bio = await requestNativeBiometric(
          'Confirm purchase with fingerprint',
          `Spend ${price} Diamonds to unlock ${app.title}`
        );
        if (!bio.success) {
          showToast(
            bio.error || 'Fingerprint verification is required to buy content with Diamonds.'
          );
          return;
        }
      }

      const res = await purchaseAppWithDiamonds(app, user);
      if (!res.unlocked) {
        if (res.reason === 'auth_required') {
          showToast(t.signInToEarnDiamonds);
          setAuthModalOpen(true);
          return;
        }
        showToast(t.needMoreDiamonds);
        setOfferPopupOpen(true);
        return;
      }
      setUnlockedAppIds((prev) => ({ ...prev, [app.id]: true }));
      if (res.reason !== 'already_unlocked') {
        setDiamonds(res.diamonds);
        setDiamondPulse((p) => p + 1);
        fetchUserDiamonds(user.uid)
          .then((rewards) => setDiamondClaims(rewards.claims))
          .catch(() => {});
        showToast(`${t.unlockSuccess}`);
      }
      setOfferPopupOpen(false);
    } else if (!willLaunchOnly && settings.requireFingerprintBeforeDownload && canPromptBiometric) {
      // Free downloads/updates prompt fingerprint when the Privacy setting is enabled.
      const bio = await requestNativeBiometric(
        'Confirm download with fingerprint',
        `Verify to download ${app.title} v${app.currentVersion}`
      );
      if (!bio.success) {
        showToast(bio.error || 'Fingerprint verification cancelled.');
        return;
      }
    }

    await startManagedDownload(app);
  };

  const handleQuickDownload = (app: StoreApp) => {
    void handleUnlockOrDownload(app);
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
    setAdminInitialTab(undefined);
  }, []);

  const clearDeveloperIntent = useCallback(() => {
    setDeveloperEditApp(null);
  }, []);

  const canEditApp = useCallback(
    (app: StoreApp | null | undefined): boolean => {
      if (!app || !user || app.isSamplePreview) return false;
      const isAdminStaff =
        staffAccess.isStaff &&
        (staffAccess.isOwner ||
          staffAccess.isFullAdmin ||
          staffAccess.role === 'owner' ||
          staffAccess.role === 'admin' ||
          staffAccess.role === 'moderator');
      if (isAdminStaff) {
        return true;
      }
      const isApprovedDeveloper =
        developerProfile?.status === 'approved' || Boolean(staffAccess.isDeveloper);
      return isApprovedDeveloper && Boolean(app.ownerId && app.ownerId === user.uid);
    },
    [user, staffAccess, developerProfile]
  );

  const handleEditAppFromStore = useCallback(
    (app: StoreApp) => {
      if (!user || app.isSamplePreview) return;
      const isAdminStaff =
        staffAccess.isStaff &&
        (staffAccess.isOwner ||
          staffAccess.isFullAdmin ||
          staffAccess.role === 'owner' ||
          staffAccess.role === 'admin' ||
          staffAccess.role === 'moderator');
      if (isAdminStaff) {
        setSelectedApp(null);
        setAdminReleaseApp(null);
        setAdminEditApp(app);
        setActiveSection('admin');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const isApprovedDeveloper =
        developerProfile?.status === 'approved' || Boolean(staffAccess.isDeveloper);
      if (isApprovedDeveloper && app.ownerId && app.ownerId === user.uid) {
        setSelectedApp(null);
        setDeveloperEditApp(app);
        setActiveSection('developer');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      showToast('You do not have permission to edit this app.');
    },
    [user, staffAccess, developerProfile, showToast]
  );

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
    if (storeConfig.featuredIds.length > 0 && activeSection === 'apps') {
      const ordered = storeConfig.featuredIds
        .map((id) => pool.find((a) => a.id === id))
        .filter((a): a is StoreApp => Boolean(a));
      if (ordered.length > 0) return ordered.slice(0, 6);
    }
    const featured = pool
      .filter((a) => a.featured)
      .sort((a, b) => (a.featuredOrder ?? 99) - (b.featuredOrder ?? 99));
    const rest = pool.filter((a) => !a.featured);
    return [...featured, ...rest].slice(0, 5);
  }, [activeSection, scopedApps, publicApps, storeConfig.featuredIds]);

  useEffect(() => {
    const slideIds = featuredSlides.map((a) => a.id).slice(0, 6);
    if (slideIds.length === 0) return;

    // Seed immediately from already-loaded topComments
    const seeded: Record<string, { sum: number; count: number }> = {};
    for (const item of topComments) {
      const id = item.app.id;
      const r = Number(item.review.rating || 0);
      if (r <= 0) continue;
      if (!seeded[id]) seeded[id] = { sum: 0, count: 0 };
      seeded[id].sum += r;
      seeded[id].count += 1;
    }
    if (Object.keys(seeded).length > 0) {
      setFeaturedRatingsMap((prev) => {
        const next = { ...prev };
        for (const [id, entry] of Object.entries(seeded)) {
          if (!next[id] || next[id].count < entry.count) {
            next[id] = { avg: entry.sum / entry.count, count: entry.count };
          }
        }
        return next;
      });
    }

    let active = true;
    void Promise.allSettled(
      slideIds.map(async (id) => ({ id, reviews: await fetchAppReviews(id) }))
    ).then((results) => {
      if (!active) return;
      const updates: Record<string, { avg: number; count: number }> = {};
      for (const r of results) {
        if (r.status !== 'fulfilled') continue;
        const { id, reviews } = r.value;
        const valid = reviews.filter((rev) => Number(rev.rating) > 0);
        if (valid.length > 0) {
          const sum = valid.reduce((acc, rev) => acc + Number(rev.rating), 0);
          updates[id] = { avg: sum / valid.length, count: valid.length };
        }
      }
      if (Object.keys(updates).length > 0) {
        setFeaturedRatingsMap((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
    };
  }, [featuredSlides, topComments]);

  const suggestedForYou = useMemo(() => {
    return [...scopedApps].sort((a, b) => b.downloadCount - a.downloadCount).slice(0, 9);
  }, [scopedApps]);

  const comingSoonApps = useMemo(
    () => scopedApps.filter((a) => a.releaseAvailability === 'coming_soon'),
    [scopedApps]
  );

  const handleCheckUpdates = useCallback(async () => {
    setCheckingUpdates(true);
    const freshList = await refreshApps(true);
    const freshPublic = freshList.filter((a) => a.status === 'published');

    const available = hasNativeAppDetector();
    setNativeAvailable(available);
    if (!available) {
      setCheckingUpdates(false);
      showToast(t.detectionUnavailableTitle);
      return;
    }

    const result = requestNativeInstalledScan(freshPublic.map(getAppPackageName));
    const mergedInstalled = { ...nativeInstalledMap, ...result.installed };
    const mergedVersions = { ...nativeVersionsMap, ...result.versions };
    setNativeInstalledMap(mergedInstalled);
    setNativeVersionsMap(mergedVersions);

    const now = new Date().toISOString();
    setLastScanTime(now);
    saveLastScanTime(now);

    const detectedApps: InstalledDeviceApp[] = freshPublic
      .filter((a) => mergedInstalled[getAppPackageName(a)])
      .map((a) => {
        const pkg = getAppPackageName(a);
        return {
          packageName: pkg,
          version: mergedVersions[pkg] || a.currentVersion,
          appId: a.id,
          source: 'native',
          detectedAt: now,
        };
      });

    const freshEval = evaluateDeviceUpdates(freshPublic, detectedApps);
    setCheckingUpdates(false);
    const count = freshEval.updatesAvailable.length;
    showToast(
      count > 0
        ? `${count} update${count === 1 ? '' : 's'} available on this device.`
        : t.upToDate
    );
  }, [nativeInstalledMap, nativeVersionsMap, refreshApps, showToast, t.detectionUnavailableTitle, t.upToDate]);

  // Listen for Android PackageInstaller session progress and completion events
  useEffect(() => {

    const onInstallProgress = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          appId?: string;
          packageName?: string;
          progress?: number;
          phase?: string;
          downloadedBytes?: number;
          totalBytes?: number;
          speedBps?: number;
          etaSeconds?: number;
        }>
      ).detail;
      if (!detail) return;
      const appId = (detail.appId || '').trim();
      const pkg = (detail.packageName || '').toLowerCase();
      const pct = typeof detail.progress === 'number' ? detail.progress : 0;
      const phase = detail.phase === 'installing' ? 'installing' : 'downloading';
      const downloadedBytes =
        typeof detail.downloadedBytes === 'number' && detail.downloadedBytes >= 0
          ? detail.downloadedBytes
          : undefined;
      const totalBytes =
        typeof detail.totalBytes === 'number' && detail.totalBytes > 0
          ? detail.totalBytes
          : undefined;
      const speedBps =
        typeof detail.speedBps === 'number' && detail.speedBps >= 0
          ? detail.speedBps
          : undefined;
      const etaSeconds =
        typeof detail.etaSeconds === 'number' && detail.etaSeconds >= 0
          ? detail.etaSeconds
          : undefined;
      const matchedApp =
        (appId ? publicApps.find((a) => a.id === appId) : undefined) ||
        (pkg ? publicApps.find((a) => getAppPackageName(a).toLowerCase() === pkg) : undefined);
      if (matchedApp) {
        setInstallStates((prev) => {
          const prevState = prev[matchedApp.id];
          return {
            ...prev,
            [matchedApp.id]: {
              phase,
              progress: pct,
              downloadedBytes: downloadedBytes ?? prevState?.downloadedBytes,
              totalBytes: totalBytes ?? prevState?.totalBytes,
              speedBps: speedBps ?? prevState?.speedBps,
              etaSeconds: etaSeconds !== undefined ? etaSeconds : prevState?.etaSeconds,
            },
          };
        });
      }
      setManagedDownloads((prev) =>
        prev.map((item) => {
          const matchesId = Boolean(appId && item.appId === appId);
          const matchesPkg = Boolean(pkg && (item.packageName || '').toLowerCase() === pkg);
          if ((matchesId || matchesPkg) && (item.status === 'downloading' || item.status === 'completed')) {
            return {
              ...item,
              status: 'downloading',
              progress: pct,
              ...(downloadedBytes !== undefined ? { downloadedBytes } : {}),
              ...(totalBytes !== undefined ? { totalBytes } : {}),
              ...(speedBps !== undefined ? { speedBps } : {}),
              ...(etaSeconds !== undefined ? { etaSeconds } : {}),
            };
          }
          return item;
        })
      );
    };

    const onInstallComplete = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          appId?: string;
          packageName?: string;
          realPackageName?: string;
          success?: boolean;
          message?: string;
        }>
      ).detail;
      if (!detail) return;
      const appId = (detail.appId || '').trim();
      const pkg = (detail.packageName || '').toLowerCase();
      const realPkg = (detail.realPackageName || '').toLowerCase();
      const matchedApp =
        (appId ? publicApps.find((a) => a.id === appId) : undefined) ||
        (pkg ? publicApps.find((a) => getAppPackageName(a).toLowerCase() === pkg) : undefined) ||
        (realPkg ? publicApps.find((a) => getAppPackageName(a).toLowerCase() === realPkg) : undefined);
      const listingPkg = matchedApp ? getAppPackageName(matchedApp).toLowerCase() : pkg;

      if (detail.success) {
        setNativeInstalledMap((prev) => ({
          ...prev,
          ...(listingPkg ? { [listingPkg]: true } : {}),
          ...(realPkg ? { [realPkg]: true } : {}),
        }));
        if (matchedApp && realPkg) {
          setRealPkgByAppId((prev) => {
            if (prev[matchedApp.id] === realPkg) return prev;
            const next = { ...prev, [matchedApp.id]: realPkg };
            try {
              localStorage.setItem('studiostore-real-pkgs-v1', JSON.stringify(next));
            } catch {
              // Ignore storage quota errors
            }
            return next;
          });
        }
        if (matchedApp) {
          setInstallStates((prev) => ({
            ...prev,
            [matchedApp.id]: { phase: 'installed', progress: 100 },
          }));
          if (autoOpenEnabledRef.current) {
            setPendingAutoOpen({ app: matchedApp, secondsLeft: 5 });
          }
          window.setTimeout(() => {
            setInstallStates((prev) => {
              if (prev[matchedApp.id]?.phase !== 'installed') return prev;
              const next = { ...prev };
              delete next[matchedApp.id];
              return next;
            });
          }, 4200);
        }
        setManagedDownloads((prev) =>
          prev.map((item) => {
            const matchesId = Boolean(appId && item.appId === appId);
            const matchesPkg = Boolean(pkg && (item.packageName || '').toLowerCase() === pkg);
            if (matchesId || matchesPkg) {
              return { ...item, status: 'completed', progress: 100, completedAt: Date.now() };
            }
            return item;
          })
        );
        const res = requestNativeInstalledScan(publicApps.map(getAppPackageName));
        if (Object.keys(res.installed).length > 0) {
          setNativeInstalledMap((prev) => ({ ...prev, ...res.installed }));
        }
        if (Object.keys(res.versions).length > 0) {
          setNativeVersionsMap((prev) => ({ ...prev, ...res.versions }));
        }
        showToast(detail.message || 'App installed successfully!');
      } else {
        if (matchedApp) {
          setInstallStates((prev) => ({
            ...prev,
            [matchedApp.id]: { phase: 'failed', progress: 0, message: detail.message },
          }));
        }
        setManagedDownloads((prev) =>
          prev.map((item) => {
            const matchesId = Boolean(appId && item.appId === appId);
            const matchesPkg = Boolean(pkg && (item.packageName || '').toLowerCase() === pkg);
            if ((matchesId || matchesPkg) && item.status === 'downloading') {
              return { ...item, status: 'failed', error: detail.message };
            }
            return item;
          })
        );
        if (detail.message) {
          showToast(detail.message);
        }
      }
    };

    const onUninstallComplete = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          appId?: string;
          packageName?: string;
          success?: boolean;
          message?: string;
        }>
      ).detail;
      if (!detail) return;
      if (!detail.success) {
        if (detail.message) showToast(detail.message);
        return;
      }
      const removedPkg = (detail.packageName || '').trim().toLowerCase();
      const appId = (detail.appId || '').trim();
      const matchedApps = publicApps.filter((a) => {
        if (appId && a.id === appId) return true;
        const listing = getAppPackageName(a).toLowerCase();
        const mappedReal = (realPkgByAppId[a.id] || '').toLowerCase();
        return Boolean(removedPkg && (listing === removedPkg || mappedReal === removedPkg));
      });
      setNativeInstalledMap((prev) => {
        const next = { ...prev };
        if (removedPkg) delete next[removedPkg];
        matchedApps.forEach((a) => {
          delete next[getAppPackageName(a).toLowerCase()];
          const mapped = realPkgByAppId[a.id];
          if (mapped) delete next[mapped.toLowerCase()];
        });
        return next;
      });
      setNativeVersionsMap((prev) => {
        const next = { ...prev };
        if (removedPkg) delete next[removedPkg];
        matchedApps.forEach((a) => {
          delete next[getAppPackageName(a).toLowerCase()];
          const mapped = realPkgByAppId[a.id];
          if (mapped) delete next[mapped.toLowerCase()];
        });
        return next;
      });
      if (matchedApps.length > 0) {
        setRealPkgByAppId((prev) => {
          const next = { ...prev };
          let changed = false;
          matchedApps.forEach((a) => {
            if (next[a.id]) {
              delete next[a.id];
              changed = true;
            }
          });
          if (changed) {
            try {
              localStorage.setItem('studiostore-real-pkgs-v1', JSON.stringify(next));
            } catch {
              // Ignore
            }
          }
          return changed ? next : prev;
        });
        setInstallStates((prev) => {
          const next = { ...prev };
          matchedApps.forEach((a) => delete next[a.id]);
          return next;
        });
      }
      showToast(detail.message || 'App uninstalled.');
    };

    window.addEventListener(NATIVE_INSTALL_PROGRESS_EVENT, onInstallProgress);
    window.addEventListener(NATIVE_INSTALL_COMPLETE_EVENT, onInstallComplete);
    window.addEventListener(NATIVE_UNINSTALL_COMPLETE_EVENT, onUninstallComplete);
    return () => {
      window.removeEventListener(NATIVE_INSTALL_PROGRESS_EVENT, onInstallProgress);
      window.removeEventListener(NATIVE_INSTALL_COMPLETE_EVENT, onInstallComplete);
      window.removeEventListener(NATIVE_UNINSTALL_COMPLETE_EVENT, onUninstallComplete);
    };
  }, [publicApps, realPkgByAppId, showToast]);

  const shelves: { title: string; icon: LucideIcon; tone: M3Tone; apps: StoreApp[]; onSeeAll?: () => void }[] = useMemo(() => {
    if (activeSection === 'games') {
      const games = publicApps.filter((a) => a.category === 'games');
      return [
        { title: t.editorsChoice, icon: Sparkles, tone: 'primary', apps: games },
        { title: t.mostPlayed, icon: Flame, tone: 'secondary', apps: [...games].sort((a, b) => b.downloadCount - a.downloadCount) },
        { title: t.recentlyUpdated, icon: Clock, tone: 'tertiary', apps: [...games].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)) },
      ];
    }
    if (activeSection === 'tools') {
      const tools = publicApps.filter((a) => a.category === 'tools');
      return [
        { title: t.essentialTools, icon: Wrench, tone: 'primary', apps: tools },
        { title: t.popularUtilities, icon: Flame, tone: 'secondary', apps: [...tools].sort((a, b) => b.downloadCount - a.downloadCount) },
        { title: t.recentlyUpdated, icon: Clock, tone: 'tertiary', apps: [...tools].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)) },
      ];
    }

    const editors = publicApps.filter((a) => a.featured).concat(publicApps.filter((a) => !a.featured)).slice(0, 7);
    const commApps = publicApps.filter((a) => a.category === 'apps');
    const toolsShelf = publicApps.filter((a) => a.category === 'tools');
    const gamesShelf = publicApps.filter((a) => a.category === 'games');
    const recentShelf = [...publicApps].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate)).slice(0, 7);

    const map: Record<string, { title: string; icon: LucideIcon; tone: M3Tone; apps: StoreApp[]; onSeeAll?: () => void }> = {
      apps: { title: t.everydayApps, icon: Grid2x2, tone: 'primary', apps: commApps, onSeeAll: () => setBrowseTab('top-charts') },
      tools: { title: t.toolsAndUtilities, icon: Wrench, tone: 'tertiary', apps: toolsShelf, onSeeAll: () => handleSelectSection('tools') },
      games: { title: t.games, icon: Gamepad2, tone: 'secondary', apps: gamesShelf, onSeeAll: () => handleSelectSection('games') },
      recent: { title: t.recentlyUpdated, icon: History, tone: 'neutral', apps: recentShelf, onSeeAll: () => handleSelectSection('updates') },
    };

    const shelfIds =
      storeConfig.sectionOrder.length > 0
        ? storeConfig.sectionOrder.filter((id) => id in map)
        : ['apps', 'tools', 'games', 'recent'];
    const remaining = Object.keys(map).filter((id) => !shelfIds.includes(id));
    return [
      { title: t.editorsChoice, icon: Sparkles, tone: 'primary', apps: editors },
      ...[...shelfIds, ...remaining].map((id) => map[id]),
    ];
  }, [activeSection, publicApps, handleSelectSection, t, storeConfig.sectionOrder]);

  const isAdminView = activeSection === 'admin' && Boolean(user) && staffAccess.isStaff;
  const isBrowseSection =
    activeSection === 'apps' || activeSection === 'games' || activeSection === 'tools' || (activeSection === 'admin' && !isAdminView);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--md-surface)] text-[var(--md-on-surface)] transition-colors duration-200">
      <Header
        activeSection={isAdminView ? 'admin' : activeSection === 'admin' ? 'apps' : activeSection}
        onSelectSection={handleSelectSection}
        user={user}
        staffAccess={staffAccess}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onOpenLibrary={() => setLibraryOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        updateCount={deviceEvaluation.updatesAvailable.length}
        activeDownloadCount={
          managedDownloads.filter((d) => d.status === 'downloading' || d.status === 'paused').length
        }
        unreadOfferCount={totalUnreadNotifications}
        onOpenVersion={() => setVersionOpen(true)}
        diamonds={diamonds}
        diamondPulse={diamondPulse}
        isPassSubscriber={passActive}
        passGoldBadge={passGoldBadge}
      />

      <main className="flex-1 md:ps-24 lg:ps-64 pt-2 sm:pt-3 pb-28 md:pb-24">
        <ErrorBoundary compact onReset={() => handleSelectSection('apps')}>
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
              onClick={() => refreshApps(true)}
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
            storeConfig={storeConfig}
            onSaveStoreConfig={(cfg) => setStoreConfig(cfg)}
            onRefresh={async () => {
              await refreshApps(true);
            }}
            onNotify={showToast}
            onConnectGoogle={handleSignIn}
            onRefreshAuth={refreshAuthenticatedUser}
            pendingDeveloperCount={pendingDeveloperCount}
            onDevelopersChanged={() => {
              void refreshPendingDeveloperRequests(false);
            }}
            initialTab={adminInitialTab}
            initialEditApp={adminEditApp}
            initialReleaseApp={adminReleaseApp}
            onClearInitialIntent={clearAdminIntent}
          />
        ) : activeSection === 'downloads' ? (
          <DownloadsPage
            downloads={managedDownloads}
            apps={publicApps}
            settings={settings}
            highlightedId={highlightedDownloadId}
            onPauseToggle={handlePauseToggle}
            onCancel={handleCancelDownload}
            onRetry={handleRetryDownload}
            onRemove={handleRemoveDownload}
            onClearCompleted={handleClearCompletedDownloads}
            onOpenFile={handleOpenDownloadedFile}
            onInstallApk={handleInstallDownloadedApk}
            onChooseFolder={handleChooseDownloadFolder}
            onUpdateSettings={handleUpdateSettings}
            onSelectApp={(item) => setSelectedApp(item)}
            onDismissHighlight={() => setHighlightedDownloadId(null)}
            pendingWifiQueue={pendingWifiQueue}
            onDownloadPendingOnData={(queued) => {
              const target = publicApps.find((a) => a.id === queued.appId);
              if (!target) {
                setPendingWifiQueue(removePendingWifiDownload(queued.appId));
                return;
              }
              void startManagedDownload(target, { forceMobileData: true });
            }}
            onCancelPendingWifi={(appId) => {
              setPendingWifiQueue(removePendingWifiDownload(appId));
            }}
          />
        ) : activeSection === 'settings' ? (
          <SettingsPage
            settings={settings}
            user={user}
            developerProfile={developerProfile}
            detectedCountry={detectedCountry}
            onUpdateSettings={handleUpdateSettings}
            onChooseFolder={handleChooseDownloadFolder}
            onClearHistory={handleClearCompletedDownloads}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onOpenStoreVersion={() => setVersionOpen(true)}
            onOpenDeveloperPortal={() => handleSelectSection('developer')}
            onOpenPortal={() => handleSelectSection('portal')}
          />
        ) : activeSection === 'developer' ? (
          user ? (
            <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6">
              <DeveloperPortal
                user={user}
                profile={developerProfile}
                staffAccess={staffAccess}
                onRefreshProfile={() => refreshDeveloperProfile(user.uid)}
                onRefreshAuth={refreshAuthenticatedUser}
                onRefreshStore={async () => {
                  await refreshApps(true);
                }}
                onNotify={showToast}
                onConnectGoogle={handleSignIn}
                initialEditApp={developerEditApp}
                onClearInitialIntent={clearDeveloperIntent}
              />
            </div>
          ) : (
            <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center mx-auto">
                <Code2 className="w-8 h-8" />
              </div>
              <h2 className="font-display text-2xl font-bold text-[var(--md-on-surface)]">
                {t.developerPortal}
              </h2>
              <p className="text-sm text-[var(--md-on-surface-variant)]">
                Sign in with Google or email to apply for developer access, publish your own APKs, and track releases and reviews.
              </p>
              <button
                type="button"
                onClick={handleSignIn}
                className="px-6 py-3 rounded-full bg-[var(--md-primary)] hover:bg-[var(--md-primary-hover)] text-[var(--md-on-primary)] text-sm font-semibold transition-colors"
              >
                {t.signInGoogle}
              </button>
            </div>
          )
        ) : activeSection === 'updates' ? (
          <UpdatesPanel
            catalogApps={sortedByNewest}
            evaluation={deviceEvaluation}
            nativeAvailable={nativeAvailable}
            installedMap={nativeInstalledMap}
            installStates={installStates}
            lastScanTime={lastScanTime}
            checkingUpdates={checkingUpdates}
            onCheckUpdates={handleCheckUpdates}
            onOpenApp={(item) => setSelectedApp(item)}
            onQuickDownload={handleQuickDownload}
            onOpenNativeApp={handleOpenNativeApp}
            onUninstallNativeApp={handleUninstallNativeApp}
          />
        ) : activeSection === 'offers' ? (
          <NotificationsOffersPage
            offers={activeOffers}
            offerStates={offerStates}
            apps={publicApps}
            installedMap={nativeInstalledMap}
            userCountry={userCountry}
            isSignedIn={Boolean(user)}
            onRequireAuth={() => setAuthModalOpen(true)}
            initialOfferId={selectedOfferId}
            onClearInitialOffer={() => setSelectedOfferId(null)}
            onBack={() => handleSelectSection('apps')}
            onMarkRead={handleMarkOfferRead}
            onDismiss={handleDismissOffer}
            onMarkAllRead={handleMarkAllOffersRead}
            onClaimOffer={handleClaimOffer}
            onOpenApp={(item) => setSelectedApp(item)}
            onQuickDownload={handleQuickDownload}
            onNavigateSection={handleSelectSection}
            preRegisteredMap={preRegisteredBooleanMap}
            onTogglePreRegister={handleTogglePreRegister}
            pendingDeveloperRequests={staffAccess.isFullAdmin ? pendingDeveloperRequests : []}
            onReviewDeveloperRequests={() => {
              setAdminInitialTab('developers');
              handleSelectSection('admin');
            }}
          />
        ) : activeSection === 'portal' ? (
          <PortalLandingPage
            apps={publicApps}
            onExploreApp={() => handleSelectSection('apps')}
            onOpenApp={(item) => setSelectedApp(item)}
            onNotify={showToast}
          />
        ) : (
          <div>
            {isBrowseSection && (
              <div className="sticky top-[calc(env(safe-area-inset-top,0px)+74px)] z-20 bg-[var(--md-surface)]/95 backdrop-blur-md border-b border-[var(--md-outline-variant)]/35">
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
                        className={`group relative py-3.5 text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                          active
                            ? 'text-[var(--md-primary)]'
                            : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                        }`}
                      >
                        <TabIcon
                          className={`w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                            active ? 'animate-icon-pop' : ''
                          }`}
                          strokeWidth={active ? 2.3 : 1.9}
                        />
                        {tab.label}
                        {active && (
                          <span
                            aria-hidden="true"
                            className="animate-tab-indicator absolute bottom-0 left-1/2 -translate-x-1/2 w-16 sm:w-full h-[3px] rounded-t-full bg-[var(--md-primary)]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {loadError && (
              <div
                role="alert"
                className="mx-4 sm:mx-6 lg:mx-8 mt-4 px-4 py-3 rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 text-sm text-amber-800 dark:text-amber-200 flex items-center justify-between gap-3"
              >
                <span className="min-w-0">{loadError}</span>
                <button
                  type="button"
                  onClick={() => refreshApps(true)}
                  className="shrink-0 px-3.5 py-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
                >
                  {t.retry}
                </button>
              </div>
            )}

            {loadingApps && !cloudCatalogSynced && !hasCloudApps ? (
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
              <div
                key={`for-you-${activeSection}`}
                className="pt-7 pb-6 sm:pt-8 sm:pb-8 space-y-7 sm:space-y-9 max-w-7xl animate-page-enter"
              >
                {publicApps.length === 0 ? (
                  <div className="mx-4 sm:mx-6 lg:mx-8 rounded-[28px] bg-[var(--md-surface-container)] p-10 text-center space-y-3 flex flex-col items-center">
                    <span className="w-12 h-12 rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] inline-flex items-center justify-center">
                      <PackageSearch className="w-6 h-6" strokeWidth={2} />
                    </span>
                    <h2 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
                      No published apps yet
                    </h2>
                    <p className="text-sm text-[var(--md-on-surface-variant)]">
                      Published apps, tools, and games will appear here as soon as they go live.
                    </p>
                  </div>
                ) : (
                  <>
                {storeConfig.announcementEnabled &&
                  storeConfig.announcementText.trim() &&
                  !announcementDismissed && (
                    <div className="mx-4 sm:mx-6 lg:mx-8 rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] px-4 py-3 flex items-center gap-3">
                      <Megaphone className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                      <p className="text-xs sm:text-sm font-medium flex-1">
                        {storeConfig.announcementText}
                      </p>
                      <button
                        type="button"
                        onClick={() => setAnnouncementDismissed(true)}
                        aria-label="Dismiss announcement"
                        className="p-1 rounded-full hover:bg-black/10 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                {(() => {
                  const defaultOrder = ['featured', 'trending', 'suggested', 'apps', 'tools', 'games', 'recent'];
                  const effectiveOrder =
                    activeSection === 'apps' && storeConfig.sectionOrder.length > 0
                      ? storeConfig.sectionOrder.includes('trending')
                        ? storeConfig.sectionOrder
                        : (() => {
                            const copy = [...storeConfig.sectionOrder];
                            const fi = copy.indexOf('featured');
                            if (fi >= 0) copy.splice(fi + 1, 0, 'trending');
                            else copy.unshift('trending');
                            return copy;
                          })()
                      : defaultOrder;
                  const shortcutBar = activeSection === 'apps' && (
                    <div
                      key="shortcuts"
                      className="flex items-center gap-2.5 overflow-x-auto no-scrollbar px-4 sm:px-6 lg:px-8"
                    >
                      {[
                        { id: 'apps', label: t.apps, onClick: () => setBrowseTab('categories'), icon: Grid2x2, tone: 'primary' as M3Tone },
                        { id: 'tools', label: t.tools, onClick: () => handleSelectSection('tools'), icon: Wrench, tone: 'tertiary' as M3Tone },
                        { id: 'games', label: t.games, onClick: () => handleSelectSection('games'), icon: Gamepad2, tone: 'secondary' as M3Tone },
                        { id: 'charts', label: t.topCharts, onClick: () => setBrowseTab('top-charts'), icon: Trophy, tone: 'primary' as M3Tone },
                        { id: 'offers', label: t.notificationsAndOffers, onClick: () => handleSelectSection('offers'), icon: Bell, tone: 'tertiary' as M3Tone },
                        { id: 'library', label: t.myLibrary, onClick: () => setLibraryOpen(true), icon: Bookmark, tone: 'secondary' as M3Tone },
                        { id: 'updates', label: t.updates, onClick: () => handleSelectSection('updates'), icon: History, tone: 'neutral' as M3Tone },
                      ].map((shortcut, sIdx) => {
                        const SIcon = shortcut.icon;
                        const badgeCount =
                          shortcut.id === 'updates'
                            ? deviceEvaluation.updatesAvailable.length
                            : shortcut.id === 'offers'
                              ? totalUnreadNotifications
                              : 0;
                        return (
                          <button
                            key={shortcut.id}
                            type="button"
                            onClick={shortcut.onClick}
                            style={{ animationDelay: `${sIdx * 32}ms` }}
                            className={`group hover-lift animate-stagger-in shrink-0 inline-flex items-center gap-2 ps-2 pe-4 py-2 rounded-2xl bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-xs sm:text-sm font-semibold text-[var(--md-on-surface)] whitespace-nowrap ${
                              shortcut.id === 'offers' ? 'hover-bell' : ''
                            }`}
                          >
                            <span className={`w-7 h-7 rounded-[10px] ring-1 ring-inset ring-[var(--md-outline-variant)]/35 flex items-center justify-center transition-transform duration-200 group-hover:scale-105 ${M3_TONE_CLASSES[shortcut.tone]}`}>
                              <SIcon className="w-4 h-4" strokeWidth={2.1} />
                            </span>
                            <span>{shortcut.label}</span>
                            {badgeCount > 0 && (
                              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-[10px] font-bold flex items-center justify-center tabular-nums">
                                {badgeCount > 9 ? '9+' : badgeCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );

                  if (activeSection !== 'apps') {
                    return (
                      <>
                        {featuredSlides.length > 0 && (
                          <AppCarouselBanner
                            apps={featuredSlides}
                            onOpen={(item) => setSelectedApp(item)}
                            onQuickDownload={handleQuickDownload}
                            installedMap={nativeInstalledMap}
                            updatesMap={updatesMap}
                            unlockedMap={effectiveUnlockedMap}
                            preRegisteredMap={preRegisteredBooleanMap}
                            onTogglePreRegister={handleTogglePreRegister}
                            installStates={installStates}
                            ratingsMap={featuredRatingsMap}
                            onOpenNativeApp={handleOpenNativeApp}
                          />
                        )}
                        <AppGroupedShelf
                          title={activeSection === 'games' ? t.recommendedGames : t.topUtilities}
                          icon={Trophy}
                          tone="primary"
                          apps={suggestedForYou}
                          onOpenApp={(item) => setSelectedApp(item)}
                          onQuickDownload={handleQuickDownload}
                          onSeeAll={() => setBrowseTab('top-charts')}
                          installedMap={nativeInstalledMap}
                          updatesMap={updatesMap}
                          unlockedMap={effectiveUnlockedMap}
                          preRegisteredMap={preRegisteredBooleanMap}
                          onTogglePreRegister={handleTogglePreRegister}
                          installStates={installStates}
                          onOpenNativeApp={handleOpenNativeApp}
                        />
                        {comingSoonApps.length > 0 && (
                          <AppShelf
                            title={t.comingSoonSectionTitle}
                            icon={Clock}
                            tone="secondary"
                            apps={comingSoonApps}
                            onOpenApp={(item) => setSelectedApp(item)}
                            unlockedMap={effectiveUnlockedMap}
                            installedMap={nativeInstalledMap}
                          />
                        )}
                        {shelves.map((shelf) => (
                          <AppShelf
                            key={shelf.title}
                            title={shelf.title}
                            icon={shelf.icon}
                            tone={shelf.tone}
                            apps={shelf.apps}
                            onOpenApp={(item) => setSelectedApp(item)}
                            onSeeAll={shelf.onSeeAll || (() => setBrowseTab('top-charts'))}
                            unlockedMap={effectiveUnlockedMap}
                            installedMap={nativeInstalledMap}
                          />
                        ))}
                      </>
                    );
                  }

                  const editorsShelf = shelves.find((s) => s.title === t.editorsChoice);
                  const shelfById: Record<string, (typeof shelves)[number] | undefined> = {
                    apps: shelves.find((s) => s.title === t.everydayApps),
                    tools: shelves.find((s) => s.title === t.toolsAndUtilities),
                    games: shelves.find((s) => s.title === t.games),
                    recent: shelves.find((s) => s.title === t.recentlyUpdated),
                  };

                  let renderedShortcuts = false;
                  let renderedCommentsSlider = false;
                  const middleCommentsNode = topComments.length > 0 ? (
                    <div key="what-users-commented" className="px-4 sm:px-6 lg:px-8 pt-1">
                      <TopCommentsSlider
                        variant="store"
                        title="What users commented on"
                        subtitle="Featured community feedback & top reviews from Studio Store users"
                        items={topComments.map((c) => ({ review: c.review, app: c.app }))}
                        onOpenApp={(item) => setSelectedApp(item)}
                        currentUserId={user?.uid}
                        currentUserPassActive={passActive}
                        passGoldBadge={passGoldBadge}
                        passCommentFrame={passCommentFrame}
                      />
                    </div>
                  ) : null;
                  const commentInsertAfterIdx = Math.max(0, Math.floor((effectiveOrder.length - 1) / 2));

                  return (
                    <>
                      {effectiveOrder.map((secId, secIdx) => {
                        if (secId === 'featured' && featuredSlides.length > 0) {
                          const node = (
                            <div key="featured" className="space-y-5">
                              <AppCarouselBanner
                                apps={featuredSlides}
                                onOpen={(item) => setSelectedApp(item)}
                                onQuickDownload={handleQuickDownload}
                                installedMap={nativeInstalledMap}
                                updatesMap={updatesMap}
                                unlockedMap={effectiveUnlockedMap}
                                preRegisteredMap={preRegisteredBooleanMap}
                                onTogglePreRegister={handleTogglePreRegister}
                                installStates={installStates}
                                ratingsMap={featuredRatingsMap}
                                onOpenNativeApp={handleOpenNativeApp}
                              />
                              {!renderedShortcuts && shortcutBar}
                            </div>
                          );
                          renderedShortcuts = true;
                          return node;
                        }
                        if (secId === 'trending') {
                          return (
                            <TrendingSection
                              key="trending"
                              items={storeConfig.trendingItems || []}
                              apps={publicApps}
                              installedMap={nativeInstalledMap}
                              onOpenApp={(item) => setSelectedApp(item)}
                              onSeeAll={() => setBrowseTab('top-charts')}
                            />
                          );
                        }
                        if (secId === 'suggested') {
                          const shouldRenderCommentsAfterSuggested =
                            Boolean(middleCommentsNode) && !renderedCommentsSlider;
                          if (shouldRenderCommentsAfterSuggested) {
                            renderedCommentsSlider = true;
                          }
                          const node = (
                            <div key="suggested" className="space-y-7 sm:space-y-9">
                              {!renderedShortcuts && shortcutBar}
                              <div className="px-4 sm:px-6 lg:px-8">
                                <button
                                  type="button"
                                  onClick={() => setStudioPassOpen(true)}
                                  className="w-full text-left relative overflow-hidden rounded-[26px] bg-gradient-to-r from-amber-500 via-orange-600 to-[#B91C1C] px-5 py-4 sm:px-6 sm:py-5 text-white shadow-md hover:brightness-105 active:scale-[0.995] transition flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                                >
                                  <div className="pointer-events-none absolute -top-10 -right-8 h-36 w-36 rounded-full bg-white/15 blur-2xl" />
                                  <div className="relative flex items-center gap-3.5 min-w-0">
                                    <span className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center shrink-0">
                                      <Crown className="w-6 h-6 text-white" strokeWidth={2.4} />
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <p className="font-display text-base sm:text-lg font-extrabold tracking-tight leading-tight">
                                          Studio Store Pass
                                        </p>
                                        {passActive && <PassMemberBadge label="Pass Member" />}
                                      </div>
                                      <p className="text-xs text-white/90 mt-0.5 line-clamp-2">
                                        {passActive
                                          ? `Active · ${passDaysLeft} day${passDaysLeft === 1 ? '' : 's'} remaining · 2× daily, +50% download rewards, priority comments & monthly +${STUDIO_PASS_MONTHLY_GIFT} gift`
                                          : `${STUDIO_PASS_DIAMOND_PRICE} Diamonds / month · Unlock ${passApps.length > 0 ? `${passApps.length} included app${passApps.length === 1 ? '' : 's'}` : 'exclusive Pass apps'}, Pass badge, priority comments & monthly +${STUDIO_PASS_MONTHLY_GIFT} gift`}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="relative shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full bg-white text-[#B91C1C] px-4 py-2 text-xs font-extrabold tabular-nums shadow-sm self-start sm:self-center">
                                    {passActive ? 'Manage Pass' : `${STUDIO_PASS_DIAMOND_PRICE} Diamonds / mo`}
                                  </span>
                                </button>
                              </div>
                              {rewardApps.length > 0 && (
                                <DownloadEarnSection
                                  apps={rewardApps}
                                  onOpenApp={(item) => setSelectedApp(item)}
                                  onQuickDownload={handleQuickDownload}
                                  claimedAppIds={claimedRewardAppIds}
                                  installedMap={nativeInstalledMap}
                                  installStates={installStates}
                                  onOpenNativeApp={handleOpenNativeApp}
                                />
                              )}
                              <AppGroupedShelf
                                title={t.suggestedForYou}
                                icon={Trophy}
                                tone="primary"
                                apps={suggestedForYou}
                                onOpenApp={(item) => setSelectedApp(item)}
                                onQuickDownload={handleQuickDownload}
                                onSeeAll={() => setBrowseTab('top-charts')}
                                installedMap={nativeInstalledMap}
                                updatesMap={updatesMap}
                                unlockedMap={effectiveUnlockedMap}
                                preRegisteredMap={preRegisteredBooleanMap}
                                onTogglePreRegister={handleTogglePreRegister}
                                installStates={installStates}
                                onOpenNativeApp={handleOpenNativeApp}
                              />
                              {shouldRenderCommentsAfterSuggested && middleCommentsNode}
                              {comingSoonApps.length > 0 && (
                                <AppShelf
                                  title={t.comingSoonSectionTitle}
                                  icon={Clock}
                                  tone="secondary"
                                  apps={comingSoonApps}
                                  onOpenApp={(item) => setSelectedApp(item)}
                                  unlockedMap={effectiveUnlockedMap}
                                  installedMap={nativeInstalledMap}
                                />
                              )}
                              {editorsShelf && (
                                <AppShelf
                                  title={editorsShelf.title}
                                  icon={editorsShelf.icon}
                                  tone={editorsShelf.tone}
                                  apps={editorsShelf.apps}
                                  onOpenApp={(item) => setSelectedApp(item)}
                                  onSeeAll={editorsShelf.onSeeAll || (() => setBrowseTab('top-charts'))}
                                  unlockedMap={effectiveUnlockedMap}
                                  installedMap={nativeInstalledMap}
                                />
                              )}
                            </div>
                          );
                          renderedShortcuts = true;
                          return node;
                        }
                        const s = shelfById[secId];
                        if (!s) return null;
                        const shouldInsertCommentsAfterShelf =
                          Boolean(middleCommentsNode) &&
                          !renderedCommentsSlider &&
                          secIdx >= commentInsertAfterIdx;
                        if (shouldInsertCommentsAfterShelf) {
                          renderedCommentsSlider = true;
                        }
                        return (
                          <div key={secId} className="space-y-7 sm:space-y-9">
                            <AppShelf
                              title={s.title}
                              icon={s.icon}
                              tone={s.tone}
                              apps={s.apps}
                              onOpenApp={(item) => setSelectedApp(item)}
                              onSeeAll={s.onSeeAll || (() => setBrowseTab('top-charts'))}
                              unlockedMap={effectiveUnlockedMap}
                              installedMap={nativeInstalledMap}
                            />
                            {shouldInsertCommentsAfterShelf && middleCommentsNode}
                          </div>
                        );
                      })}
                      {!renderedCommentsSlider && middleCommentsNode}
                    </>
                  );
                })()}
                  </>
                )}
              </div>
            ) : browseTab === 'top-charts' ? (
              <div
                key={`charts-${activeSection}-${chartSort}`}
                className="max-w-5xl px-2 sm:px-6 lg:px-8 pt-6 pb-5 space-y-3 animate-page-enter"
              >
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
                        className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all active:scale-[0.97] ${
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

                {sortedCharts.length === 0 ? (
                  <div className="mx-2 rounded-[24px] bg-[var(--md-surface-container)] p-10 text-center text-sm text-[var(--md-on-surface-variant)] flex flex-col items-center gap-2.5">
                    <span className="w-11 h-11 rounded-2xl bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)] inline-flex items-center justify-center">
                      <PackageSearch className="w-5 h-5" strokeWidth={2} />
                    </span>
                    <span>No apps found in this category yet.</span>
                  </div>
                ) : (
                  <div className="space-y-2.5 px-2">
                    {sortedCharts.map((app, index) => {
                      const avail = evaluateAppAvailability(app, userCountry, {
                        notAvailable: t.notAvailable,
                        comingSoon: t.comingSoon,
                        notPublishedYet: t.notPublishedYet,
                        notAvailableInCountry: t.notAvailableInCountry,
                      });
                      return (
                        <div
                          key={app.id}
                          style={{ animationDelay: `${Math.min(index, 10) * 32}ms` }}
                          className="animate-stagger-in"
                        >
                          <AppChartRow
                            app={app}
                            rank={index + 1}
                            onOpen={(item) => setSelectedApp(item)}
                            onQuickDownload={handleQuickDownload}
                            isInstalled={Boolean(nativeInstalledMap[getAppPackageName(app)])}
                            hasUpdate={Boolean(updatesMap[app.id])}
                            isUnlocked={Boolean(effectiveUnlockedMap[app.id])}
                            isComingSoon={avail.comingSoon}
                            isPreRegistered={Boolean(preRegisteredBooleanMap[app.id])}
                            onPreRegister={handleTogglePreRegister}
                            installState={installStates[app.id]}
                            onOpenNativeApp={handleOpenNativeApp}
                            unavailableLabel={
                              avail.available || avail.comingSoon ? undefined : avail.badge
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <CategoriesView
                apps={publicApps}
                installedMap={nativeInstalledMap}
                unlockedMap={effectiveUnlockedMap}
                preRegisteredMap={preRegisteredBooleanMap}
                userCountry={userCountry}
                onOpenApp={(item) => setSelectedApp(item)}
                onQuickDownload={handleQuickDownload}
                onTogglePreRegister={handleTogglePreRegister}
              />
            )}
          </div>
        )}
        </ErrorBoundary>
        <footer className="mt-8 border-t border-[var(--md-outline-variant)]/20 px-4 sm:px-6 lg:px-8 py-5 text-xs text-[var(--md-on-surface-variant)] flex flex-wrap items-center justify-between gap-3">
          <span>Studio Store · v3.1.0 Final Release</span>
          <nav aria-label="Legal and support" className="flex flex-wrap items-center gap-4">
            <a
              href="./privacy.html"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--md-primary)] hover:underline"
            >
              Privacy Policy
            </a>
            <a
              href="./terms.html"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--md-primary)] hover:underline"
            >
              Terms of Service
            </a>
            <a
              href="mailto:khaleddzbessnes1@gmail.com"
              className="hover:text-[var(--md-primary)] hover:underline"
            >
              Support
            </a>
          </nav>
        </footer>
      </main>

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
          allApps={publicApps}
          onClose={() => setSelectedApp(null)}
          onDownload={(app) => void handleUnlockOrDownload(app)}
          onCancelDownload={(record) => handleCancelDownload(record.id)}
          activeDownload={
            managedDownloads.find(
              (d) =>
                d.appId === selectedApp.id &&
                (d.status === 'downloading' || d.status === 'paused')
            ) || null
          }
          installState={installStates[selectedApp.id] || null}
          isBookmarked={bookmarks.some((b) => b.appId === selectedApp.id)}
          onToggleBookmark={handleToggleBookmark}
          deviceMatch={deviceEvaluation.byAppId[selectedApp.id]}
          isNativeInstalled={Boolean(
            nativeInstalledMap[getAppPackageName(selectedApp)] ||
              (realPkgByAppId[selectedApp.id] && nativeInstalledMap[realPkgByAppId[selectedApp.id]])
          )}
          onOpenNativeApp={handleOpenNativeApp}
          onUninstallNativeApp={handleUninstallNativeApp}
          user={user}
          onSignIn={handleSignIn}
          hasEarnedDiamonds={diamondClaims.some(
            (c) => c.id === buildDiamondClaimId(selectedApp.id, selectedApp.currentVersion)
          )}
          isUnlocked={Boolean(effectiveUnlockedMap[selectedApp.id])}
          passActive={passActive}
          passGoldBadge={passGoldBadge}
          passCommentFrame={passCommentFrame}
          onOpenStudioPass={() => setStudioPassOpen(true)}
          onSearchTag={(tag) => {
            setSelectedApp(null);
            setSearchQuery(tag);
            setSearchOpen(true);
          }}
          onOpenApp={(item) => setSelectedApp(item)}
          onNotify={showToast}
          userCountry={userCountry}
          autoOpenSeconds={
            pendingAutoOpen && pendingAutoOpen.app.id === selectedApp.id
              ? pendingAutoOpen.secondsLeft
              : null
          }
          onStopAutoOpen={handleStopAutoOpen}
          onDisableAutoOpen={handleDisableAutoOpen}
          canEdit={canEditApp(selectedApp)}
          onEditApp={canEditApp(selectedApp) ? handleEditAppFromStore : undefined}
          isPreRegistered={Boolean(preRegisteredBooleanMap[selectedApp.id])}
          onTogglePreRegister={handleTogglePreRegister}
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
        leaderboard={leaderboard}
        claimingDaily={claimingDaily}
        onClaimDaily={handleClaimDailyDiamonds}
        onOpenSpecialOfferPopup={() => setOfferPopupOpen(true)}
        hasSpecialApps={specialDiamondApps.length > 0}
        isSignedIn={Boolean(user)}
        onSignIn={handleSignIn}
        onOpenOffers={() => {
          setSelectedOfferId(null);
          handleSelectSection('offers');
        }}
        unreadOfferCount={totalUnreadNotifications}
        passExpiresAt={studioPassExpiresAt}
        passAppCount={passApps.length}
        onOpenStudioPass={() => setStudioPassOpen(true)}
      />

      <StudioPassModal
        open={studioPassOpen}
        onClose={() => setStudioPassOpen(false)}
        diamonds={diamonds}
        passExpiresAt={studioPassExpiresAt}
        passApps={passApps}
        claims={diamondClaims}
        purchasing={purchasingPass}
        claimingGift={claimingPassGift}
        goldBadgeEnabled={passGoldBadge}
        commentFrameEnabled={passCommentFrame}
        memberName={user?.displayName || 'Studio Member'}
        memberPhoto={user?.photoURL || ''}
        onPurchase={handlePurchaseStudioPass}
        onClaimMonthlyGift={handleClaimPassMonthlyGift}
        onToggleGoldBadge={(enabled) => {
          setPassGoldBadge(enabled);
          savePassGoldBadgeEnabled(enabled);
        }}
        onToggleCommentFrame={(enabled) => {
          setPassCommentFrame(enabled);
          savePassCommentFrameEnabled(enabled);
        }}
        onOpenApp={(app) => {
          setStudioPassOpen(false);
          setSelectedApp(app);
        }}
        isSignedIn={Boolean(user)}
        onRequireAuth={() => {
          setStudioPassOpen(false);
          setAuthModalOpen(true);
        }}
      />

      <DiamondsOfferPopupModal
        open={offerPopupOpen}
        onClose={handleCloseOfferPopup}
        specialApps={specialDiamondApps}
        diamonds={diamonds}
        dailyClaimedToday={hasClaimedDailyToday(diamondClaims)}
        claimingDaily={claimingDaily}
        onClaimDaily={handleClaimDailyDiamonds}
        unlockedMap={effectiveUnlockedMap}
        installedMap={nativeInstalledMap}
        onUnlockOrInstallApp={handleQuickDownload}
        onInspectApp={(app) => setSelectedApp(app)}
        isSignedIn={Boolean(user)}
        onRequireAuth={() => {
          setOfferPopupOpen(false);
          setAuthModalOpen(true);
        }}
        passActive={passActive}
      />

      <StoreVersionModal
        open={versionOpen}
        onClose={() => setVersionOpen(false)}
        isOnline={isOnline}
        onNotify={showToast}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      <FirstRunPermissionsModal />

      {cellularPromptApp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.mobileDataPromptTitle}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
          onClick={() => setCellularPromptApp(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] bg-[var(--md-surface)] p-6 shadow-2xl ring-1 ring-[var(--md-outline-variant)]/40 space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Wifi className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[var(--md-on-surface)]">
                  {t.mobileDataPromptTitle}
                </h3>
                <p className="text-xs text-[var(--md-on-surface-variant)] truncate">
                  {cellularPromptApp.title} · {cellularPromptApp.fileSize}
                </p>
              </div>
            </div>
            <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
              {t.mobileDataPromptBody}
            </p>
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const target = cellularPromptApp;
                  setCellularPromptApp(null);
                  void startManagedDownload(target, { forceMobileData: true });
                }}
                className="flex-1 min-h-[44px] px-4 rounded-full bg-[var(--md-primary)] hover:bg-[var(--md-primary-hover)] text-[var(--md-on-primary)] text-xs font-bold transition"
              >
                {t.downloadNowMobileData}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = cellularPromptApp;
                  setPendingWifiQueue(addPendingWifiDownload(target));
                  setCellularPromptApp(null);
                  showToast(`${target.title}: ${t.waitingForWifi}`);
                }}
                className="flex-1 min-h-[44px] px-4 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] text-xs font-bold hover:brightness-95 transition"
              >
                {t.waitForWifi}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setCellularPromptApp(null)}
              className="w-full min-h-[38px] rounded-full text-xs font-semibold text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] transition"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {pendingAutoOpen && (!selectedApp || selectedApp.id !== pendingAutoOpen.app.id) && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+84px)] md:bottom-6 left-1/2 -translate-x-1/2 z-[65] w-[calc(100vw-2rem)] max-w-md overflow-hidden rounded-2xl bg-[var(--md-surface)] shadow-2xl ring-1 ring-emerald-500/35 animate-toast-up"
        >
          <div className="h-1 w-full bg-emerald-500/20">
            <div
              className="h-full bg-emerald-600 transition-all duration-1000 ease-linear"
              style={{ width: `${Math.max(0, Math.min(100, (pendingAutoOpen.secondsLeft / 5) * 100))}%` }}
            />
          </div>
          <div className="flex items-center gap-3 p-3.5">
            <AppIconTile
              title={pendingAutoOpen.app.title}
              category={pendingAutoOpen.app.category}
              coverUrl={pendingAutoOpen.app.coverUrl}
              coverPreset={pendingAutoOpen.app.coverPreset}
              sizeClass="w-11 h-11 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[var(--md-on-surface)] tabular-nums">
                Opening {pendingAutoOpen.app.title} in {pendingAutoOpen.secondsLeft}…
              </p>
              <button
                type="button"
                onClick={handleDisableAutoOpen}
                className="text-[11px] font-semibold text-[var(--md-on-surface-variant)] underline hover:text-[var(--md-on-surface)]"
              >
                Don&apos;t auto-open
              </button>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleStopAutoOpen}
                className="h-9 rounded-full border border-[var(--md-outline-variant)]/60 px-3.5 text-xs font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] transition"
              >
                Stop
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingAutoOpen.app;
                  handleStopAutoOpen();
                  handleOpenNativeApp(target);
                }}
                className="h-9 rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 transition"
              >
                {t.open}
              </button>
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        aria-label="Back to top"
        title="Back to top"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className={`fixed bottom-[calc(env(safe-area-inset-bottom,0px)+88px)] md:bottom-6 end-4 md:end-6 z-30 w-11 h-11 rounded-full bg-[var(--md-surface-container-high)]/95 backdrop-blur-md text-[var(--md-on-surface)] border border-[var(--md-outline-variant)]/40 shadow-lg flex items-center justify-center transition-all duration-200 hover:bg-[var(--md-primary-container)] hover:text-[var(--md-on-primary-container)] active:scale-90 ${
          showScrollTop
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-3 pointer-events-none'
        }`}
      >
        <ArrowUp className="w-4 h-4" strokeWidth={2.4} />
      </button>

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
      <StudioStoreApp />
    </ErrorBoundary>
  );
}
