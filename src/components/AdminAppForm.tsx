import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Copy,
  ExternalLink,
  FolderGit2,
  HardDrive,
  ImagePlus,
  Loader2,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  AGE_RATING_SYSTEMS,
  AGE_RATING_VALUES,
  ALLOWED_PLATFORMS,
  ANDROID_VERSIONS,
  APK_ARCHITECTURES,
  FEATURED_GRADIENT_PRESETS,
  FIELD_LIMITS,
  LISTING_CATEGORY_IDS,
  LISTING_CATEGORY_LABELS,
  listingCategoryToPrimary,
  type AppCategory,
  type AppFormInput,
  type AppStatus,
  type CountryRuleMode,
  type ListingCategoryId,
  type Platform,
  type ReleaseAvailability,
  type StoreApp,
} from '../types.ts';
import { normalizeApkDownloadUrl } from '../utils/downloadManager.ts';
import {
  COMMON_COUNTRIES,
  getAppListingCategory,
  getCountryLabel,
  normalizeCountryCode,
} from '../utils/countryAvailability.ts';
import { COVER_PRESETS } from '../data/showcaseCatalog.ts';
import { formatBytes, slugifyAppId } from '../utils/sqlExport.ts';
import {
  compressUploadedAppIcon,
  compressUploadedFeaturedBackground,
  validateAndScanApkFile,
  type ApkScanReport,
} from '../utils/apkValidator.ts';
import { getApkFileAccept, getImageFileAccept } from '../utils/mobileFilePicker.ts';
import { getReadableErrorMessage } from '../utils/errors.ts';
import { AppBannerCard, FeaturedBannerPreview } from './AppCard.tsx';
import { AppIconTile } from './AppIconTile.tsx';
import { FileDropzoneButton, FilePickerButton } from './FilePickerButton.tsx';
import { CategoryIconBadge } from './StoreIcons.tsx';
import { resolveImageUrl } from '../utils/imageUrl.ts';
import { connectGoogleDrive, hasDriveAccessToken } from '../firebase.ts';
import {
  extractGoogleDriveFileId,
  isGoogleDriveFolderUrl,
  uploadApkToGoogleDrive,
} from '../utils/googleDriveHost.ts';

