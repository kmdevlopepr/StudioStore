import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ImagePlus,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  ALLOWED_PLATFORMS,
  ANDROID_VERSIONS,
  APK_ARCHITECTURES,
  FIELD_LIMITS,
  type AppCategory,
  type AppFormInput,
  type AppStatus,
  type Platform,
  type StoreApp,
} from '../types.ts';
import { COVER_PRESETS } from '../data/showcaseCatalog.ts';
import { formatBytes, slugifyAppId } from '../utils/sqlExport.ts';
import {
  compressUploadedAppIcon,
  validateAndScanApkFile,
  type ApkScanReport,
} from '../utils/apkValidator.ts';
import { getReadableErrorMessage } from '../firebase.ts';
import { AppBannerCard } from './AppCard.tsx';
import { AppIconTile } from './AppIconTile.tsx';

interface AdminAppFormProps {
  initialApp: StoreApp | null;
  onSubmit: (input: AppFormInput, isEditing: boolean) => Promise<void>;
  onCancel: () => void;
  defaultAuthor: string;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function AdminAppForm({
  initialApp,
  onSubmit,
  onCancel,
  defaultAuthor,
}: AdminAppFormProps) {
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
  const [authorName, setAuthorName] = useState(
    initialApp?.authorName || defaultAuthor || 'BuildShelf Studio'
  );
  const [currentVersion, setCurrentVersion] = useState(initialApp?.currentVersion || '1.0.0');
  const [releaseDate, setReleaseDate] = useState(initialApp?.releaseDate || todayIso());
  const [fileName, setFileName] = useState(initialApp?.fileName || 'app-release-1.0.0.apk');
  const [fileSize, setFileSize] = useState(initialApp?.fileSize || '12.0 MB');
  const [fileSizeBytes, setFileSizeBytes] = useState(initialApp?.fileSizeBytes || 0);
  const [license, setLicense] = useState(initialApp?.license || 'Free');
  const [platforms, setPlatforms] = useState<Platform[]>(initialApp?.platforms || ['Android']);
  const [downloadUrl, setDownloadUrl] = useState(initialApp?.downloadUrl || '');
  const [githubRepoUrl, setGithubRepoUrl] = useState(initialApp?.githubRepoUrl || '');
  const [coverPreset, setCoverPreset] = useState(initialApp?.coverPreset || COVER_PRESETS[0].id);
  const [coverUrl, setCoverUrl] = useState(initialApp?.coverUrl ?? COVER_PRESETS[0].url);
  const [sha256, setSha256] = useState(initialApp?.sha256 || '');
  const [featured, setFeatured] = useState(initialApp?.featured ?? false);
  const [status, setStatus] = useState<AppStatus>(initialApp?.status || 'published');
  const [changelog, setChangelog] = useState(initialApp?.changelog || 'Initial Android release.');

  const iconInputRef = useRef<HTMLInputElement>(null);
  const [hashing, setHashing] = useState(false);
  const [scanReport, setScanReport] = useState<ApkScanReport | null>(null);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [uploadedIconInfo, setUploadedIconInfo] = useState<string | null>(null);
  const [iconError, setIconError] = useState('');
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
      setPackageName(`com.buildshelf.${slug.replace(/[^a-z0-9]/g, '')}`);
    }
  };

  const togglePlatform = (p: Platform) => {
    setPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((item) => item !== p) : prev) : [...prev, p]
    );
  };

  const handleLocalFileInspect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setScanReport(null);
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
      e.target.value = '';
    }
  };

  const handleIconFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
      e.target.value = '';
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
          authorName,
          currentVersion,
          releaseDate,
          fileName,
          fileSize,
          fileSizeBytes,
          license,
          platforms,
          downloadUrl,
          githubRepoUrl,
          coverUrl,
          coverPreset,
          sha256,
          featured,
          status,
          changelog,
          packageName,
          minAndroid,
          apkArch,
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
    sha256,
    featured,
    status,
    downloadCount: initialApp?.downloadCount || 0,
    changelog,
    packageName,
    minAndroid,
    apkArch,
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
              Publish an APK listing with Android package details, checksum, and GitHub Release link.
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
          <label className="block rounded-2xl border border-dashed border-slate-300 dark:border-zinc-700 bg-slate-50/70 dark:bg-[#121417]/60 hover:border-[#D91E18] p-5 cursor-pointer transition-colors">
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
            <input type="file" accept=".apk,.aab,.zip,.apks" onChange={handleLocalFileInspect} className="sr-only" />
          </label>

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

        {/* Category & Developer */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <span className={labelClass}>Category *</span>
            <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-800/80">
              {(['apps', 'tools', 'games'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-lg capitalize transition-colors ${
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

        {/* URLs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="app-download-url" className={labelClass}>
              APK Download URL (GitHub Release / HTTPS)
            </label>
            <input
              id="app-download-url"
              type="text"
              inputMode="url"
              maxLength={FIELD_LIMITS.urlMax}
              value={downloadUrl}
              onChange={(e) => setDownloadUrl(e.target.value)}
              placeholder="https://github.com/user/repo/releases/download/v1.0/app.apk"
              className={`${inputClass} font-mono text-xs`}
            />
          </div>

          <div>
            <label htmlFor="app-repo-url" className={labelClass}>
              GitHub repository URL
            </label>
            <input
              id="app-repo-url"
              type="text"
              inputMode="url"
              maxLength={FIELD_LIMITS.urlMax}
              value={githubRepoUrl}
              onChange={(e) => setGithubRepoUrl(e.target.value)}
              placeholder="https://github.com/user/repo"
              className={`${inputClass} font-mono text-xs`}
            />
          </div>
        </div>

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
                <input
                  ref={iconInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,image/x-icon,image/vnd.microsoft.icon,image/heic,image/heif,.png,.jpg,.jpeg,.jfif,.pjpeg,.webp,.gif,.avif,.bmp,.ico,.heic,.heif,image/*"
                  onChange={handleIconFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingIcon}
                  onClick={() => iconInputRef.current?.click()}
                  className="px-4 py-2 rounded-full bg-[#D91E18] hover:bg-[#B31410] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  {uploadingIcon ? 'Processing icon...' : 'Upload app icon'}
                </button>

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
                        src={preset.url}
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
          <div className="flex flex-wrap items-center gap-6 text-sm">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#D91E18] focus:ring-[#D91E18]"
              />
              Feature at top of store
            </label>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-800">
              {(['published', 'draft'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatus(s)}
                  className={`px-3 py-1 text-xs font-medium rounded-lg capitalize transition-colors ${
                    status === s
                      ? 'bg-white dark:bg-[#1B1E23] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {s}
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
              disabled={submitting || hashing || uploadingIcon}
              className="px-6 py-2.5 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {submitting
                ? 'Saving...'
                : isPersistedEdit
                ? 'Save APK listing'
                : status === 'published'
                ? 'Publish APK'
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
