import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  Code2,
  Database,
  Eye,
  EyeOff,
  Flag,
  FolderPlus,
  LayoutGrid,
  Lock,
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
import { getReadableErrorMessage } from '../utils/errors.ts';
import {
  APP_STATUS_LABELS,
  BOOTSTRAP_ADMIN_EMAIL,
  CATEGORY_LABELS,
  DEFAULT_STORE_CONFIG,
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
  deleteDefaultApps,
  deleteDraftApps,
  deleteStoreApp,
  fetchAdminEmails,
  fetchAdmins,
  hideSingleDefaultApp,
  importSampleCatalog,
  publishNewRelease,
  removeAdminEmailRecord,
  removeAdminRecord,
  restoreDefaultApps,
  saveApp,
  toggleAppStatus,
  updateAdminEmailRole,
  updateAdminRole,
} from '../services/storeService.ts';
import { formatBytes } from '../utils/sqlExport.ts';
import { validateAndScanApkFile, type ApkScanReport } from '../utils/apkValidator.ts';
import { getApkFileAccept } from '../utils/mobileFilePicker.ts';
import { AdminAppForm } from './AdminAppForm.tsx';
import { AdminAnalyticsPanel } from './AdminAnalyticsPanel.tsx';
import { GitHubSqlExportPanel } from './GitHubSqlExportPanel.tsx';
import { AppIconTile } from './AppIconTile.tsx';
import {
  AdminOffersAlertsTab,
  DeveloperApprovalsTab,
  ModerationQueueTab,
  StorefrontCustomizerTab,
} from './AdminGovernanceTabs.tsx';

