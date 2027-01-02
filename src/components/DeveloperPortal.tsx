import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  CloudUpload,
  Code2,
  ExternalLink,
  Flag,
  FolderPlus,
  HardDrive,
  LayoutGrid,
  Loader2,
  LogOut,
  Mail,
  Pencil,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Tag,
  X,
  XCircle,
} from 'lucide-react';
import {
  APP_STATUS_LABELS,
  CATEGORY_LABELS,
  REPORT_REASON_LABELS,
  isSupremeOwnerIdentity,
  type AppFormInput,
  type AppReport,
  type DeveloperProfile,
  type StaffAccess,
  type StoreApp,
  type StoreUser,
} from '../types.ts';
import {
  auth,
  connectGoogleDrive,
  disconnectGoogleDrive,
  getDriveAccountEmail,
  hasDriveAccessToken,
  reloadFirebaseUser,
  sendAccountVerificationEmail,
  subscribeDriveConnection,
} from '../firebase.ts';
import {
  fetchDeveloperApps,
  fetchDeveloperReports,
  hasCloudAuthSession,
  publishNewRelease,
  saveApp,
  setAppReleaseAvailability,
  submitDeveloperProfile,
} from '../services/storeService.ts';
import { getReadableErrorMessage } from '../utils/errors.ts';
import { normalizeApkDownloadUrl } from '../utils/downloadManager.ts';
import {
  fetchGoogleDriveStorageStatus,
  formatDriveSize,
  uploadApkToGoogleDrive,
  type DriveStorageStatus,
} from '../utils/googleDriveStorage.ts';
import { validateAndScanApkFile } from '../utils/apkValidator.ts';
import { getApkFileAccept } from '../utils/mobileFilePicker.ts';
import { formatBytes } from '../utils/sqlExport.ts';
import { AdminAppForm, type AppSaveStorageMeta } from './AdminAppForm.tsx';
import { AppIconTile } from './AppIconTile.tsx';
import { DownloadStatsView } from './DownloadStatsView.tsx';
import { FilePickerButton } from './FilePickerButton.tsx';

interface DeveloperPortalProps {
  user: StoreUser;
  profile: DeveloperProfile | null;
  staffAccess?: StaffAccess;
  onRefreshProfile: () => Promise<void>;
  onRefreshAuth?: () => Promise<void>;
  onRefreshStore: () => Promise<void>;
  onNotify: (msg: string, type?: 'info' | 'success' | 'error') => void;
  onConnectGoogle?: () => void;
  initialEditApp?: StoreApp | null;
  onClearInitialIntent?: () => void;
}

type PortalTab = 'apps' | 'stats' | 'storage';
type AppStatusFilter = 'all' | 'published' | 'pending_review' | 'draft' | 'coming_soon';

const INPUT_CLASS =
  'h-11 w-full rounded-xl border border-[var(--md-outline-variant)]/70 bg-[var(--md-surface)] px-3.5 text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 transition focus-visible:outline-none focus-visible:border-[var(--md-primary)] focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]/20';

const TEXTAREA_CLASS =
  'w-full rounded-xl border border-[var(--md-outline-variant)]/70 bg-[var(--md-surface)] px-3.5 py-2.5 text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 transition focus-visible:outline-none focus-visible:border-[var(--md-primary)] focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]/20';

function getAppStatusMeta(app: StoreApp): {
  label: string;
  colorClass: string;
  icon: typeof CheckCircle2;
} {
  if (app.status === 'published') {
    return {
      label: APP_STATUS_LABELS.published,
      colorClass: 'text-emerald-700 dark:text-emerald-400',
      icon: CheckCircle2,
    };
  }
  if (app.status === 'pending_review') {
    return {
      label: APP_STATUS_LABELS.pending_review,
      colorClass: 'text-amber-700 dark:text-amber-400',
      icon: Clock,
    };
  }
  if (app.status === 'unpublished') {
    return {
      label: APP_STATUS_LABELS.unpublished,
      colorClass: 'text-rose-700 dark:text-rose-400',
      icon: XCircle,
    };
  }
  return {
    label: APP_STATUS_LABELS[app.status] || 'Draft',
    colorClass: 'text-[var(--md-on-surface-variant)]',
    icon: Pencil,
  };
}

