import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type Language = 'en' | 'ar';

const STORAGE_KEY_LANG = 'buildshelf-lang-v1';

interface Translations {
  storeSubtitle: string;
  apps: string;
  games: string;
  tools: string;
  updates: string;
  downloads: string;
  settings: string;
  developer: string;
  developerPortal: string;
  admin: string;
  adminPanel: string;
  forYou: string;
  topCharts: string;
  categories: string;
  mostDownloaded: string;
  newestUpdates: string;
  smallestSize: string;
  searchApps: string;
  lightMode: string;
  darkMode: string;
  systemTheme: string;
  signInGoogle: string;
  signOut: string;
  myLibrary: string;
  storeVersion: string;
  languageLabel: string;
  offlineBanner: string;
  offlineSub: string;
  retry: string;
  downloadFailed: string;
  checkUpdates: string;
  scanPhone: string;
  install: string;
  open: string;
  uninstall: string;
  update: string;
  get: string;
  latest: string;
  saved: string;
  save: string;
  source: string;
  appInfo: string;
  whatsNew: string;
  versionHistory: string;
  aboutThis: string;
  close: string;
  back: string;
  editorsChoice: string;
  suggestedForYou: string;
  everydayApps: string;
  toolsAndUtilities: string;
  recentlyUpdated: string;
  recommendedGames: string;
  topUtilities: string;
  mostPlayed: string;
  essentialTools: string;
  popularUtilities: string;
  diamonds: string;
  diamondsEarned: string;
  diamondsHint: string;
  diamondsClaimed: string;
  diamondsHistory: string;
  diamondsEmpty: string;
  diamondsSignInHint: string;
  totalEarned: string;
  downloadsRewarded: string;
  nextTier: string;
  library: string;
  activeDownloads: string;
  completedDownloads: string;
  noDownloadsTitle: string;
  noDownloadsBody: string;
  justNow: string;
  today: string;
  yesterday: string;
  lastWeek: string;
  older: string;
  pause: string;
  resume: string;
  cancel: string;
  remove: string;
  viewLocation: string;
  defaultFolder: string;
  changeFolder: string;
  ratingsAndReviews: string;
  writeReview: string;
  editReview: string;
  deleteReview: string;
  reportApp: string;
  relatedApps: string;
  tags: string;
  ageRating: string;
  completedCount: string;
  noReviewsYet: string;
  signInToReview: string;
  signInToReport: string;
  storeSettings: string;
  appearance: string;
  languageSection: string;
  downloadPreferences: string;
  notificationsSection: string;
  privacySection: string;
  accountSection: string;
  reportReview: string;
  screenshots: string;
  promotionalPreview: string;
  appsCount: string;
  detectionUnavailableTitle: string;
  detectionUnavailableBody: string;
  reviewsLoadError: string;
  refreshStatus: string;
  installedOnDevice: string;
  upToDate: string;
  updateAvailable: string;
  activeCategories: string;
  allCategories: string;
  categoriesCount: string;
  notAvailable: string;
  notPublishedYet: string;
  notAvailableInCountry: string;
  countryRegion: string;
  autoDetectCountry: string;
  backgroundAccess: string;
  backgroundAccessDesc: string;
  installStoreApp: string;
  installOnIos: string;
  noAppsInCategory: string;
  trendingThisWeek: string;
  trendingHeadlineDefault: string;
  trendingSubtitleDefault: string;
  exploreNow: string;
  installedBadge: string;
  downloadedBadge: string;
  notificationsAndOffers: string;
  offerDetails: string;
  notificationDetails: string;
  claimOffer: string;
  saveOffer: string;
  savedOffer: string;
  endsLabel: string;
  seeTerms: string;
  hideTerms: string;
  howToUseOffer: string;
  eligibleApps: string;
  markAllRead: string;
  markAsRead: string;
  markAsUnread: string;
  dismissOffer: string;
  openDetails: string;
  restoreDismissed: string;
  noNotificationsTitle: string;
  noNotificationsBody: string;
  newBadge: string;
  openTargetSection: string;
  diamondsRanking: string;
  yourRank: string;
  leaderboard: string;
  tierMilestones: string;
  dailyDiamondsTitle: string;
  dailyDiamondsDesc: string;
  claimDaily10: string;
  dailyClaimedToday: string;
  unlockWithDiamonds: string;
  unlockedBadge: string;
  specialAppsOfferTitle: string;
  specialAppsOfferSubtitle: string;
  viewSpecialApps: string;
  maybeLater: string;
  needMoreDiamonds: string;
  unlockSuccess: string;
  downloadAndEarnTitle: string;
  downloadAndEarnSubtitle: string;
  earnDiamonds: string;
  bonusRewardLabel: string;
  rewardClaimed: string;
  signInToEarnDiamonds: string;
  signInToClaimOffer: string;
  offerExpired: string;
  resetsIn: string;
  comingSoon: string;
  preRegister: string;
  preRegistered: string;
  preRegisteredAutoHint: string;
  comingSoonSectionTitle: string;
  downloadNetworkTitle: string;
  networkAsk: string;
  networkWifiAndData: string;
  networkWifiOnly: string;
  mobileDataPromptTitle: string;
  mobileDataPromptBody: string;
  downloadNowMobileData: string;
  waitForWifi: string;
  waitingForWifi: string;
  setComingSoon: string;
  setAvailable: string;
}