export type AdminTab =
  | 'catalog'
  | 'upload'
  | 'storefront'
  | 'offers'
  | 'moderation'
  | 'developers'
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
  initialTab = 'catalog',
  initialEditApp = null,
  initialReleaseApp = null,
  onClearInitialIntent,
}: AdminStudioProps) {
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [editingApp, setEditingApp] = useState<StoreApp | null>(initialEditApp);
  const [releaseApp, setReleaseApp] = useState<StoreApp | null>(initialReleaseApp);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | 'apps' | 'tools' | 'games'>('all');
  const [deleteTargetApp, setDeleteTargetApp] = useState<StoreApp | null>(null);
  const [deletingApp, setDeletingApp] = useState(false);
  const [deletingDrafts, setDeletingDrafts] = useState(false);
  const [clearingDefaults, setClearingDefaults] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [importing, setImporting] = useState(false);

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

  useEffect(() => {
    if (initialEditApp) {
      setEditingApp(initialEditApp);
      setTab('upload');
      onClearInitialIntent();
    } else if (initialReleaseApp) {
      openReleaseDialog(initialReleaseApp);
      onClearInitialIntent();
    }
  }, [initialEditApp, initialReleaseApp, onClearInitialIntent]);

  const loadTeam = async () => {
    setLoadingTeam(true);
    try {
      const [emails, uids] = await Promise.all([fetchAdminEmails(), fetchAdmins()]);
      setEmailMembers(emails.sort((a, b) => a.email.localeCompare(b.email)));
      setUidMembers(uids.sort((a, b) => a.email.localeCompare(b.email)));
    } catch {
      setEmailMembers([]);
      setUidMembers([]);
    } finally {
      setLoadingTeam(false);
    }
  };

  useEffect(() => {
    if (staffAccess.isFullAdmin && tab === 'admins') {
      loadTeam();
    }
  }, [staffAccess.isFullAdmin, tab]);

  useEffect(() => {
    if (!staffAccess.isFullAdmin && tab === 'admins') {
      setTab('catalog');
    }
  }, [staffAccess.isFullAdmin, tab]);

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
  };

  if (!staffAccess.isStaff) {
    return null;
  }

  const handleSaveApp = async (input: AppFormInput, isEditing: boolean) => {
    const isPersistedEdit = isEditing && !editingApp?.isSamplePreview;
    await saveApp(input, user, isPersistedEdit);
    await onRefresh();
    setEditingApp(null);
    setTab('catalog');
    onNotify(
      isPersistedEdit
        ? `Saved changes to ${input.title}.`
        : `Published ${input.title} v${input.currentVersion}.`
    );
  };

  const handleImportSample = async () => {
    setImporting(true);
    try {
      await importSampleCatalog(user);
      await onRefresh();
      onNotify('Starter catalog imported into your database.');
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not import starter catalog.'));
    } finally {
      setImporting(false);
    }
  };

  const handleDeleteDrafts = async () => {
    const draftCount = apps.filter((a) => a.status === 'draft' || a.status === 'unpublished').length;
    if (draftCount === 0) {
      onNotify('No draft apps found.');
      return;
    }
    setDeletingDrafts(true);
    try {
      const deleted = await deleteDraftApps();
      await onRefresh();
      onNotify(`Deleted ${deleted} draft and unpublished app(s).`);
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not delete draft apps.'));
    } finally {
      setDeletingDrafts(false);
    }
  };

  const handleClearDefaultApps = async () => {
    setClearingDefaults(true);
    try {
      await deleteDefaultApps(storeConfig || DEFAULT_STORE_CONFIG);
      await onRefresh();
      onNotify('Cleared all default starter apps from the store catalog.');
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not clear default apps.'));
    } finally {
      setClearingDefaults(false);
    }
  };

  const handleRestoreDefaultApps = async () => {
    setClearingDefaults(true);
    try {
      await restoreDefaultApps(storeConfig || DEFAULT_STORE_CONFIG);
      await onRefresh();
      onNotify('Restored default starter apps to the store catalog.');
    } catch (err) {
      onNotify(getReadableErrorMessage(err, 'Could not restore default apps.'));
    } finally {
      setClearingDefaults(false);
    }
  };

  const handleToggleStatus = async (app: StoreApp) => {
    if (app.isSamplePreview) return;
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

  const handleDelete = async (app: StoreApp) => {
    if (app.isSamplePreview || !staffAccess.isFullAdmin) return;
    setDeletingApp(true);
    setDeleteError('');
    try {
      await deleteStoreApp(app.id);
      setDeleteTargetApp(null);
      await onRefresh();
      onNotify(`Deleted ${app.title} and all release records.`);
    } catch (err) {
      setDeleteError(getReadableErrorMessage(err, 'Could not delete app.'));
    } finally {
      setDeletingApp(false);
    }
  };

  const handleReleaseFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRelError('');
    setRelScanReport(null);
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
      e.target.value = '';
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
          downloadUrl: relDownloadUrl,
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

  const sidebarItems: { id: AdminTab; label: string; icon: typeof LayoutGrid }[] = [
    { id: 'catalog', label: 'Catalog', icon: LayoutGrid },
    { id: 'upload', label: editingApp ? 'Edit App' : 'Upload App', icon: FolderPlus },
    { id: 'moderation', label: 'Moderation', icon: Flag },
    ...(staffAccess.isFullAdmin
      ? [
          { id: 'storefront' as AdminTab, label: 'Storefront', icon: Palette },
          { id: 'offers' as AdminTab, label: 'Offers & Alerts', icon: Bell },
          { id: 'developers' as AdminTab, label: 'Developers', icon: Code2 },
        ]
      : []),
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'sql', label: 'SQL & GitHub', icon: Database },
    ...(staffAccess.isFullAdmin
      ? [{ id: 'admins' as AdminTab, label: 'Team & Roles', icon: Users }]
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
                  ? 'Owner Panel'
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
                ? 'Full access'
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
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#D91E18] text-white'
                      : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Internal Staff-Only Metrics */}
          <dl className="hidden lg:block pt-6 border-t border-slate-200 dark:border-zinc-800 space-y-3 text-sm">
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
            <div className="space-y-6">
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

                  {!storeConfig?.hideDefaultCatalog ? (
                    <button
                      type="button"
                      disabled={clearingDefaults}
                      onClick={handleClearDefaultApps}
                      className="px-4 py-2 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#191D25] text-slate-700 dark:text-zinc-200 text-xs sm:text-sm font-medium hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50 whitespace-nowrap inline-flex items-center gap-1.5"
                      title="Clear starter preview apps from theme"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-slate-500" />
                      {clearingDefaults ? 'Clearing…' : 'Clear default theme apps'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={clearingDefaults}
                      onClick={handleRestoreDefaultApps}
                      className="px-4 py-2 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#191D25] text-slate-700 dark:text-zinc-200 text-xs sm:text-sm font-medium hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50 whitespace-nowrap inline-flex items-center gap-1.5"
                      title="Restore starter showcase apps"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                      {clearingDefaults ? 'Restoring…' : 'Restore default apps'}
                    </button>
                  )}

                  {!hasCloudApps && !storeConfig?.hideDefaultCatalog && (
                    <button
                      type="button"
                      disabled={importing}
                      onClick={handleImportSample}
                      className="px-4 py-2 rounded-full border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#191D25] text-sm font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-60 whitespace-nowrap"
                    >
                      {importing ? 'Importing...' : 'Load starter catalog'}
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

              {!hasCloudApps && (
                <div className="rounded-2xl border border-[#FDECEC] dark:border-[#D91E18]/30 bg-[#FDECEC]/40 dark:bg-[#D91E18]/10 p-5">
                  <p className="text-sm font-semibold text-[#111318] dark:text-white">
                    Showing starter preview items
                  </p>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1">
                    Upload your first Android app, tool, or game above — or click &ldquo;Load starter catalog&rdquo; to copy starter items into your live database.
                  </p>
                </div>
              )}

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
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Downloads</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                      {filteredApps.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 px-4 text-center text-sm text-slate-500 dark:text-zinc-400">
                            No items match your search.
                          </td>
                        </tr>
                      ) : (
                        filteredApps.map((app) => (
                          <tr
                            key={app.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40 transition-colors"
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
                                  <p className="font-semibold text-sm text-[#111318] dark:text-white truncate max-w-[180px]">
                                    {app.title}
                                  </p>
                                  {app.packageName && (
                                    <p className="text-[10.5px] font-mono text-slate-400 truncate max-w-[180px]">
                                      {app.packageName}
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
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                  app.isSamplePreview
                                    ? 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                                    : app.status === 'published'
                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : app.status === 'pending_review'
                                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                                    : app.status === 'unpublished'
                                    ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                    : 'bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-300'
                                }`}
                              >
                                {app.isSamplePreview ? 'Preview' : APP_STATUS_LABELS[app.status]}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-zinc-300 whitespace-nowrap">
                              {app.downloadCount.toLocaleString()}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {app.isSamplePreview ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingApp(app);
                                      setTab('upload');
                                    }}
                                    title="Edit and publish to store"
                                    aria-label={`Edit ${app.title}`}
                                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-zinc-300 hover:text-[#D91E18] hover:bg-[#FDECEC] dark:hover:bg-[#D91E18]/15 inline-flex items-center gap-1 transition-colors"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await hideSingleDefaultApp(app.id, storeConfig || DEFAULT_STORE_CONFIG);
                                      await onRefresh();
                                      onNotify(`Deleted preview app "${app.title}".`);
                                    }}
                                    title="Delete default app from theme"
                                    aria-label={`Delete default app ${app.title}`}
                                    className="p-2 rounded-lg text-slate-500 hover:text-[#D91E18] hover:bg-[#FDECEC] dark:hover:bg-[#D91E18]/15 transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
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
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'upload' && (
            <AdminAppForm
              key={`${editingApp?.id || 'new'}-${editingApp?.isSamplePreview ? 'preview' : 'live'}`}
              initialApp={editingApp}
              onSubmit={handleSaveApp}
              onCancel={() => {
                setEditingApp(null);
                setTab('catalog');
              }}
              defaultAuthor={user.displayName || 'Studio Store'}
            />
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
              onNotify={onNotify}
            />
          )}

          {tab === 'analytics' && (
            <AdminAnalyticsPanel apps={apps} hasCloudApps={hasCloudApps} />
          )}

          {tab === 'sql' && (
            <GitHubSqlExportPanel
              apps={apps}
              onNotify={onNotify}
              onDatabaseChanged={() => {
                void onRefresh();
              }}
            />
          )}

          {tab === 'admins' && staffAccess.isFullAdmin && (
            <div className="space-y-6 max-w-2xl">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#111318] dark:text-white">
                  Administrators &amp; Moderators
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
                  Add people by email. <strong>Moderators</strong> can upload, edit, and release apps. <strong>Administrators</strong> can also delete apps, export SQLite, and manage the team.
                </p>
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
                <div className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {BOOTSTRAP_ADMIN_EMAIL}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      Primary store owner (protected)
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#D91E18] dark:text-[#FF8A85] shrink-0">
                    <Lock className="w-3.5 h-3.5" />
                    Owner
                  </span>
                </div>

                {loadingTeam ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                    Loading team members...
                  </div>
                ) : (
                  <>
                    {emailMembers.map((member) => (
                      <div key={member.email} className="p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-zinc-100 truncate">
                            {member.email}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            {member.role === 'admin'
                              ? 'Administrator — Full access'
                              : 'Moderator — Upload & edit access'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleEmailRole(member)}
                            className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
                          >
                            Make {member.role === 'admin' ? 'moderator' : 'admin'}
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
                    ))}

                    {uidMembers.map((member) => {
                      const role: StaffRole = member.role === 'moderator' ? 'moderator' : 'admin';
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
                                : 'Moderator — Upload & edit access'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleUidRole(member)}
                              className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
                            >
                              Make {role === 'admin' ? 'moderator' : 'admin'}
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

            <label className="relative overflow-hidden block rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 px-3.5 py-3 text-xs text-slate-600 dark:text-zinc-400 cursor-pointer hover:border-[#D91E18]">
              <span>
                {relScanning
                  ? 'Scanning APK structure, signing block & SHA-256...'
                  : 'Select new APK file to validate, scan & auto-fill size/checksum'}
              </span>
              <input
                type="file"
                accept={getApkFileAccept()}
                disabled={relScanning}
                onChange={handleReleaseFile}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 disabled:cursor-not-allowed"
              />
            </label>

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
                Download URL (GitHub Release / HTTPS)
              </label>
              <input
                type="text"
                inputMode="url"
                value={relDownloadUrl}
                onChange={(e) => setRelDownloadUrl(e.target.value)}
                placeholder="https://github.com/user/repo/releases/download/..."
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#0F1115] text-slate-900 dark:text-zinc-100"
              />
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
                disabled={relSaving || relScanning}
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
          onClick={() => !deletingApp && setDeleteTargetApp(null)}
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
                  This permanently deletes the listing and all older release records from the store database. This cannot be undone.
                </p>
              </div>
            </div>

            {deleteError && (
              <p role="alert" className="text-xs text-[#D91E18] dark:text-[#FF8A85]">
                {deleteError}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingApp}
                onClick={() => setDeleteTargetApp(null)}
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
    </div>
  );
}