export function DeveloperPortal({
  user,
  profile,
  staffAccess,
  onRefreshProfile,
  onRefreshAuth,
  onRefreshStore,
  onNotify,
  onConnectGoogle,
  initialEditApp = null,
  onClearInitialIntent,
}: DeveloperPortalProps) {
  const [myApps, setMyApps] = useState<StoreApp[]>([]);
  const [myReports, setMyReports] = useState<AppReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [editingApp, setEditingApp] = useState<StoreApp | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [releaseApp, setReleaseApp] = useState<StoreApp | null>(null);
  const [activeTab, setActiveTab] = useState<PortalTab>('apps');
  const [statsFilterAppId, setStatsFilterAppId] = useState<string | null>(null);
  const [appSearch, setAppSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AppStatusFilter>('all');
  const [togglingAvailabilityId, setTogglingAvailabilityId] = useState<string | null>(null);

  // Studio Profile Form
  const [displayName, setDisplayName] = useState(
    profile?.displayName || user.displayName || ''
  );
  const [studioName, setStudioName] = useState(profile?.studioName || '');
  const [contactEmail, setContactEmail] = useState(
    profile?.contactEmail || user.email || ''
  );
  const [website, setWebsite] = useState(profile?.website || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [submittingProfile, setSubmittingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');

  // Quick Release Form
  const [relVersion, setRelVersion] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [relUrl, setRelUrl] = useState('');
  const [relFileName, setRelFileName] = useState('');
  const [relFileSize, setRelFileSize] = useState('');
  const [relFileSizeBytes, setRelFileSizeBytes] = useState(0);
  const [relSha256, setRelSha256] = useState('');
  const [relUploadingHost, setRelUploadingHost] = useState(false);
  const [relHostProgress, setRelHostProgress] = useState(0);
  const [relSaving, setRelSaving] = useState(false);
  const [relError, setRelError] = useState('');

  // Google Drive State
  const [driveConnected, setDriveConnected] = useState(() => hasDriveAccessToken());
  const [driveStatus, setDriveStatus] = useState<DriveStorageStatus | null>(null);
  const [checkingDrive, setCheckingDrive] = useState(false);
  const [driveError, setDriveError] = useState('');
  const [connectingDrive, setConnectingDrive] = useState(false);

  const isOwner = user.isOwner || isSupremeOwnerIdentity(user.uid, user.email);
  const isStaffMember = Boolean(isOwner || staffAccess?.isStaff);
  const isApproved =
    profile?.status === 'approved' || Boolean(staffAccess?.isDeveloper) || isStaffMember;
  const cloudConnected = hasCloudAuthSession();
  const [sendingVerification, setSendingVerification] = useState(false);
  const [reloadingUser, setReloadingUser] = useState(false);

  useEffect(() => {
    return subscribeDriveConnection((connected) => {
      setDriveConnected(connected);
      if (!connected) {
        setDriveStatus(null);
      }
    });
  }, []);

  useEffect(() => {
    if (!isApproved || !driveConnected) return;
    let active = true;
    fetchGoogleDriveStorageStatus({ interactive: false })
      .then((status) => {
        if (active) setDriveStatus(status.connected ? status : null);
      })
      .catch(() => {
        if (active) setDriveStatus(null);
      });
    return () => {
      active = false;
    };
  }, [isApproved, driveConnected]);

  useEffect(() => {
    if (!releaseApp) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !relUploadingHost && !relSaving) {
        setReleaseApp(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [releaseApp, relUploadingHost, relSaving]);

  const handleConnectOwnDrive = async (chooseAccount = true) => {
    setDriveError('');
    setConnectingDrive(true);
    try {
      const res = await connectGoogleDrive({ forcePrompt: true, chooseAccount });
      const status = await fetchGoogleDriveStorageStatus({ interactive: false });
      setDriveStatus(status.connected ? status : null);
      const emailLabel = status.userEmail || res.driveEmail || 'your Google account';
      onNotify(`Connected Google Drive (${emailLabel}) for uploading your apps.`, 'success');
    } catch (err) {
      const msg = getReadableErrorMessage(err, 'Could not connect Google Drive.');
      setDriveError(msg);
      onNotify(msg, 'error');
    } finally {
      setConnectingDrive(false);
    }
  };

  const handleCheckOwnDrive = async () => {
    setDriveError('');
    setCheckingDrive(true);
    try {
      const status = await fetchGoogleDriveStorageStatus({ interactive: !driveConnected });
      setDriveStatus(status.connected ? status : null);
    } catch (err) {
      setDriveError(getReadableErrorMessage(err, 'Could not check Google Drive storage.'));
    } finally {
      setCheckingDrive(false);
    }
  };

  const handleDisconnectOwnDrive = () => {
    disconnectGoogleDrive();
    setDriveStatus(null);
    setDriveError('');
    onNotify('Disconnected Google Drive from this browser session.', 'info');
  };

  const handleSendVerification = async () => {
    setSendingVerification(true);
    try {
      await sendAccountVerificationEmail();
      onNotify('Verification email sent! Check your inbox and spam folder.', 'success');
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not send verification email.'), 'error');
    } finally {
      setSendingVerification(false);
    }
  };

  const handleReloadVerification = async () => {
    setReloadingUser(true);
    try {
      const reloaded = await reloadFirebaseUser();
      if (reloaded?.emailVerified) {
        onNotify('Email verified successfully! You can now publish live apps.', 'success');
        if (onRefreshAuth) {
          await onRefreshAuth();
        } else {
          await onRefreshProfile();
        }
      } else {
        onNotify('Email is not yet verified. Please click the link in your email first.', 'info');
      }
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not refresh verification status.'), 'error');
    } finally {
      setReloadingUser(false);
    }
  };

  const loadWorkspace = async () => {
    if (!isApproved) return;
    setLoading(true);
    try {
      const [appsList, reportsList] = await Promise.all([
        fetchDeveloperApps(user.uid),
        fetchDeveloperReports(user.uid),
      ]);
      setMyApps(appsList);
      setMyReports(reportsList);
    } finally {
      setLoading(false);
    }
  };

  const handleManualRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([loadWorkspace(), onRefreshStore()]);
      onNotify('Workspace refreshed.', 'info');
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (isApproved) {
      loadWorkspace();
    }
  }, [isApproved, user.uid]);

  useEffect(() => {
    if (!initialEditApp || !isApproved) return;
    if (isStaffMember || initialEditApp.ownerId === user.uid) {
      setCreatingNew(false);
      setEditingApp(initialEditApp);
    } else {
      onNotify('You can only edit apps that you uploaded.', 'error');
    }
    onClearInitialIntent?.();
  }, [initialEditApp, isApproved, isStaffMember, user.uid, onClearInitialIntent, onNotify]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setStudioName(profile.studioName);
      setContactEmail(profile.contactEmail);
      setWebsite(profile.website);
      setBio(profile.bio);
    }
  }, [profile]);

  const handleApply = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setSubmittingProfile(true);
    try {
      await submitDeveloperProfile(user, {
        displayName,
        studioName,
        contactEmail,
        website,
        bio,
      });
      await onRefreshProfile();
      onNotify(
        isApproved
          ? 'Studio profile updated.'
          : 'Developer application submitted for review.',
        'success'
      );
    } catch (err) {
      setProfileError(getReadableErrorMessage(err, 'Could not submit application.'));
    } finally {
      setSubmittingProfile(false);
    }
  };

  const handleSaveDevApp = async (
    input: AppFormInput,
    isEditing: boolean,
    storageMeta?: AppSaveStorageMeta
  ) => {
    await saveApp(input, user, isEditing, { isStaffWrite: isStaffMember });
    await loadWorkspace();
    await onRefreshStore();
    setCreatingNew(false);
    setEditingApp(null);
    const storageSuffix = storageMeta?.uploadedToDrive
      ? ' (uploaded to Google Drive)'
      : storageMeta?.storageState === 'missing'
      ? ' — no APK uploaded yet'
      : '';
    onNotify(
      (input.status === 'published'
        ? `${input.title} published live to the store`
        : input.status === 'pending_review'
        ? `${input.title} submitted for admin approval`
        : input.status === 'unpublished'
        ? `${input.title} unpublished from the store`
        : `${input.title} saved as draft`) +
        storageSuffix +
        '.',
      storageMeta?.storageState === 'missing' ? 'info' : 'success'
    );
  };

  const handleReleaseSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!releaseApp) return;
    setRelError('');
    setRelSaving(true);
    try {
      await publishNewRelease(
        releaseApp,
        {
          version: relVersion.trim(),
          releaseDate: new Date().toISOString().slice(0, 10),
          notes: relNotes.trim() || `Updated to v${relVersion.trim()}.`,
          fileName: relFileName || releaseApp.fileName,
          fileSize: relFileSize || releaseApp.fileSize,
          fileSizeBytes: relFileSizeBytes || releaseApp.fileSizeBytes,
          downloadUrl: normalizeApkDownloadUrl(relUrl.trim() || releaseApp.downloadUrl),
          sha256: relSha256 || releaseApp.sha256,
        },
        user,
        { isStaffWrite: isStaffMember }
      );
      setReleaseApp(null);
      await loadWorkspace();
      await onRefreshStore();
      onNotify(`Released v${relVersion.trim()} for ${releaseApp.title}.`, 'success');
    } catch (err) {
      setRelError(getReadableErrorMessage(err, 'Could not save release.'));
    } finally {
      setRelSaving(false);
    }
  };

  const ownedApps = useMemo(
    () => myApps.filter((a) => a.ownerId === user.uid),
    [myApps, user.uid]
  );

  const counts = useMemo(() => {
    let published = 0;
    let pending = 0;
    let drafts = 0;
    let comingSoon = 0;
    let totalDownloads = 0;
    for (const app of ownedApps) {
      totalDownloads += app.downloadCount || 0;
      if (app.status === 'published') published += 1;
      else if (app.status === 'pending_review') pending += 1;
      else drafts += 1;
      if (app.releaseAvailability === 'coming_soon') comingSoon += 1;
    }
    const openReports = myReports.filter(
      (r) => r.status !== 'resolved' && r.status !== 'dismissed'
    ).length;
    return {
      total: ownedApps.length,
      published,
      pending,
      drafts,
      needsAction: pending + drafts,
      comingSoon,
      totalDownloads,
      openReports,
    };
  }, [ownedApps, myReports]);

  const filteredApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return ownedApps.filter((app) => {
      if (statusFilter === 'published' && app.status !== 'published') return false;
      if (statusFilter === 'pending_review' && app.status !== 'pending_review') return false;
      if (
        statusFilter === 'draft' &&
        app.status !== 'draft' &&
        app.status !== 'unpublished'
      ) {
        return false;
      }
      if (statusFilter === 'coming_soon' && app.releaseAvailability !== 'coming_soon') {
        return false;
      }
      if (!q) return true;
      return (
        app.title.toLowerCase().includes(q) ||
        (app.packageName || '').toLowerCase().includes(q) ||
        (CATEGORY_LABELS[app.category] || '').toLowerCase().includes(q)
      );
    });
  }, [ownedApps, appSearch, statusFilter]);

  const driveEmailLabel = driveStatus?.userEmail || getDriveAccountEmail();
  const drivePercent =
    driveStatus && driveStatus.quotaLimitBytes > 0
      ? Math.min(
          100,
          Math.max(
            2,
            Math.round((driveStatus.quotaUsageBytes / driveStatus.quotaLimitBytes) * 100)
          )
        )
      : 0;

  const studioLabel = profile?.studioName || user.displayName || 'Developer Studio';
  const studioInitials = studioLabel
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'DS';

  // Not yet approved — balanced 2-column onboarding & application workspace
  if (!isApproved) {
    return (
      <div className="space-y-6 pb-12">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
          <section className="lg:col-span-5 flex flex-col justify-between rounded-3xl border border-[var(--md-outline-variant)]/50 bg-[var(--md-surface-container)] p-6 sm:p-7 space-y-6">
            <div className="space-y-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
                <Code2 className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--md-on-surface)] [text-wrap:balance]">
                  Developer Portal
                </h1>
                <p className="text-sm leading-relaxed text-[var(--md-on-surface-variant)]">
                  Publish Android APKs to Studio Store, host builds on your own Google Drive, and follow downloads and reviews from one console.
                </p>
              </div>

              <div className="pt-2 divide-y divide-[var(--md-outline-variant)]/35 border-t border-[var(--md-outline-variant)]/35">
                {[
                  {
                    step: '01',
                    title: 'Submit studio profile',
                    desc: 'Share your publisher name and support contact for quick verification.',
                  },
                  {
                    step: '02',
                    title: 'Connect Google Drive',
                    desc: 'Store APK files in your own Drive with automatic public streaming links.',
                  },
                  {
                    step: '03',
                    title: 'Publish and track releases',
                    desc: 'Push version updates, manage availability, and inspect user statistics.',
                  },
                ].map((item) => (
                  <div key={item.step} className="flex items-start gap-3.5 py-3.5">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[var(--md-primary)] pt-0.5 shrink-0">
                      {item.step}.
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--md-on-surface)]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[var(--md-on-surface-variant)]">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {!cloudConnected && (
                <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                    <p className="leading-relaxed">
                      Sign in with Google so your developer application syncs live to store reviewers.
                    </p>
                  </div>
                  {onConnectGoogle && (
                    <button
                      type="button"
                      onClick={onConnectGoogle}
                      className="self-start rounded-full bg-amber-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 whitespace-nowrap shrink-0"
                    >
                      Sign in with Google
                    </button>
                  )}
                </div>
              )}

              {profile?.status === 'pending' && (
                <div className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
                  <div>
                    <p className="font-semibold">Application under review</p>
                    <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                      An administrator is reviewing {profile.studioName}. Publishing unlocks as soon as your profile is approved.
                    </p>
                  </div>
                </div>
              )}

              {profile?.status === 'rejected' && (
                <div className="flex items-start gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-900 dark:text-rose-200">
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-400" />
                  <div>
                    <p className="font-semibold">Changes requested</p>
                    <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                      {profile.adminNote ||
                        'Update your developer profile details and resubmit for approval.'}
                    </p>
                  </div>
                </div>
              )}

              {profile?.status === 'revoked' && (
                <div className="flex items-start gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-900 dark:text-rose-200">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-400" />
                  <div>
                    <p className="font-semibold">Developer access revoked</p>
                    <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                      {profile.adminNote ||
                        'Contact the store administrator if you believe this was a mistake.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </section>

          {profile?.status !== 'revoked' ? (
            <form
              onSubmit={handleApply}
              className="lg:col-span-7 flex flex-col justify-between space-y-5 rounded-3xl border border-[var(--md-outline-variant)]/50 bg-[var(--md-surface-container)] p-6 sm:p-7"
            >
              <div className="space-y-5">
                <div className="border-b border-[var(--md-outline-variant)]/35 pb-4">
                  <h2 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
                    {profile ? 'Update developer profile' : 'Apply for developer access'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--md-on-surface-variant)]">
                    Signed in as {user.email}
                  </p>
                </div>

                {profileError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-300"
                  >
                    {profileError}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="dev-display-name"
                      className="mb-1.5 block text-xs font-semibold text-[var(--md-on-surface)]"
                    >
                      Your name *
                    </label>
                    <input
                      id="dev-display-name"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="dev-studio-name"
                      className="mb-1.5 block text-xs font-semibold text-[var(--md-on-surface)]"
                    >
                      Studio / publisher name *
                    </label>
                    <input
                      id="dev-studio-name"
                      required
                      value={studioName}
                      onChange={(e) => setStudioName(e.target.value)}
                      placeholder="e.g. Northline Tools"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="dev-contact-email"
                      className="mb-1.5 block text-xs font-semibold text-[var(--md-on-surface)]"
                    >
                      Support / contact email *
                    </label>
                    <input
                      id="dev-contact-email"
                      required
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="dev-website"
                      className="mb-1.5 block text-xs font-semibold text-[var(--md-on-surface)]"
                    >
                      Website or GitHub (optional)
                    </label>
                    <input
                      id="dev-website"
                      type="url"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="https://..."
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="dev-bio"
                      className="block text-xs font-semibold text-[var(--md-on-surface)]"
                    >
                      What apps do you plan to publish?
                    </label>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--md-on-surface-variant)]">
                      {bio.length}/800
                    </span>
                  </div>
                  <textarea
                    id="dev-bio"
                    rows={4}
                    maxLength={800}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Briefly describe your studio and Android releases."
                    className={TEXTAREA_CLASS}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end border-t border-[var(--md-outline-variant)]/35 pt-4">
                <button
                  type="submit"
                  disabled={submittingProfile}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--md-primary)] px-6 text-sm font-semibold text-[var(--md-on-primary)] transition hover:bg-[var(--md-primary-hover)] disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {submittingProfile ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  {submittingProfile
                    ? 'Submitting…'
                    : profile?.status === 'pending'
                    ? 'Save profile'
                    : profile?.status === 'rejected'
                    ? 'Resubmit application'
                    : 'Request approval'}
                </button>
              </div>
            </form>
          ) : (
            <div className="lg:col-span-7 flex flex-col items-center justify-center rounded-3xl border border-[var(--md-outline-variant)]/50 bg-[var(--md-surface-container)] p-8 text-center">
              <AlertTriangle className="h-8 w-8 text-rose-600 dark:text-rose-400" />
              <p className="mt-3 text-base font-bold text-[var(--md-on-surface)]">
                Publishing access is currently paused
              </p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--md-on-surface-variant)]">
                Reach out to the store administrator if you would like your developer profile reinstated.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // App Create / Edit Full View
  if (creatingNew || editingApp) {
    return (
      <div className="pb-12">
        <AdminAppForm
          initialApp={editingApp}
          onSubmit={handleSaveDevApp}
          onCancel={() => {
            setCreatingNew(false);
            setEditingApp(null);
          }}
          defaultAuthor={profile?.studioName || user.displayName || 'Developer'}
          mode="developer"
        />
      </div>
    );
  }

  const filterOptions: Array<{ id: AppStatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.total },
    { id: 'published', label: 'Published', count: counts.published },
    { id: 'pending_review', label: 'In review', count: counts.pending },
    { id: 'draft', label: 'Draft', count: counts.drafts },
    { id: 'coming_soon', label: 'Coming soon', count: counts.comingSoon },
  ];

  const hasActiveFilter = statusFilter !== 'all' || appSearch.trim().length > 0;

  return (
    <div className="space-y-6 pb-12">
      {/* Studio Workspace Header */}
      <header className="flex flex-col gap-4 border-b border-[var(--md-outline-variant)]/40 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--md-primary-container)] font-display text-base font-bold text-[var(--md-on-primary-container)]"
          >
            {studioInitials}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--md-on-surface)] truncate">
              {studioLabel}
            </h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--md-on-surface-variant)]">
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                Approved developer
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {counts.total} {counts.total === 1 ? 'listing' : 'listings'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {counts.totalDownloads.toLocaleString()} downloads
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={refreshing || loading}
            aria-label="Refresh workspace"
            title="Refresh workspace"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--md-outline-variant)]/70 bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] transition hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setCreatingNew(true)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--md-primary)] px-5 text-sm font-semibold text-[var(--md-on-primary)] transition hover:bg-[var(--md-primary-hover)] whitespace-nowrap shrink-0"
          >
            <FolderPlus className="h-4 w-4" />
            New app listing
          </button>
        </div>
      </header>

      {/* Account / Verification Alerts */}
      {!cloudConnected &&
        (auth?.currentUser && !auth.currentUser.emailVerified ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-500/35 bg-sky-500/10 p-4 text-xs text-sky-950 dark:text-sky-200">
            <div className="flex items-start gap-2.5 min-w-0">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" />
              <p className="leading-relaxed">
                Verify your email ({auth.currentUser.email}) to publish live apps to the store.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={sendingVerification}
                onClick={handleSendVerification}
                className="rounded-full bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-700 disabled:opacity-60 whitespace-nowrap"
              >
                {sendingVerification ? 'Sending…' : 'Resend email'}
              </button>
              <button
                type="button"
                disabled={reloadingUser}
                onClick={handleReloadVerification}
                className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 px-3 py-1.5 text-xs font-semibold transition hover:bg-sky-500/15 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`h-3 w-3 ${reloadingUser ? 'animate-spin' : ''}`} />
                {reloadingUser ? 'Checking…' : 'Refresh status'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-950 dark:text-amber-200">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <p className="leading-relaxed">
                Sign in to publish and update live apps across the hosted store.
              </p>
            </div>
            {onConnectGoogle && (
              <button
                type="button"
                onClick={onConnectGoogle}
                className="rounded-full bg-amber-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            )}
          </div>
        ))}

      {/* 4-Column KPI Summary Strip (single-elevation hairline grid) */}
      <section
        aria-label="Developer overview metrics"
        className="grid grid-cols-2 lg:grid-cols-4 overflow-hidden rounded-2xl border border-[var(--md-outline-variant)]/50 bg-[var(--md-surface-container)] divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-[var(--md-outline-variant)]/35"
      >
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Published apps
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--md-on-surface)]">
            {counts.published}
          </p>
          <p className="mt-0.5 text-[11.5px] tabular-nums text-[var(--md-on-surface-variant)]">
            of {counts.total} total {counts.total === 1 ? 'listing' : 'listings'}
          </p>
        </div>
        <div className="p-4 sm:p-5 border-l border-[var(--md-outline-variant)]/35 lg:border-l-0">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Total downloads
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--md-on-surface)]">
            {counts.totalDownloads.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[11.5px] text-[var(--md-on-surface-variant)]">
            Across your catalog
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            In review &amp; drafts
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--md-on-surface)]">
            {counts.needsAction}
          </p>
          <p className="mt-0.5 text-[11.5px] tabular-nums text-[var(--md-on-surface-variant)]">
            {counts.pending} pending · {counts.drafts} draft
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (myReports.length > 0) {
              document.getElementById('dev-reports-section')?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              });
            } else {
              setActiveTab('storage');
            }
          }}
          className="p-4 sm:p-5 text-left transition hover:bg-[var(--md-surface-container-high)]/60 border-l border-[var(--md-outline-variant)]/35 lg:border-l-0"
        >
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Open reports
          </p>
          <p
            className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${
              counts.openReports > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-[var(--md-on-surface)]'
            }`}
          >
            {counts.openReports}
          </p>
          <p className="mt-0.5 text-[11.5px] text-[var(--md-on-surface-variant)]">
            {counts.openReports > 0 ? 'Jump to reports' : 'All clear'}
          </p>
        </button>
      </section>

      {/* Workspace Segmented Navigation + Drive Quick Status */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Developer workspace sections"
          className="inline-flex w-fit max-w-full overflow-x-auto no-scrollbar rounded-xl bg-[var(--md-surface-container)] p-1 border border-[var(--md-outline-variant)]/40"
        >
          {(
            [
              { id: 'apps' as const, label: `My apps (${counts.total})`, icon: LayoutGrid },
              { id: 'stats' as const, label: 'Statistics', icon: BarChart3 },
              { id: 'storage' as const, label: 'Storage & profile', icon: HardDrive },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--md-surface-container-lowest)] text-[var(--md-on-surface)] shadow-xs'
                    : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Quiet Drive connection summary button */}
        <button
          type="button"
          onClick={() => setActiveTab('storage')}
          className="inline-flex items-center gap-2 text-xs text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] transition self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <HardDrive
            className={`h-3.5 w-3.5 shrink-0 ${
              driveConnected
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          />
          {driveConnected ? (
            <span className="truncate max-w-[260px]">
              Drive: {driveEmailLabel || 'Connected'}
              {driveStatus && driveStatus.quotaLimitBytes > 0
                ? ` · ${formatDriveSize(driveStatus.quotaFreeBytes)} free`
                : ''}
            </span>
          ) : (
            <span className="font-medium text-amber-700 dark:text-amber-400">
              Google Drive not connected
            </span>
          )}
        </button>
      </div>

      {/* Compact inline Drive banner on Apps tab only when disconnected */}
      {activeTab === 'apps' && !driveConnected && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--md-outline-variant)]/50 bg-[var(--md-surface-container)] px-4 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
              <CloudUpload className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--md-on-surface)]">
                Connect your Google Drive to host APKs
              </p>
              <p className="text-[11.5px] text-[var(--md-on-surface-variant)] truncate">
                Uploads go to your own Drive account without signing you out of Studio Store.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={connectingDrive}
            onClick={() => handleConnectOwnDrive(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-primary)] px-4 text-xs font-semibold text-[var(--md-on-primary)] transition hover:bg-[var(--md-primary-hover)] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {connectingDrive ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CloudUpload className="h-3.5 w-3.5" />
            )}
            {connectingDrive ? 'Connecting…' : 'Connect Google Drive'}
          </button>
        </div>
      )}

      {/* TAB 1: My Apps */}
      {activeTab === 'apps' && (
        <section className="space-y-3.5">
          {/* Toolbar: Search & Status Filter */}
          {ownedApps.length > 0 && (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {filterOptions.map((opt) => {
                  const active = statusFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatusFilter(opt.id)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] font-semibold'
                          : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="font-mono text-[10.5px] tabular-nums opacity-75">
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-64 shrink-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--md-on-surface-variant)]" />
                <input
                  type="search"
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="Filter apps or package…"
                  aria-label="Filter your apps"
                  className="h-9 w-full rounded-xl border border-[var(--md-outline-variant)]/60 bg-[var(--md-surface-container)] pl-8.5 pr-3 text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/65 focus-visible:outline-none focus-visible:border-[var(--md-primary)]"
                />
              </div>
            </div>
          )}

          {/* Apps Container */}
          {loading ? (
            <div className="overflow-hidden rounded-2xl border border-[var(--md-outline-variant)]/50 bg-[var(--md-surface-container)] divide-y divide-[var(--md-outline-variant)]/30">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3.5 px-4 py-4 animate-pulse">
                  <div className="h-11 w-11 rounded-xl bg-[var(--md-surface-container-highest)] shrink-0" />
                  <div className="flex-1 space-y-2 min-w-0">
                    <div className="h-3.5 w-40 rounded bg-[var(--md-surface-container-highest)]" />
                    <div className="h-3 w-64 max-w-full rounded bg-[var(--md-surface-container-high)]" />
                  </div>
                  <div className="hidden sm:block h-8 w-24 rounded-full bg-[var(--md-surface-container-highest)]" />
                </div>
              ))}
            </div>
          ) : ownedApps.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--md-outline-variant)]/70 bg-[var(--md-surface-container)] px-6 py-14 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
                <FolderPlus className="h-6 w-6" />
              </span>
              <h2 className="mt-4 font-display text-base font-bold text-[var(--md-on-surface)]">
                No apps published yet
              </h2>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--md-on-surface-variant)]">
                Create your first Android listing with screenshots, package metadata, and a direct Google Drive APK link.
              </p>
              <button
                type="button"
                onClick={() => setCreatingNew(true)}
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-primary)] px-5 text-xs font-semibold text-[var(--md-on-primary)] transition hover:bg-[var(--md-primary-hover)] whitespace-nowrap"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Create first app
              </button>
            </div>
          ) : filteredApps.length === 0 ? (
            <div className="rounded-2xl border border-[var(--md-outline-variant)]/50 bg-[var(--md-surface-container)] px-6 py-10 text-center">
              <p className="text-sm font-semibold text-[var(--md-on-surface)]">
                No matching apps
              </p>
              <p className="mt-1 text-xs text-[var(--md-on-surface-variant)]">
                Try a different search term or status filter.
              </p>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setAppSearch('');
                    setStatusFilter('all');
                  }}
                  className="mt-4 inline-flex h-9 items-center rounded-full border border-[var(--md-outline-variant)]/70 px-4 text-xs font-semibold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[var(--md-outline-variant)]/50 bg-[var(--md-surface-container)]">
              {/* Desktop column header */}
              <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_130px_90px_100px_auto] items-center gap-4 border-b border-[var(--md-outline-variant)]/35 bg-[var(--md-surface-container-low)] px-4 py-2.5 text-[11px] font-semibold text-[var(--md-on-surface-variant)]">
                <span>Application</span>
                <span>Status</span>
                <span className="text-right">Version</span>
                <span className="text-right">Downloads</span>
                <span className="text-right pr-1">Actions</span>
              </div>

              <div className="divide-y divide-[var(--md-outline-variant)]/30">
                {filteredApps.map((app) => {
                  const statusMeta = getAppStatusMeta(app);
                  const StatusIcon = statusMeta.icon;
                  const isComingSoon = app.releaseAvailability === 'coming_soon';
                  const toggling = togglingAvailabilityId === app.id;

                  return (
                    <div
                      key={app.id}
                      className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--md-surface-container-high)]/45 md:grid md:grid-cols-[minmax(0,1fr)_130px_90px_100px_auto] md:items-center md:gap-4"
                    >
                      {/* App Identity */}
                      <div className="flex min-w-0 items-center gap-3">
                        <AppIconTile
                          title={app.title}
                          category={app.category}
                          coverUrl={app.coverUrl}
                          coverPreset={app.coverPreset}
                          sizeClass="w-11 h-11 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--md-on-surface)]">
                            {app.title}
                          </p>
                          <p className="truncate text-[11.5px] text-[var(--md-on-surface-variant)]">
                            <span>{CATEGORY_LABELS[app.category]}</span>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono text-[11px]">
                              {app.packageName || app.id}
                            </span>
                          </p>
                          {/* Compact mobile status + stats row */}
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] md:hidden">
                            <span
                              className={`inline-flex items-center gap-1 font-medium ${statusMeta.colorClass}`}
                            >
                              <StatusIcon className="h-3 w-3 shrink-0" />
                              {statusMeta.label}
                            </span>
                            {isComingSoon && (
                              <>
                                <span aria-hidden="true" className="text-[var(--md-on-surface-variant)]">·</span>
                                <span className="font-medium text-sky-700 dark:text-sky-400">
                                  Coming soon
                                </span>
                              </>
                            )}
                            <span aria-hidden="true" className="text-[var(--md-on-surface-variant)]">·</span>
                            <span className="font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                              v{app.currentVersion}
                            </span>
                            <span aria-hidden="true" className="text-[var(--md-on-surface-variant)]">·</span>
                            <span className="tabular-nums text-[var(--md-on-surface-variant)]">
                              {app.downloadCount.toLocaleString()} dl
                            </span>
                          </div>
                          {app.reviewNote && (
                            <p className="mt-1 text-[11.5px] text-amber-700 dark:text-amber-300">
                              Reviewer note: {app.reviewNote}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Desktop Status */}
                      <div className="hidden md:flex flex-col items-start gap-0.5">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${statusMeta.colorClass}`}
                        >
                          <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                          {statusMeta.label}
                        </span>
                        {isComingSoon && (
                          <span className="text-[11px] font-medium text-sky-700 dark:text-sky-400 whitespace-nowrap">
                            Pre-register open
                          </span>
                        )}
                      </div>

                      {/* Desktop Version */}
                      <div className="hidden md:block text-right font-mono text-xs tabular-nums text-[var(--md-on-surface)] truncate">
                        v{app.currentVersion}
                      </div>

                      {/* Desktop Downloads */}
                      <div className="hidden md:block text-right font-mono text-xs font-semibold tabular-nums text-[var(--md-on-surface)]">
                        {app.downloadCount.toLocaleString()}
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-1.5 md:flex-nowrap md:justify-end shrink-0">
                        <button
                          type="button"
                          disabled={toggling}
                          title={
                            isComingSoon
                              ? 'Switch listing to Available now'
                              : 'Mark as Coming soon (enables pre-registration)'
                          }
                          onClick={async () => {
                            setTogglingAvailabilityId(app.id);
                            try {
                              const next = isComingSoon ? 'available' : 'coming_soon';
                              await setAppReleaseAvailability(app.id, next);
                              await loadWorkspace();
                              await onRefreshStore();
                              onNotify(
                                next === 'coming_soon'
                                  ? `${app.title} marked as Coming Soon (Pre-register enabled).`
                                  : `${app.title} set to Available now.`,
                                'success'
                              );
                            } catch (err) {
                              onNotify(
                                getReadableErrorMessage(err, 'Could not update availability.'),
                                'error'
                              );
                            } finally {
                              setTogglingAvailabilityId(null);
                            }
                          }}
                          className={`inline-flex h-8.5 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-semibold transition whitespace-nowrap disabled:opacity-50 ${
                            isComingSoon
                              ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                              : 'border-[var(--md-outline-variant)]/60 bg-[var(--md-surface)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          <span>{isComingSoon ? 'Available' : 'Soon'}</span>
                        </button>

                        <button
                          type="button"
                          title={`View statistics for ${app.title}`}
                          aria-label={`View statistics for ${app.title}`}
                          onClick={() => {
                            setStatsFilterAppId(app.id);
                            setActiveTab('stats');
                          }}
                          className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-[var(--md-outline-variant)]/60 bg-[var(--md-surface)] text-[var(--md-on-surface)] transition hover:bg-[var(--md-surface-container-high)] shrink-0"
                        >
                          <BarChart3 className="h-3.5 w-3.5 text-[var(--md-primary)]" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setReleaseApp(app);
                            setRelVersion('');
                            setRelNotes('');
                            setRelUrl(app.downloadUrl);
                            setRelFileName(app.fileName);
                            setRelFileSize(app.fileSize);
                            setRelFileSizeBytes(app.fileSizeBytes);
                            setRelSha256('');
                            setRelHostProgress(0);
                            setRelError('');
                          }}
                          className="inline-flex h-8.5 items-center gap-1 rounded-lg border border-[var(--md-outline-variant)]/60 bg-[var(--md-surface)] px-2.5 text-[11.5px] font-semibold text-[var(--md-on-surface)] transition hover:bg-[var(--md-surface-container-high)] whitespace-nowrap shrink-0"
                        >
                          <Tag className="h-3.5 w-3.5 shrink-0" />
                          <span>Release</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setEditingApp(app)}
                          className="inline-flex h-8.5 items-center gap-1 rounded-lg bg-[var(--md-primary)] px-3 text-[11.5px] font-semibold text-[var(--md-on-primary)] transition hover:bg-[var(--md-primary-hover)] whitespace-nowrap shrink-0"
                        >
                          <Pencil className="h-3.5 w-3.5 shrink-0" />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Statistics */}
      {activeTab === 'stats' && (
        <section className="space-y-3.5">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
              App statistics
            </h2>
            <p className="text-xs text-[var(--md-on-surface-variant)]">
              Live download counters, daily trends, and user ratings across your published listings.
            </p>
          </div>
          <DownloadStatsView
            scope="developer"
            apps={ownedApps}
            initialAppFilterId={statsFilterAppId}
            onClearAppFilter={() => setStatsFilterAppId(null)}
            onNotify={onNotify}
          />
        </section>
      )}

      {/* TAB 3: Storage & Studio Profile */}
      {activeTab === 'storage' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
          {/* Google Drive Hosting */}
          <section className="lg:col-span-5 flex flex-col justify-between gap-5 rounded-3xl border border-[var(--md-outline-variant)]/50 bg-[var(--md-surface-container)] p-5 sm:p-6">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
                  <HardDrive className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-[var(--md-on-surface)]">
                    Google Drive hosting
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--md-on-surface-variant)]">
                    {driveConnected
                      ? `Connected · ${driveEmailLabel || 'Active account'}`
                      : 'Not connected yet'}
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[var(--md-on-surface-variant)]">
                APKs are stored inside your own Google Drive{' '}
                <code className="font-mono font-semibold text-[var(--md-on-surface)]">
                  StudioStore APKs
                </code>{' '}
                folder with automatic direct streaming links. Switching Drive accounts will never sign you out of Studio Store.
              </p>

              {driveConnected && driveStatus && driveStatus.quotaLimitBytes > 0 && (
                <div className="space-y-2 border-t border-[var(--md-outline-variant)]/35 pt-4">
                  <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                    <span className="font-semibold text-[var(--md-on-surface)]">
                      {formatDriveSize(driveStatus.quotaUsageBytes)} used
                    </span>
                    <span className="text-[var(--md-on-surface-variant)]">
                      {formatDriveSize(driveStatus.quotaFreeBytes)} free of{' '}
                      {formatDriveSize(driveStatus.quotaLimitBytes)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--md-surface-container-highest)]">
                    <div
                      className="h-full rounded-full bg-[var(--md-primary)] transition-all duration-300"
                      style={{ width: `${drivePercent}%` }}
                    />
                  </div>
                </div>
              )}

              {driveError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-300"
                >
                  {driveError}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--md-outline-variant)]/35 pt-4">
              <button
                type="button"
                disabled={connectingDrive}
                onClick={() => handleConnectOwnDrive(true)}
                className={`inline-flex h-9.5 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition disabled:opacity-60 whitespace-nowrap ${
                  driveConnected
                    ? 'border border-[var(--md-outline-variant)]/70 bg-[var(--md-surface)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]'
                    : 'bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:bg-[var(--md-primary-hover)]'
                }`}
              >
                {connectingDrive ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="h-3.5 w-3.5" />
                )}
                {connectingDrive
                  ? 'Connecting…'
                  : driveConnected
                  ? 'Switch account'
                  : 'Connect Google Drive'}
              </button>

              {driveConnected && (
                <>
                  <button
                    type="button"
                    disabled={checkingDrive || connectingDrive}
                    onClick={handleCheckOwnDrive}
                    className="inline-flex h-9.5 items-center gap-1.5 rounded-full border border-[var(--md-outline-variant)]/70 bg-[var(--md-surface)] px-3.5 text-xs font-semibold text-[var(--md-on-surface)] transition hover:bg-[var(--md-surface-container-high)] disabled:opacity-60 whitespace-nowrap"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checkingDrive ? 'animate-spin' : ''}`} />
                    {checkingDrive ? 'Checking…' : 'Check storage'}
                  </button>
                  <button
                    type="button"
                    disabled={connectingDrive}
                    onClick={handleDisconnectOwnDrive}
                    className="inline-flex h-9.5 items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300 disabled:opacity-60 whitespace-nowrap"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Disconnect
                  </button>
                  <a
                    href="https://drive.google.com/drive/my-drive"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 text-xs font-semibold text-[var(--md-primary)] hover:underline whitespace-nowrap"
                  >
                    Open Drive
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </>
              )}
            </div>
          </section>

          {/* Studio Profile Editor */}
          <form
            onSubmit={handleApply}
            className="lg:col-span-7 flex flex-col justify-between gap-5 rounded-3xl border border-[var(--md-outline-variant)]/50 bg-[var(--md-surface-container)] p-5 sm:p-6"
          >
            <div className="space-y-4">
              <div className="border-b border-[var(--md-outline-variant)]/35 pb-3.5">
                <h2 className="font-display text-base font-bold text-[var(--md-on-surface)]">
                  Studio profile
                </h2>
                <p className="mt-0.5 text-xs text-[var(--md-on-surface-variant)]">
                  Keep your publisher contact details current. Saving preserves your approved status.
                </p>
              </div>

              {profileError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-300"
                >
                  {profileError}
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="studio-display-name"
                    className="mb-1.5 block text-xs font-semibold text-[var(--md-on-surface)]"
                  >
                    Your name *
                  </label>
                  <input
                    id="studio-display-name"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="studio-name"
                    className="mb-1.5 block text-xs font-semibold text-[var(--md-on-surface)]"
                  >
                    Studio / publisher name *
                  </label>
                  <input
                    id="studio-name"
                    required
                    value={studioName}
                    onChange={(e) => setStudioName(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="studio-email"
                    className="mb-1.5 block text-xs font-semibold text-[var(--md-on-surface)]"
                  >
                    Support email *
                  </label>
                  <input
                    id="studio-email"
                    required
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="studio-website"
                    className="mb-1.5 block text-xs font-semibold text-[var(--md-on-surface)]"
                  >
                    Website or GitHub
                  </label>
                  <input
                    id="studio-website"
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://..."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="studio-bio"
                    className="block text-xs font-semibold text-[var(--md-on-surface)]"
                  >
                    Studio bio
                  </label>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--md-on-surface-variant)]">
                    {bio.length}/800
                  </span>
                </div>
                <textarea
                  id="studio-bio"
                  rows={3}
                  maxLength={800}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className={TEXTAREA_CLASS}
                />
              </div>
            </div>

            <div className="flex justify-end border-t border-[var(--md-outline-variant)]/35 pt-4">
              <button
                type="submit"
                disabled={submittingProfile}
                className="inline-flex h-9.5 items-center gap-2 rounded-full bg-[var(--md-primary)] px-5 text-xs font-semibold text-[var(--md-on-primary)] transition hover:bg-[var(--md-primary-hover)] disabled:opacity-60 whitespace-nowrap"
              >
                {submittingProfile && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {submittingProfile ? 'Saving…' : 'Save profile'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reports Section */}
      {myReports.length > 0 && (
        <section id="dev-reports-section" className="space-y-3 pt-2">
          <div className="flex items-center gap-2">
            <Flag className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <h2 className="font-display text-sm font-bold text-[var(--md-on-surface)]">
              Reports on your apps ({myReports.length})
            </h2>
          </div>
          <div className="overflow-hidden rounded-2xl border border-amber-500/35 bg-amber-500/10 divide-y divide-amber-500/20">
            {myReports.map((rep) => (
              <div key={rep.id} className="p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--md-on-surface)]">
                    {rep.appTitle}
                    <span aria-hidden="true" className="mx-1.5 text-[var(--md-on-surface-variant)]">·</span>
                    <span className="font-normal text-[var(--md-on-surface-variant)]">
                      {REPORT_REASON_LABELS[rep.reason]}
                    </span>
                  </span>
                  <span className="font-medium capitalize text-amber-800 dark:text-amber-300">
                    {rep.status.replace('_', ' ')}
                  </span>
                </div>
                {rep.details && (
                  <p className="mt-1.5 leading-relaxed text-[var(--md-on-surface-variant)]">
                    {rep.details}
                  </p>
                )}
                {rep.resolutionNote && (
                  <p className="mt-1.5 font-medium text-amber-900 dark:text-amber-200">
                    Moderator note: {rep.resolutionNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick Release Dialog */}
      {releaseApp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`New release for ${releaseApp.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!relUploadingHost && !relSaving) setReleaseApp(null);
          }}
        >
          <form
            onSubmit={handleReleaseSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-3xl border border-[var(--md-outline-variant)]/50 bg-[var(--md-surface)] shadow-2xl"
          >
            {/* Dialog Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--md-outline-variant)]/35 bg-[var(--md-surface-container-low)] px-6 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <AppIconTile
                  title={releaseApp.title}
                  category={releaseApp.category}
                  coverUrl={releaseApp.coverUrl}
                  coverPreset={releaseApp.coverPreset}
                  sizeClass="w-11 h-11 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-[var(--md-on-surface)] truncate">
                    New release · {releaseApp.title}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11.5px] tabular-nums text-[var(--md-on-surface-variant)]">
                    <span>v{releaseApp.currentVersion}</span>
                    <ArrowRight className="h-3 w-3 shrink-0" />
                    <span className="font-semibold text-[var(--md-primary)]">
                      {relVersion.trim() ? `v${relVersion.trim()}` : 'new version'}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close release dialog"
                disabled={relUploadingHost || relSaving}
                onClick={() => setReleaseApp(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-on-surface-variant)] transition hover:bg-[var(--md-surface-container-high)] disabled:opacity-40 shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              {relError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-300"
                >
                  {relError}
                </p>
              )}

              <div>
                <label
                  htmlFor="rel-version"
                  className="mb-1.5 block text-xs font-semibold text-[var(--md-on-surface)]"
                >
                  New version *
                </label>
                <input
                  id="rel-version"
                  required
                  value={relVersion}
                  onChange={(e) => setRelVersion(e.target.value)}
                  placeholder="e.g. 1.2.0"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[var(--md-on-surface)]">
                    {driveConnected
                      ? `Upload APK to ${driveEmailLabel || 'your Google Drive'}`
                      : 'Upload APK to your Google Drive'}
                  </label>
                  <button
                    type="button"
                    disabled={connectingDrive || relUploadingHost}
                    onClick={async () => {
                      setRelError('');
                      setConnectingDrive(true);
                      try {
                        const res = await connectGoogleDrive({
                          forcePrompt: true,
                          chooseAccount: true,
                        });
                        const status = await fetchGoogleDriveStorageStatus({
                          interactive: false,
                        });
                        setDriveStatus(status.connected ? status : null);
                        onNotify(
                          `Connected Google Drive (${status.userEmail || res.driveEmail || 'your account'}).`,
                          'success'
                        );
                      } catch (err) {
                        setRelError(
                          getReadableErrorMessage(err, 'Could not connect Google Drive.')
                        );
                      } finally {
                        setConnectingDrive(false);
                      }
                    }}
                    className="text-[11.5px] font-semibold text-[var(--md-primary)] hover:underline disabled:opacity-50 whitespace-nowrap"
                  >
                    {connectingDrive
                      ? 'Connecting…'
                      : driveConnected
                      ? 'Switch account'
                      : 'Connect Drive'}
                  </button>
                </div>

                <FilePickerButton
                  accept={getApkFileAccept()}
                  disabled={relUploadingHost}
                  onFileSelect={async (file) => {
                    if (!releaseApp) return;
                    setRelError('');
                    setRelUploadingHost(true);
                    setRelHostProgress(0);
                    try {
                      const scan = await validateAndScanApkFile(file, {
                        expectedPackageName: releaseApp.packageName,
                        previousSha256: releaseApp.sha256,
                        previousVersion: releaseApp.currentVersion,
                      }).catch(() => null);
                      const uploaded = await uploadApkToGoogleDrive(file, {
                        appId: releaseApp.id,
                        interactiveAuth: true,
                        onProgress: (pct) => setRelHostProgress(pct),
                      });
                      setRelUrl(uploaded.downloadUrl);
                      setRelFileName(uploaded.fileName);
                      setRelFileSize(formatBytes(uploaded.sizeBytes));
                      setRelFileSizeBytes(Math.floor(uploaded.sizeBytes));
                      if (scan?.sha256) setRelSha256(scan.sha256);
                      fetchGoogleDriveStorageStatus({ interactive: false })
                        .then((s) => setDriveStatus(s.connected ? s : null))
                        .catch(() => {});
                      const targetEmail = driveStatus?.userEmail || getDriveAccountEmail();
                      onNotify(
                        `Uploaded ${uploaded.fileName} to ${targetEmail ? `${targetEmail}'s` : 'your'} Google Drive.`,
                        'success'
                      );
                    } catch (err) {
                      setRelError(
                        getReadableErrorMessage(err, 'Could not upload APK to Google Drive.')
                      );
                    } finally {
                      setRelUploadingHost(false);
                    }
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] px-4 py-3 text-xs font-semibold text-[var(--md-on-surface)] transition cursor-pointer hover:border-[var(--md-primary)] disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {relUploadingHost ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--md-primary)]" />
                      <span>Uploading APK… {relHostProgress}%</span>
                    </>
                  ) : (
                    <>
                      <CloudUpload className="h-4 w-4 text-[var(--md-primary)]" />
                      <span>Select new .apk &amp; upload to Google Drive</span>
                    </>
                  )}
                </FilePickerButton>

                {relUploadingHost && (
                  <div className="space-y-1">
                    <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--md-surface-container-highest)]">
                      <div
                        className="relative h-full overflow-hidden rounded-full bg-[var(--md-primary)] transition-all duration-200"
                        style={{ width: `${Math.max(6, relHostProgress)}%` }}
                      >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-play-shimmer" />
                      </div>
                    </div>
                    <p className="font-mono text-[11px] tabular-nums text-[var(--md-on-surface-variant)]">
                      Uploading APK to Google Drive… {relHostProgress}%
                    </p>
                  </div>
                )}

                {!relUploadingHost && relSha256 && (
                  <p className="text-[11px] text-[var(--md-on-surface-variant)] font-mono truncate">
                    Ready: {relFileName} · {relFileSize} · SHA-256 {relSha256.slice(0, 14)}…
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="rel-url"
                  className="mb-1.5 block text-xs font-semibold text-[var(--md-on-surface)]"
                >
                  Direct download URL
                </label>
                <input
                  id="rel-url"
                  value={relUrl}
                  onChange={(e) => setRelUrl(e.target.value)}
                  placeholder="/api/drive/download/... or https://..."
                  className={`${INPUT_CLASS} font-mono text-xs`}
                />
              </div>

              <div>
                <label
                  htmlFor="rel-notes"
                  className="mb-1.5 block text-xs font-semibold text-[var(--md-on-surface)]"
                >
                  Release notes
                </label>
                <textarea
                  id="rel-notes"
                  rows={3}
                  value={relNotes}
                  onChange={(e) => setRelNotes(e.target.value)}
                  placeholder="Summarize fixes, new features, and improvements."
                  className={TEXTAREA_CLASS}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--md-outline-variant)]/35 bg-[var(--md-surface-container-low)] px-6 py-3.5">
              <button
                type="button"
                disabled={relUploadingHost || relSaving}
                onClick={() => setReleaseApp(null)}
                className="h-9.5 rounded-full px-4 text-xs font-semibold text-[var(--md-on-surface-variant)] transition hover:bg-[var(--md-surface-container-high)] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={relSaving || relUploadingHost}
                className="inline-flex h-9.5 items-center gap-1.5 rounded-full bg-[var(--md-primary)] px-5 text-xs font-semibold text-[var(--md-on-primary)] transition hover:bg-[var(--md-primary-hover)] disabled:opacity-60"
              >
                {relSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {relSaving ? 'Saving…' : 'Push release'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