const EN: Translations = {
  storeSubtitle: 'Android Store',
  apps: 'Apps',
  games: 'Games',
  tools: 'Tools',
  updates: 'Updates',
  downloads: 'Downloads',
  settings: 'Settings',
  developer: 'Developer',
  developerPortal: 'Developer Portal',
  admin: 'Admin',
  adminPanel: 'Admin Panel',
  forYou: 'For you',
  topCharts: 'Top charts',
  categories: 'Categories',
  mostDownloaded: 'Most downloaded',
  newestUpdates: 'Newest updates',
  smallestSize: 'Smallest size',
  searchApps: 'Search apps',
  lightMode: 'Light',
  darkMode: 'Dark',
  systemTheme: 'System',
  signInGoogle: 'Sign in',
  signOut: 'Sign out',
  myLibrary: 'My library',
  storeVersion: 'Store version',
  languageLabel: 'العربية',
  offlineBanner: 'You are currently offline',
  offlineSub: 'Showing cached listings. Downloads and syncing will resume when reconnected.',
  retry: 'Retry',
  downloadFailed: 'Download could not start. Check your connection or try again.',
  checkUpdates: 'Refresh',
  scanPhone: 'Scan phone',
  install: 'Install',
  open: 'Open',
  uninstall: 'Uninstall',
  update: 'Update',
  get: 'Download',
  latest: 'Latest',
  saved: 'Saved',
  save: 'Save',
  source: 'Source',
  appInfo: 'App info',
  whatsNew: "What's new",
  versionHistory: 'Version history',
  aboutThis: 'About this app',
  close: 'Close',
  back: 'Back',
  editorsChoice: 'Featured',
  suggestedForYou: 'Suggested for you',
  everydayApps: 'Everyday apps',
  toolsAndUtilities: 'Tools & utilities',
  recentlyUpdated: 'Recently updated',
  recommendedGames: 'Recommended games',
  topUtilities: 'Top utilities',
  mostPlayed: 'Most played',
  essentialTools: 'Essential tools',
  popularUtilities: 'Popular utilities',
  diamonds: 'Diamonds',
  diamondsEarned: 'Diamonds earned',
  diamondsHint: '+25 diamonds for each new app version you download',
  diamondsClaimed: 'Diamonds earned for this version',
  diamondsHistory: 'Recent rewards',
  diamondsEmpty: 'Download any app, tool, or game to earn your first 25 diamonds.',
  diamondsSignInHint: 'Sign in with Google or email to track Diamonds.',
  totalEarned: 'Total earned',
  downloadsRewarded: 'Apps rewarded',
  nextTier: 'Next rank',
  library: 'Library & Diamonds',
  activeDownloads: 'Active downloads',
  completedDownloads: 'Completed files',
  noDownloadsTitle: 'No downloads yet',
  noDownloadsBody: 'Files and APKs you download through Studio Store will appear here.',
  justNow: 'Just now',
  today: 'Today',
  yesterday: 'Yesterday',
  lastWeek: 'Last week',
  older: 'Older',
  pause: 'Pause',
  resume: 'Resume',
  cancel: 'Cancel',
  remove: 'Remove',
  viewLocation: 'Location',
  defaultFolder: 'Default download folder',
  changeFolder: 'Change',
  ratingsAndReviews: 'Ratings & reviews',
  writeReview: 'Write a review',
  editReview: 'Edit your review',
  deleteReview: 'Delete',
  reportApp: 'Report app',
  relatedApps: 'Related apps',
  tags: 'Tags',
  ageRating: 'Age rating',
  completedCount: 'completed downloads',
  noReviewsYet: 'No reviews yet. Be the first to rate this app.',
  signInToReview: 'Sign in to rate and review apps.',
  signInToReport: 'Sign in to submit a report.',
  storeSettings: 'Settings',
  appearance: 'Appearance',
  languageSection: 'Language',
  downloadPreferences: 'Downloads & storage',
  notificationsSection: 'Notifications & updates',
  privacySection: 'Privacy',
  accountSection: 'Account',
  reportReview: 'Report review',
  screenshots: 'Screenshots',
  promotionalPreview: 'Preview',
  appsCount: 'apps',
  detectionUnavailableTitle: 'Automatic detection unavailable in browser',
  detectionUnavailableBody:
    'Open Studio Store in the Android app to automatically detect installed apps and compare their versions against the latest releases.',
  reviewsLoadError: 'Could not load reviews right now. Check your connection and try again.',
  refreshStatus: 'Refresh status',
  installedOnDevice: 'Installed on this device',
  upToDate: 'Up to date',
  updateAvailable: 'Update available',
  activeCategories: 'Active categories',
  allCategories: 'All categories',
  categoriesCount: 'categories',
  notAvailable: 'Not available',
  notPublishedYet: 'This app has not been published yet.',
  notAvailableInCountry: 'Not available for your country',
  countryRegion: 'Country / Region',
  autoDetectCountry: 'Auto-detect',
  backgroundAccess: 'Keep running in background',
  backgroundAccessDesc: 'Keep downloads and store state alive when switching apps or minimizing.',
  installStoreApp: 'Install Studio Store app',
  installOnIos: 'Install on iPhone / iPad',
  noAppsInCategory: 'No apps listed in this category yet.',
  trendingThisWeek: 'Trending this week',
  trendingHeadlineDefault: 'Breakout apps everyone is installing right now',
  trendingSubtitleDefault: 'Hand-picked releases, fast utilities, and top community favorites updated weekly.',
  exploreNow: 'Explore now',
  installedBadge: 'Installed',
  downloadedBadge: 'Downloaded',
  notificationsAndOffers: 'Notifications & offers',
  offerDetails: 'Offer',
  notificationDetails: 'Notification',
  claimOffer: 'Save & claim',
  saveOffer: 'Save offer',
  savedOffer: 'Saved',
  endsLabel: 'Ends',
  seeTerms: 'See terms',
  hideTerms: 'Hide terms',
  howToUseOffer: 'How to use this offer',
  eligibleApps: 'Eligible apps',
  markAllRead: 'Mark all read',
  markAsRead: 'Mark as read',
  markAsUnread: 'Mark as unread',
  dismissOffer: 'Dismiss',
  openDetails: 'Open details',
  restoreDismissed: 'Restore hidden notifications',
  noNotificationsTitle: 'All caught up',
  noNotificationsBody: 'Promotional Diamond offers, app spotlights, and update alerts will appear here.',
  newBadge: 'New',
  openTargetSection: 'Open section',
  diamondsRanking: 'Diamonds ranking',
  yourRank: 'Your rank',
  leaderboard: 'Collectors leaderboard',
  tierMilestones: 'Rank tiers',
  dailyDiamondsTitle: 'Daily +10 Diamonds',
  dailyDiamondsDesc: 'Check in once every day to collect 10 bonus Diamonds.',
  claimDaily10: 'Claim +10',
  dailyClaimedToday: 'Claimed today',
  unlockWithDiamonds: 'Unlock',
  unlockedBadge: 'Unlocked',
  specialAppsOfferTitle: 'Special Diamond Apps Offer',
  specialAppsOfferSubtitle:
    'Spend your earned Diamonds to unlock exclusive pro apps, utilities, and strategy games forever.',
  viewSpecialApps: 'Claim +10 daily & explore',
  maybeLater: 'Maybe later',
  needMoreDiamonds: 'Need more Diamonds to unlock this app. Claim your daily +10 or download free apps.',
  unlockSuccess: 'Unlocked! Ready to install.',
  downloadAndEarnTitle: 'Download & Earn Diamonds',
  downloadAndEarnSubtitle: 'Install featured partner apps to earn bonus Diamonds instantly.',
  earnDiamonds: 'Earn',
  bonusRewardLabel: 'Download & earn',
  rewardClaimed: 'Claimed',
  signInToEarnDiamonds: 'Sign in to earn Diamonds',
  signInToClaimOffer: 'Sign in to claim offers & Diamonds',
  offerExpired: 'Offer expired',
  resetsIn: 'Resets in',
  comingSoon: 'Coming soon',
  preRegister: 'Pre-register',
  preRegistered: 'Pre-registered',
  preRegisteredAutoHint: 'Will auto-install when released',
  comingSoonSectionTitle: 'Coming soon',
  downloadNetworkTitle: 'Download network',
  networkAsk: 'Ask when on mobile data',
  networkWifiAndData: 'Over any network (Wi-Fi & data)',
  networkWifiOnly: 'Over Wi-Fi only',
  mobileDataPromptTitle: 'Download over mobile data?',
  mobileDataPromptBody:
    'You are currently on mobile data. Choose whether to download this app now or wait until Wi-Fi connects.',
  downloadNowMobileData: 'Download now (Mobile data)',
  waitForWifi: 'Wait for Wi-Fi',
  waitingForWifi: 'Waiting for Wi-Fi',
  setComingSoon: 'Coming Soon',
  setAvailable: 'Set Available',
};

