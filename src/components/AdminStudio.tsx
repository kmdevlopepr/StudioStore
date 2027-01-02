import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  Clock,
  CloudUpload,
  Code2,
  Copy,
  Crown,
  Database,
  Eye,
  EyeOff,
  ExternalLink,
  Flag,
  FolderPlus,
  HardDrive,
  LayoutGrid,
  Loader2,
  Lock,
  Mail,
  Palette,
  Pencil,
  RefreshCw,
  Shield,
  ShieldCheck,
  Tag,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  auth,
  connectGoogleDrive,
  hasDriveAccessToken,
  reloadFirebaseUser,
  sendAccountVerificationEmail,
  subscribeDriveConnection,
} from '../firebase.ts';
import { getReadableErrorMessage } from '../utils/errors.ts';
import {
  APP_STATUS_LABELS,
  BOOTSTRAP_ADMIN_EMAIL,
  BOOTSTRAP_OWNER_EMAILS,
  CATEGORY_LABELS,
  DEFAULT_STORE_CONFIG,
  isBootstrapOwnerEmail,
  isSupremeOwnerIdentity,
  type AdminEmailRecord,
  type AdminRecord,
  type AppFormInput,
  type StaffAccess,
  type StaffRole,
  type StoreApp,
  type StoreConfig,
  type StoreUser,
} from '../types.ts';
import {
  addAdminEmailRecord,
  addAdminRecord,
  deleteDraftApps,
  deleteStoreApp,
  discardLocalOnlyApps,
  fetchAdminEmails,
  fetchAdmins,
  fetchRegisteredUsers,
  getCloudAuthEmail,
  getUnsyncedLocalApps,
  hasCloudAuthSession,
  publishNewRelease,
  purgeOtherAdminsEverywhere,
  removeAdminEmailRecord,
  removeAdminRecord,
  saveApp,
  setAppReleaseAvailability,
  syncLocalAppsToCloud,
  toggleAppStatus,
  toggleAppStudioPass,
  updateAdminEmailRole,
  updateAdminRole,
} from '../services/storeService.ts';
import { formatBytes } from '../utils/sqlExport.ts';
import { normalizeApkDownloadUrl } from '../utils/downloadManager.ts';
import {
  authorizeAllDriveApkFiles,
  authorizeDriveFileForAllUsers,
  buildAppDirectDownloadUrl,
  deleteDriveApkFile,
  extractGoogleDriveFileId,
  fetchGoogleDriveStorageStatus,
  findMatchingDriveFile,
  formatDriveSize,
  isGoogleDriveUrl,
  isHostedStoreUrl,
  listDriveApkFiles,
  uploadApkToGoogleDrive,
  type DriveApkFile,
  type DriveStorageStatus,
} from '../utils/googleDriveStorage.ts';
import { validateAndScanApkFile, type ApkScanReport } from '../utils/apkValidator.ts';
import { getApkFileAccept } from '../utils/mobileFilePicker.ts';
import { AdminAppForm, type AppSaveStorageMeta } from './AdminAppForm.tsx';
import { AdminAnalyticsPanel } from './AdminAnalyticsPanel.tsx';
import { GitHubSqlExportPanel } from './GitHubSqlExportPanel.tsx';
import { AppIconTile } from './AppIconTile.tsx';
import { FilePickerButton } from './FilePickerButton.tsx';
import { PassExclusiveBadge, StudioPassBadge } from './StoreIcons.tsx';
import {
  AdminOffersAlertsTab,
  DeveloperApprovalsTab,
  ModerationQueueTab,
  StorefrontCustomizerTab,
} from './AdminGovernanceTabs.tsx';
import { AdminUsersTab } from './AdminUsersTab.tsx';

export type AdminTab =
  | 'catalog'
  | 'upload'
  | 'storefront'
  | 'offers'
  | 'moderation'
  | 'developers'
  | 'users'
  | 'analytics'
  | 'sql'
  | 'admins';

interface AdminStudioProps {
  user: StoreUser;
  staffAccess: StaffAccess;
  apps: StoreApp[];
  hasCloudApps: boolean;
  storeConfig?: StoreConfig;
  onSaveStoreConfig?: (next: StoreConfig) => void;
  onRefresh: () => Promise<void>;
  onNotify: (message: string) => void;
  onConnectGoogle?: () => void;
  onRefreshAuth?: () => Promise<void>;
  pendingDeveloperCount?: number;
  onDevelopersChanged?: () => void;
  initialTab?: AdminTab;
  initialEditApp?: StoreApp | null;
  initialReleaseApp?: StoreApp | null;
  onClearInitialIntent: () => void;
}

