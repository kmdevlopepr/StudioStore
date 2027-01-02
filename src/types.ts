export type AppCategory = 'apps' | 'tools' | 'games';

export const LISTING_CATEGORY_IDS = [
  'apps',
  'games',
  'tools',
  'art_design',
  'auto_vehicles',
  'books_reference',
  'business',
  'communication',
  'dating_social',
  'education',
  'entertainment',
  'health_fitness',
  'music_audio',
  'productivity',
] as const;

export type ListingCategoryId = (typeof LISTING_CATEGORY_IDS)[number];

export type ReleaseAvailability = 'available' | 'coming_soon' | 'not_published';

export type DownloadNetworkMode = 'ask' | 'wifi_and_data' | 'wifi_only';

export type CountryRuleMode = 'all' | 'allow' | 'deny';

export type Platform = 'Android' | 'Windows' | 'macOS' | 'Linux' | 'iOS' | 'Web';

export type AppStatus = 'published' | 'draft' | 'pending_review' | 'unpublished';

export type ReportReason =
  | 'suspicious_behavior'
  | 'misleading_info'
  | 'broken_download'
  | 'copyright_concern'
  | 'abusive_review'
  | 'other';

export type ReportStatus = 'open' | 'reviewing' | 'changes_requested' | 'resolved' | 'dismissed';

export type DeveloperStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export type ThemePreference = 'light' | 'dark' | 'system';

export const ALLOWED_PLATFORMS: Platform[] = [
  'Android',
  'Windows',
  'macOS',
  'Linux',
  'iOS',
  'Web',
];

export const ANDROID_VERSIONS = [
  'Android 7.0+',
  'Android 8.0+',
  'Android 9.0+',
  'Android 10+',
  'Android 11+',
  'Android 12+',
  'Android 13+',
  'Android 14+',
] as const;

export const APK_ARCHITECTURES = [
  'universal',
  'arm64-v8a',
  'armeabi-v7a',
  'x86_64',
] as const;

export const AGE_RATING_SYSTEMS = ['PEGI', 'ESRB', 'IARC'] as const;

export const AGE_RATING_VALUES = [
  '3',
  '7',
  '12',
  '16',
  '18',
  'Everyone',
  'Everyone 10+',
  'Teen',
  'Mature 17+',
  'Unrated',
] as const;

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  suspicious_behavior: 'Suspicious behavior',
  misleading_info: 'Misleading information',
  broken_download: 'Broken download',
  copyright_concern: 'Copyright concern',
  abusive_review: 'Abusive review',
  other: 'Other issue',
};

export const STORE_SECTIONS = [
  'featured',
  'trending',
  'suggested',
  'apps',
  'tools',
  'games',
  'recent',
] as const;

export type StoreSectionId = (typeof STORE_SECTIONS)[number];

export const CATEGORY_LABELS: Record<AppCategory, string> = {
  apps: 'Apps',
  tools: 'Tools',
  games: 'Games',
};

export const LISTING_CATEGORY_LABELS: Record<ListingCategoryId, string> = {
  apps: 'Apps',
  games: 'Games',
  tools: 'Tools',
  art_design: 'Art & Design',
  auto_vehicles: 'Auto & Vehicles',
  books_reference: 'Books & Reference',
  business: 'Business',
  communication: 'Communication',
  dating_social: 'Dating & Social',
  education: 'Education',
  entertainment: 'Entertainment',
  health_fitness: 'Health & Fitness',
  music_audio: 'Music & Audio',
  productivity: 'Productivity',
};

/** Maps any of the 14 listing categories to its primary store section ('apps' | 'tools' | 'games'). */
export function listingCategoryToPrimary(id: ListingCategoryId): AppCategory {
  if (id === 'games') return 'games';
  if (id === 'tools' || id === 'auto_vehicles' || id === 'productivity') return 'tools';
  return 'apps';
}

export const APP_STATUS_LABELS: Record<AppStatus, string> = {
  published: 'Published',
  draft: 'Draft',
  pending_review: 'Awaiting approval',
  unpublished: 'Unpublished',
};

export const FEATURED_GRADIENT_PRESETS: { id: string; label: string; css: string }[] = [
  { id: 'crimson', label: 'Studio Store Crimson', css: 'from-[#9E1410] via-[#C62828] to-[#4A1111]' },
  { id: 'midnight', label: 'Midnight Slate', css: 'from-[#0F172A] via-[#1E293B] to-[#334155]' },
  { id: 'emerald', label: 'Emerald Grove', css: 'from-[#064E3B] via-[#047857] to-[#0F766E]' },
  { id: 'ocean', label: 'Ocean Cobalt', css: 'from-[#1E3A8A] via-[#1D4ED8] to-[#0369A1]' },
  { id: 'amber', label: 'Warm Sunset', css: 'from-[#7C2D12] via-[#B45309] to-[#92400E]' },
  { id: 'violet', label: 'Plum Dusk', css: 'from-[#3B0764] via-[#6B21A8] to-[#4C1D95]' },
];