const AR: Translations = {
  storeSubtitle: 'متجر أندرويد',
  apps: 'التطبيقات',
  games: 'الألعاب',
  tools: 'الأدوات',
  updates: 'التحديثات',
  downloads: 'التنزيلات',
  settings: 'الإعدادات',
  developer: 'المطورون',
  developerPortal: 'بوابة المطورين',
  admin: 'الإدارة',
  adminPanel: 'لوحة الإدارة',
  forYou: 'مقترح لك',
  topCharts: 'الأكثر تحميلًا',
  categories: 'الفئات',
  mostDownloaded: 'الأكثر تحميلًا',
  newestUpdates: 'أحدث التحديثات',
  smallestSize: 'الأصغر حجمًا',
  searchApps: 'ابحث عن التطبيقات',
  lightMode: 'فاتح',
  darkMode: 'داكن',
  systemTheme: 'النظام',
  signInGoogle: 'تسجيل الدخول',
  signOut: 'تسجيل الخروج',
  myLibrary: 'مكتبتي',
  storeVersion: 'إصدار المتجر',
  languageLabel: 'English',
  offlineBanner: 'أنت غير متصل بالإنترنت حاليًا',
  offlineSub: 'يتم عرض التطبيقات المحفوظة. ستعود التنزيلات والمزامنة عند عودة الاتصال.',
  retry: 'إعادة المحاولة',
  downloadFailed: 'تعذّر بدء التنزيل. تحقق من اتصالك بالإنترنت وحاول مرة أخرى.',
  checkUpdates: 'تحديث',
  scanPhone: 'فحص الهاتف',
  install: 'تثبيت',
  open: 'فتح',
  uninstall: 'إلغاء التثبيت',
  update: 'تحديث',
  get: 'تنزيل',
  latest: 'مُحدَّث',
  saved: 'محفوظ',
  save: 'حفظ',
  source: 'المصدر',
  appInfo: 'معلومات التطبيق',
  whatsNew: 'ما الجديد',
  versionHistory: 'سجل الإصدارات',
  aboutThis: 'حول هذا التطبيق',
  close: 'إغلاق',
  back: 'رجوع',
  editorsChoice: 'مميز',
  suggestedForYou: 'مقترح لك',
  everydayApps: 'تطبيقات يومية',
  toolsAndUtilities: 'أدوات مساعدة',
  recentlyUpdated: 'مُحدَّثة مؤخرًا',
  recommendedGames: 'ألعاب موصى بها',
  topUtilities: 'أفضل الأدوات',
  mostPlayed: 'الأكثر لعبًا',
  essentialTools: 'أدوات أساسية',
  popularUtilities: 'أدوات شائعة',
  diamonds: 'الألماس',
  diamondsEarned: 'الألماس المكتسب',
  diamondsHint: '+25 ماسة لكل إصدار جديد تقوم بتنزيله',
  diamondsClaimed: 'تم كسب الألماس لهذا الإصدار',
  diamondsHistory: 'أحدث المكافآت',
  diamondsEmpty: 'نزّل أي تطبيق أو أداة أو لعبة لكسب أول 25 ماسة.',
  diamondsSignInHint: 'سجّل الدخول عبر Google أو البريد الإلكتروني لحفظ الألماس.',
  totalEarned: 'إجمالي المكتسب',
  downloadsRewarded: 'تطبيقات مُكافأة',
  nextTier: 'المرتبة التالية',
  library: 'المكتبة والألماس',
  activeDownloads: 'التنزيلات النشطة',
  completedDownloads: 'الملفات المكتملة',
  noDownloadsTitle: 'لا توجد تنزيلات بعد',
  noDownloadsBody: 'ستظهر الملفات وملفات APK التي تنزلها عبر ستوديو ستور هنا.',
  justNow: 'الآن',
  today: 'اليوم',
  yesterday: 'أمس',
  lastWeek: 'الأسبوع الماضي',
  older: 'أقدم',
  pause: 'إيقاف مؤقت',
  resume: 'استئناف',
  cancel: 'إلغاء',
  remove: 'إزالة',
  viewLocation: 'الموقع',
  defaultFolder: 'مجلد التنزيل الافتراضي',
  changeFolder: 'تغيير',
  ratingsAndReviews: 'التقييمات والمراجعات',
  writeReview: 'اكتب مراجعة',
  editReview: 'عدّل مراجعتك',
  deleteReview: 'حذف',
  reportApp: 'الإبلاغ عن التطبيق',
  relatedApps: 'تطبيقات مشابهة',
  tags: 'الوسوم',
  ageRating: 'التقييم العمري',
  completedCount: 'تنزيل مكتمل',
  noReviewsYet: 'لا توجد مراجعات بعد. كن أول من يقيّم هذا التطبيق.',
  signInToReview: 'سجّل الدخول لتقييم التطبيقات.',
  signInToReport: 'سجّل الدخول لإرسال بلاغ.',
  storeSettings: 'الإعدادات',
  appearance: 'المظهر',
  languageSection: 'اللغة',
  downloadPreferences: 'التنزيلات والتخزين',
  notificationsSection: 'الإشعارات والتحديثات',
  privacySection: 'الخصوصية',
  accountSection: 'الحساب',
  reportReview: 'الإبلاغ عن المراجعة',
  screenshots: 'لقطات الشاشة',
  promotionalPreview: 'معاينة',
  appsCount: 'تطبيقات',
  detectionUnavailableTitle: 'الكشف التلقائي غير متوفر في المتصفح',
  detectionUnavailableBody:
    'افتح ستوديو ستور داخل تطبيق أندرويد للكشف التلقائي عن التطبيقات المثبتة ومقارنة إصداراتها بأحدث الإصدارات المنشورة.',
  reviewsLoadError: 'تعذّر تحميل المراجعات الآن. تحقق من اتصالك بالإنترنت وحاول مرة أخرى.',
  refreshStatus: 'تحديث الحالة',
  installedOnDevice: 'مثبّت على هذا الجهاز',
  upToDate: 'مُحدَّث',
  updateAvailable: 'يتوفر تحديث',
  activeCategories: 'الفئات النشطة',
  allCategories: 'جميع الفئات',
  categoriesCount: 'فئة',
  notAvailable: 'غير متوفر',
  notPublishedYet: 'لم يتم نشر هذا التطبيق بعد.',
  notAvailableInCountry: 'غير متوفر في بلدك',
  countryRegion: 'البلد / المنطقة',
  autoDetectCountry: 'كشف تلقائي',
  backgroundAccess: 'العمل في الخلفية',
  backgroundAccessDesc: 'الحفاظ على استمرار التنزيلات وحالة المتجر عند التنقل بين التطبيقات.',
  installStoreApp: 'تثبيت تطبيق ستوديو ستور',
  installOnIos: 'التثبيت على iPhone / iPad',
  noAppsInCategory: 'لا توجد تطبيقات منشورة في هذه الفئة بعد.',
  trendingThisWeek: 'الرائج هذا الأسبوع',
  trendingHeadlineDefault: 'تطبيقات مميزة يثبتها الجميع الآن',
  trendingSubtitleDefault: 'إصدارات مختارة بعناية وأدوات سريعة وأفضل التطبيقات المفضلة تتجدد أسبوعيًا.',
  exploreNow: 'استكشف الآن',
  installedBadge: 'مثبّت',
  downloadedBadge: 'تم التنزيل',
  notificationsAndOffers: 'الإشعارات والعروض',
  offerDetails: 'العرض',
  notificationDetails: 'الإشعار',
  claimOffer: 'حفظ والمطالبة',
  saveOffer: 'حفظ العرض',
  savedOffer: 'محفوظ',
  endsLabel: 'ينتهي',
  seeTerms: 'عرض الشروط',
  hideTerms: 'إخفاء الشروط',
  howToUseOffer: 'كيفية استخدام هذا العرض',
  eligibleApps: 'التطبيقات المؤهلة',
  markAllRead: 'تحديد الكل كمقروء',
  markAsRead: 'تحديد كمقروء',
  markAsUnread: 'تحديد كغير مقروء',
  dismissOffer: 'إخفاء',
  openDetails: 'عرض التفاصيل',
  restoreDismissed: 'استعادة الإشعارات المخفية',
  noNotificationsTitle: 'لا توجد إشعارات جديدة',
  noNotificationsBody: 'ستظهر عروض الألماس والتنبيهات وأبرز تحديثات المتجر هنا.',
  newBadge: 'جديد',
  openTargetSection: 'الانتقال للقسم',
  diamondsRanking: 'تصنيف الألماس',
  yourRank: 'ترتيبك',
  leaderboard: 'لوحة المتصدرين',
  tierMilestones: 'مستويات التصنيف',
  dailyDiamondsTitle: '+10 ألماسات يوميًا',
  dailyDiamondsDesc: 'سجّل حضورك يوميًا للحصول على 10 ألماسات مجانية.',
  claimDaily10: 'احصل على +10',
  dailyClaimedToday: 'تم الاستلام اليوم',
  unlockWithDiamonds: 'فتح',
  unlockedBadge: 'مفتوح',
  specialAppsOfferTitle: 'عرض التطبيقات الخاصة بالألماس',
  specialAppsOfferSubtitle:
    'استخدم الألماس الذي جمعته لفتح تطبيقات وأدوات وألعاب حصرية للأبد.',
  viewSpecialApps: 'احصل على +10 يوميًا واستكشف',
  maybeLater: 'لاحقًا',
  needMoreDiamonds: 'تحتاج إلى مزيد من الألماس لفتح هذا التطبيق. احصل على مكافأتك اليومية +10 أو نزّل تطبيقات مجانية.',
  unlockSuccess: 'تم الفتح بنجاح! جاهز للتثبيت.',
  downloadAndEarnTitle: 'حمّل واكسب الألماس',
  downloadAndEarnSubtitle: 'ثبّت هذه التطبيقات المميزة لتحصل على مكافآت ألماس كبيرة فورًا.',
  earnDiamonds: 'اكسب',
  bonusRewardLabel: 'حمّل واكسب',
  rewardClaimed: 'تم الاستلام',
  signInToEarnDiamonds: 'سجّل الدخول لكسب الألماس',
  signInToClaimOffer: 'سجّل الدخول للمطالبة بالعروض والألماس',
  offerExpired: 'انتهى العرض',
  resetsIn: 'يتجدد خلال',
  comingSoon: 'قريبًا',
  preRegister: 'تسجيل مسبق',
  preRegistered: 'مسجّل مسبقًا',
  preRegisteredAutoHint: 'سيُنزّل ويثبّت تلقائيًا عند الإصدار',
  comingSoonSectionTitle: 'قريبًا',
  downloadNetworkTitle: 'شبكة التنزيل',
  networkAsk: 'اسألني عند استخدام بيانات الهاتف',
  networkWifiAndData: 'Wi-Fi وبيانات الهاتف',
  networkWifiOnly: 'عبر Wi-Fi فقط',
  mobileDataPromptTitle: 'التنزيل عبر بيانات الهاتف؟',
  mobileDataPromptBody:
    'أنت تستخدم بيانات الهاتف حاليًا. يمكنك التنزيل الآن أو الانتظار حتى يتصل الجهاز بشبكة Wi-Fi.',
  downloadNowMobileData: 'تنزيل الآن (بيانات الهاتف)',
  waitForWifi: 'الانتظار لشبكة Wi-Fi',
  waitingForWifi: 'في انتظار Wi-Fi',
  setComingSoon: 'قريبًا',
  setAvailable: 'إتاحة الآن',
};

interface LanguageContextValue {
  lang: Language;
  isRtl: boolean;
  t: Translations;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  isRtl: false,
  t: EN,
  setLang: () => {},
  toggleLang: () => {},
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_LANG) === 'ar' ? 'ar' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(STORAGE_KEY_LANG, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      isRtl: lang === 'ar',
      t: lang === 'ar' ? AR : EN,
      setLang: setLangState,
      toggleLang: () => setLangState((prev) => (prev === 'en' ? 'ar' : 'en')),
    }),
    [lang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