export function AdminStudio({
  user,
  staffAccess,
  apps,
  hasCloudApps,
  storeConfig,
  onSaveStoreConfig,
  onRefresh,
  onNotify,
  onConnectGoogle,
  onRefreshAuth,
  pendingDeveloperCount = 0,
  onDevelopersChanged,
  initialTab = 'catalog',
  initialEditApp = null,
  initialReleaseApp = null,
  onClearInitialIntent,
}: AdminStudioProps) {
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [registeredUsersCount, setRegisteredUsersCount] = useState<number | null>(null);
  const [editingApp, setEditingApp] = useState<StoreApp | null>(initialEditApp);
  const [releaseApp, setReleaseApp] = useState<StoreApp | null>(initialReleaseApp);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | 'apps' | 'tools' | 'games'>('all');
  const [deleteTargetApp, setDeleteTargetApp] = useState<StoreApp | null>(null);
  const [deleteLinkedDriveFile, setDeleteLinkedDriveFile] = useState(false);
  const [deletingApp, setDeletingApp] = useState(false);
  const [deletingDrafts, setDeletingDrafts] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [unsyncedLocalApps, setUnsyncedLocalApps] = useState<StoreApp[]>([]);
  const [syncingLocal, setSyncingLocal] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [driveConnected, setDriveConnected] = useState(() => hasDriveAccessToken());
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [driveStatus, setDriveStatus] = useState<DriveStorageStatus | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveApkFile[] | null>(null);
  const [showDriveFiles, setShowDriveFiles] = useState(false);
  const [checkingDrive, setCheckingDrive] = useState(false);
  const [driveCheckError, setDriveCheckError] = useState('');
  const [deleteDriveTarget, setDeleteDriveTarget] = useState<DriveApkFile | null>(null);
  const [deletingDriveFile, setDeletingDriveFile] = useState(false);
  const [authorizingDriveId, setAuthorizingDriveId] = useState<string | null>(null);
  const [authorizingAllDrive, setAuthorizingAllDrive] = useState(false);
  const [lastSaveBanner, setLastSaveBanner] = useState<{
    title: string;
    message: string;
    tone: 'success' | 'warning' | 'info';
  } | null>(null);

  const cloudConnected = hasCloudAuthSession();
  const cloudEmail = getCloudAuthEmail();
  const unverifiedFirebaseEmail = Boolean(auth?.currentUser && !auth.currentUser.emailVerified);
  const [sendingVerification, setSendingVerification] = useState(false);
  const [reloadingAuth, setReloadingAuth] = useState(false);

  useEffect(() => {
    return subscribeDriveConnection((connected) => {
      setDriveConnected(connected);
    });
  }, []);

  const handleConnectDrive = async () => {
    setDriveCheckError('');
    setConnectingDrive(true);
    try {
      await connectGoogleDrive();
      const [status, files] = await Promise.all([
        fetchGoogleDriveStorageStatus({ interactive: false }),
        listDriveApkFiles({ interactive: false }),
      ]);
      setDriveStatus(status);
      setDriveFiles(files);
      setShowDriveFiles(true);
      onNotify(
        `Google Drive connected (${files.length} APK ${files.length === 1 ? 'file' : 'files'} in StudioStore APKs).`
      );
    } catch (err) {
      setDriveCheckError(getReadableErrorMessage(err, 'Could not connect Google Drive.'));
    } finally {
      setConnectingDrive(false);
    }
  };

  const handleVerifyDriveFiles = async () => {
    setCheckingDrive(true);
    setDriveCheckError('');
    try {
      const [status, files] = await Promise.all([
        fetchGoogleDriveStorageStatus({ interactive: !driveConnected }),
        listDriveApkFiles({ interactive: false }),
      ]);
      setDriveStatus(status);
      setDriveFiles(files);
      setShowDriveFiles(true);
      onNotify(
        `Google Drive synced: ${files.length} APK ${files.length === 1 ? 'file' : 'files'} · ${formatDriveSize(
          status.quotaFreeBytes
        )} free.`
      );
    } catch (err) {
      setDriveCheckError(getReadableErrorMessage(err, 'Could not sync Google Drive storage.'));
    } finally {
      setCheckingDrive(false);
    }
  };

  const handleAuthorizeSingleDriveFile = async (file: DriveApkFile) => {
    setDriveCheckError('');
    setAuthorizingDriveId(file.id);
    try {
      await authorizeDriveFileForAllUsers(file.id, { interactiveAuth: true });
      setDriveFiles((prev) =>
        prev ? prev.map((f) => (f.id === file.id ? { ...f, isPublic: true } : f)) : prev
      );
      onNotify(`Authorized ${file.name} for direct download by all users.`);
    } catch (err) {
      setDriveCheckError(
        getReadableErrorMessage(err, `Could not authorize ${file.name} for public download.`)
      );
    } finally {
      setAuthorizingDriveId(null);
    }
  };

  const handleAuthorizeAllDriveFiles = async () => {
    setDriveCheckError('');
    setAuthorizingAllDrive(true);
    try {
      const res = await authorizeAllDriveApkFiles();
      const refreshed = await listDriveApkFiles({ interactive: false });
      setDriveFiles(refreshed);
      onNotify(
        res.authorizedCount > 0
          ? `Authorized ${res.authorizedCount} APK file(s) for direct download by all users.`
          : `All ${res.total} APK file(s) are already authorized for public download.`
      );
    } catch (err) {
      setDriveCheckError(
        getReadableErrorMessage(err, 'Could not authorize Google Drive files for public download.')
      );
    } finally {
      setAuthorizingAllDrive(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchGoogleDriveStorageStatus({ interactive: false })
      .then((status) => {
        if (!active) return;
        setDriveStatus(status.connected ? status : null);
        if (!status.connected) setDriveFiles(null);
      })
      .catch(() => {
        if (active) setDriveStatus(null);
      });
    return () => {
      active = false;
    };
  }, [driveConnected]);

  const handleResendVerification = async () => {
    setSendingVerification(true);
    try {
      await sendAccountVerificationEmail();
      onNotify('Verification email sent. Check your inbox and spam folder.');
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not send verification email.'));
    } finally {
      setSendingVerification(false);
    }
  };

  const handleRefreshAuthStatus = async () => {
    setReloadingAuth(true);
    try {
      const reloaded = await reloadFirebaseUser();
      if (onRefreshAuth) {
        await onRefreshAuth();
      }
      if (reloaded?.emailVerified) {
        onNotify('Email verified and session refreshed. You can publish live apps now.');
        await onRefresh();
      } else if (reloaded) {
        onNotify('Email is still not verified. Click the link in your email first.');
      } else {
        onNotify('Sign in to your cloud account to publish live apps.');
      }
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not refresh account status.'));
    } finally {
      setReloadingAuth(false);
    }
  };

  // Team State (Full Admins only)
  const [emailMembers, setEmailMembers] = useState<AdminEmailRecord[]>([]);
  const [uidMembers, setUidMembers] = useState<AdminRecord[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffRole>('moderator');
  const [showUidForm, setShowUidForm] = useState(false);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newUidRole, setNewUidRole] = useState<StaffRole>('moderator');
  const [teamError, setTeamError] = useState('');
  const [savingMember, setSavingMember] = useState(false);
  const [purgingAdmins, setPurgingAdmins] = useState(false);

  // New Release Modal State
  const [relVersion, setRelVersion] = useState('');
  const [relDate, setRelDate] = useState(new Date().toISOString().slice(0, 10));
  const [relFileName, setRelFileName] = useState('');
  const [relFileSize, setRelFileSize] = useState('');
  const [relFileSizeBytes, setRelFileSizeBytes] = useState(0);
  const [relDownloadUrl, setRelDownloadUrl] = useState('');
  const [relSha256, setRelSha256] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [relSaving, setRelSaving] = useState(false);
  const [relError, setRelError] = useState('');
  const [relScanning, setRelScanning] = useState(false);
  const [relScanReport, setRelScanReport] = useState<ApkScanReport | null>(null);
  const [relFile, setRelFile] = useState<File | null>(null);
  const [relUploadingHost, setRelUploadingHost] = useState(false);
  const [relHostProgress, setRelHostProgress] = useState(0);
  const [relHostInfo, setRelHostInfo] = useState('');

  useEffect(() => {
    if (initialEditApp) {
      setEditingApp(initialEditApp);
      setTab('upload');
      onClearInitialIntent();
    } else if (initialReleaseApp) {
      openReleaseDialog(initialReleaseApp);
      onClearInitialIntent();
    } else if (initialTab && initialTab !== 'catalog') {
      setTab(initialTab);
      onClearInitialIntent();
    }
  }, [initialEditApp, initialReleaseApp, initialTab, onClearInitialIntent]);

  useEffect(() => {
    if (!staffAccess.isFullAdmin) {
      setRegisteredUsersCount(null);
      return;
    }
    let active = true;
    fetchRegisteredUsers()
      .then((list) => {
        if (active) setRegisteredUsersCount(list.length);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [staffAccess.isFullAdmin, cloudConnected]);

  const loadTeam = async () => {
    setLoadingTeam(true);
    try {
      const [emails, uids] = await Promise.all([fetchAdminEmails(), fetchAdmins()]);
      setEmailMembers(
        emails
          .filter((m) => !isBootstrapOwnerEmail(m.email))
          .sort((a, b) => a.email.localeCompare(b.email))
      );
      setUidMembers(
        uids
          .filter((m) => !isSupremeOwnerIdentity(m.uid, m.email))
          .sort((a, b) => a.email.localeCompare(b.email))
      );
    } catch {
      setEmailMembers([]);
      setUidMembers([]);
    } finally {
      setLoadingTeam(false);
    }
  };

  const handlePurgeOtherAdmins = async () => {
    if (!staffAccess.isOwner && !staffAccess.isFullAdmin) return;
    setTeamError('');
    setPurgingAdmins(true);
    try {
      const res = await purgeOtherAdminsEverywhere();
      await loadTeam();
      onNotify(
        `Removed ${res.deletedEmails + res.deletedUids} non-owner admin record(s) and synced Supreme Owners.`
      );
    } catch (err) {
      setTeamError(getReadableErrorMessage(err, 'Could not purge other admins.'));
    } finally {
      setPurgingAdmins(false);
    }
  };

  useEffect(() => {
    if (staffAccess.isFullAdmin && tab === 'admins') {
      loadTeam();
    }
  }, [staffAccess.isFullAdmin, tab]);

  useEffect(() => {
    if (!staffAccess.isFullAdmin && (tab === 'admins' || tab === 'users')) {
      setTab('catalog');
    }
  }, [staffAccess.isFullAdmin, tab]);

  useEffect(() => {
    let active = true;
    const liveIds = apps.filter((a) => !a.isSamplePreview).map((a) => a.id);
    getUnsyncedLocalApps(liveIds)
      .then((list) => {
        if (active) setUnsyncedLocalApps(list);
      })
      .catch(() => {
        if (active) setUnsyncedLocalApps([]);
      });
    return () => {
      active = false;
    };
  }, [apps, cloudConnected]);

  const openReleaseDialog = (app: StoreApp) => {
    setReleaseApp(app);
    const parts = app.currentVersion.split('.');
    const nextPatch =
      parts.length === 3 && /^\d+$/.test(parts[2])
        ? `${parts[0]}.${parts[1]}.${Number(parts[2]) + 1}`
        : `${app.currentVersion}.1`;
    setRelVersion(nextPatch);
    setRelDate(new Date().toISOString().slice(0, 10));
    setRelFileName(app.fileName);
    setRelFileSize(app.fileSize);
    setRelFileSizeBytes(app.fileSizeBytes);
    setRelDownloadUrl(app.downloadUrl);
    setRelSha256('');
    setRelNotes('');
    setRelError('');
    setRelScanReport(null);
    setRelFile(null);
    setRelUploadingHost(false);
    setRelHostProgress(0);
    setRelHostInfo('');
  };

  if (!staffAccess.isStaff) {
    return null;
  }

  const handleSaveApp = async (
    input: AppFormInput,
    isEditing: boolean,
    storageMeta?: AppSaveStorageMeta
  ) => {
    await saveApp(input, user, isEditing);
    await onRefresh();
    setEditingApp(null);
    setTab('catalog');

    const actionWord = isEditing
      ? `Saved ${input.title} to the catalog`
      : `Published ${input.title} v${input.currentVersion} to the catalog`;

    if (storageMeta?.uploadedToDrive) {
      setLastSaveBanner({
        title: `${actionWord} & saved to Google Drive`,
        message: `APK uploaded to your StudioStore APKs folder in Google Drive (${input.downloadUrl || 'drive.google.com'}).`,
        tone: 'success',
      });
      onNotify(`${actionWord} & uploaded to Google Drive.`);
    } else if (storageMeta?.storageState === 'drive_url') {
      setLastSaveBanner({
        title: `${actionWord} (Google Drive link set)`,
        message: `Google Drive download link is saved and ready for users.`,
        tone: 'info',
      });
      onNotify(`${actionWord} with Google Drive APK link.`);
    } else if (storageMeta?.storageState === 'external_url') {
      setLastSaveBanner({
        title: `${actionWord} (external HTTPS URL)`,
        message: `Listing saved with an external download URL.`,
        tone: 'info',
      });
      onNotify(`${actionWord} (using external HTTPS URL).`);
    } else {
      setLastSaveBanner({
        title: `${actionWord} — no APK uploaded yet`,
        message: 'Edit the app and pick an .apk to upload it to your free 15 GB Google Drive storage.',
        tone: 'warning',
      });
      onNotify(`${actionWord} — no APK uploaded yet.`);
    }
  };

  const handleDeleteDrafts = async () => {
    const draftApps = apps.filter((a) => a.status === 'draft' || a.status === 'unpublished');
    if (draftApps.length === 0) {
      onNotify('No draft apps found.');
      return;
    }
    setDeletingDrafts(true);
    try {
      if (driveConnected) {
        for (const draft of draftApps) {
          const driveId = extractGoogleDriveFileId(draft.downloadUrl || '');
          if (driveId) {
            await deleteDriveApkFile(driveId).catch(() => {});
            setDriveFiles((prev) => (prev ? prev.filter((f) => f.id !== driveId) : prev));
          }
        }
      }
      const deleted = await deleteDraftApps(apps);
      await onRefresh();
      onNotify(`Deleted ${deleted} draft and unpublished app(s) and their assets.`);
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not delete draft apps.'));
    } finally {
      setDeletingDrafts(false);
    }
  };

  const handleSyncLocalToCloud = async () => {
    if (!cloudConnected) {
      onConnectGoogle?.();
      return;
    }
    setSyncingLocal(true);
    setSyncError('');
    try {
      const targetIds = unsyncedLocalApps.map((a) => a.id);
      const res = await syncLocalAppsToCloud(user, targetIds);
      await onRefresh();
      onNotify(
        `Synced ${res.syncedApps} app(s)${res.syncedConfig ? ' and storefront settings' : ''} to the live store.`
      );
    } catch (err) {
      const readable = getReadableErrorMessage(err, 'Could not sync local apps to the live store.');
      setSyncError(readable);
      onNotify(readable);
    } finally {
      setSyncingLocal(false);
    }
  };

  const handleDiscardLocalApps = async () => {
    if (unsyncedLocalApps.length === 0) return;
    setSyncingLocal(true);
    setSyncError('');
    try {
      await discardLocalOnlyApps(unsyncedLocalApps.map((a) => a.id));
      await onRefresh();
      onNotify('Cleared unsynced local-only drafts.');
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not clear local apps.'));
    } finally {
      setSyncingLocal(false);
    }
  };

  const handleToggleStatus = async (app: StoreApp) => {
    try {
      await toggleAppStatus(app);
      await onRefresh();
      onNotify(
        app.status === 'published'
          ? `${app.title} moved to drafts.`
          : `${app.title} is now published.`
      );
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not update app visibility.'));
    }
  };

  const handleToggleComingSoon = async (app: StoreApp) => {
    try {
      const nextAvailability =
        app.releaseAvailability === 'coming_soon' ? 'available' : 'coming_soon';
      await setAppReleaseAvailability(app.id, nextAvailability);
      await onRefresh();
      onNotify(
        nextAvailability === 'coming_soon'
          ? `${app.title} marked as Coming Soon (users can pre-register).`
          : `${app.title} is now Available now.`
      );
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not update Coming Soon state.'));
    }
  };

  const handleToggleStudioPass = async (app: StoreApp) => {
    try {
      const next = !app.inStudioPass;
      await toggleAppStudioPass(app.id, next, next ? Boolean(app.passExclusive) : false);
      await onRefresh();
      onNotify(
        next
          ? `${app.title} added to Studio Store Pass.`
          : `${app.title} removed from Studio Store Pass.`
      );
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not update Studio Store Pass.'));
    }
  };

  const handleTogglePassExclusive = async (app: StoreApp) => {
    try {
      const nextExclusive = !app.passExclusive;
      await toggleAppStudioPass(app.id, true, nextExclusive);
      await onRefresh();
      onNotify(
        nextExclusive
          ? `${app.title} is now exclusive to Pass subscribers.`
          : `${app.title} is now open to all users (still included in Pass).`
      );
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not update Pass Exclusive status.'));
    }
  };

  const handleDelete = async (app: StoreApp) => {
    if (!staffAccess.isFullAdmin) return;
    setDeletingApp(true);
    setDeleteError('');
    try {
      const linkedDriveId = deleteLinkedDriveFile
        ? extractGoogleDriveFileId(app.downloadUrl || '')
        : null;
      if (linkedDriveId) {
        await deleteDriveApkFile(linkedDriveId);
        setDriveFiles((prev) => (prev ? prev.filter((f) => f.id !== linkedDriveId) : prev));
      }
      await deleteStoreApp(app.id);
      setDeleteTargetApp(null);
      setDeleteLinkedDriveFile(false);
      await onRefresh();
      onNotify(
        linkedDriveId
          ? `Deleted ${app.title}, its images, reviews, reports, and APK from Google Drive.`
          : `Deleted ${app.title} and all associated records, images, reviews, and reports.`
      );
    } catch (err) {
      setDeleteError(getReadableErrorMessage(err, 'Could not delete app.'));
    } finally {
      setDeletingApp(false);
    }
  };

  const handleConfirmDeleteDriveFile = async (file: DriveApkFile) => {
    setDeletingDriveFile(true);
    setDriveCheckError('');
    try {
      await deleteDriveApkFile(file.id);
      setDriveFiles((prev) => (prev ? prev.filter((f) => f.id !== file.id) : prev));
      setDeleteDriveTarget(null);
      onNotify(`Deleted ${file.name} from Google Drive.`);
    } catch (err) {
      setDriveCheckError(
        getReadableErrorMessage(err, 'Could not delete APK file from Google Drive.')
      );
    } finally {
      setDeletingDriveFile(false);
    }
  };

  const handleReleaseFile = async (file: File) => {
    setRelError('');
    setRelHostInfo('');
    setRelScanReport(null);
    setRelFile(file);
    setRelFileName(file.name);
    setRelFileSize(formatBytes(file.size));
    setRelFileSizeBytes(Math.floor(file.size));
    setRelScanning(true);
    try {
      const report = await validateAndScanApkFile(file, {
        expectedPackageName: releaseApp?.packageName,
        previousSha256: releaseApp?.sha256,
        previousVersion: releaseApp?.currentVersion,
      });
      setRelSha256(report.sha256);
      setRelScanReport(report);
    } catch (err) {
      setRelError(getReadableErrorMessage(err, 'Could not scan APK file.'));
    } finally {
      setRelScanning(false);
    }
  };

  const handleUploadReleaseToHost = async () => {
    if (!relFile || !releaseApp) return;
    setRelError('');
    setRelHostInfo('');
    setRelUploadingHost(true);
    setRelHostProgress(0);
    try {
      const uploaded = await uploadApkToGoogleDrive(relFile, {
        appId: releaseApp.id,
        interactiveAuth: true,
        onProgress: (pct) => setRelHostProgress(pct),
      });
      setRelDownloadUrl(uploaded.downloadUrl);
      setRelFileName(uploaded.fileName);
      setRelFileSize(formatBytes(uploaded.sizeBytes));
      setRelFileSizeBytes(Math.floor(uploaded.sizeBytes));
      setRelHostInfo(
        `Uploaded to Google Drive (${uploaded.downloadUrl}) and authorized automatically for direct downloads.`
      );
    } catch (err) {
      setRelError(getReadableErrorMessage(err, 'Could not upload release APK to Google Drive.'));
    } finally {
      setRelUploadingHost(false);
    }
  };

  const handlePublishRelease = async (e: FormEvent) => {
    e.preventDefault();
    if (!releaseApp) return;
    setRelError('');
    setRelSaving(true);
    try {
      await publishNewRelease(
        releaseApp,
        {
          version: relVersion,
          releaseDate: relDate,
          notes: relNotes || `Updated to version ${relVersion}.`,
          fileName: relFileName,
          fileSize: relFileSize,
          fileSizeBytes: relFileSizeBytes,
          downloadUrl: normalizeApkDownloadUrl(relDownloadUrl),
          sha256: relSha256,
        },
        user
      );
      setReleaseApp(null);
      await onRefresh();
      onNotify(`Published ${releaseApp.title} v${relVersion}.`);
    } catch (err) {
      setRelError(getReadableErrorMessage(err, 'Could not publish release.'));
    } finally {
      setRelSaving(false);
    }
  };

  const handleAddEmailMember = async (e: FormEvent) => {
    e.preventDefault();
    setTeamError('');
    setSavingMember(true);
    try {
      await addAdminEmailRecord(inviteEmail, inviteRole, user);
      setInviteEmail('');
      await loadTeam();
      onNotify(
        `Added ${inviteRole === 'admin' ? 'administrator' : inviteRole === 'developer' ? 'developer' : 'moderator'}.`
      );
    } catch (err) {
      setTeamError(getReadableErrorMessage(err, 'Could not add team member.'));
    } finally {
      setSavingMember(false);
    }
  };

  const handleToggleEmailRole = async (member: AdminEmailRecord) => {
    const nextRole: StaffRole =
      member.role === 'admin'
        ? 'moderator'
        : member.role === 'moderator'
        ? 'developer'
        : 'admin';
    try {
      await updateAdminEmailRole(member.email, nextRole);
      await loadTeam();
      onNotify(`Updated ${member.email} to ${nextRole}.`);
    } catch (err) {
      setTeamError(getReadableErrorMessage(err, 'Could not update role.'));
    }
  };

  const handleRemoveEmailMember = async (email: string) => {
    try {
      await removeAdminEmailRecord(email);
      await loadTeam();
      onNotify(`Removed ${email}.`);
    } catch (err) {
      setTeamError(getReadableErrorMessage(err, 'Could not remove member.'));
    }
  };

  const handleAddUidMember = async (e: FormEvent) => {
    e.preventDefault();
    setTeamError('');
    setSavingMember(true);
    try {
      await addAdminRecord(newAdminUid, newAdminEmail, newUidRole, user);
      setNewAdminUid('');
      setNewAdminEmail('');
      await loadTeam();
      onNotify(
        `Added ${newUidRole === 'admin' ? 'administrator' : newUidRole === 'developer' ? 'developer' : 'moderator'} by UID.`
      );
    } catch (err) {
      setTeamError(getReadableErrorMessage(err, 'Could not add team member.'));
    } finally {
      setSavingMember(false);
    }
  };

  const handleToggleUidRole = async (member: AdminRecord) => {
    const currentRole: StaffRole =
      member.role === 'moderator'
        ? 'moderator'
        : member.role === 'developer'
        ? 'developer'
        : 'admin';
    const nextRole: StaffRole =
      currentRole === 'admin'
        ? 'moderator'
        : currentRole === 'moderator'
        ? 'developer'
        : 'admin';
    try {
      await updateAdminRole(member.uid, nextRole);
      await loadTeam();
      onNotify(`Updated ${member.email} to ${nextRole}.`);
    } catch (err) {
      setTeamError(getReadableErrorMessage(err, 'Could not update role.'));
    }
  };

  const handleRemoveUidMember = async (uid: string) => {
    try {
      await removeAdminRecord(uid);
      await loadTeam();
      onNotify('Removed team member.');
    } catch (err) {
      setTeamError(getReadableErrorMessage(err, 'Could not remove member.'));
    }
  };

  const filteredApps = apps.filter((a) => {
    const matchesCat = catFilter === 'all' || a.category === catFilter;
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      a.title.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q) ||
      a.currentVersion.toLowerCase().includes(q) ||
      (a.packageName || '').toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const totalDownloads = apps.reduce((sum, a) => sum + a.downloadCount, 0);
  const publishedCount = apps.filter((a) => a.status === 'published').length;
  const draftAppsCount = apps.filter(
    (a) => a.status === 'draft' || a.status === 'unpublished'
  ).length;

  const sidebarItems: { id: AdminTab; label: string; icon: typeof LayoutGrid; badge?: number }[] = [
    { id: 'catalog', label: 'Catalog', icon: LayoutGrid },
    { id: 'upload', label: editingApp ? 'Edit App' : 'Upload App', icon: FolderPlus },
    { id: 'moderation', label: 'Moderation', icon: Flag },
    ...(staffAccess.isFullAdmin
      ? [
          { id: 'storefront' as AdminTab, label: 'Storefront', icon: Palette },
          { id: 'offers' as AdminTab, label: 'Offers & Alerts', icon: Bell },
          {
            id: 'developers' as AdminTab,
            label: 'Developers',
            icon: Code2,
            badge: pendingDeveloperCount > 0 ? pendingDeveloperCount : undefined,
          },
          { id: 'users' as AdminTab, label: 'Users', icon: Users },
        ]
      : []),
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'sql', label: 'SQL & GitHub', icon: Database },
    ...(staffAccess.isFullAdmin
      ? [{ id: 'admins' as AdminTab, label: 'Team & Roles', icon: ShieldCheck }]
      : []),
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Workspace Sidebar */}
        <aside className="lg:col-span-3 xl:col-span-2 space-y-6">
          <div>
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#D91E18]" />
              <p className="font-display text-base font-bold text-[#111318] dark:text-white">
                {staffAccess.isOwner
                  ? 'Supreme Owner Panel'
                  : staffAccess.isFullAdmin
                  ? 'Admin Panel'
                  : 'Moderator Panel'}
              </p>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400 truncate">
              {user.email}
            </p>
            <p className="mt-1.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
              {staffAccess.isOwner
                ? 'Supreme access'
                : staffAccess.isFullAdmin
                ? 'Admin access'
                : 'Upload & edit access'}
            </p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar pb-2 lg:pb-0">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'upload' && tab !== 'upload') {
                      setEditingApp(null);
                    }
                    setTab(item.id);
                  }}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-all active:scale-[0.98] ${
                    active
                      ? 'bg-[#D91E18] text-white shadow-sm animate-nav-pill'
                      : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'animate-icon-pop' : ''}`} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`ms-auto min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
                        active
                          ? 'bg-white text-[#D91E18]'
                          : 'bg-[#D91E18] text-white'
                      }`}
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Internal Staff-Only Metrics */}
          <dl className="hidden lg:block pt-6 border-t border-slate-200 dark:border-zinc-800 space-y-3 text-sm">
            {staffAccess.isFullAdmin && (
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-zinc-400">Users</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                  {registeredUsersCount === null ? '—' : registeredUsersCount.toLocaleString()}
                </dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-slate-500 dark:text-zinc-400">Published</dt>
              <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                {publishedCount}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500 dark:text-zinc-400">Total items</dt>
              <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                {apps.length}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500 dark:text-zinc-400">Downloads</dt>
              <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                {totalDownloads.toLocaleString()}
              </dd>
            </div>
          </dl>
        </aside>

        {/* Main Content Viewport */}
        <div className="lg:col-span-9 xl:col-span-10 min-w-0">
          {tab === 'catalog' && (
            <div key="admin-catalog" className="space-y-6 animate-page-enter">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#111318] dark:text-white">
                    Catalog Manager
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
                    Manage listings, publish new versions, and control store visibility.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {draftAppsCount > 0 && (
                    <button
                      type="button"
                      disabled={deletingDrafts}
                      onClick={handleDeleteDrafts}
                      className="px-4 py-2 rounded-full border border-rose-300 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors disabled:opacity-50 whitespace-nowrap"
                      title="Delete all draft and unpublished apps"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {deletingDrafts ? 'Deleting drafts…' : `Delete drafts (${draftAppsCount})`}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingApp(null);
                      setTab('upload');
                    }}
                    className="px-5 py-2.5 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <FolderPlus className="w-4 h-4" />
                    Upload app
                  </button>
                </div>
              </div>

              {!cloudConnected ? (
                unverifiedFirebaseEmail ? (
                  <div className="rounded-2xl border border-blue-300/80 dark:border-blue-800/70 bg-blue-50 dark:bg-blue-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <Mail className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-blue-950 dark:text-blue-100">
                          Email verification required to publish
                        </p>
                        <p className="text-xs text-blue-900/85 dark:text-blue-200/85 mt-0.5">
                          Verify {auth?.currentUser?.email || user.email} from your inbox, then tap Refresh status before publishing apps.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={sendingVerification}
                        onClick={handleResendVerification}
                        className="px-3.5 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-60"
                      >
                        {sendingVerification ? 'Sending…' : 'Resend email'}
                      </button>
                      <button
                        type="button"
                        disabled={reloadingAuth}
                        onClick={handleRefreshAuthStatus}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-blue-400/70 text-blue-900 dark:text-blue-100 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/40 disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${reloadingAuth ? 'animate-spin' : ''}`} />
                        {reloadingAuth ? 'Checking…' : 'Refresh status'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                          Live Cloud Hosting disconnected
                        </p>
                        <p className="text-xs text-amber-900/85 dark:text-amber-200/85 mt-0.5">
                          Connect with your account ({BOOTSTRAP_ADMIN_EMAIL} or authorized staff) so every app upload, edit, offer, and storefront change publishes live to all users and Android APK installers.
                        </p>
                      </div>
                    </div>
                    {onConnectGoogle && (
                      <button
                        type="button"
                        onClick={onConnectGoogle}
                        className="shrink-0 px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
                      >
                        Sign in to Cloud
                      </button>
                    )}
                  </div>
                )
              ) : unsyncedLocalApps.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="rounded-2xl border border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                        {unsyncedLocalApps.length} local-only app{unsyncedLocalApps.length === 1 ? '' : 's'} ready to publish live
                      </p>
                      <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80 mt-0.5 truncate">
                        {unsyncedLocalApps.map((a) => a.title).join(', ')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={syncingLocal}
                        onClick={handleSyncLocalToCloud}
                        className="px-4 py-2 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-xs font-semibold transition-colors disabled:opacity-60"
                      >
                        {syncingLocal ? 'Syncing…' : 'Sync to Live Store'}
                      </button>
                      <button
                        type="button"
                        disabled={syncingLocal}
                        onClick={handleDiscardLocalApps}
                        className="px-3.5 py-2 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#191D25] text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-60"
                      >
                        Discard local copies
                      </button>
                    </div>
                  </div>
                  {syncError && (
                    <div className="rounded-2xl border border-red-300/80 dark:border-red-900/70 bg-red-50 dark:bg-red-950/35 px-4 py-3 text-xs text-red-700 dark:text-red-300 break-words select-text">
                      {syncError}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 px-4 py-2.5 flex items-center gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Live Cloud Hosting active · Syncing globally{cloudEmail ? ` as ${cloudEmail}` : ''}
                  </span>
                </div>
              )}

              {lastSaveBanner && (
                <div
                  role="status"
                  className={`rounded-2xl border px-4 py-3 flex items-start justify-between gap-3 animate-stagger-in ${
                    lastSaveBanner.tone === 'success'
                      ? 'border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100'
                      : lastSaveBanner.tone === 'warning'
                      ? 'border-amber-300/80 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/35 text-amber-950 dark:text-amber-100'
                      : 'border-sky-300/80 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/35 text-sky-950 dark:text-sky-100'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {lastSaveBanner.tone === 'success' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 animate-play-check-pop" />
                    ) : lastSaveBanner.tone === 'warning' ? (
                      <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <CloudUpload className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{lastSaveBanner.title}</p>
                      <p className="text-xs opacity-90 mt-0.5">{lastSaveBanner.message}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLastSaveBanner(null)}
                    aria-label="Dismiss save status"
                    className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#F7F8FA] dark:bg-[#15181F] px-4 py-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <HardDrive className="w-4 h-4 shrink-0 mt-0.5 text-[#D91E18]" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Google Drive Storage (15 GB Free){' '}
                        <span
                          className={`ml-1.5 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            driveConnected
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {driveConnected ? 'Connected' : 'Not connected'}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                        {driveConnected && driveStatus
                          ? `${driveStatus.userEmail || 'Google Drive'} · ${formatDriveSize(
                              driveStatus.quotaUsageBytes
                            )} used of ${formatDriveSize(driveStatus.quotaLimitBytes)} (${formatDriveSize(
                              driveStatus.quotaFreeBytes
                            )} free)${
                              driveFiles ? ` · ${driveFiles.length} APK(s) in StudioStore APKs` : ''
                            }`
                          : 'Connect Google Drive to upload APKs directly to your free 15 GB Google Drive folder (StudioStore APKs).'}
                      </p>
                      {driveCheckError && (
                        <p className="text-[11px] font-medium text-red-600 dark:text-red-400 mt-1">
                          {driveCheckError}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!driveConnected ? (
                      <button
                        type="button"
                        disabled={connectingDrive}
                        onClick={handleConnectDrive}
                        className="min-h-[34px] px-3.5 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#1E232D] text-xs font-semibold text-slate-900 dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors inline-flex items-center gap-2 disabled:opacity-60"
                      >
                        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                        </svg>
                        {connectingDrive ? 'Connecting…' : 'Connect Google Drive'}
                      </button>
                    ) : (
                      <>
                        {driveFiles && driveFiles.some((f) => !f.isPublic) && (
                          <button
                            type="button"
                            disabled={authorizingAllDrive}
                            onClick={handleAuthorizeAllDriveFiles}
                            className="min-h-[34px] px-3.5 rounded-full bg-[#D91E18] hover:bg-[#B81D18] text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
                          >
                            {authorizingAllDrive ? 'Authorizing…' : 'Authorize all for users'}
                          </button>
                        )}
                        {driveFiles && (
                          <button
                            type="button"
                            onClick={() => setShowDriveFiles((v) => !v)}
                            className="min-h-[34px] px-3 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#1E232D] text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
                          >
                            {showDriveFiles ? 'Hide Drive files' : `View Drive files (${driveFiles.length})`}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={checkingDrive}
                          onClick={handleVerifyDriveFiles}
                          className="min-h-[34px] px-3.5 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#1E232D] text-xs font-semibold text-slate-800 dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${checkingDrive ? 'animate-spin' : ''}`} />
                          {checkingDrive ? 'Syncing…' : 'Sync Drive files'}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {showDriveFiles && driveFiles && (
                  <div className="pt-2 border-t border-slate-200/80 dark:border-zinc-800 space-y-1.5">
                    {driveFiles.length === 0 ? (
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        No APK files uploaded to StudioStore APKs yet.
                      </p>
                    ) : (
                      driveFiles.map((file) => (
                        <div
                          key={file.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#191D25] border border-slate-200/70 dark:border-zinc-800 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-mono font-medium text-slate-900 dark:text-zinc-100 truncate">
                                {file.name}
                              </p>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  file.isPublic
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {file.isPublic ? 'Direct · All users' : 'Private · Needs authorization'}
                              </span>
                            </div>
                            <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                              {formatDriveSize(file.sizeBytes)}
                              {file.appId ? ` · app: ${file.appId}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {!file.isPublic && (
                              <button
                                type="button"
                                disabled={authorizingDriveId === file.id || authorizingAllDrive}
                                onClick={() => handleAuthorizeSingleDriveFile(file)}
                                className="px-2.5 py-1 rounded-full bg-[#D91E18] hover:bg-[#B81D18] text-white text-[10.5px] font-semibold disabled:opacity-60"
                              >
                                {authorizingDriveId === file.id ? 'Authorizing…' : 'Authorize for all users'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const directUrl = buildAppDirectDownloadUrl(file.id, file.name);
                                navigator.clipboard?.writeText(directUrl).then(() => {
                                  onNotify(`Copied direct app download URL for ${file.name}.`);
                                }).catch(() => {});
                              }}
                              title="Copy direct app download URL"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <a
                              href={file.viewUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open in Google Drive"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => setDeleteDriveTarget(file)}
                              title={`Delete ${file.name} from Google Drive`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#D91E18] hover:bg-[#FDECEC] dark:hover:bg-[#D91E18]/15"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by name, package ID, or version..."
                  className="w-full max-w-sm px-4 py-2.5 text-sm rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#191D25] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:border-[#D91E18] focus:outline-none"
                />
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {(['all', 'apps', 'tools', 'games'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCatFilter(cat)}
                      className={`px-3.5 py-2 rounded-full text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
                        catFilter === cat
                          ? 'bg-[#D91E18] text-white'
                          : 'bg-[#F5F6F9] dark:bg-[#191D25] text-slate-600 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-800'
                      }`}
                    >
                      {cat === 'all' ? 'All' : CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15181F] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#0F1115] text-xs font-medium text-slate-500 dark:text-zinc-400">
                      <tr>
                        <th className="py-3 px-4">Name</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Version</th>
                        <th className="py-3 px-4">Size</th>
                        <th className="py-3 px-4">Hosting</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Downloads</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                      {filteredApps.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-12 px-4 text-center text-sm text-slate-500 dark:text-zinc-400">
                            No items match your search.
                          </td>
                        </tr>
                      ) : (
                        filteredApps.map((app, rowIdx) => {
                          const matchedDrive = driveFiles
                            ? findMatchingDriveFile(app, driveFiles)
                            : null;
                          const urlTrimmed = (app.downloadUrl || '').trim();
                          const isDriveLink = isGoogleDriveUrl(urlTrimmed);
                          return (
                          <tr
                            key={app.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40 transition-colors animate-stagger-in"
                            style={{ animationDelay: `${Math.min(rowIdx, 10) * 28}ms` }}
                          >
                            <td className="py-3 px-4 font-medium text-slate-900 dark:text-zinc-100 whitespace-nowrap">
                              <div className="flex items-center gap-3">
                                <AppIconTile
                                  title={app.title}
                                  category={app.category}
                                  coverUrl={app.coverUrl}
                                  coverPreset={app.coverPreset}
                                  sizeClass="w-9 h-9"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="font-semibold text-sm text-[#111318] dark:text-white truncate max-w-[160px]">
                                      {app.title}
                                    </p>
                                    {app.passExclusive ? (
                                      <PassExclusiveBadge label="Exclusive" />
                                    ) : app.inStudioPass ? (
                                      <StudioPassBadge label="Pass" />
                                    ) : null}
                                  </div>
                                  {app.packageName && (
                                    <p className="text-[10.5px] font-mono text-slate-400 truncate max-w-[180px]">
                                      {app.packageName}
                                    </p>
                                  )}
                                  {(app.downloadRewardDiamonds || 0) > 0 && (
                                    <p className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums truncate max-w-[180px]">
                                      +{(app.downloadRewardDiamonds || 0).toLocaleString()} diamonds reward
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                              {CATEGORY_LABELS[app.category]}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-zinc-300 whitespace-nowrap">
                              v{app.currentVersion}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                              {app.fileSize}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              {matchedDrive ? (
                                <span
                                  title={`Verified in Google Drive: ${matchedDrive.name}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                >
                                  <CheckCircle2 className="w-3 h-3 animate-play-check-pop" />
                                  Google Drive
                                </span>
                              ) : isDriveLink ? (
                                <span
                                  title={urlTrimmed}
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                >
                                  <CheckCircle2 className="w-3 h-3 animate-play-check-pop" />
                                  Google Drive
                                </span>
                              ) : isHostedStoreUrl(urlTrimmed) ? (
                                <span
                                  title={urlTrimmed}
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300"
                                >
                                  <CloudUpload className="w-3 h-3" />
                                  Hosted URL
                                </span>
                              ) : urlTrimmed ? (
                                <span
                                  title={urlTrimmed}
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-200/80 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  External URL
                                </span>
                              ) : (
                                <span
                                  title="No APK uploaded or download URL set"
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300"
                                >
                                  <AlertTriangle className="w-3 h-3" />
                                  No APK
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                    app.status === 'published'
                                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                      : app.status === 'pending_review'
                                      ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                      : app.status === 'unpublished'
                                      ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                      : 'bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-300'
                                  }`}
                                >
                                  {APP_STATUS_LABELS[app.status]}
                                </span>
                                {app.releaseAvailability === 'coming_soon' && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300">
                                    <Clock className="w-3 h-3" />
                                    Coming soon
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-zinc-300 whitespace-nowrap">
                              {app.downloadCount.toLocaleString()}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleToggleStudioPass(app)}
                                  title={
                                    app.inStudioPass
                                      ? 'Remove from Studio Store Pass'
                                      : 'Add to Studio Store Pass'
                                  }
                                  aria-label={
                                    app.inStudioPass
                                      ? `Remove ${app.title} from Studio Store Pass`
                                      : `Add ${app.title} to Studio Store Pass`
                                  }
                                  className={`p-2 rounded-lg transition-colors ${
                                    app.inStudioPass
                                      ? 'text-amber-600 bg-amber-500/15 hover:bg-amber-500/25 dark:text-amber-300'
                                      : 'text-slate-500 hover:text-amber-600 hover:bg-amber-500/10 dark:hover:text-amber-300'
                                  }`}
                                >
                                  <Crown className="w-4 h-4" />
                                </button>
                                {app.inStudioPass && (
                                  <button
                                    type="button"
                                    onClick={() => handleTogglePassExclusive(app)}
                                    title={
                                      app.passExclusive
                                        ? 'Remove Subscribers-Only lock'
                                        : 'Make Subscribers-Only (Pass Exclusive)'
                                    }
                                    aria-label={
                                      app.passExclusive
                                        ? `Remove Subscribers-Only lock from ${app.title}`
                                        : `Make ${app.title} exclusive to Pass subscribers`
                                    }
                                    className={`p-2 rounded-lg transition-colors ${
                                      app.passExclusive
                                        ? 'text-fuchsia-600 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 dark:text-fuchsia-300'
                                        : 'text-slate-500 hover:text-fuchsia-600 hover:bg-fuchsia-500/10 dark:hover:text-fuchsia-300'
                                    }`}
                                  >
                                    <Lock className="w-4 h-4" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openReleaseDialog(app)}
                                  title="Release new APK version"
                                  aria-label={`Release new version for ${app.title}`}
                                  className="p-2 rounded-lg text-slate-500 hover:text-[#D91E18] hover:bg-[#FDECEC] dark:hover:bg-[#D91E18]/15 transition-colors"
                                >
                                  <Tag className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingApp(app);
                                    setTab('upload');
                                  }}
                                  title="Edit app"
                                  aria-label={`Edit ${app.title}`}
                                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleComingSoon(app)}
                                  title={
                                    app.releaseAvailability === 'coming_soon'
                                      ? 'Set Available now'
                                      : 'Mark as Coming Soon'
                                  }
                                  aria-label={
                                    app.releaseAvailability === 'coming_soon'
                                      ? `Set ${app.title} as Available now`
                                      : `Mark ${app.title} as Coming Soon`
                                  }
                                  className={`p-2 rounded-lg transition-colors ${
                                    app.releaseAvailability === 'coming_soon'
                                      ? 'text-sky-600 bg-sky-500/15 hover:bg-sky-500/25 dark:text-sky-300'
                                      : 'text-slate-500 hover:text-sky-600 hover:bg-sky-500/10 dark:hover:text-sky-300'
                                  }`}
                                >
                                  <Clock className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(app)}
                                  title={app.status === 'published' ? 'Move to draft' : 'Publish'}
                                  aria-label={app.status === 'published' ? `Unpublish ${app.title}` : `Publish ${app.title}`}
                                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
                                >
                                  {app.status === 'published' ? (
                                    <EyeOff className="w-4 h-4" />
                                  ) : (
                                    <Eye className="w-4 h-4" />
                                  )}
                                </button>
                                {staffAccess.isFullAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteError('');
                                      setDeleteLinkedDriveFile(
                                        Boolean(extractGoogleDriveFileId(app.downloadUrl || ''))
                                      );
                                      setDeleteTargetApp(app);
                                    }}
                                    title="Delete app"
                                    aria-label={`Delete ${app.title}`}
                                    className="p-2 rounded-lg text-slate-500 hover:text-[#D91E18] hover:bg-[#FDECEC] dark:hover:bg-[#D91E18]/15 transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'upload' && (
            <div key="admin-upload" className="space-y-4 animate-page-enter">
              {!cloudConnected && (
                unverifiedFirebaseEmail ? (
                  <div className="rounded-2xl border border-blue-300/80 dark:border-blue-800/70 bg-blue-50 dark:bg-blue-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <Mail className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-blue-950 dark:text-blue-100">
                          Verify your email before publishing
                        </p>
                        <p className="text-xs text-blue-900/85 dark:text-blue-200/85 mt-0.5">
                          Open the verification link sent to {auth?.currentUser?.email || user.email}, then tap Refresh status.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={sendingVerification}
                        onClick={handleResendVerification}
                        className="px-3.5 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60"
                      >
                        {sendingVerification ? 'Sending…' : 'Resend email'}
                      </button>
                      <button
                        type="button"
                        disabled={reloadingAuth}
                        onClick={handleRefreshAuthStatus}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-blue-400/70 text-blue-900 dark:text-blue-100 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/40 disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${reloadingAuth ? 'animate-spin' : ''}`} />
                        {reloadingAuth ? 'Checking…' : 'Refresh status'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                          Sign in to publish live apps
                        </p>
                        <p className="text-xs text-amber-900/85 dark:text-amber-200/85 mt-0.5">
                          Connect with {BOOTSTRAP_ADMIN_EMAIL} or an authorized staff account before tapping Publish APK.
                        </p>
                      </div>
                    </div>
                    {onConnectGoogle && (
                      <button
                        type="button"
                        onClick={onConnectGoogle}
                        className="shrink-0 px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                      >
                        Sign in
                      </button>
                    )}
                  </div>
                )
              )}
              <AdminAppForm
                key={editingApp?.id || 'new'}
                initialApp={editingApp}
                onSubmit={handleSaveApp}
                onCancel={() => {
                  setEditingApp(null);
                  setTab('catalog');
                }}
                defaultAuthor={user.displayName || 'Studio Store'}
              />
            </div>
          )}

          {tab === 'moderation' && (
            <ModerationQueueTab
              apps={apps}
              reviewerUid={user.uid}
              onRefreshStore={onRefresh}
              onNotify={onNotify}
            />
          )}

          {tab === 'storefront' && staffAccess.isFullAdmin && (
            <StorefrontCustomizerTab
              apps={apps}
              storeConfig={storeConfig || DEFAULT_STORE_CONFIG}
              onSaveConfig={(next) => onSaveStoreConfig?.(next)}
              onRefreshStore={onRefresh}
              onNotify={onNotify}
            />
          )}

          {tab === 'offers' && staffAccess.isFullAdmin && (
            <AdminOffersAlertsTab
              apps={apps}
              storeConfig={storeConfig || DEFAULT_STORE_CONFIG}
              onSaveConfig={(next) => onSaveStoreConfig?.(next)}
              onNotify={onNotify}
            />
          )}

          {tab === 'developers' && staffAccess.isFullAdmin && (
            <DeveloperApprovalsTab
              reviewerUid={user.uid}
              onNotify={(msg) => {
                onNotify(msg);
                onDevelopersChanged?.();
              }}
            />
          )}

          {tab === 'users' && staffAccess.isFullAdmin && (
            <AdminUsersTab
              onNotify={onNotify}
              onCountChange={(cnt) => setRegisteredUsersCount(cnt)}
            />
          )}

          {tab === 'analytics' && (
            <AdminAnalyticsPanel apps={apps} hasCloudApps={hasCloudApps} onNotify={onNotify} />
          )}

          {tab === 'sql' && (
            <GitHubSqlExportPanel
              apps={apps}
              isFullAdmin={staffAccess.isFullAdmin}
              onNotify={onNotify}
              onDatabaseChanged={() => {
                void onRefresh();
              }}
            />
          )}

          {tab === 'admins' && staffAccess.isFullAdmin && (
            <div className="space-y-6 max-w-2xl">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#111318] dark:text-white">
                    Administrators &amp; Moderators
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
                    Supreme Owner accounts have unrestricted database and app store access. Remove all extra staff or invite a moderator or administrator by email.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handlePurgeOtherAdmins}
                  disabled={purgingAdmins}
                  className="px-4 py-2 rounded-full border border-[#D91E18]/40 text-xs font-semibold text-[#D91E18] dark:text-[#FF8A85] hover:bg-[#FDECEC] dark:hover:bg-[#D91E18]/15 transition-colors disabled:opacity-60 shrink-0"
                >
                  {purgingAdmins ? 'Purging...' : 'Purge other admins'}
                </button>
              </div>

              {/* Add by Email Form */}
              <form
                onSubmit={handleAddEmailMember}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15181F] p-5 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#D91E18]" />
                  <h3 className="text-sm font-semibold text-[#111318] dark:text-white">
                    Add moderator or administrator
                  </h3>
                </div>

                {teamError && (
                  <p role="alert" className="text-xs font-medium text-[#D91E18] dark:text-[#FF8A85]">
                    {teamError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="member@gmail.com"
                    className="sm:col-span-2 px-4 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100 focus:border-[#D91E18] focus:outline-none"
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as StaffRole)}
                    aria-label="Role"
                    className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100 focus:border-[#D91E18] focus:outline-none"
                  >
                    <option value="moderator">Moderator — Upload &amp; Edit</option>
                    <option value="developer">Developer — Publish &amp; Edit Own Apps</option>
                    <option value="admin">Administrator — Full Access</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="submit"
                    disabled={savingMember}
                    className="px-5 py-2.5 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    {savingMember ? 'Adding...' : 'Add member'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowUidForm((prev) => !prev)}
                    className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    {showUidForm ? 'Hide UID option' : 'Add by UID instead'}
                  </button>
                </div>
              </form>

              {showUidForm && (
                <form
                  onSubmit={handleAddUidMember}
                  className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15181F] p-5 space-y-4"
                >
                  <h3 className="text-sm font-semibold text-[#111318] dark:text-white">
                    Add by Account UID
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={newAdminUid}
                      onChange={(e) => setNewAdminUid(e.target.value)}
                      placeholder="User UID"
                      className="px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100"
                    />
                    <input
                      type="email"
                      required
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      placeholder="Email address"
                      className="px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100"
                    />
                    <select
                      value={newUidRole}
                      onChange={(e) => setNewUidRole(e.target.value as StaffRole)}
                      aria-label="Role"
                      className="px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100"
                    >
                      <option value="moderator">Moderator</option>
                      <option value="developer">Developer</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={savingMember}
                    className="px-4 py-2 rounded-full bg-[#111318] dark:bg-white text-white dark:text-[#111318] text-sm font-semibold hover:opacity-90 disabled:opacity-60"
                  >
                    Save UID access
                  </button>
                </form>
              )}

              {/* Active Team List */}
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#15181F] divide-y divide-slate-100 dark:divide-zinc-800 overflow-hidden">
                {BOOTSTRAP_OWNER_EMAILS.map((ownerEmail) => (
                  <div key={ownerEmail} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                        {ownerEmail}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                        Supreme Owner — Full database &amp; app store access (protected)
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#D91E18] dark:text-[#FF8A85] shrink-0">
                      <Lock className="w-3.5 h-3.5" />
                      Supreme Owner
                    </span>
                  </div>
                ))}

                {loadingTeam ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                    Loading team members...
                  </div>
                ) : (
                  <>
                    {emailMembers.map((member) => {
                      const nextRole: StaffRole =
                        member.role === 'admin'
                          ? 'moderator'
                          : member.role === 'moderator'
                          ? 'developer'
                          : 'admin';
                      return (
                        <div key={member.email} className="p-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-zinc-100 truncate">
                              {member.email}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                              {member.role === 'admin'
                                ? 'Administrator — Full access'
                                : member.role === 'developer'
                                ? 'Developer — Publish own apps'
                                : 'Moderator — Upload & edit access'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleEmailRole(member)}
                              className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
                            >
                              Make {nextRole}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveEmailMember(member.email)}
                              className="p-2 rounded-full text-slate-500 hover:text-[#D91E18] hover:bg-[#FDECEC] dark:hover:bg-[#D91E18]/15 transition-colors"
                              aria-label={`Remove ${member.email}`}
                              title="Remove member"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {uidMembers.map((member) => {
                      const role: StaffRole =
                        member.role === 'moderator'
                          ? 'moderator'
                          : member.role === 'developer'
                          ? 'developer'
                          : 'admin';
                      const nextRole: StaffRole =
                        role === 'admin'
                          ? 'moderator'
                          : role === 'moderator'
                          ? 'developer'
                          : 'admin';
                      return (
                        <div key={member.uid} className="p-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-zinc-100 truncate">
                              {member.email}
                            </p>
                            <p className="text-xs font-mono text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                              UID: {member.uid} ·{' '}
                              {role === 'admin'
                                ? 'Administrator — Full access'
                                : role === 'developer'
                                ? 'Developer — Publish own apps'
                                : 'Moderator — Upload & edit access'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleUidRole(member)}
                              className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
                            >
                              Make {nextRole}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveUidMember(member.uid)}
                              className="p-2 rounded-full text-slate-500 hover:text-[#D91E18] hover:bg-[#FDECEC] dark:hover:bg-[#D91E18]/15 transition-colors"
                              aria-label={`Remove ${member.email}`}
                              title="Remove member"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {emailMembers.length === 0 && uidMembers.length === 0 && (
                      <div className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                        No extra moderators or administrators added yet.
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Publish New Version Modal */}
      {releaseApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setReleaseApp(null)}
        >
          <form
            noValidate
            onSubmit={handlePublishRelease}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#191D25] border border-slate-200 dark:border-zinc-800 shadow-2xl p-6 space-y-4 animate-modal-reveal"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#111318] dark:text-white">
                New release for {releaseApp.title}
              </h3>
              <button
                type="button"
                onClick={() => setReleaseApp(null)}
                aria-label="Close"
                className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {relError && (
              <p className="text-xs text-[#D91E18] dark:text-[#FF8A85]">{relError}</p>
            )}

            <FilePickerButton
              accept={getApkFileAccept()}
              disabled={relScanning || relUploadingHost}
              onFileSelect={handleReleaseFile}
              className="w-full text-left block rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 px-3.5 py-3 text-xs text-slate-600 dark:text-zinc-400 cursor-pointer hover:border-[#D91E18] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span>
                {relScanning
                  ? 'Scanning APK structure, signing block & SHA-256...'
                  : 'Select new APK file to validate, scan & auto-fill size/checksum'}
              </span>
            </FilePickerButton>

            {relFile && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <span className="text-xs font-medium text-emerald-950 dark:text-emerald-200 truncate">
                    {relFile.name} ({formatBytes(relFile.size)})
                  </span>
                  <button
                    type="button"
                    disabled={relUploadingHost || relScanning}
                    onClick={handleUploadReleaseToHost}
                    className="px-3.5 py-1.5 rounded-full bg-[#D91E18] hover:bg-[#B81D18] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition-all active:scale-[0.98]"
                  >
                    {relUploadingHost ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Uploading… {relHostProgress}%
                      </>
                    ) : (
                      <>
                        <CloudUpload className="w-3.5 h-3.5" />
                        Upload to Google Drive
                      </>
                    )}
                  </button>
                </div>
                {relUploadingHost && (
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-emerald-200/80 dark:bg-emerald-950">
                    <div
                      className="h-full rounded-full bg-[#D91E18] transition-all duration-200 relative overflow-hidden"
                      style={{ width: `${Math.max(6, relHostProgress)}%` }}
                    >
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-play-shimmer" />
                    </div>
                  </div>
                )}
              </div>
            )}

            {relHostInfo && (
              <p className="text-[11.5px] font-medium text-emerald-700 dark:text-emerald-400 break-all inline-flex items-center gap-1.5 animate-stagger-in">
                <CheckCircle2 className="w-4 h-4 shrink-0 animate-play-check-pop" />
                <span>{relHostInfo}</span>
              </p>
            )}

            {relScanReport && (
              <div className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-[#0F1115] p-3 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2 font-semibold text-[#111318] dark:text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck
                      className={`w-3.5 h-3.5 ${
                        relScanReport.overallStatus === 'fail'
                          ? 'text-red-600'
                          : relScanReport.overallStatus === 'warn'
                          ? 'text-amber-500'
                          : 'text-emerald-600'
                      }`}
                    />
                    Scan: {relScanReport.signingSchemeLabel}
                  </span>
                  <span className="font-mono text-slate-500">{relScanReport.fileSizeLabel}</span>
                </div>
                {relScanReport.checks.map((chk) => (
                  <div key={chk.id} className="flex items-start gap-1.5 text-slate-600 dark:text-zinc-400">
                    {chk.status === 'pass' ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0 mt-0.5" />
                    ) : chk.status === 'warn' ? (
                      <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-3 h-3 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <span>
                      <strong className="text-[#111318] dark:text-zinc-200">{chk.label}:</strong>{' '}
                      {chk.detail}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                  Version *
                </label>
                <input
                  type="text"
                  required
                  value={relVersion}
                  onChange={(e) => setRelVersion(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                  Release date *
                </label>
                <input
                  type="date"
                  required
                  value={relDate}
                  onChange={(e) => setRelDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                  File name *
                </label>
                <input
                  type="text"
                  required
                  value={relFileName}
                  onChange={(e) => setRelFileName(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                  File size *
                </label>
                <input
                  type="text"
                  required
                  value={relFileSize}
                  onChange={(e) => setRelFileSize(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                Download URL (Google Drive / HTTPS)
              </label>
              <input
                type="text"
                inputMode="url"
                value={relDownloadUrl}
                onChange={(e) => setRelDownloadUrl(e.target.value)}
                placeholder="https://drive.google.com/uc?export=download&id=..."
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100"
              />
              {isHostedStoreUrl(relDownloadUrl) && (
                <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                  {isGoogleDriveUrl(relDownloadUrl)
                    ? 'Google Drive download link ready.'
                    : 'Hosted APK URL ready.'}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                SHA-256 checksum
              </label>
              <input
                type="text"
                value={relSha256}
                onChange={(e) => setRelSha256(e.target.value.trim())}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                Release notes
              </label>
              <textarea
                rows={3}
                value={relNotes}
                onChange={(e) => setRelNotes(e.target.value)}
                placeholder="Summary of improvements, fixes, or new features."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setReleaseApp(null)}
                className="px-4 py-2 text-sm font-medium rounded-full border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={relSaving || relScanning || relUploadingHost}
                className="px-5 py-2 text-sm font-semibold rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white disabled:opacity-60"
              >
                {relSaving ? 'Publishing...' : 'Publish version'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete App Confirmation Modal */}
      {deleteTargetApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!deletingApp) {
              setDeleteTargetApp(null);
              setDeleteLinkedDriveFile(false);
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#191D25] border border-slate-200 dark:border-zinc-800 shadow-2xl p-6 space-y-4 animate-modal-reveal"
          >
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-2xl bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#D91E18] dark:text-[#FF8A85] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-lg font-bold text-[#111318] dark:text-white">
                  Delete {deleteTargetApp.title}?
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                  This permanently deletes the listing, icon and banner images, screenshots, release history, reviews, stats, and linked reports from the store database. This cannot be undone.
                </p>
              </div>
            </div>

            {extractGoogleDriveFileId(deleteTargetApp.downloadUrl || '') && (
              <label className="flex items-start gap-2.5 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-950 dark:text-amber-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteLinkedDriveFile}
                  onChange={(e) => setDeleteLinkedDriveFile(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-amber-400 text-[#D91E18] focus:ring-[#D91E18]"
                />
                <span>
                  Also permanently delete the linked APK file (<strong>{deleteTargetApp.fileName}</strong>) from Google Drive
                </span>
              </label>
            )}

            {deleteError && (
              <p role="alert" className="text-xs text-[#D91E18] dark:text-[#FF8A85]">
                {deleteError}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingApp}
                onClick={() => {
                  setDeleteTargetApp(null);
                  setDeleteLinkedDriveFile(false);
                }}
                className="px-4 py-2 text-sm font-medium rounded-full border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingApp}
                onClick={() => handleDelete(deleteTargetApp)}
                className="px-5 py-2 text-sm font-semibold rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white disabled:opacity-60"
              >
                {deletingApp ? 'Deleting...' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Google Drive File Confirmation Modal */}
      {deleteDriveTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => !deletingDriveFile && setDeleteDriveTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#191D25] border border-slate-200 dark:border-zinc-800 shadow-2xl p-6 space-y-4 animate-modal-reveal"
          >
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-2xl bg-[#FDECEC] dark:bg-[#D91E18]/20 text-[#D91E18] dark:text-[#FF8A85] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-lg font-bold text-[#111318] dark:text-white">
                  Delete from Google Drive?
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                  Are you sure you want to delete <strong className="font-mono">{deleteDriveTarget.name}</strong> ({formatDriveSize(deleteDriveTarget.sizeBytes)}) from your Google Drive <code className="font-mono">StudioStore APKs</code> folder? Any app listing pointing to this file will stop downloading.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingDriveFile}
                onClick={() => setDeleteDriveTarget(null)}
                className="px-4 py-2 text-sm font-medium rounded-full border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingDriveFile}
                onClick={() => handleConfirmDeleteDriveFile(deleteDriveTarget)}
                className="px-5 py-2 text-sm font-semibold rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white disabled:opacity-60"
              >
                {deletingDriveFile ? 'Deleting…' : 'Delete from Drive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
