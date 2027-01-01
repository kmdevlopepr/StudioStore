import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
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
  Send,
  Tag,
  XCircle,
} from 'lucide-react';
import {
  APP_STATUS_LABELS,
  BOOTSTRAP_ADMIN_EMAIL,
  CATEGORY_LABELS,
  REPORT_REASON_LABELS,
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
  const [editingApp, setEditingApp] = useState<StoreApp | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [releaseApp, setReleaseApp] = useState<StoreApp | null>(null);
  const [activeTab, setActiveTab] = useState<'apps' | 'stats'>('apps');
  const [statsFilterAppId, setStatsFilterAppId] = useState<string | null>(null);

  // Application Form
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
  const [driveConnected, setDriveConnected] = useState(() => hasDriveAccessToken());
  const [driveStatus, setDriveStatus] = useState<DriveStorageStatus | null>(null);
  const [checkingDrive, setCheckingDrive] = useState(false);
  const [driveError, setDriveError] = useState('');
  const [connectingDrive, setConnectingDrive] = useState(false);

  const isOwner = user.isOwner || (user.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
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
      onNotify('Developer application submitted for review.', 'success');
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
        : `${input.title} saved as draft`) + storageSuffix + '.',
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

  // Not yet approved — show status & application form
  if (!isApproved) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 pb-12">
        <div className="rounded-[24px] bg-[#F5F1F1] p-6 dark:bg-[#1B1D23]">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FCE8E6] text-[#B81D18] dark:bg-[#D91E18]/20 dark:text-[#FF8A80]">
              <Code2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Developer Portal
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Publish your own Android apps on Studio Store after account approval.
              </p>
            </div>
          </div>

          {!cloudConnected && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/80 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <p>
                  Connect with Google Sign-In so your developer application and releases sync live to store reviewers and users.
                </p>
              </div>
              {onConnectGoogle && (
                <button
                  type="button"
                  onClick={onConnectGoogle}
                  className="shrink-0 rounded-full bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  Sign in with Google
                </button>
              )}
            </div>
          )}

          {profile?.status === 'pending' && (
            <div className="mt-5 flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              <Clock className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">Application under review</p>
                <p className="mt-0.5 text-xs">
                  An administrator will review your studio profile ({profile.studioName}) and
                  enable publishing access once approved.
                </p>
              </div>
            </div>
          )}

          {profile?.status === 'rejected' && (
            <div className="mt-5 flex items-start gap-3 rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">Changes requested</p>
                <p className="mt-0.5 text-xs">
                  {profile.adminNote ||
                    'Update your developer profile details below and resubmit for approval.'}
                </p>
              </div>
            </div>
          )}

          {profile?.status === 'revoked' && (
            <div className="mt-5 flex items-start gap-3 rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">Developer access revoked</p>
                <p className="mt-0.5 text-xs">
                  {profile.adminNote ||
                    'Contact the store administrator if you believe this was a mistake.'}
                </p>
              </div>
            </div>
          )}
        </div>

        {profile?.status !== 'revoked' && (
          <form
            onSubmit={handleApply}
            className="space-y-4 rounded-[24px] bg-[#F5F1F1] p-6 dark:bg-[#1B1D23]"
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {profile ? 'Update developer profile' : 'Apply for developer access'}
            </h2>
            {profileError && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                {profileError}
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Your name *
                </label>
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-white/15 dark:bg-[#23262E] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Studio / publisher name *
                </label>
                <input
                  required
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  placeholder="e.g. Northline Tools"
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-white/15 dark:bg-[#23262E] dark:text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Support / contact email *
                </label>
                <input
                  required
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-white/15 dark:bg-[#23262E] dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Website or GitHub (optional)
                </label>
                <input
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://..."
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 dark:border-white/15 dark:bg-[#23262E] dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                What apps do you plan to publish?
              </label>
              <textarea
                rows={3}
                maxLength={800}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell admins briefly about your studio and Android releases."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-[#23262E] dark:text-white"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingProfile}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#D91E18] px-6 text-sm font-semibold text-white transition hover:bg-[#B81D18] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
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
        )}
      </div>
    );
  }

  // Approved Developer Dashboard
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

  const ownedApps = myApps.filter((a) => a.ownerId === user.uid);
  const totalDownloads = ownedApps.reduce((sum, a) => sum + a.downloadCount, 0);

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col gap-4 rounded-[24px] bg-[#F5F1F1] p-5 sm:flex-row sm:items-center sm:justify-between dark:bg-[#1B1D23]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {profile?.studioName || user.displayName || 'Developer Studio'}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Approved
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {ownedApps.length} {ownedApps.length === 1 ? 'listing' : 'listings'} ·{' '}
            {totalDownloads.toLocaleString()} total downloads
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setStatsFilterAppId(null);
              setActiveTab('stats');
            }}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-white/15 dark:bg-[#23262E] dark:text-white dark:hover:bg-white/10"
          >
            <BarChart3 className="h-4 w-4 text-[#D91E18]" />
            Statistics
          </button>
          <button
            type="button"
            onClick={() => setCreatingNew(true)}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#D91E18] px-5 text-sm font-semibold text-white transition hover:bg-[#B81D18]"
          >
            <FolderPlus className="h-4 w-4" />
            New app listing
          </button>
        </div>
      </div>

      {/* Dashboard Tab Switch */}
      <div className="inline-flex rounded-full bg-[#F5F1F1] p-1 dark:bg-[#1B1D23]">
        <button
          type="button"
          onClick={() => setActiveTab('apps')}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
            activeTab === 'apps'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-[#2A2E38] dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          My apps ({ownedApps.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('stats')}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
            activeTab === 'stats'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-[#2A2E38] dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          Statistics
        </button>
      </div>

      {!cloudConnected && (
        auth?.currentUser && !auth.currentUser.emailVerified ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-300/80 bg-blue-50 p-4 text-xs text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/35 dark:text-blue-200">
            <div className="flex items-start gap-2.5 min-w-0">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <p>
                Your account email ({auth.currentUser.email}) needs verification before publishing live apps to the store. Check your inbox and spam folders.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={sendingVerification}
                onClick={handleSendVerification}
                className="shrink-0 rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {sendingVerification ? 'Sending...' : 'Resend verification'}
              </button>
              <button
                type="button"
                disabled={reloadingUser}
                onClick={handleReloadVerification}
                className="inline-flex items-center gap-1 shrink-0 rounded-full border border-blue-400/60 px-3 py-1.5 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/40 disabled:opacity-60"
              >
                <RefreshCw className={`h-3 w-3 ${reloadingUser ? 'animate-spin' : ''}`} />
                {reloadingUser ? 'Checking...' : 'Refresh status'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/80 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <p>
                Sign in to your account to publish and update live apps across the hosted store.
              </p>
            </div>
            {onConnectGoogle && (
              <button
                type="button"
                onClick={onConnectGoogle}
                className="shrink-0 rounded-full bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Sign in
              </button>
            )}
          </div>
        )
      )}

      {/* Per-Developer Google Drive Storage Card */}
      <section className="rounded-[24px] bg-[#F5F1F1] p-5 dark:bg-[#1B1D23] space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-[#D91E18] shadow-xs dark:bg-[#23262E] dark:text-[#FF8A85]">
              <HardDrive className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Your Google Drive storage
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    driveConnected
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                  }`}
                >
                  {driveConnected
                    ? driveStatus?.userEmail || getDriveAccountEmail() || 'Connected'
                    : 'Not connected'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Every developer uploads apps using their own Google Drive account. APKs are saved in your{' '}
                <code className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  StudioStore APKs
                </code>{' '}
                folder with automatic public download links. Switching accounts will not sign you out of Studio Store.
              </p>
            </div>
          </div>
        </div>

        {driveConnected && driveStatus && driveStatus.quotaLimitBytes > 0 && (
          <div className="space-y-1.5 rounded-2xl bg-white p-3.5 dark:bg-[#23262E]">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              <span>
                Used {formatDriveSize(driveStatus.quotaUsageBytes)} of{' '}
                {formatDriveSize(driveStatus.quotaLimitBytes)}
              </span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                {formatDriveSize(driveStatus.quotaFreeBytes)} free
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-[#D91E18] transition-all duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(
                      2,
                      Math.round((driveStatus.quotaUsageBytes / driveStatus.quotaLimitBytes) * 100)
                    )
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {driveError && (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
          >
            {driveError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={connectingDrive}
            onClick={() => handleConnectOwnDrive(true)}
            className={`inline-flex h-9 items-center gap-2 rounded-full px-4 text-xs font-semibold transition disabled:opacity-60 ${
              driveConnected
                ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-white/15 dark:bg-[#23262E] dark:text-white dark:hover:bg-white/10'
                : 'bg-[#D91E18] text-white hover:bg-[#B81D18]'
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
              ? 'Switch Google Drive account'
              : 'Connect your Google Drive'}
          </button>

          {driveConnected && (
            <>
              <button
                type="button"
                disabled={checkingDrive || connectingDrive}
                onClick={handleCheckOwnDrive}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-[#23262E] dark:text-slate-200 dark:hover:bg-white/10 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checkingDrive ? 'animate-spin' : ''}`} />
                {checkingDrive ? 'Checking…' : 'Check storage'}
              </button>
              <button
                type="button"
                disabled={connectingDrive}
                onClick={handleDisconnectOwnDrive}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-[#23262E] dark:text-rose-300 dark:hover:bg-rose-950/30 disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect
              </button>
              <a
                href="https://drive.google.com/drive/my-drive"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 text-xs font-semibold text-[#D91E18] hover:underline dark:text-[#FF8A85]"
              >
                Open Drive
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </>
          )}
        </div>
      </section>

      {activeTab === 'stats' ? (
        <section className="space-y-3">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Your app statistics
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Live download counters, daily trends, and user ratings for apps you uploaded.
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
      ) : (
        <>
          {/* Own Apps */}
          <section className="space-y-3">
            <h2 className="px-1 text-sm font-bold text-slate-900 dark:text-white">Your apps</h2>
            {loading ? (
              <p className="px-1 text-sm text-slate-500">Loading your apps…</p>
            ) : ownedApps.length === 0 ? (
              <div className="rounded-[24px] bg-[#F5F1F1] px-6 py-12 text-center dark:bg-[#1B1D23]">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  No apps submitted yet
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Create your first draft and submit it for admin review when ready.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {ownedApps.map((app) => (
                  <div
                    key={app.id}
                    className="flex flex-col gap-3 rounded-[22px] bg-[#F5F1F1] p-4 sm:flex-row sm:items-center sm:justify-between dark:bg-[#1B1D23]"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <AppIconTile
                        title={app.title}
                        category={app.category}
                        coverUrl={app.coverUrl}
                        coverPreset={app.coverPreset}
                        sizeClass="w-12 h-12"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {app.title}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              app.status === 'published'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : app.status === 'pending_review'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                : 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300'
                            }`}
                          >
                            {APP_STATUS_LABELS[app.status]}
                          </span>
                          {app.releaseAvailability === 'coming_soon' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10.5px] font-semibold text-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
                              <Clock className="h-3 w-3" />
                              Coming soon
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {CATEGORY_LABELS[app.category]} · v{app.currentVersion} ·{' '}
                          {app.downloadCount.toLocaleString()} downloads
                        </p>
                        {app.reviewNote && (
                          <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                            Admin note: {app.reviewNote}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const next =
                              app.releaseAvailability === 'coming_soon'
                                ? 'available'
                                : 'coming_soon';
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
                              getReadableErrorMessage(err, 'Could not update Coming Soon state.'),
                              'error'
                            );
                          }
                        }}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors ${
                          app.releaseAvailability === 'coming_soon'
                            ? 'bg-sky-600 text-white hover:bg-sky-700'
                            : 'bg-white text-slate-800 hover:bg-slate-100 dark:bg-white/10 dark:text-white'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {app.releaseAvailability === 'coming_soon'
                          ? 'Set available'
                          : 'Coming soon'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStatsFilterAppId(app.id);
                          setActiveTab('stats');
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:bg-white/10 dark:text-white"
                      >
                        <BarChart3 className="h-3.5 w-3.5 text-[#D91E18]" />
                        Stats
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
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:bg-white/10 dark:text-white"
                      >
                        <Tag className="h-3.5 w-3.5" />
                        New release
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingApp(app)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D91E18] px-4 text-xs font-semibold text-white hover:bg-[#B81D18]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Reports concerning developer's apps */}
      {myReports.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2 px-1">
            <Flag className="h-4 w-4 text-amber-600" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Reports on your apps
            </h2>
          </div>
          <div className="space-y-2">
            {myReports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-2xl bg-amber-50 p-4 text-xs dark:bg-amber-950/25"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {rep.appTitle} — {REPORT_REASON_LABELS[rep.reason]}
                  </span>
                  <span className="rounded-full bg-white/80 px-2 py-0.5 font-semibold uppercase text-amber-800 dark:bg-black/30 dark:text-amber-200">
                    {rep.status.replace('_', ' ')}
                  </span>
                </div>
                {rep.details && (
                  <p className="mt-1 text-slate-700 dark:text-slate-300">{rep.details}</p>
                )}
                {rep.resolutionNote && (
                  <p className="mt-1 font-medium text-amber-800 dark:text-amber-200">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onClick={() => setReleaseApp(null)}
        >
          <form
            onSubmit={handleReleaseSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-[24px] bg-white p-6 shadow-2xl dark:bg-[#1B1D23]"
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              New release for {releaseApp.title}
            </h3>
            {relError && <p className="text-xs text-rose-600">{relError}</p>}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                New version *
              </label>
              <input
                required
                value={relVersion}
                onChange={(e) => setRelVersion(e.target.value)}
                placeholder="e.g. 1.2.0"
                className="h-10 w-full rounded-xl border border-slate-300 bg-transparent px-3 font-mono text-sm text-slate-900 dark:border-white/20 dark:text-white"
              />
            </div>
            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {driveConnected
                    ? `Upload APK to ${driveStatus?.userEmail || getDriveAccountEmail() || 'your Google Drive'}`
                    : 'Upload APK to your own Google Drive'}
                </label>
                <button
                  type="button"
                  disabled={connectingDrive || relUploadingHost}
                  onClick={async () => {
                    setRelError('');
                    setConnectingDrive(true);
                    try {
                      const res = await connectGoogleDrive({ forcePrompt: true, chooseAccount: true });
                      const status = await fetchGoogleDriveStorageStatus({ interactive: false });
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
                  className="text-[11px] font-semibold text-[#D91E18] hover:underline disabled:opacity-50"
                >
                  {connectingDrive
                    ? 'Connecting…'
                    : driveConnected
                    ? 'Switch account'
                    : 'Connect Google Drive'}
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
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-white/20 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer hover:border-[#D91E18] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {relUploadingHost ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[#D91E18]" />
                    <span>Uploading APK… {relHostProgress}%</span>
                  </>
                ) : (
                  <>
                    <CloudUpload className="h-4 w-4 text-[#D91E18]" />
                    <span>Select new .apk &amp; upload to Google Drive</span>
                  </>
                )}
              </FilePickerButton>
              {relUploadingHost && (
                <div className="mt-2 space-y-1 animate-stagger-in">
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-[#D91E18] transition-all duration-200 relative overflow-hidden"
                      style={{ width: `${Math.max(6, relHostProgress)}%` }}
                    >
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-play-shimmer" />
                    </div>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                    Uploading APK to Google Drive… {relHostProgress}%
                  </p>
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Direct Download URL (App Stream / HTTPS)
              </label>
              <input
                value={relUrl}
                onChange={(e) => setRelUrl(e.target.value)}
                placeholder="/api/drive/download/... or https://..."
                className="h-10 w-full rounded-xl border border-slate-300 bg-transparent px-3 font-mono text-xs text-slate-900 dark:border-white/20 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Release notes
              </label>
              <textarea
                rows={3}
                value={relNotes}
                onChange={(e) => setRelNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm text-slate-900 dark:border-white/20 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReleaseApp(null)}
                className="h-10 rounded-full px-4 text-sm font-semibold text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={relSaving || relUploadingHost}
                className="h-10 rounded-full bg-[#D91E18] px-5 text-sm font-semibold text-white hover:bg-[#B81D18] disabled:opacity-60"
              >
                {relSaving ? 'Saving…' : 'Push release'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
