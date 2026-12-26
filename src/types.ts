export type AppCategory = 'apps' | 'tools' | 'games';

export type Platform = 'Android' | 'Windows' | 'macOS' | 'Linux' | 'iOS' | 'Web';

export type AppStatus = 'published' | 'draft';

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

export const CATEGORY_LABELS: Record<AppCategory, string> = {
  apps: 'Apps',
  tools: 'Tools',
  games: 'Games',
};

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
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
  coverDataUrlMax: 140000,
} as const;

export const FIELD_PATTERNS = {
  id: /^[a-zA-Z0-9_-]+$/,
  version: /^[0-9a-zA-Z._+-]+$/,
  date: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  sha256: /^$|^[a-fA-F0-9]{64}$/,
  httpOrEmpty: /^$|^https?:\/\/[^\s]+$|^\/[a-zA-Z0-9_./-]+$/,
  githubOrEmpty: /^$|^https:\/\/github\.com\/[^\s]+$/,
  packageName: /^$|^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/,
  emailId: /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/,
  safeCoverDataUrl: /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/,
} as const;

export const STORE_VERSION = '2.5.0';
export const STORE_RELEASE_DATE = '2026-12-26';
export const DIAMONDS_PER_DOWNLOAD = 25;

export const BOOTSTRAP_ADMIN_EMAIL = 'khaleddzbessnes1@gmail.com';

export interface StoreApp {
  id: string;
  title: string;
  tagline: string;
  description: string;
  category: AppCategory;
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
  sha256: string;
  featured: boolean;
  status: AppStatus;
  downloadCount: number;
  changelog: string;
  packageName?: string;
  minAndroid?: string;
  apkArch?: string;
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

export type StaffRole = 'admin' | 'moderator';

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
  sha256: string;
  featured: boolean;
  status: AppStatus;
  changelog: string;
  packageName: string;
  minAndroid: string;
  apkArch: string;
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