interface AdminAppFormProps {
  initialApp: StoreApp | null;
  onSubmit: (input: AppFormInput, isEditing: boolean) => Promise<void>;
  onCancel: () => void;
  defaultAuthor: string;
  mode?: 'staff' | 'developer';
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function AdminAppForm({
  initialApp,
  onSubmit,
  onCancel,
  defaultAuthor,
  mode = 'staff',
}: AdminAppFormProps) {
  const isDeveloperMode = mode === 'developer';
  const isEditing = Boolean(initialApp);
  const isPersistedEdit = Boolean(initialApp && !initialApp.isSamplePreview);

  const [title, setTitle] = useState(initialApp?.title || '');
  const [id, setId] = useState(initialApp?.id || '');
  const [idTouched, setIdTouched] = useState(isEditing);
  const [packageName, setPackageName] = useState(initialApp?.packageName || '');
  const [packageTouched, setPackageTouched] = useState(isEditing);
  const [minAndroid, setMinAndroid] = useState(initialApp?.minAndroid || 'Android 9.0+');
  const [apkArch, setApkArch] = useState(initialApp?.apkArch || 'universal');
  const [tagline, setTagline] = useState(initialApp?.tagline || '');
  const [description, setDescription] = useState(initialApp?.description || '');
  const [category, setCategory] = useState<AppCategory>(initialApp?.category || 'apps');
  const [listingCategory, setListingCategory] = useState<ListingCategoryId>(() =>
    initialApp ? getAppListingCategory(initialApp) : 'apps'
  );
  const [releaseAvailability, setReleaseAvailability] = useState<ReleaseAvailability>(
    initialApp?.releaseAvailability === 'not_published' ? 'not_published' : 'available'
  );
  const [countryMode, setCountryMode] = useState<CountryRuleMode>(
    initialApp?.countryMode === 'allow' || initialApp?.countryMode === 'deny'
      ? initialApp.countryMode
      : 'all'
  );
  const [countries, setCountries] = useState<string[]>(initialApp?.countries || []);
  const [countryDraft, setCountryDraft] = useState('');
  const [authorName, setAuthorName] = useState(
    initialApp?.authorName || defaultAuthor || 'Studio Store'
  );
  const [currentVersion, setCurrentVersion] = useState(initialApp?.currentVersion || '1.0.0');
  const [releaseDate, setReleaseDate] = useState(initialApp?.releaseDate || todayIso());
  const [fileName, setFileName] = useState(initialApp?.fileName || 'app-release-1.0.0.apk');
  const [fileSize, setFileSize] = useState(initialApp?.fileSize || '12.0 MB');
  const [fileSizeBytes, setFileSizeBytes] = useState(initialApp?.fileSizeBytes || 0);
  const [license, setLicense] = useState(initialApp?.license || 'Free');
  const [diamondPrice, setDiamondPrice] = useState(Math.max(0, Math.floor(initialApp?.diamondPrice || 0)));
  const [downloadRewardDiamonds, setDownloadRewardDiamonds] = useState(
    Math.max(0, Math.min(50000, Math.floor(initialApp?.downloadRewardDiamonds || 0)))
  );
  const [platforms, setPlatforms] = useState<Platform[]>(initialApp?.platforms || ['Android']);
  const [downloadUrl, setDownloadUrl] = useState(initialApp?.downloadUrl || '');
  const [githubRepoUrl, setGithubRepoUrl] = useState(initialApp?.githubRepoUrl || '');
  const [copiedGithubPath, setCopiedGithubPath] = useState(false);
  const [coverPreset, setCoverPreset] = useState(initialApp?.coverPreset || COVER_PRESETS[0].id);
  const [coverUrl, setCoverUrl] = useState(initialApp?.coverUrl ?? COVER_PRESETS[0].url);
  const [featuredBgUrl, setFeaturedBgUrl] = useState(initialApp?.featuredBgUrl || '');
  const [featuredGradient, setFeaturedGradient] = useState(
    initialApp?.featuredGradient || FEATURED_GRADIENT_PRESETS[0].css
  );
  const [featuredOrder, setFeaturedOrder] = useState(initialApp?.featuredOrder ?? 0);
  const [ageRatingSystem, setAgeRatingSystem] = useState(initialApp?.ageRatingSystem || 'PEGI');
  const [ageRatingValue, setAgeRatingValue] = useState(initialApp?.ageRatingValue || '3');
  const [tags, setTags] = useState<string[]>(initialApp?.tags || []);
  const [tagDraft, setTagDraft] = useState('');
  const [screenshots, setScreenshots] = useState<string[]>(initialApp?.screenshots || []);
  const [screenshotUrlDraft, setScreenshotUrlDraft] = useState('');
  const [uploadingShot, setUploadingShot] = useState(false);
  const [sha256, setSha256] = useState(initialApp?.sha256 || '');
  const [featured, setFeatured] = useState(initialApp?.featured ?? false);
  const [status, setStatus] = useState<AppStatus>(
    initialApp?.status || 'published'
  );
  const [changelog, setChangelog] = useState(initialApp?.changelog || 'Initial Android release.');

  const [selectedApkFile, setSelectedApkFile] = useState<File | null>(null);
  const [hashing, setHashing] = useState(false);
  const [scanReport, setScanReport] = useState<ApkScanReport | null>(null);
  const [driveConnected, setDriveConnected] = useState(() => hasDriveAccessToken());
  const [uploadingApkToDrive, setUploadingApkToDrive] = useState(false);
  const [driveUploadProgress, setDriveUploadProgress] = useState(0);
  const [driveUploadInfo, setDriveUploadInfo] = useState<string | null>(null);
  const [driveUploadError, setDriveUploadError] = useState('');
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [uploadedIconInfo, setUploadedIconInfo] = useState<string | null>(null);
  const [iconError, setIconError] = useState('');
  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadedBgInfo, setUploadedBgInfo] = useState<string | null>(null);
  const [bgError, setBgError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const packageChanged =
    isEditing &&
    Boolean(initialApp?.packageName) &&
    packageName.trim() !== (initialApp?.packageName || '').trim();

  const handleTitleChange = (val: string) => {
    setTitle(val);
    const slug = slugifyAppId(val);
    if (!isEditing && !idTouched) {
      setId(slug);
    }
    if (!isEditing && !packageTouched && slug) {
      const safeSegment = slug.replace(/[^a-z0-9]/g, '');
      const validSegment = /^[a-z]/.test(safeSegment) ? safeSegment : `app${safeSegment}`;
      setPackageName(`com.studiostore.${validSegment}`);
    }
  };

  const togglePlatform = (p: Platform) => {
    setPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((item) => item !== p) : prev) : [...prev, p]
    );
  };

  const inspectAndPrepareApk = async (file: File): Promise<void> => {
    setError('');
    setDriveUploadError('');
    setDriveUploadInfo(null);
    setScanReport(null);
    setSelectedApkFile(file);
    setFileName(file.name.slice(0, FIELD_LIMITS.fileNameMax));
    setFileSize(formatBytes(file.size));
    setFileSizeBytes(Math.floor(file.size));

    const verMatch = file.name.match(/v?(\d+\.\d+(?:\.\d+)?(?:-[a-zA-Z0-9.]+)?)/);
    if (verMatch && !isEditing) {
      setCurrentVersion(verMatch[1].slice(0, FIELD_LIMITS.versionMax));
    }

    setHashing(true);
    try {
      const report = await validateAndScanApkFile(file, {
        expectedPackageName: packageName,
        previousSha256: isEditing ? initialApp?.sha256 : undefined,
        previousVersion: isEditing ? initialApp?.currentVersion : undefined,
      });
      setSha256(report.sha256);
      setScanReport(report);
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Could not scan this APK file.'));
    } finally {
      setHashing(false);
    }
  };

  const handleLocalFileInspect = async (file: File) => {
    await inspectAndPrepareApk(file);
  };

  const handleConnectDriveOnly = async () => {
    setDriveUploadError('');
    try {
      await connectGoogleDrive();
      setDriveConnected(true);
    } catch (err) {
      setDriveUploadError(
        getReadableErrorMessage(err, 'Could not connect Google Drive. Try again or paste a Drive link.')
      );
    }
  };

  const handleUploadSelectedApkToDrive = async (explicitFile?: File) => {
    const targetFile = explicitFile || selectedApkFile;
    if (!targetFile) {
      setDriveUploadError('Select an .apk file first, then click Upload to Google Drive.');
      return;
    }
    setDriveUploadError('');
    setDriveUploadInfo(null);
    setUploadingApkToDrive(true);
    setDriveUploadProgress(0);
    try {
      const uploaded = await uploadApkToGoogleDrive(targetFile, {
        appId: id.trim() || slugifyAppId(title) || undefined,
        onProgress: (pct) => setDriveUploadProgress(pct),
      });
      setDriveConnected(true);
      setDownloadUrl(uploaded.downloadUrl);
      setFileName(uploaded.fileName.slice(0, FIELD_LIMITS.fileNameMax));
      setFileSize(formatBytes(uploaded.sizeBytes));
      setFileSizeBytes(Math.floor(uploaded.sizeBytes));
      setDriveUploadInfo(
        `Hosted on Google Drive (${formatBytes(uploaded.sizeBytes)}) · Public download enabled for all visitors and signed-in users.`
      );
    } catch (err) {
      setDriveConnected(hasDriveAccessToken());
      setDriveUploadError(
        getReadableErrorMessage(err, 'Could not upload APK to Google Drive.')
      );
    } finally {
      setUploadingApkToDrive(false);
    }
  };

  const handleIconFileUpload = async (file: File) => {
    setError('');
    setIconError('');
    setUploadedIconInfo(null);
    setUploadingIcon(true);
    try {
      const result = await compressUploadedAppIcon(file);
      setCoverUrl(result.dataUrl);
      setCoverPreset('uploaded-icon');
      setUploadedIconInfo(`Uploaded ${result.dimensions} · ${formatBytes(result.byteEstimate)}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not upload app icon.';
      setIconError(msg);
      setError(msg);
    } finally {
      setUploadingIcon(false);
    }
  };

  const handleBgFileUpload = async (file: File) => {
    setError('');
    setBgError('');
    setUploadedBgInfo(null);
    setUploadingBg(true);
    try {
      const result = await compressUploadedFeaturedBackground(file);
      setFeaturedBgUrl(result.dataUrl);
      setUploadedBgInfo(`Uploaded ${result.dimensions} · ${formatBytes(result.byteEstimate)}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not upload background image.';
      setBgError(msg);
      setError(msg);
    } finally {
      setUploadingBg(false);
    }
  };

  const handleSelectPreset = (presetId: string) => {
    const found = COVER_PRESETS.find((p) => p.id === presetId);
    setCoverPreset(presetId);
    setUploadedIconInfo(null);
    setIconError('');
    if (found) setCoverUrl(found.url);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await onSubmit(
        {
          id,
          title,
          tagline,
          description,
          category,
          listingCategory,
          releaseAvailability,
          countryMode,
          countries,
          authorName,
          currentVersion,
          releaseDate,
          fileName,
          fileSize,
          fileSizeBytes,
          license,
          platforms,
          downloadUrl: normalizeApkDownloadUrl(downloadUrl),
          githubRepoUrl,
          coverUrl,
          coverPreset,
          featuredBgUrl,
          featuredGradient,
          featuredOrder,
          sha256,
          featured: isDeveloperMode ? false : featured,
          status,
          changelog,
          packageName,
          minAndroid,
          apkArch,
          ageRatingSystem,
          ageRatingValue,
          screenshots,
          tags,
          diamondPrice,
          downloadRewardDiamonds: isDeveloperMode ? 0 : downloadRewardDiamonds,
        },
        isEditing
      );
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Could not save APK listing.'));
    } finally {
      setSubmitting(false);
    }
  };

  const previewApp: StoreApp = {
    id: id || 'preview-app',
    title: title || 'New Android App',
    tagline: tagline || 'Short summary describing your Android app, tool, or game.',
    description,
    category,
    listingCategory,
    releaseAvailability,
    countryMode,
    countries,
    authorName: authorName || 'Developer',
    ownerId: 'preview',
    currentVersion: currentVersion || '1.0.0',
    releaseDate,
    fileName,
    fileSize: fileSize || '0 MB',
    fileSizeBytes,
    license: license || 'Free',
    platforms,
    downloadUrl,
    githubRepoUrl,
    coverUrl,
    coverPreset,
    featuredBgUrl,
    featuredGradient,
    featuredOrder,
    sha256,
    featured,
    status,
    downloadCount: initialApp?.downloadCount || 0,
    changelog,
    packageName,
    minAndroid,
    apkArch,
    ageRatingSystem,
    ageRatingValue,
    screenshots,
    tags,
    diamondPrice,
    downloadRewardDiamonds: isDeveloperMode ? 0 : downloadRewardDiamonds,
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#121417] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:border-[#D91E18] focus:outline-none transition-colors';

  const labelClass = 'block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5';

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start"
    >
      <div className="xl:col-span-8 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              {isEditing ? `Edit ${initialApp?.title}` : 'Upload Android APK'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              Publish an APK listing with Android package details and temporary Google Drive or HTTPS APK hosting.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-sm font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            Cancel
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="px-4 py-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {/* Local APK Inspector & Pre-Publish Security Scanner */}
        <div className="space-y-3">
          <FileDropzoneButton
            accept={getApkFileAccept()}
            disabled={hashing}
            onFileSelect={handleLocalFileInspect}
            className="block rounded-2xl border border-dashed border-slate-300 dark:border-zinc-700 bg-slate-50/70 dark:bg-[#121417]/60 hover:border-[#D91E18] p-5 cursor-pointer transition-colors aria-disabled:opacity-60 aria-disabled:cursor-not-allowed"
          >
            <div className="flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl bg-[#FDECEC] dark:bg-[#D91E18]/20 flex items-center justify-center text-[#D91E18] dark:text-[#FF8A85] shrink-0">
                {hashing ? (
                  <ShieldCheck className="w-5 h-5 animate-pulse" />
                ) : (
                  <Upload className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 dark:text-zinc-100">
                  {hashing
                    ? 'Scanning APK structure, signature & SHA-256...'
                    : 'Drop or select an .apk / .aab file to validate & scan'}
                </p>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Checks ZIP format, AndroidManifest.xml, DEX code, APK signature (v1/v2/v3), exact MB size, and SHA-256 checksum before publishing.
                </p>
              </div>
            </div>
          </FileDropzoneButton>

          {scanReport && (
            <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15181F] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-bold text-[#111318] dark:text-white">
                  <ShieldCheck
                    className={`w-4 h-4 ${
                      scanReport.overallStatus === 'fail'
                        ? 'text-red-600'
                        : scanReport.overallStatus === 'warn'
                        ? 'text-amber-500'
                        : 'text-emerald-600'
                    }`}
                  />
                  Pre-publish scan report: {scanReport.fileName}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold uppercase ${
                    scanReport.overallStatus === 'fail'
                      ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                      : scanReport.overallStatus === 'warn'
                      ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {scanReport.overallStatus === 'pass'
                    ? 'Verified'
                    : scanReport.overallStatus === 'warn'
                    ? 'Review'
                    : 'Failed'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {scanReport.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="p-2.5 rounded-xl bg-[#F7F8FA] dark:bg-[#0F1115] border border-slate-200/60 dark:border-zinc-800/80 flex items-start gap-2"
                  >
                    {chk.status === 'pass' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : chk.status === 'warn' ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-semibold text-[#111318] dark:text-zinc-100">
                        {chk.label}
                      </p>
                      <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 leading-snug break-all">
                        {chk.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedApkFile && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-950 dark:text-emerald-200 truncate">
                  Selected: {selectedApkFile.name} ({formatBytes(selectedApkFile.size)})
                </p>
                <p className="text-[11px] text-emerald-800/85 dark:text-emerald-300/85 mt-0.5">
                  Upload this APK to Google Drive so every anonymous visitor and signed-in user can download &amp; install it.
                </p>
              </div>
              <button
                type="button"
                disabled={uploadingApkToDrive || hashing}
                onClick={() => handleUploadSelectedApkToDrive()}
                className="min-h-[38px] px-4 rounded-full bg-[#D91E18] hover:bg-[#B81D18] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60 shrink-0"
              >
                {uploadingApkToDrive ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Uploading to Drive… {driveUploadProgress}%
                  </>
                ) : (
                  <>
                    <CloudUpload className="w-3.5 h-3.5" />
                    Upload to Google Drive
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Core Identity */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="app-title" className={labelClass}>
              App name *
            </label>
            <input
              id="app-title"
              type="text"
              required
              maxLength={FIELD_LIMITS.titleMax}
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="e.g. Quick Scanner"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="app-id" className={labelClass}>
              Store ID (slug) *
            </label>
            <input
              id="app-id"
              type="text"
              required
              disabled={isPersistedEdit}
              maxLength={FIELD_LIMITS.appIdMax}
              value={id}
              onChange={(e) => {
                setIdTouched(true);
                setId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''));
              }}
              placeholder="e.g. quick-scanner"
              className={`${inputClass} font-mono disabled:opacity-60`}
            />
          </div>
        </div>

        {/* Android Package Info */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="app-package" className={labelClass}>
              Android package name
            </label>
            <input
              id="app-package"
              type="text"
              maxLength={FIELD_LIMITS.packageNameMax}
              value={packageName}
              onChange={(e) => {
                setPackageTouched(true);
                setPackageName(e.target.value.trim());
              }}
              placeholder="com.studio.appname"
              className={`${inputClass} font-mono text-xs ${packageChanged ? 'border-amber-500' : ''}`}
            />
            {packageChanged && (
              <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                Changing package ID breaks in-place Android updates.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="app-min-android" className={labelClass}>
              Minimum Android
            </label>
            <select
              id="app-min-android"
              value={minAndroid}
              onChange={(e) => setMinAndroid(e.target.value)}
              className={inputClass}
            >
              {!(ANDROID_VERSIONS as readonly string[]).includes(minAndroid) && minAndroid && (
                <option value={minAndroid}>{minAndroid}</option>
              )}
              {ANDROID_VERSIONS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="app-arch" className={labelClass}>
              Architecture (ABI)
            </label>
            <select
              id="app-arch"
              value={apkArch}
              onChange={(e) => setApkArch(e.target.value)}
              className={`${inputClass} font-mono text-xs`}
            >
              {!(APK_ARCHITECTURES as readonly string[]).includes(apkArch) && apkArch && (
                <option value={apkArch}>{apkArch}</option>
              )}
              {APK_ARCHITECTURES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="app-tagline" className={labelClass}>
            Short description * ({tagline.length}/{FIELD_LIMITS.taglineMax})
          </label>
          <input
            id="app-tagline"
            type="text"
            required
            maxLength={FIELD_LIMITS.taglineMax}
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="One clear line shown in store search results."
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="app-description" className={labelClass}>
            Full description *
          </label>
          <textarea
            id="app-description"
            required
            rows={4}
            maxLength={FIELD_LIMITS.descriptionMax}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Features, offline support, permissions, and setup instructions."
            className={inputClass}
          />
        </div>

        {/* Category Listing & Developer */}
        <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#F7F8FA]/70 dark:bg-[#15181F] p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="app-listing-category" className={labelClass}>
                Category listing (14 store categories) *
              </label>
              <div className="flex items-center gap-2.5">
                <CategoryIconBadge category={listingCategory} size="sm" />
                <select
                  id="app-listing-category"
                  value={listingCategory}
                  onChange={(e) => {
                    const next = e.target.value as ListingCategoryId;
                    setListingCategory(next);
                    setCategory(listingCategoryToPrimary(next));
                  }}
                  className={inputClass}
                >
                  {LISTING_CATEGORY_IDS.map((catId) => (
                    <option key={catId} value={catId}>
                      {LISTING_CATEGORY_LABELS[catId]}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                Choose the exact category row where this app will be posted.
              </p>
            </div>

            <div>
              <span className={labelClass}>Primary store tab *</span>
              <div className="flex gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-zinc-800/80">
                {(['apps', 'tools', 'games'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg capitalize transition-colors ${
                      category === cat
                        ? 'bg-white dark:bg-[#1B1E23] text-[#D91E18] dark:text-[#FF8A85] shadow-sm'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="app-author" className={labelClass}>
                Developer name *
              </label>
              <input
                id="app-author"
                type="text"
                required
                maxLength={FIELD_LIMITS.authorNameMax}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="app-license" className={labelClass}>
                License *
              </label>
              <input
                id="app-license"
                type="text"
                required
                maxLength={FIELD_LIMITS.licenseMax}
                value={license}
                onChange={(e) => setLicense(e.target.value)}
                placeholder="Free, MIT, Open Source"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="app-diamond-price" className={labelClass}>
                Diamond price (0 = Free)
              </label>
              <input
                id="app-diamond-price"
                type="number"
                min={0}
                max={10000}
                value={diamondPrice}
                onChange={(e) =>
                  setDiamondPrice(Math.max(0, Math.min(10000, Math.floor(Number(e.target.value) || 0))))
                }
                className={inputClass}
              />
            </div>

            {!isDeveloperMode && (
              <div className="sm:col-span-2">
                <label htmlFor="app-download-reward" className={labelClass}>
                  Download reward diamonds (0 = default 25)
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <input
                    id="app-download-reward"
                    type="number"
                    min={0}
                    max={50000}
                    value={downloadRewardDiamonds}
                    onChange={(e) =>
                      setDownloadRewardDiamonds(
                        Math.max(0, Math.min(50000, Math.floor(Number(e.target.value) || 0)))
                      )
                    }
                    className={inputClass}
                  />
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    {[0, 100, 250, 500, 1000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDownloadRewardDiamonds(preset)}
                        className={`px-2.5 py-2 rounded-lg text-[11px] font-semibold tabular-nums border transition-colors ${
                          downloadRewardDiamonds === preset
                            ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                            : 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {preset === 0 ? 'Default' : `+${preset}`}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">
                  Set a bonus amount to feature this app in Download &amp; Earn Diamonds.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Availability & Country Restrictions */}
        <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#F7F8FA]/70 dark:bg-[#15181F] p-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <span className="block text-xs font-semibold text-[#111318] dark:text-white">
                Availability &amp; Country Access
              </span>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                Mark as not published yet or restrict downloads by country.
              </p>
            </div>
            <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-zinc-800/80 shrink-0">
              <button
                type="button"
                onClick={() => setReleaseAvailability('available')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  releaseAvailability === 'available'
                    ? 'bg-white dark:bg-[#1B1E23] text-emerald-700 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Available now
              </button>
              <button
                type="button"
                onClick={() => setReleaseAvailability('not_published')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  releaseAvailability === 'not_published'
                    ? 'bg-white dark:bg-[#1B1E23] text-amber-700 dark:text-amber-300 shadow-sm'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Not published yet
              </button>
            </div>
          </div>

          {releaseAvailability === 'not_published' && (
            <p className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
              Users will see this app marked as <strong>Not available</strong> and cannot download it yet.
            </p>
          )}

          <div>
            <span className={labelClass}>Country rule</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-zinc-800/80">
              {(
                [
                  { id: 'all', label: 'All countries' },
                  { id: 'allow', label: 'Only selected countries' },
                  { id: 'deny', label: 'All except selected' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCountryMode(opt.id)}
                  className={`py-2 px-2.5 text-xs font-semibold rounded-lg transition-colors ${
                    countryMode === opt.id
                      ? 'bg-white dark:bg-[#1B1E23] text-[#D91E18] dark:text-[#FF8A85] shadow-sm'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {countryMode !== 'all' && (
            <div className="space-y-2.5">
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                {countryMode === 'allow'
                  ? 'Users outside the selected countries will see "Not available for your country".'
                  : 'Users inside the selected countries will see "Not available for your country".'}
              </p>

              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  maxLength={2}
                  value={countryDraft}
                  onChange={(e) => setCountryDraft(normalizeCountryCode(e.target.value))}
                  placeholder="ISO code (e.g. DZ, US, FR)"
                  className={`${inputClass} w-44 font-mono text-xs uppercase`}
                />
                <button
                  type="button"
                  onClick={() => {
                    const code = normalizeCountryCode(countryDraft);
                    if (code.length === 2 && !countries.includes(code)) {
                      setCountries((prev) => [...prev, code].slice(0, FIELD_LIMITS.countriesMax));
                    }
                    setCountryDraft('');
                  }}
                  className="px-4 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                >
                  Add country
                </button>
              </div>

              {countries.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {countries.map((code) => (
                    <span
                      key={code}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#B81D18] dark:text-[#FF8A85] px-3 py-1 text-xs font-semibold"
                    >
                      {getCountryLabel(code)}
                      <button
                        type="button"
                        onClick={() => setCountries((prev) => prev.filter((c) => c !== code))}
                        aria-label={`Remove ${code}`}
                        className="hover:opacity-70"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 pt-1">
                {COMMON_COUNTRIES.slice(0, 18).map((c) => {
                  const selected = countries.includes(c.code);
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() =>
                        setCountries((prev) =>
                          selected
                            ? prev.filter((item) => item !== c.code)
                            : [...prev, c.code].slice(0, FIELD_LIMITS.countriesMax)
                        )
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                        selected
                          ? 'bg-[#D91E18] text-white border-[#D91E18]'
                          : 'bg-white dark:bg-[#121417] text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-[#D91E18]/50'
                      }`}
                    >
                      {c.flag} {c.code}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Version, Date, APK File */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <label htmlFor="app-version" className={labelClass}>
              Version *
            </label>
            <input
              id="app-version"
              type="text"
              required
              maxLength={FIELD_LIMITS.versionMax}
              value={currentVersion}
              onChange={(e) => setCurrentVersion(e.target.value)}
              placeholder="1.0.0"
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="app-date" className={labelClass}>
              Release date *
            </label>
            <input
              id="app-date"
              type="date"
              required
              value={releaseDate}
              onChange={(e) => setReleaseDate(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="app-filename" className={labelClass}>
              APK file name *
            </label>
            <input
              id="app-filename"
              type="text"
              required
              maxLength={FIELD_LIMITS.fileNameMax}
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="app-v1.0.apk"
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="app-filesize" className={labelClass}>
              APK size *
            </label>
            <input
              id="app-filesize"
              type="text"
              required
              maxLength={FIELD_LIMITS.fileSizeMax}
              value={fileSize}
              onChange={(e) => setFileSize(e.target.value)}
              placeholder="18.5 MB"
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>

        {/* Platforms */}
        <div>
          <span className={labelClass}>Platforms</span>
          <div className="flex flex-wrap gap-2">
            {ALLOWED_PLATFORMS.map((p) => {
              const selected = platforms.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => togglePlatform(p)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    selected
                      ? 'bg-[#D91E18] text-white border-[#D91E18]'
                      : 'bg-white dark:bg-[#121417] text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-slate-300'
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </div>

        {/* Temporary Google Drive APK Hosting + Fallback HTTPS / GitHub */}
        {(() => {
          const safeAppFolder = (id.trim() || slugifyAppId(title) || 'my-app').replace(/[^a-zA-Z0-9._-]/g, '-');
          const safeApkFile = (fileName.trim() || 'app-release.apk').replace(/[^a-zA-Z0-9._-]/g, '-');
          const repoMatch = (githubRepoUrl.trim() || 'https://github.com/kmdevlopepr/StudioStore').match(
            /^https:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git|\/)?$/i
          );
          const owner = repoMatch ? repoMatch[1] : 'kmdevlopepr';
          const repo = repoMatch ? repoMatch[2] : 'StudioStore';
          const folderPath = `apks/${safeAppFolder}/${safeApkFile}`;
          const rawHttpsUrl = `https://raw.githubusercontent.com/${owner}/${repo}/main/${folderPath}`;
          const uploadFolderUrl = `https://github.com/${owner}/${repo}/upload/main/apks`;
          const driveFileId = extractGoogleDriveFileId(downloadUrl);
          const isDriveFolder = isGoogleDriveFolderUrl(downloadUrl);

          return (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#F7F8FA] dark:bg-[#15181F] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#111318] dark:text-white">
                    <HardDrive className="w-4 h-4 text-[#D91E18]" />
                    <span>Google Drive APK Hosting (Temporary)</span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                      driveConnected
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-slate-200/80 text-slate-700 dark:bg-white/10 dark:text-zinc-300'
                    }`}
                  >
                    {driveConnected ? 'Drive Connected' : 'Connect Google Drive to upload'}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-600 dark:text-zinc-400">
                  Upload your <code className="font-mono font-semibold">.apk</code> directly to Google Drive. KM Studio Store automatically sets public read access so anonymous visitors and signed-in users can download and install it without logging in.
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  {!driveConnected && (
                    <button
                      type="button"
                      disabled={uploadingApkToDrive}
                      onClick={handleConnectDriveOnly}
                      className="min-h-[36px] px-4 rounded-full bg-white dark:bg-[#1E232D] border border-slate-300 dark:border-zinc-700 text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      Connect Google Drive
                    </button>
                  )}

                  {selectedApkFile ? (
                    <button
                      type="button"
                      disabled={uploadingApkToDrive || hashing}
                      onClick={() => handleUploadSelectedApkToDrive()}
                      className="min-h-[36px] px-4 rounded-full bg-[#D91E18] hover:bg-[#B81D18] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
                    >
                      {uploadingApkToDrive ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Uploading… {driveUploadProgress}%
                        </>
                      ) : (
                        <>
                          <CloudUpload className="w-3.5 h-3.5" />
                          Upload {selectedApkFile.name} to Drive
                        </>
                      )}
                    </button>
                  ) : null}

                  <FilePickerButton
                    accept={getApkFileAccept()}
                    disabled={uploadingApkToDrive || hashing}
                    onFileSelect={async (file) => {
                      if (!hasDriveAccessToken()) {
                        // Start Drive auth/upload immediately before async SHA-256 scan so popup blockers allow it.
                        await Promise.all([
                          handleUploadSelectedApkToDrive(file),
                          inspectAndPrepareApk(file),
                        ]);
                      } else {
                        await inspectAndPrepareApk(file);
                        await handleUploadSelectedApkToDrive(file);
                      }
                    }}
                    className="min-h-[36px] px-4 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#1E232D] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-2 cursor-pointer hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>{selectedApkFile ? 'Pick another APK & upload' : 'Select APK & upload to Drive'}</span>
                  </FilePickerButton>
                </div>

                {uploadingApkToDrive && (
                  <div className="space-y-1 pt-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-[#D91E18] transition-all duration-200"
                        style={{ width: `${driveUploadProgress}%` }}
                      />
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                      Uploading APK to Google Drive and enabling public visitor downloads… {driveUploadProgress}%
                    </p>
                  </div>
                )}

                {driveUploadInfo && (
                  <p className="text-[11.5px] font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    {driveUploadInfo}
                  </p>
                )}

                {driveUploadError && (
                  <p role="alert" className="text-[11.5px] font-medium text-red-600 dark:text-red-400">
                    {driveUploadError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="app-download-url" className={labelClass}>
                    APK Download URL (Google Drive / HTTPS)
                  </label>
                  <input
                    id="app-download-url"
                    type="text"
                    inputMode="url"
                    maxLength={FIELD_LIMITS.urlMax}
                    value={downloadUrl}
                    onChange={(e) => setDownloadUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/.../view or uploaded Drive link"
                    className={`${inputClass} font-mono text-xs`}
                  />
                  {isDriveFolder && (
                    <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                      That is a Google Drive folder link. Share or upload the individual .apk file instead.
                    </p>
                  )}
                  {driveFileId && !isDriveFolder && (
                    <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                      Google Drive APK file ready — public direct download link enabled.
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="app-repo-url" className={labelClass}>
                    Source repository URL (optional)
                  </label>
                  <input
                    id="app-repo-url"
                    type="text"
                    inputMode="url"
                    maxLength={FIELD_LIMITS.urlMax}
                    value={githubRepoUrl}
                    onChange={(e) => setGithubRepoUrl(e.target.value)}
                    placeholder="https://github.com/owner/repo (optional)"
                    className={`${inputClass} font-mono text-xs`}
                  />
                </div>
              </div>

              <details className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#F7F8FA]/60 dark:bg-[#15181F]/60 p-3.5 text-xs">
                <summary className="cursor-pointer font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-2 list-none">
                  <FolderGit2 className="w-4 h-4 text-slate-500" />
                  <span>Alternative: Host APK on GitHub</span>
                </summary>
                <div className="mt-3 space-y-2.5">
                  <p className="text-[11px] leading-relaxed text-slate-600 dark:text-zinc-400">
                    Or place your APK inside <code className="font-mono font-semibold text-slate-900 dark:text-zinc-200">{folderPath}</code> on the <code className="font-mono">main</code> branch.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setGithubRepoUrl(`https://github.com/${owner}/${repo}`);
                        setDownloadUrl(rawHttpsUrl);
                      }}
                      className="min-h-[32px] px-3 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold transition-colors"
                    >
                      Use GitHub folder URL
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(folderPath).then(() => {
                          setCopiedGithubPath(true);
                          window.setTimeout(() => setCopiedGithubPath(false), 1800);
                        }).catch(() => {});
                      }}
                      className="min-h-[32px] px-3 rounded-full border border-slate-300 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedGithubPath ? 'Copied path' : 'Copy folder path'}
                    </button>
                    <a
                      href={uploadFolderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#D91E18] dark:text-[#FF8A85] hover:underline"
                    >
                      Open GitHub
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </details>
            </div>
          );
        })()}

        {/* SHA-256 */}
        <div>
          <label htmlFor="app-sha256" className={labelClass}>
            APK SHA-256 checksum (optional)
          </label>
          <input
            id="app-sha256"
            type="text"
            maxLength={FIELD_LIMITS.sha256Max}
            value={sha256}
            onChange={(e) => setSha256(e.target.value.trim())}
            placeholder="Auto-filled when you drop an APK file above"
            className={`${inputClass} font-mono text-xs`}
          />
        </div>

        {/* Upload App Icon & Artwork */}
        <div className="space-y-3.5 p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#F7F8FA]/70 dark:bg-[#15181F]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-semibold text-[#111318] dark:text-white">
                App icon upload
              </span>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                Supports PNG, JPG, JPEG, JFIF, WebP, GIF, AVIF, BMP, ICO, and HEIC/HEIF (auto-resized to 256×256).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <AppIconTile
              key={`${coverPreset}-${coverUrl.length}-${coverUrl.slice(-24)}`}
              title={title || 'App'}
              category={category}
              coverUrl={coverUrl}
              coverPreset={coverPreset}
              sizeClass="w-20 h-20 ring-2 ring-slate-200 dark:ring-zinc-700"
            />
            <div className="flex flex-col gap-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <FilePickerButton
                  accept={getImageFileAccept()}
                  disabled={uploadingIcon}
                  onFileSelect={handleIconFileUpload}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                  <span>{uploadingIcon ? 'Processing icon...' : 'Upload app icon'}</span>
                </FilePickerButton>

                {coverUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setCoverUrl('');
                      setCoverPreset('vec-term-slate');
                      setUploadedIconInfo(null);
                      setIconError('');
                    }}
                    className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#1E232D] text-xs font-medium text-slate-600 dark:text-zinc-300 hover:text-[#D91E18] inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
              {uploadedIconInfo && (
                <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                  {uploadedIconInfo}
                </p>
              )}
              {iconError && (
                <p role="alert" className="text-[11.5px] font-medium text-red-600 dark:text-red-400">
                  {iconError}
                </p>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/70 dark:border-zinc-800 space-y-2.5">
            <span className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400">
              Or choose a built-in preset
            </span>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
              {COVER_PRESETS.map((preset) => {
                const selected = coverPreset === preset.id && coverUrl === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    title={preset.label}
                    className={`aspect-square rounded-[22%] overflow-hidden border-2 transition-all ${
                      selected
                        ? 'border-[#D91E18] ring-2 ring-[#D91E18]/20'
                        : 'border-transparent hover:border-slate-300 dark:hover:border-zinc-600'
                    }`}
                  >
                    {preset.url ? (
                      <img
                        src={resolveImageUrl(preset.url)}
                        alt={preset.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div
                        className={`w-full h-full bg-gradient-to-br ${preset.gradient} flex items-center justify-center text-[10px] font-medium text-slate-700 dark:text-zinc-200`}
                      >
                        Icon
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              inputMode="url"
              maxLength={FIELD_LIMITS.urlMax}
              value={coverUrl.startsWith('data:') ? '' : coverUrl}
              onChange={(e) => {
                setCoverUrl(e.target.value);
                setCoverPreset('custom');
                setUploadedIconInfo(null);
                setIconError('');
              }}
              placeholder={
                coverUrl.startsWith('data:')
                  ? 'Custom icon uploaded (paste an https:// URL here to replace)'
                  : 'Or paste a custom https:// icon image URL'
              }
              className={`${inputClass} font-mono text-xs`}
            />
          </div>
        </div>

        {/* Promotional Cover & Featured Banner Artwork */}
        <div className="space-y-3.5 p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#F7F8FA]/70 dark:bg-[#15181F]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-xs font-semibold text-[#111318] dark:text-white">
                Promotional cover & featured banner
              </span>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                Shown as the large 16:9 artwork on the app details page and behind the featured carousel banner. Wide landscape images look best.
              </p>
            </div>
          </div>

          <FeaturedBannerPreview app={previewApp} />

          <div className="flex flex-wrap items-center gap-2">
            <FilePickerButton
              accept={getImageFileAccept()}
              disabled={uploadingBg}
              onFileSelect={handleBgFileUpload}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[var(--md-primary-container)] hover:brightness-95 text-[var(--md-on-primary-container)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <ImagePlus className="w-3.5 h-3.5 shrink-0" />
              <span>{uploadingBg ? 'Processing background...' : 'Upload background'}</span>
            </FilePickerButton>
            {featuredBgUrl && (
              <button
                type="button"
                onClick={() => {
                  setFeaturedBgUrl('');
                  setUploadedBgInfo(null);
                  setBgError('');
                }}
                className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#1E232D] text-xs font-medium text-slate-600 dark:text-zinc-300 hover:text-[#D91E18] inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>

          {uploadedBgInfo && (
            <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
              {uploadedBgInfo}
            </p>
          )}
          {bgError && (
            <p role="alert" className="text-[11.5px] font-medium text-red-600 dark:text-red-400">
              {bgError}
            </p>
          )}

          <input
            type="text"
            inputMode="url"
            maxLength={FIELD_LIMITS.urlMax}
            value={featuredBgUrl.startsWith('data:') ? '' : featuredBgUrl}
            onChange={(e) => {
              setFeaturedBgUrl(e.target.value);
              setUploadedBgInfo(null);
              setBgError('');
            }}
            placeholder={
              featuredBgUrl.startsWith('data:')
                ? 'Custom background uploaded (paste an https:// URL here to replace)'
                : 'Or paste a custom https:// background image URL'
            }
            className={`${inputClass} font-mono text-xs`}
          />
        </div>

        {/* Age Rating & Searchable Tags */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="app-age-system" className={labelClass}>
              Age rating system
            </label>
            <select
              id="app-age-system"
              value={ageRatingSystem}
              onChange={(e) => setAgeRatingSystem(e.target.value)}
              className={inputClass}
            >
              {AGE_RATING_SYSTEMS.map((sys) => (
                <option key={sys} value={sys}>
                  {sys}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="app-age-value" className={labelClass}>
              Age rating value
            </label>
            <select
              id="app-age-value"
              value={ageRatingValue}
              onChange={(e) => setAgeRatingValue(e.target.value)}
              className={inputClass}
            >
              {AGE_RATING_VALUES.map((val) => (
                <option key={val} value={val}>
                  {val}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="app-tags-input" className={labelClass}>
              Add tag ({tags.length}/{FIELD_LIMITS.tagsCountMax})
            </label>
            <div className="flex gap-2">
              <input
                id="app-tags-input"
                type="text"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const clean = tagDraft.trim().toLowerCase().replace(/\s+/g, '-');
                    if (clean && !tags.includes(clean) && tags.length < FIELD_LIMITS.tagsCountMax) {
                      setTags((prev) => [...prev, clean]);
                      setTagDraft('');
                    }
                  }
                }}
                placeholder="offline, privacy"
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => {
                  const clean = tagDraft.trim().toLowerCase().replace(/\s+/g, '-');
                  if (clean && !tags.includes(clean) && tags.length < FIELD_LIMITS.tagsCountMax) {
                    setTags((prev) => [...prev, clean]);
                    setTagDraft('');
                  }
                }}
                className="shrink-0 px-3.5 rounded-xl bg-slate-100 dark:bg-zinc-800 text-xs font-semibold text-slate-800 dark:text-zinc-200 hover:bg-slate-200"
              >
                Add
              </button>
            </div>
          </div>
        </div>

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {tags.map((tg) => (
              <span
                key={tg}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-zinc-800 px-3 py-1 text-xs font-medium text-slate-700 dark:text-zinc-200"
              >
                {tg}
                <button
                  type="button"
                  onClick={() => setTags((prev) => prev.filter((item) => item !== tg))}
                  className="text-slate-400 hover:text-rose-600"
                  aria-label={`Remove ${tg}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Screenshots Gallery */}
        <div className="space-y-3 p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#F7F8FA]/70 dark:bg-[#15181F]">
          <div>
            <span className="block text-xs font-semibold text-[#111318] dark:text-white">
              Screenshots ({screenshots.length}/{FIELD_LIMITS.screenshotsCountMax})
            </span>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Upload compressed screenshots or add HTTPS image URLs shown on the app details page.
            </p>
          </div>
          {screenshots.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {screenshots.map((shot, idx) => (
                <div key={`${shot.slice(0, 20)}-${idx}`} className="relative h-20 overflow-hidden rounded-xl bg-slate-200 dark:bg-zinc-800">
                  <img src={resolveImageUrl(shot)} alt={`Screenshot ${idx + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setScreenshots((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove screenshot"
                    className="absolute right-1 top-1 h-6 w-6 rounded-full bg-black/70 text-white text-xs flex items-center justify-center"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <FilePickerButton
              accept={getImageFileAccept()}
              disabled={uploadingShot || screenshots.length >= FIELD_LIMITS.screenshotsCountMax}
              onFileSelect={async (file) => {
                if (screenshots.length >= FIELD_LIMITS.screenshotsCountMax) return;
                setUploadingShot(true);
                try {
                  const res = await compressUploadedFeaturedBackground(file);
                  setScreenshots((prev) =>
                    [...prev, res.dataUrl].slice(0, FIELD_LIMITS.screenshotsCountMax)
                  );
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Could not upload screenshot.');
                } finally {
                  setUploadingShot(false);
                }
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-full bg-white dark:bg-[#1E232D] border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <ImagePlus className="w-3.5 h-3.5 shrink-0" />
              <span>{uploadingShot ? 'Uploading…' : 'Upload screenshot'}</span>
            </FilePickerButton>
            <input
              type="text"
              inputMode="url"
              value={screenshotUrlDraft}
              onChange={(e) => setScreenshotUrlDraft(e.target.value)}
              placeholder="Or paste https:// screenshot URL"
              className={`${inputClass} flex-1 min-w-[180px] text-xs font-mono`}
            />
            <button
              type="button"
              onClick={() => {
                const url = screenshotUrlDraft.trim();
                if (url && screenshots.length < FIELD_LIMITS.screenshotsCountMax) {
                  setScreenshots((prev) => [...prev, url]);
                  setScreenshotUrlDraft('');
                }
              }}
              className="px-3.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
            >
              Add URL
            </button>
          </div>
        </div>

        {/* Changelog */}
        <div>
          <label htmlFor="app-changelog" className={labelClass}>
            What&apos;s new (release notes)
          </label>
          <textarea
            id="app-changelog"
            rows={3}
            maxLength={FIELD_LIMITS.changelogMax}
            value={changelog}
            onChange={(e) => setChangelog(e.target.value)}
            placeholder="Bug fixes, new features, or Android version updates."
            className={inputClass}
          />
        </div>

        {/* Visibility & Submit */}
        <div className="pt-4 border-t border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            {!isDeveloperMode && (
              <>
                <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#D91E18] focus:ring-[#D91E18]"
                  />
                  Feature banner
                </label>
                {featured && (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Banner gradient"
                      value={featuredGradient}
                      onChange={(e) => setFeaturedGradient(e.target.value)}
                      className="h-9 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#121417] px-2.5 text-xs text-slate-800 dark:text-zinc-200"
                    >
                      {FEATURED_GRADIENT_PRESETS.map((g) => (
                        <option key={g.id} value={g.css}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={featuredOrder}
                      onChange={(e) => setFeaturedOrder(Math.max(0, Number(e.target.value) || 0))}
                      aria-label="Banner order"
                      title="Banner order (lower shows first)"
                      className="h-9 w-16 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#121417] px-2 text-xs font-mono text-slate-800 dark:text-zinc-200"
                    />
                  </div>
                )}
              </>
            )}

            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-800">
              {(['published', 'draft', 'pending_review', 'unpublished'] as AppStatus[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatus(s)}
                  className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors ${
                    status === s
                      ? 'bg-white dark:bg-[#1B1E23] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {s === 'pending_review'
                    ? 'Submit for review'
                    : s.charAt(0).toUpperCase() + s.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="w-full px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-full border border-slate-300 dark:border-zinc-700 text-sm font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                hashing ||
                uploadingApkToDrive ||
                uploadingIcon ||
                uploadingBg ||
                uploadingShot
              }
              className="px-6 py-2.5 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {submitting
                ? 'Saving...'
                : status === 'published'
                ? isPersistedEdit
                  ? 'Update published APK'
                  : 'Publish APK'
                : status === 'pending_review'
                ? 'Submit for approval'
                : isPersistedEdit
                ? 'Save APK listing'
                : 'Save draft'}
            </button>
          </div>
        </div>
      </div>

      {/* Live Storefront Preview */}
      <aside className="xl:col-span-4 xl:sticky xl:top-24 space-y-3">
        <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
          Store card preview
        </p>
        <AppBannerCard app={previewApp} onOpen={() => {}} />
      </aside>
    </form>
  );
}
