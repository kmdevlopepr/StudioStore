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
}

const EN: Translations = {
  storeSubtitle: 'Android Store',
  apps: 'Apps',
  games: 'Games',
  tools: 'Tools',
  updates: 'Updates',
  admin: 'Admin',
  adminPanel: 'Admin Panel',
  forYou: 'For you',
  topCharts: 'Top charts',
  categories: 'Categories',
  mostDownloaded: 'Most downloaded',
  newestUpdates: 'Newest updates',
  smallestSize: 'Smallest size',
  searchApps: 'Search apps',
  lightMode: 'Light mode',
  darkMode: 'Dark mode',
  signInGoogle: 'Sign in with Google',
  signOut: 'Sign out',
  myLibrary: 'My library & downloads',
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
  update: 'Update',
  get: 'Get',
  latest: 'Latest',
  saved: 'Saved',
  save: 'Save',
  source: 'Source',
  appInfo: 'App info',
  whatsNew: "What's new",
  versionHistory: 'Version history',
  aboutThis: 'About',
  close: 'Close',
  editorsChoice: "Editors' Choice",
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
  diamondsSignInHint: 'Sign in with Google to save your diamonds across devices.',
  totalEarned: 'Total earned',
  downloadsRewarded: 'Apps rewarded',
  nextTier: 'Next rank',
  library: 'Library & Diamonds',
};

const AR: Translations = {
  storeSubtitle: 'متجر أندرويد',
  apps: 'التطبيقات',
  games: 'الألعاب',
  tools: 'الأدوات',
  updates: 'التحديثات',
  admin: 'الإدارة',
  adminPanel: 'لوحة الإدارة',
  forYou: 'مقترح لك',
  topCharts: 'الأكثر تحميلًا',
  categories: 'الفئات',
  mostDownloaded: 'الأكثر تحميلًا',
  newestUpdates: 'أحدث التحديثات',
  smallestSize: 'الأصغر حجمًا',
  searchApps: 'ابحث عن التطبيقات',
  lightMode: 'الوضع الفاتح',
  darkMode: 'الوضع الداكن',
  signInGoogle: 'تسجيل الدخول عبر Google',
  signOut: 'تسجيل الخروج',
  myLibrary: 'مكتبتي وتنزيلاتي',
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
  update: 'تحديث',
  get: 'تنزيل',
  latest: 'مُحدَّث',
  saved: 'محفوظ',
  save: 'حفظ',
  source: 'المصدر',
  appInfo: 'معلومات التطبيق',
  whatsNew: 'ما الجديد',
  versionHistory: 'سجل الإصدارات',
  aboutThis: 'حول التطبيق',
  close: 'إغلاق',
  editorsChoice: 'اختيار المحررين',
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
  diamondsSignInHint: 'سجّل الدخول عبر Google لحفظ الألماس عبر أجهزتك.',
  totalEarned: 'إجمالي المكتسب',
  downloadsRewarded: 'تطبيقات مُكافأة',
  nextTier: 'المرتبة التالية',
  library: 'المكتبة والألماس',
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