// Field validation limits synchronized with the SQLite schema
export const FIELD_LIMITS = {
  appIdMax: 80,
  titleMax: 80,
  taglineMax: 140,
  descriptionMax: 4000,
  authorNameMax: 80,
  versionMax: 32,
  fileNameMax: 160,
  fileSizeMax: 32,
  licenseMax: 40,
  urlMax: 500,
  sha256Max: 64,
  changelogMax: 2000,
  displayNameMax: 100,
  emailMax: 200,
  packageNameMax: 120,
  minAndroidMax: 32,
  apkArchMax: 32,
  coverDataUrlMax: 200000,
  ageRatingSystemMax: 24,
  ageRatingValueMax: 24,
  tagMax: 32,
  tagsCountMax: 10,
  screenshotsCountMax: 8,
  reviewCommentMax: 1200,
  reportDetailsMax: 1000,
  noteMax: 500,
  studioNameMax: 80,
  bioMax: 800,
  announcementMax: 240,
  featuredGradientMax: 160,
  featuredIdsMax: 12,
  sectionOrderMax: 10,
  categoriesMax: 10,
  defaultTagsMax: 24,
  listingCategoryMax: 40,
  countriesMax: 60,
  trendingItemsMax: 6,
  trendingEyebrowMax: 40,
  trendingTitleMax: 100,
  trendingSubtitleMax: 220,
  trendingCtaMax: 32,
  offersMax: 20,
  offerTitleMax: 120,
  offerSummaryMax: 240,
  offerDescMax: 1000,
  offerTermsMax: 1000,
  isoTimestampMax: 48,
} as const;

export const FIELD_PATTERNS = {
  id: /^[a-zA-Z0-9_-]+$/,
  version: /^[0-9a-zA-Z._+-]+$/,
  date: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  sha256: /^$|^[a-fA-F0-9]{64}$/,
  httpOrEmpty: /^$|^https?:\/\/[^\s]+$|^\.?\/[^\s]+$/,
  githubOrEmpty: /^$|^https:\/\/github\.com\/[^\s]+$/i,
  packageName: /^$|^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/,
  emailId: /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/,
  safeCoverDataUrl: /^data:image\/(png|jpeg|jpg|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon|svg\+xml);base64,[A-Za-z0-9+/=]+$/i,
} as const;

export const STORE_VERSION = '3.1.0';
export const STORE_RELEASE_DATE = '2027-01-02';
export const STORE_RELEASE_CHANNEL = 'Final Release';
export const DIAMONDS_PER_DOWNLOAD = 25;
export const DIAMONDS_DAILY_BONUS = 10;
export const STUDIO_PASS_DIAMOND_PRICE = 700;
export const STUDIO_PASS_DURATION_DAYS = 30;
export const STUDIO_PASS_DAILY_BONUS = 20;
export const STUDIO_PASS_MONTHLY_GIFT = 150;
export const STUDIO_PASS_DOWNLOAD_MULTIPLIER = 1.5;

export const BOOTSTRAP_ADMIN_EMAIL = 'khaledmokdad831@gmail.com';
export const BOOTSTRAP_OWNER_UID = 'NooVIPZmBqUGrVqr9DStEoBn5tS2';
export const BOOTSTRAP_OWNER_EMAILS = [
  'khaledmokdad831@gmail.com',
  'khaleddzbessnes1@gmail.com',
] as const;

export function isBootstrapOwnerEmail(email?: string | null): boolean {
  const clean = (email || '').trim().toLowerCase();
  return clean !== '' && (BOOTSTRAP_OWNER_EMAILS as readonly string[]).includes(clean);
}

export function isSupremeOwnerIdentity(uid?: string | null, email?: string | null): boolean {
  return (uid || '').trim() === BOOTSTRAP_OWNER_UID || isBootstrapOwnerEmail(email);
}

export interface StoreUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  emailVerified: boolean;
  isOwner?: boolean;
}

export interface RegisteredUserRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  createdAt: string;
  updatedAt: string;
  source: 'cloud' | 'local';
}

