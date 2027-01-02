import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Copy,
  ExternalLink,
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
  FIELD_PATTERNS,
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
import { CategoryIconBadge, PassExclusiveBadge, StudioPassBadge } from './StoreIcons.tsx';
import { resolveImageUrl } from '../utils/imageUrl.ts';
import { normalizePromoVideoUrl } from '../utils/youtube.ts';
import {
  connectGoogleDrive,
  disconnectGoogleDrive,
  getDriveAccountEmail,
  hasDriveAccessToken,
  subscribeDriveConnection,
} from '../firebase.ts';
import {
  authorizeDriveFileForAllUsers,
  buildAppDirectDownloadUrl,
  DEFAULT_MAX_DRIVE_UPLOAD_BYTES,
  extractGoogleDriveFileId,
  fetchGoogleDriveStorageStatus,
  formatDriveSize,
  isGoogleDriveUrl,
  isHostedStoreUrl,
  listDriveApkFiles,
  uploadApkToGoogleDrive,
  type DriveStorageStatus,
} from '../utils/googleDriveStorage.ts';

export interface AppSaveStorageMeta {
  uploadedToDrive: boolean;
  driveFileId?: string;
  driveConnected: boolean;
  storageState: 'uploaded' | 'drive_url' | 'external_url' | 'missing';
  storageWarning?: string;
}

interface AdminAppFormProps {
  initialApp: StoreApp | null;
  onSubmit: (
    input: AppFormInput,
    isEditing: boolean,
    storageMeta?: AppSaveStorageMeta
  ) => Promise<void>;
  onCancel: () => void;
  defaultAuthor: string;
  mode?: 'staff' | 'developer';
}

function getApkFileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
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
    initialApp?.releaseAvailability === 'not_published'
      ? 'not_published'
      : initialApp?.releaseAvailability === 'coming_soon'
      ? 'coming_soon'
      : 'available'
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
  const [promoVideoUrl, setPromoVideoUrl] = useState(initialApp?.promoVideoUrl || '');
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
  const [inStudioPass, setInStudioPass] = useState(Boolean(initialApp?.inStudioPass));
  const [passExclusive, setPassExclusive] = useState(Boolean(initialApp?.passExclusive));
  const [status, setStatus] = useState<AppStatus>(
    initialApp?.status || 'published'
  );
  const [changelog, setChangelog] = useState(initialApp?.changelog || 'Initial Android release.');

  const [selectedApkFile, setSelectedApkFile] = useState<File | null>(null);
  const [hashing, setHashing] = useState(false);
  const [scanReport, setScanReport] = useState<ApkScanReport | null>(null);
  const [driveStatus, setDriveStatus] = useState<DriveStorageStatus | null>(null);
  const [driveConnected, setDriveConnected] = useState(() => hasDriveAccessToken());
  const [checkingDrive, setCheckingDrive] = useState(false);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [uploadingApkToDrive, setUploadingApkToDrive] = useState(false);
  const [driveUploadProgress, setDriveUploadProgress] = useState(0);
  const [driveUploadInfo, setDriveUploadInfo] = useState<string | null>(null);
  const [driveUploadError, setDriveUploadError] = useState('');
  const [uploadedFileKey, setUploadedFileKey] = useState<string | null>(null);
  const [uploadedDriveFileId, setUploadedDriveFileId] = useState<string | null>(() =>
    initialApp?.downloadUrl ? extractGoogleDriveFileId(initialApp.downloadUrl) : null
  );
  const [driveLinkAuthorized, setDriveLinkAuthorized] = useState<boolean>(false);
  const [copiedUploadedUrl, setCopiedUploadedUrl] = useState(false);
  const [pendingDriveBlock, setPendingDriveBlock] = useState<string | null>(null);
  const [submitStage, setSubmitStage] = useState<'idle' | 'uploading' | 'saving'>('idle');

  useEffect(() => {
    return subscribeDriveConnection((connected) => {
      setDriveConnected(connected);
    });
  }, []);

  useEffect(() => {
    let active = true;
    setCheckingDrive(true);
    fetchGoogleDriveStorageStatus({ interactive: false })
      .then((s) => {
        if (active) setDriveStatus(s);
      })
      .catch(() => {
        if (active) setDriveStatus(null);
      })
      .finally(() => {
        if (active) setCheckingDrive(false);
      });
    return () => {
      active = false;
    };
  }, [driveConnected]);

  useEffect(() => {
    const currentDriveId = extractGoogleDriveFileId(downloadUrl);
    if (!currentDriveId) {
      setDriveLinkAuthorized(false);
      return;
    }
    if (uploadedDriveFileId === currentDriveId && driveLinkAuthorized) {
      return;
    }
    let active = true;
    fetch(`/api/drive/resolve/${encodeURIComponent(currentDriveId)}`)
      .then((res) => res.json().catch(() => null))
      .then((data: { ok?: boolean; directUrl?: string } | null) => {
        if (!active) return;
        if (data?.ok && data.directUrl) {
          setUploadedDriveFileId(currentDriveId);
          setDriveLinkAuthorized(true);
        } else {
          setDriveLinkAuthorized(false);
        }
      })
      .catch(() => {
        // Leave current authorization button state unchanged on transient network failure
      });
    return () => {
      active = false;
    };
  }, [downloadUrl, uploadedDriveFileId, driveLinkAuthorized]);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [uploadedIconInfo, setUploadedIconInfo] = useState<string | null>(null);
  const [iconError, setIconError] = useState('');
  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadedBgInfo, setUploadedBgInfo] = useState<string | null>(null);
  const [bgError, setBgError] = useState('');
  const [screenshotError, setScreenshotError] = useState('');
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

  const inspectAndPrepareApk = async (file: File): Promise<{ alreadyUploaded: boolean }> => {
    setError('');
    setDriveUploadError('');
    setDriveUploadInfo(null);
    setPendingDriveBlock(null);
    setScanReport(null);

    const fileKey = getApkFileKey(file);
    const existingUrl = normalizeApkDownloadUrl(downloadUrl);
    const normalizedSize = Math.floor(file.size);
    const matchesInitialListing = Boolean(
      isEditing &&
        initialApp &&
        existingUrl &&
        file.name.trim() === (initialApp.fileName || '').trim() &&
        (!initialApp.fileSizeBytes || Math.floor(initialApp.fileSizeBytes) === normalizedSize)
    );

    setSelectedApkFile(file);
    setFileName(file.name.slice(0, FIELD_LIMITS.fileNameMax));
    setFileSize(formatBytes(file.size));
    setFileSizeBytes(normalizedSize);

    if (matchesInitialListing) {
      setUploadedFileKey(fileKey);
      const existingDriveId = extractGoogleDriveFileId(existingUrl);
      if (existingDriveId) setUploadedDriveFileId(existingDriveId);
      setDriveUploadInfo(
        `"${file.name}" is already uploaded for this app — skipping redundant upload.`
      );
    } else {
      setUploadedFileKey(null);
      setUploadedDriveFileId(null);
    }

    const verMatch = file.name.match(/v?(\d+\.\d+(?:\.\d+)?(?:-[a-zA-Z0-9.]+)?)/);
    if (verMatch && !isEditing) {
      setCurrentVersion(verMatch[1].slice(0, FIELD_LIMITS.versionMax));
    }

    let alreadyUploaded = matchesInitialListing;

    setHashing(true);
    try {
      const report = await validateAndScanApkFile(file, {
        expectedPackageName: packageName,
        previousSha256: isEditing ? initialApp?.sha256 : undefined,
        previousVersion: isEditing ? initialApp?.currentVersion : undefined,
      });
      setSha256(report.sha256);
      setScanReport(report);

      if (
        !alreadyUploaded &&
        isEditing &&
        initialApp &&
        existingUrl &&
        initialApp.sha256 &&
        report.sha256 &&
        report.sha256.toLowerCase() === initialApp.sha256.toLowerCase()
      ) {
        alreadyUploaded = true;
        setUploadedFileKey(fileKey);
        const existingDriveId = extractGoogleDriveFileId(existingUrl);
        if (existingDriveId) setUploadedDriveFileId(existingDriveId);
        setDriveUploadInfo(
          `"${file.name}" matches the already-uploaded APK checksum — skipping redundant upload.`
        );
      }
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Could not scan this APK file.'));
    } finally {
      setHashing(false);
    }

    if (!alreadyUploaded && (driveConnected || hasDriveAccessToken())) {
      try {
        const existingFiles = await listDriveApkFiles({ interactive: false });
        const targetName = file.name.trim().toLowerCase();
        const targetAppId = id.trim().toLowerCase();
        const matchingDriveFile =
          existingFiles.find(
            (f) =>
              f.name.trim().toLowerCase() === targetName &&
              f.sizeBytes === normalizedSize &&
              (!targetAppId || !f.appId || f.appId.trim().toLowerCase() === targetAppId)
          ) ||
          existingFiles.find(
            (f) => f.name.trim().toLowerCase() === targetName && f.sizeBytes === normalizedSize
          );

        if (matchingDriveFile) {
          alreadyUploaded = true;
          setDownloadUrl(matchingDriveFile.downloadUrl);
          setUploadedDriveFileId(matchingDriveFile.id);
          setUploadedFileKey(fileKey);
          if (!matchingDriveFile.isPublic) {
            await authorizeDriveFileForAllUsers(matchingDriveFile.id, { interactiveAuth: false }).catch(() => {});
          }
          setDriveLinkAuthorized(true);
          setDriveUploadInfo(
            `Found "${file.name}" (${formatBytes(matchingDriveFile.sizeBytes)}) already in Google Drive — linked existing file without re-uploading.`
          );
        }
      } catch {
        // Silent fallback: normal upload flow will handle upload if folder listing isn't available
      }
    }

    return { alreadyUploaded };
  };

  const handleClearSelectedApk = () => {
    setSelectedApkFile(null);
    setScanReport(null);
    setUploadedFileKey(null);
    setDriveUploadInfo(null);
    setDriveUploadError('');
    setPendingDriveBlock(null);
    if (isEditing && initialApp) {
      setFileName(initialApp.fileName || 'app-release-1.0.0.apk');
      setFileSize(initialApp.fileSize || '12.0 MB');
      setFileSizeBytes(initialApp.fileSizeBytes || 0);
      setSha256(initialApp.sha256 || '');
      setDownloadUrl(initialApp.downloadUrl || '');
      setUploadedDriveFileId(
        initialApp.downloadUrl ? extractGoogleDriveFileId(initialApp.downloadUrl) : null
      );
    }
  };

  const handleLocalFileInspect = async (file: File) => {
    await inspectAndPrepareApk(file);
  };

  const handleConnectGoogleDrive = async (chooseAccount = true) => {
    setDriveUploadError('');
    setConnectingDrive(true);
    try {
      await connectGoogleDrive({ forcePrompt: true, chooseAccount });
      const s = await fetchGoogleDriveStorageStatus({ interactive: false });
      setDriveStatus(s);
    } catch (err) {
      setDriveUploadError(
        getReadableErrorMessage(err, 'Could not connect Google Drive.')
      );
    } finally {
      setConnectingDrive(false);
    }
  };

  const handleDisconnectGoogleDrive = () => {
    disconnectGoogleDrive();
    setDriveStatus(null);
    setDriveUploadInfo(null);
    setDriveUploadError('');
  };

  const handleRefreshDriveStatus = async () => {
    setDriveUploadError('');
    setCheckingDrive(true);
    try {
      const s = await fetchGoogleDriveStorageStatus({ interactive: !driveConnected });
      setDriveStatus(s);
    } catch (err) {
      setDriveUploadError(
        getReadableErrorMessage(err, 'Could not check Google Drive storage status.')
      );
    } finally {
      setCheckingDrive(false);
    }
  };

  const handleAuthorizeCurrentDriveLink = async () => {
    const fileId = extractGoogleDriveFileId(downloadUrl);
    if (!fileId) return;
    setDriveUploadError('');
    setDriveUploadInfo(null);
    setCheckingDrive(true);
    try {
      const res = await authorizeDriveFileForAllUsers(fileId, { interactiveAuth: true });
      setDownloadUrl(res.downloadUrl);
      setUploadedDriveFileId(res.fileId);
      setDriveLinkAuthorized(true);
      setDriveUploadInfo(
        'Authorized for all users. Visitors will download the APK directly from the app without seeing Google Drive.'
      );
    } catch (err) {
      setDriveUploadError(
        getReadableErrorMessage(err, 'Could not authorize this Google Drive file for all users.')
      );
    } finally {
      setCheckingDrive(false);
    }
  };

  const handleUploadSelectedApkToDrive = async (
    explicitFile?: File,
    interactiveAuth = true
  ): Promise<{ downloadUrl: string; fileName: string; sizeBytes: number; fileId: string } | null> => {
    const targetFile = explicitFile || selectedApkFile;
    if (!targetFile) {
      setDriveUploadError('Select an .apk file first, then click Upload to Google Drive.');
      return null;
    }
    setDriveUploadError('');
    setDriveUploadInfo(null);
    setPendingDriveBlock(null);
    setUploadingApkToDrive(true);
    setDriveUploadProgress(2);
    try {
      const uploaded = await uploadApkToGoogleDrive(targetFile, {
        appId: id.trim() || slugifyAppId(title) || undefined,
        interactiveAuth,
        onProgress: (pct) => setDriveUploadProgress(pct),
      });
      setDownloadUrl(uploaded.downloadUrl);
      setFileName(uploaded.fileName.slice(0, FIELD_LIMITS.fileNameMax));
      setFileSize(formatBytes(uploaded.sizeBytes));
      setFileSizeBytes(Math.floor(uploaded.sizeBytes));
      setUploadedFileKey(getApkFileKey(targetFile));
      setUploadedDriveFileId(uploaded.fileId);
      setDriveLinkAuthorized(true);
      setDriveUploadInfo(
        `Saved in Google Drive (${formatBytes(uploaded.sizeBytes)}) and authorized automatically for direct in-app downloads.`
      );
      return uploaded;
    } catch (err) {
      setDriveUploadError(
        getReadableErrorMessage(err, 'Could not upload APK to Google Drive.')
      );
      return null;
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

  const performSave = async (options?: { skipAutoUpload?: boolean }) => {
    setError('');
    setPendingDriveBlock(null);
    setSubmitting(true);

    let effectiveDownloadUrl = normalizeApkDownloadUrl(downloadUrl);
    let effectiveFileName = fileName;
    let effectiveFileSize = fileSize;
    let effectiveFileSizeBytes = fileSizeBytes;
    let effectiveDriveId = uploadedDriveFileId || undefined;
    let uploadedNow = false;

    const currentFileKey = selectedApkFile ? getApkFileKey(selectedApkFile) : null;
    const hasUnuploadedLocalApk = Boolean(selectedApkFile && uploadedFileKey !== currentFileKey);

    try {
      if (hasUnuploadedLocalApk && selectedApkFile && !options?.skipAutoUpload) {
        setSubmitStage('uploading');
        const uploaded = await handleUploadSelectedApkToDrive(selectedApkFile, true);
        if (!uploaded) {
          setPendingDriveBlock(
            'The selected APK could not be uploaded to Google Drive yet. Connect Google Drive above or choose "Save listing anyway (without upload)".'
          );
          setSubmitStage('idle');
          setSubmitting(false);
          return;
        }
        effectiveDownloadUrl = normalizeApkDownloadUrl(uploaded.downloadUrl);
        effectiveFileName = uploaded.fileName.slice(0, FIELD_LIMITS.fileNameMax);
        effectiveFileSize = formatBytes(uploaded.sizeBytes);
        effectiveFileSizeBytes = Math.floor(uploaded.sizeBytes);
        effectiveDriveId = uploaded.fileId;
        uploadedNow = true;
      } else {
        const existingDriveId = extractGoogleDriveFileId(effectiveDownloadUrl);
        if (existingDriveId && driveConnected) {
          await authorizeDriveFileForAllUsers(existingDriveId, { interactiveAuth: false }).catch(() => {});
          effectiveDriveId = existingDriveId;
        }
      }

      const isDriveLink = isGoogleDriveUrl(effectiveDownloadUrl);
      const hasUrl = Boolean(effectiveDownloadUrl && effectiveDownloadUrl.trim().length > 0);
      const storageMeta: AppSaveStorageMeta = {
        uploadedToDrive: uploadedNow || Boolean(uploadedDriveFileId && uploadedFileKey === currentFileKey),
        driveFileId: effectiveDriveId,
        driveConnected,
        storageState:
          uploadedNow || Boolean(uploadedDriveFileId && uploadedFileKey === currentFileKey)
            ? 'uploaded'
            : isDriveLink
            ? 'drive_url'
            : hasUrl
            ? 'external_url'
            : 'missing',
        storageWarning: hasUnuploadedLocalApk
          ? 'APK was NOT uploaded to Google Drive.'
          : !hasUrl
          ? 'No APK uploaded to Google Drive or download URL set yet.'
          : undefined,
      };

      setSubmitStage('saving');
      const normalizedCover = coverUrl.trim();
      const normalizedBg = featuredBgUrl.trim();
      const normalizedGithub = githubRepoUrl
        .trim()
        .replace(/^(?:https?:\/\/)?(github\.com\/[^\s]+)$/i, 'https://$1');
      const normalizedPromo = normalizePromoVideoUrl(promoVideoUrl);
      const normalizedShots = screenshots.map((s) => s.trim()).filter(Boolean);

      await onSubmit(
        {
          id: id.trim(),
          title: title.trim(),
          tagline: tagline.trim(),
          description: description.trim(),
          category,
          listingCategory,
          releaseAvailability,
          countryMode,
          countries,
          authorName: authorName.trim(),
          currentVersion: currentVersion.trim(),
          releaseDate: releaseDate.trim(),
          fileName: effectiveFileName.trim(),
          fileSize: effectiveFileSize.trim(),
          fileSizeBytes: effectiveFileSizeBytes,
          license: license.trim(),
          platforms,
          downloadUrl: effectiveDownloadUrl,
          githubRepoUrl: normalizedGithub,
          coverUrl: normalizedCover,
          coverPreset,
          featuredBgUrl: normalizedBg,
          promoVideoUrl: normalizedPromo,
          featuredGradient,
          featuredOrder,
          sha256: sha256.trim(),
          featured: isDeveloperMode ? false : featured,
          inStudioPass: isDeveloperMode ? false : Boolean(inStudioPass || passExclusive),
          passExclusive: isDeveloperMode ? false : passExclusive,
          status,
          changelog,
          packageName: packageName.trim(),
          minAndroid,
          apkArch,
          ageRatingSystem,
          ageRatingValue,
          screenshots: normalizedShots,
          tags,
          diamondPrice,
          downloadRewardDiamonds: isDeveloperMode ? 0 : downloadRewardDiamonds,
        },
        isEditing,
        storageMeta
      );
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Could not save APK listing.'));
    } finally {
      setSubmitStage('idle');
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await performSave();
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
    promoVideoUrl: normalizePromoVideoUrl(promoVideoUrl),
    featuredGradient,
    featuredOrder,
    sha256,
    featured,
    inStudioPass: isDeveloperMode ? false : Boolean(inStudioPass || passExclusive),
    passExclusive: isDeveloperMode ? false : passExclusive,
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
              Publish an APK listing with Android package details and free Google Drive APK hosting.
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
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 space-y-3 animate-stagger-in">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-950 dark:text-emerald-200 truncate flex items-center gap-1.5">
                    {uploadedFileKey === getApkFileKey(selectedApkFile) ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 animate-play-check-pop shrink-0" />
                    ) : (
                      <CloudUpload className="w-4 h-4 text-[#D91E18] shrink-0" />
                    )}
                    <span>
                      Selected: {selectedApkFile.name} ({formatBytes(selectedApkFile.size)})
                    </span>
                  </p>
                  <p className="text-[11px] text-emerald-800/85 dark:text-emerald-300/85 mt-0.5">
                    {uploadedFileKey === getApkFileKey(selectedApkFile)
                      ? `Uploaded to Google Drive (StudioStore APKs). Click Save to publish.`
                      : `Uploads directly to your free Google Drive storage (15 GB free). Clicking Save uploads automatically.`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={uploadingApkToDrive || hashing}
                    onClick={() => handleUploadSelectedApkToDrive()}
                    className="min-h-[38px] px-4 rounded-full bg-[#D91E18] hover:bg-[#B81D18] text-white text-xs font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 shrink-0"
                  >
                    {uploadingApkToDrive ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Uploading… {driveUploadProgress}%
                      </>
                    ) : uploadedFileKey === getApkFileKey(selectedApkFile) ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 animate-play-check-pop" />
                        Re-upload to Google Drive
                      </>
                    ) : (
                      <>
                        <CloudUpload className="w-3.5 h-3.5" />
                        Upload to Google Drive
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={uploadingApkToDrive || hashing}
                    onClick={handleClearSelectedApk}
                    title="Clear selected local APK"
                    className="min-h-[38px] px-3 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#1E232D] text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-60"
                  >
                    Clear
                  </button>
                </div>
              </div>
              {uploadingApkToDrive && (
                <div className="space-y-1">
                  <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-emerald-200/80 dark:bg-emerald-950">
                    <div
                      className="h-full rounded-full bg-[#D91E18] transition-all duration-200 relative overflow-hidden"
                      style={{ width: `${Math.max(6, driveUploadProgress)}%` }}
                    >
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-play-shimmer" />
                    </div>
                  </div>
                  <p className="text-[11px] font-mono text-emerald-900 dark:text-emerald-300">
                    Uploading APK to Google Drive… {driveUploadProgress}%
                  </p>
                </div>
              )}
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
            {!isEditing && !id && title.trim() && (
              <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                Enter a Latin slug using letters, numbers, or hyphens (e.g. my-app-1).
              </p>
            )}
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

            {!isDeveloperMode && (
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
                    setDiamondPrice(
                      Math.max(0, Math.min(10000, Math.floor(Number(e.target.value) || 0)))
                    )
                  }
                  className={inputClass}
                />
              </div>
            )}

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

            {!isDeveloperMode && (
              <div className="sm:col-span-3 space-y-3 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-[#D91E18]/10 px-4 py-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Include in Studio Store Pass
                      </span>
                      <StudioPassBadge label="Pass" />
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-zinc-300">
                      Users with an active Studio Store Pass (700 Diamonds / month) can unlock and install this app with no extra Diamonds.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={inStudioPass || passExclusive}
                    aria-label="Include in Studio Store Pass"
                    onClick={() => {
                      const next = !(inStudioPass || passExclusive);
                      setInStudioPass(next);
                      if (!next) setPassExclusive(false);
                    }}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                      inStudioPass || passExclusive
                        ? 'bg-gradient-to-r from-amber-500 to-[#D91E18]'
                        : 'bg-slate-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        inStudioPass || passExclusive ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="border-t border-amber-500/20 pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Subscribers Only (Pass Exclusive)
                      </span>
                      <PassExclusiveBadge label="Subscribers Only" />
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-zinc-300">
                      Lock this app exclusively for active Studio Store Pass subscribers. Non-subscribers are prompted to subscribe.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={passExclusive}
                    aria-label="Subscribers Only (Pass Exclusive)"
                    onClick={() => {
                      const next = !passExclusive;
                      setPassExclusive(next);
                      if (next) setInStudioPass(true);
                    }}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                      passExclusive
                        ? 'bg-gradient-to-r from-purple-700 via-fuchsia-600 to-amber-500'
                        : 'bg-slate-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        passExclusive ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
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
            <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-200/70 dark:bg-zinc-800/80 shrink-0">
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
                onClick={() => setReleaseAvailability('coming_soon')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  releaseAvailability === 'coming_soon'
                    ? 'bg-white dark:bg-[#1B1E23] text-sky-700 dark:text-sky-300 shadow-sm'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Coming soon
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

          {releaseAvailability === 'coming_soon' && (
            <p className="rounded-xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800/60 px-3.5 py-2.5 text-xs text-sky-800 dark:text-sky-200">
              Users will see this app in <strong>Coming soon</strong> and can tap{' '}
              <strong>Pre-register</strong>. When you switch it to <strong>Available now</strong>{' '}
              with an APK link, pre-registered users automatically download and install it.
            </p>
          )}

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

        {/* Google Drive Free APK Hosting */}
        {(() => {
          const isHostedUrl = isHostedStoreUrl(downloadUrl);
          const maxBytes = driveStatus?.maxFileBytes || DEFAULT_MAX_DRIVE_UPLOAD_BYTES;
          const maxLabel = formatDriveSize(maxBytes);
          const selectedExceedsLimit = Boolean(selectedApkFile && selectedApkFile.size > maxBytes);

          return (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#F7F8FA] dark:bg-[#15181F] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#111318] dark:text-white">
                    <HardDrive className="w-4 h-4 text-[#D91E18]" />
                    <span>Google Drive Storage (15 GB Free)</span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                      driveConnected
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                    }`}
                  >
                    {checkingDrive
                      ? 'Checking Drive…'
                      : driveConnected
                      ? driveStatus?.userEmail || getDriveAccountEmail()
                        ? `Connected (${driveStatus?.userEmail || getDriveAccountEmail()})`
                        : 'Google Drive connected'
                      : 'Connect Google Drive'}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-600 dark:text-zinc-400">
                  {isDeveloperMode
                    ? 'Uploads APKs directly to your own Google Drive '
                    : 'Stores APKs directly in your Google Drive '}
                  <code className="font-mono font-semibold text-slate-900 dark:text-zinc-200">StudioStore APKs</code> folder with public download sharing (up to <strong>{maxLabel}</strong> per APK).
                  {driveConnected && driveStatus
                    ? ` Used ${formatDriveSize(driveStatus.quotaUsageBytes)} of ${formatDriveSize(
                        driveStatus.quotaLimitBytes
                      )} (${formatDriveSize(driveStatus.quotaFreeBytes)} free).`
                    : ''}
                </p>

                {selectedExceedsLimit && selectedApkFile && (
                  <p className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
                    Selected APK is <strong>{formatBytes(selectedApkFile.size)}</strong>, which exceeds available {maxLabel} storage.
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {!driveConnected ? (
                    <button
                      type="button"
                      disabled={connectingDrive || uploadingApkToDrive}
                      onClick={() => handleConnectGoogleDrive(true)}
                      className="min-h-[36px] px-4 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#1E232D] hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-900 dark:text-zinc-100 inline-flex items-center gap-2 transition-colors disabled:opacity-60"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                      </svg>
                      <span>{connectingDrive ? 'Connecting…' : 'Connect your Google Drive'}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={connectingDrive || uploadingApkToDrive}
                        onClick={() => handleConnectGoogleDrive(true)}
                        className="min-h-[36px] px-3.5 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#1E232D] hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        {connectingDrive ? 'Switching…' : 'Switch account'}
                      </button>
                      <button
                        type="button"
                        disabled={connectingDrive || uploadingApkToDrive}
                        onClick={handleDisconnectGoogleDrive}
                        className="min-h-[36px] px-3.5 rounded-full border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-[#1E232D] hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-medium text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        Disconnect
                      </button>
                    </>
                  )}

                  {selectedApkFile ? (
                    <button
                      type="button"
                      disabled={uploadingApkToDrive || hashing}
                      onClick={() => handleUploadSelectedApkToDrive()}
                      className="min-h-[36px] px-4 rounded-full bg-[#D91E18] hover:bg-[#B81D18] text-white text-xs font-semibold inline-flex items-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60"
                    >
                      {uploadingApkToDrive ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Uploading… {driveUploadProgress}%
                        </>
                      ) : (
                        <>
                          <CloudUpload className="w-3.5 h-3.5" />
                          Upload {selectedApkFile.name} to Google Drive
                        </>
                      )}
                    </button>
                  ) : null}

                  <FilePickerButton
                    accept={getApkFileAccept()}
                    disabled={uploadingApkToDrive || hashing}
                    onFileSelect={async (file) => {
                      const prep = await inspectAndPrepareApk(file);
                      if (!prep.alreadyUploaded) {
                        await handleUploadSelectedApkToDrive(file, true);
                      }
                    }}
                    className="min-h-[36px] px-4 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#1E232D] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-2 cursor-pointer hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {selectedApkFile ? 'Pick another APK & upload' : 'Select APK & upload to Google Drive'}
                    </span>
                  </FilePickerButton>

                  <button
                    type="button"
                    disabled={checkingDrive || uploadingApkToDrive}
                    onClick={handleRefreshDriveStatus}
                    className="min-h-[36px] px-3.5 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#1E232D] text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-60"
                  >
                    {checkingDrive ? 'Checking…' : 'Check storage'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/80 dark:border-zinc-800/80">
                  {(() => {
                    const currentDriveId = extractGoogleDriveFileId(downloadUrl);
                    if (!currentDriveId) return null;
                    if (driveLinkAuthorized && uploadedDriveFileId === currentDriveId) {
                      return (
                        <span className="min-h-[32px] px-3 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Public download enabled
                        </span>
                      );
                    }
                    return (
                      <button
                        type="button"
                        disabled={checkingDrive || uploadingApkToDrive}
                        onClick={handleAuthorizeCurrentDriveLink}
                        className="min-h-[32px] px-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {checkingDrive ? 'Authorizing…' : 'Authorize public download'}
                      </button>
                    );
                  })()}
                  {downloadUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        const fileId = extractGoogleDriveFileId(downloadUrl);
                        const copyTarget = fileId
                          ? buildAppDirectDownloadUrl(fileId, fileName)
                          : downloadUrl;
                        navigator.clipboard?.writeText(copyTarget).then(() => {
                          setCopiedGithubPath(true);
                          window.setTimeout(() => setCopiedGithubPath(false), 1800);
                        }).catch(() => {});
                      }}
                      className="min-h-[32px] px-3 rounded-full border border-slate-300 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedGithubPath ? 'Copied URL' : 'Copy direct download URL'}
                    </button>
                  )}
                  <a
                    href="https://drive.google.com/drive/my-drive"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#D91E18] dark:text-[#FF8A85] hover:underline px-1.5"
                  >
                    Open Google Drive
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                {uploadingApkToDrive && (
                  <div className="space-y-1.5 pt-1 animate-stagger-in">
                    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-[#D91E18] transition-all duration-200 relative overflow-hidden"
                        style={{ width: `${Math.max(6, driveUploadProgress)}%` }}
                      >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-play-shimmer" />
                      </div>
                    </div>
                    <p className="text-[11px] font-mono text-slate-600 dark:text-zinc-300 flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D91E18] shrink-0" />
                      Uploading APK to Google Drive… {driveUploadProgress}%
                    </p>
                  </div>
                )}

                {driveUploadInfo && (
                  <div className="rounded-xl border border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 animate-stagger-in">
                    <p className="text-[11.5px] font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 break-all">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400 animate-play-check-pop" />
                      <span>{driveUploadInfo}</span>
                    </p>
                    {downloadUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          const fileId = extractGoogleDriveFileId(downloadUrl);
                          const copyTarget = fileId
                            ? buildAppDirectDownloadUrl(fileId, fileName)
                            : downloadUrl;
                          navigator.clipboard?.writeText(copyTarget).then(() => {
                            setCopiedUploadedUrl(true);
                            window.setTimeout(() => setCopiedUploadedUrl(false), 1800);
                          }).catch(() => {});
                        }}
                        className="shrink-0 px-2.5 py-1 rounded-full bg-white dark:bg-[#15181F] border border-emerald-300 dark:border-emerald-800 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        {copiedUploadedUrl ? 'Copied URL' : 'Copy URL'}
                      </button>
                    )}
                  </div>
                )}

                {driveUploadError && (
                  <div role="alert" className="rounded-xl border border-red-300/80 dark:border-red-900/60 bg-red-50 dark:bg-red-950/35 px-3.5 py-2.5 text-[11.5px] font-medium text-red-700 dark:text-red-300 flex items-start gap-2 animate-stagger-in">
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{driveUploadError}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="app-download-url" className={labelClass}>
                    Direct APK Download URL (App Stream / HTTPS)
                  </label>
                  <input
                    id="app-download-url"
                    type="text"
                    inputMode="url"
                    maxLength={FIELD_LIMITS.urlMax}
                    value={downloadUrl}
                    onChange={(e) => {
                      setDownloadUrl(e.target.value);
                      setPendingDriveBlock(null);
                      setError('');
                    }}
                    placeholder="/api/drive/download/... or https://..."
                    className={`${inputClass} font-mono text-xs`}
                  />
                  {isHostedUrl && (
                    <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                      {isGoogleDriveUrl(downloadUrl)
                        ? 'Direct in-app download stream ready (no Google Drive screen shown to users).'
                        : 'Direct hosted APK URL ready.'}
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
                    placeholder="https://github.com/your-org/your-repo"
                    className={`${inputClass} font-mono text-xs`}
                  />
                </div>
              </div>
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
                      setError('');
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
                const nextVal = e.target.value;
                setCoverUrl(nextVal);
                setCoverPreset(nextVal.trim() ? 'custom' : 'vec-term-slate');
                setUploadedIconInfo(null);
                setIconError('');
                setError('');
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
                  setError('');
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
              setError('');
            }}
            placeholder={
              featuredBgUrl.startsWith('data:')
                ? 'Custom background uploaded (paste an https:// URL here to replace)'
                : 'Or paste a custom https:// background image URL'
            }
            className={`${inputClass} font-mono text-xs`}
          />

          <div className="pt-2 border-t border-slate-200/80 dark:border-zinc-800 space-y-1.5">
            <label htmlFor="app-promo-video-url" className="block text-xs font-semibold text-[#111318] dark:text-white">
              YouTube promo video URL <span className="font-normal text-slate-500 dark:text-zinc-400">(optional)</span>
            </label>
            <input
              id="app-promo-video-url"
              type="text"
              inputMode="url"
              maxLength={FIELD_LIMITS.urlMax}
              value={promoVideoUrl}
              onChange={(e) => setPromoVideoUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
              className={`${inputClass} font-mono text-xs`}
            />
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Plays as a raw, chromeless muted background behind the app logo and header with no YouTube buttons or timeline. If the video fails to load, the background image is shown automatically.
            </p>
          </div>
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
                    onClick={() => {
                      setScreenshots((prev) => prev.filter((_, i) => i !== idx));
                      setScreenshotError('');
                      setError('');
                    }}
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
                setScreenshotError('');
                setError('');
                setUploadingShot(true);
                try {
                  const res = await compressUploadedFeaturedBackground(file);
                  setScreenshots((prev) =>
                    prev.includes(res.dataUrl)
                      ? prev
                      : [...prev, res.dataUrl].slice(0, FIELD_LIMITS.screenshotsCountMax)
                  );
                } catch (err) {
                  const msg = err instanceof Error ? err.message : 'Could not upload screenshot.';
                  setScreenshotError(msg);
                  setError(msg);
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
              onChange={(e) => {
                setScreenshotUrlDraft(e.target.value);
                if (screenshotError) setScreenshotError('');
              }}
              placeholder="Or paste https:// screenshot URL"
              className={`${inputClass} flex-1 min-w-[180px] text-xs font-mono`}
            />
            <button
              type="button"
              onClick={() => {
                const url = screenshotUrlDraft.trim();
                if (!url) return;
                if (screenshots.length >= FIELD_LIMITS.screenshotsCountMax) {
                  setScreenshotError(`Maximum of ${FIELD_LIMITS.screenshotsCountMax} screenshots reached.`);
                  return;
                }
                if (
                  url.length > FIELD_LIMITS.urlMax ||
                  url.includes('..') ||
                  !FIELD_PATTERNS.httpOrEmpty.test(url)
                ) {
                  setScreenshotError('Screenshot URL must start with https:// or http:// (or / path).');
                  return;
                }
                if (screenshots.includes(url)) {
                  setScreenshotError('That screenshot URL is already added.');
                  return;
                }
                setScreenshotError('');
                setError('');
                setScreenshots((prev) => [...prev, url]);
                setScreenshotUrlDraft('');
              }}
              className="px-3.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
            >
              Add URL
            </button>
          </div>
          {screenshotError && (
            <p role="alert" className="text-[11.5px] font-medium text-red-600 dark:text-red-400">
              {screenshotError}
            </p>
          )}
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

          {(() => {
            const hasLocalApk = Boolean(selectedApkFile);
            const currentKey = selectedApkFile ? getApkFileKey(selectedApkFile) : null;
            const localApkUploaded = Boolean(hasLocalApk && uploadedFileKey === currentKey);
            const normalizedUrl = downloadUrl.trim();
            const isDriveOrHosted = isHostedStoreUrl(normalizedUrl);

            if (uploadingApkToDrive || submitStage === 'uploading') {
              return (
                <div className="w-full rounded-xl border border-[#D91E18]/30 bg-[#FDECEC]/60 dark:bg-[#D91E18]/15 px-3.5 py-2.5 space-y-1.5 animate-stagger-in">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#B81D18] dark:text-[#FF8A85]">
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Uploading APK to Google Drive…
                    </span>
                    <span className="font-mono tabular-nums">{driveUploadProgress}%</span>
                  </div>
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/70 dark:bg-black/30">
                    <div
                      className="h-full rounded-full bg-[#D91E18] transition-all duration-200 relative overflow-hidden"
                      style={{ width: `${Math.max(6, driveUploadProgress)}%` }}
                    >
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-play-shimmer" />
                    </div>
                  </div>
                </div>
              );
            }

            if (localApkUploaded) {
              return (
                <div className="w-full rounded-xl border border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-2 animate-stagger-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 animate-play-check-pop shrink-0" />
                  <span>
                    APK saved to Google Drive · ready to publish.
                  </span>
                </div>
              );
            }

            if (hasLocalApk) {
              return (
                <div className="w-full rounded-xl border border-sky-300/80 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/30 px-3.5 py-2 text-xs font-medium text-sky-900 dark:text-sky-200 inline-flex items-center gap-2">
                  <CloudUpload className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span>
                    APK ready — clicking Save will automatically upload it to Google Drive first.
                  </span>
                </div>
              );
            }

            if (isDriveOrHosted) {
              return (
                <div className="w-full rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    {isGoogleDriveUrl(normalizedUrl) ? 'Google Drive' : 'Hosted'} APK URL ready ({normalizedUrl}).
                  </span>
                </div>
              );
            }

            if (!normalizedUrl) {
              return (
                <div className="w-full rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 px-3.5 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 inline-flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    No APK uploaded to Google Drive or download URL set yet.
                  </span>
                </div>
              );
            }
            return null;
          })()}

          {pendingDriveBlock && (
            <div
              role="alert"
              className="w-full rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 space-y-2.5 animate-stagger-in"
            >
              <p className="text-xs font-medium text-amber-950 dark:text-amber-100 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>{pendingDriveBlock}</span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void performSave({ skipAutoUpload: true })}
                  className="px-3.5 py-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors disabled:opacity-60"
                >
                  Save listing anyway (without upload)
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDriveBlock(null)}
                  className="px-3 py-1.5 rounded-full border border-amber-400/70 text-xs font-medium text-amber-900 dark:text-amber-200"
                >
                  Keep editing
                </button>
              </div>
            </div>
          )}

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
              className="px-6 py-2.5 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-60 inline-flex items-center gap-2"
            >
              {submitStage === 'uploading' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Uploading to Google Drive… {driveUploadProgress}%
                </>
              ) : submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving listing…
                </>
              ) : status === 'published' ? (
                isPersistedEdit ? (
                  'Update published APK'
                ) : (
                  'Publish APK'
                )
              ) : status === 'pending_review' ? (
                'Submit for approval'
              ) : isPersistedEdit ? (
                'Save APK listing'
              ) : (
                'Save draft'
              )}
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