export interface StoreApp {
  id: string;
  title: string;
  tagline: string;
  description: string;
  category: AppCategory;
  listingCategory?: ListingCategoryId;
  releaseAvailability?: ReleaseAvailability;
  countryMode?: CountryRuleMode;
  countries?: string[];
  authorName: string;
  ownerId: string;
  currentVersion: string;
  releaseDate: string;
  fileName: string;
  fileSize: string;
  fileSizeBytes: number;
  license: string;
  platforms: Platform[];
  downloadUrl: string;
  githubRepoUrl: string;
  coverUrl: string;
  coverPreset: string;
  featuredBgUrl?: string;
  promoVideoUrl?: string;
  featuredGradient?: string;
  featuredOrder?: number;
  sha256: string;
  featured: boolean;
  status: AppStatus;
  downloadCount: number;
  changelog: string;
  packageName?: string;
  minAndroid?: string;
  apkArch?: string;
  ageRatingSystem?: string;
  ageRatingValue?: string;
  screenshots?: string[];
  tags?: string[];
  reviewNote?: string;
  diamondPrice?: number;
  downloadRewardDiamonds?: number;
  inStudioPass?: boolean;
  passExclusive?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  isSamplePreview?: boolean;
}

export interface Release {
  id: string;
  appId: string;
  version: string;
  releaseDate: string;
  notes: string;
  fileName: string;
  fileSize: string;
  downloadUrl: string;
  sha256: string;
  ownerId: string;
  createdAt?: unknown;
}

export interface AppReview {
  id: string;
  appId: string;
  userId: string;
  userName: string;
  userPhoto: string;
  rating: number;
  comment: string;
  isPassSubscriber?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppDailyStat {
  date: string;
  appId: string;
  count: number;
  updatedAt?: unknown;
}

export interface DailyStatPoint {
  date: string;
  label: string;
  downloads: number;
}

export interface AppDownloadStats {
  appId: string;
  today: number;
  yesterday: number;
  last7d: number;
  last30d: number;
  total: number;
  reviewCount: number;
  avgRating: number;
  daily: Record<string, number>;
}

export interface DownloadStatisticsReport {
  dailySeries: DailyStatPoint[];
  perApp: Record<string, AppDownloadStats>;
  totalToday: number;
  totalYesterday: number;
  total7d: number;
  total30d: number;
  totalAllTime: number;
  totalReviews: number;
  averageRating: number;
  source: 'cloud' | 'local' | 'hybrid';
  fetchedAt: string;
}

export interface AppReport {
  id: string;
  appId: string;
  appTitle: string;
  appOwnerId: string;
  reporterId: string;
  reporterEmail: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  resolutionNote: string;
  reviewedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeveloperProfile {
  uid: string;
  email: string;
  displayName: string;
  studioName: string;
  contactEmail: string;
  website: string;
  bio: string;
  status: DeveloperStatus;
  adminNote: string;
  reviewedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TrendingItem {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  appId: string;
  ctaLabel: string;
  enabled: boolean;
}

export type OfferItemKind = 'offer' | 'notification';
export type OfferBadgeKind = 'gift' | 'diamonds' | 'app' | 'store' | 'cleanup';

export interface StoreOfferItem {
  id: string;
  kind: OfferItemKind;
  badgeKind: OfferBadgeKind;
  title: string;
  summary: string;
  description: string;
  terms: string;
  howToUse: string[];
  endsAtLabel: string;
  endsAt?: string;
  createdAt: string;
  appId: string;
  eligibleAppIds: string[];
  rewardDiamonds: number;
  bannerUrl: string;
  targetSection?: 'apps' | 'games' | 'tools' | 'updates' | 'downloads';
  enabled: boolean;
}

export interface UserOfferState {
  offerId: string;
  saved: boolean;
  read: boolean;
  dismissed: boolean;
  updatedAt: string;
}

export interface PreRegistration {
  appId: string;
  appTitle: string;
  packageName: string;
  userId: string;
  createdAt: string;
  autoTriggeredAt?: string;
  notified?: boolean;
}

export interface PendingWifiDownload {
  appId: string;
  appTitle: string;
  addedAt: number;
}

export interface StoreConfig {
  announcementEnabled: boolean;
  announcementText: string;
  featuredIds: string[];
  sectionOrder: StoreSectionId[];
  categories: AppCategory[];
  defaultTags: string[];
  trendingItems?: TrendingItem[];
  offers?: StoreOfferItem[];
  hideDefaultCatalog?: boolean;
  hiddenDefaultAppIds?: string[];
  updatedAt?: unknown;
}

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  announcementEnabled: false,
  announcementText: '',
  featuredIds: [],
  sectionOrder: ['featured', 'trending', 'suggested', 'apps', 'tools', 'games', 'recent'],
  categories: ['apps', 'tools', 'games'],
  defaultTags: ['offline', 'open-source', 'privacy', 'material-you', 'productivity', 'arcade', 'utilities', 'backup'],
  trendingItems: [],
  offers: [],
  hideDefaultCatalog: true,
  hiddenDefaultAppIds: [],
};

export type StaffRole = 'admin' | 'moderator' | 'developer';

export interface AdminRecord {
  uid: string;
  email: string;
  role?: StaffRole;
  addedBy: string;
  createdAt?: unknown;
}

export interface AdminEmailRecord {
  email: string;
  role: StaffRole;
  addedBy: string;
  addedByEmail?: string;
  createdAt?: unknown;
}

export interface StaffAccess {
  isStaff: boolean;
  isFullAdmin: boolean;
  isOwner: boolean;
  isDeveloper?: boolean;
  role: 'owner' | StaffRole | null;
}

export interface UserDownload {
  id: string;
  appId: string;
  appTitle: string;
  version: string;
  category: AppCategory;
  userId: string;
  downloadedAt?: unknown;
}

export interface UserBookmark {
  appId: string;
  appTitle: string;
  category: AppCategory;
  version: string;
  userId: string;
  createdAt?: unknown;
}

export interface AppFormInput {
  id: string;
  title: string;
  tagline: string;
  description: string;
  category: AppCategory;
  listingCategory: ListingCategoryId;
  releaseAvailability: ReleaseAvailability;
  countryMode: CountryRuleMode;
  countries: string[];
  authorName: string;
  currentVersion: string;
  releaseDate: string;
  fileName: string;
  fileSize: string;
  fileSizeBytes: number;
  license: string;
  platforms: Platform[];
  downloadUrl: string;
  githubRepoUrl: string;
  coverUrl: string;
  coverPreset: string;
  featuredBgUrl: string;
  promoVideoUrl?: string;
  featuredGradient: string;
  featuredOrder: number;
  sha256: string;
  featured: boolean;
  status: AppStatus;
  changelog: string;
  packageName: string;
  minAndroid: string;
  apkArch: string;
  ageRatingSystem: string;
  ageRatingValue: string;
  screenshots: string[];
  tags: string[];
  diamondPrice?: number;
  downloadRewardDiamonds?: number;
  inStudioPass?: boolean;
  passExclusive?: boolean;
}

export interface StudioPassSubscription {
  userId: string;
  expiresAt: string;
  updatedAt?: string;
}

export interface DiamondSummary {
  userId: string;
  diamonds: number;
  totalEarned: number;
  downloadsRewarded: number;
  lastClaimId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DiamondClaim {
  id: string;
  userId: string;
  appId: string;
  appTitle: string;
  version: string;
  amount: number;
  claimedAt?: unknown;
}

export interface DiamondRankEntry {
  uid: string;
  displayName: string;
  photoURL: string;
  diamonds: number;
  totalEarned: number;
  tierName: string;
  tierNameAr: string;
  rank: number;
  isCurrentUser: boolean;
}

export type ManagedDownloadStatus =
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface DownloadRecord {
  id: string;
  appId: string;
  appTitle: string;
  authorName: string;
  version: string;
  category: AppCategory;
  packageName?: string;
  coverUrl: string;
  coverPreset: string;
  fileName: string;
  fileSizeLabel: string;
  totalBytes: number;
  downloadedBytes: number;
  progress: number;
  etaSeconds: number | null;
  speedBps: number;
  destinationFolder: string;
  downloadUrl: string;
  isApk: boolean;
  isManifestFallback: boolean;
  status: ManagedDownloadStatus;
  error?: string;
  startedAt: number;
  completedAt?: number;
  objectUrl?: string;
  blobStored?: boolean;
  isNewHighlight?: boolean;
}

export interface UserSettings {
  theme: ThemePreference;
  downloadFolderLabel: string;
  askFolderPerDownload: boolean;
  downloadNetworkMode: DownloadNetworkMode;
  downloadNotifications: boolean;
  updateNotifications: boolean;
  autoUpdateCheck: boolean;
  autoInstallUpdates: boolean;
  saveDownloadHistory: boolean;
  anonymousUsageMetrics: boolean;
  backgroundKeepAlive: boolean;
  preferredCountry: string;
  requireFingerprintBeforeDownload: boolean;
  autoOpenAfterInstall: boolean;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'system',
  downloadFolderLabel: 'Downloads/StudioStore',
  askFolderPerDownload: false,
  downloadNetworkMode: 'ask',
  downloadNotifications: true,
  updateNotifications: true,
  autoUpdateCheck: true,
  autoInstallUpdates: true,
  saveDownloadHistory: true,
  anonymousUsageMetrics: false,
  backgroundKeepAlive: true,
  preferredCountry: '',
  requireFingerprintBeforeDownload: true,
  autoOpenAfterInstall: true,
};

export const STORE_DEVELOPER_INFO = {
  company: 'KM TECHNOLOGIES',
  developer: 'Khaled Mokdad',
  whatsappNumber: '213655919446',
  whatsappDisplay: '+213 655 91 94 46',
  whatsappUrl: 'https://wa.me/213655919446',
  facebookUrl: 'https://www.facebook.com/share/1dXHUV8RLU/',
} as const;
