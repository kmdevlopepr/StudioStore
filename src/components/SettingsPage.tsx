import { useState } from 'react';
import {
  Bell,
  Building2,
  Code2,
  Download,
  ExternalLink,
  Fingerprint,
  Folder,
  Globe,
  Info,
  Laptop,
  LogOut,
  MapPin,
  MessageCircle,
  Moon,
  RefreshCw,
  Shield,
  Sun,
  Trash2,
  User,
  Wifi,
} from 'lucide-react';
import {
  STORE_DEVELOPER_INFO,
  STORE_RELEASE_CHANNEL,
  STORE_RELEASE_DATE,
  STORE_VERSION,
  type DeveloperProfile,
  type DownloadNetworkMode,
  type StoreUser,
  type ThemePreference,
  type UserSettings,
} from '../types.ts';
import { useLanguage } from '../i18n.tsx';
import { supportsDirectoryPicker } from '../utils/settingsStorage.ts';
import { COMMON_COUNTRIES, getCountryLabel } from '../utils/countryAvailability.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface SettingsPageProps {
  settings: UserSettings;
  user: StoreUser | null;
  developerProfile: DeveloperProfile | null;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onChooseFolder: () => Promise<boolean>;
  onClearHistory: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenStoreVersion: () => void;
  onOpenDeveloperPortal: () => void;
  onOpenPortal?: () => void;
  detectedCountry?: string;
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">{label}</p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-[#D91E18]' : 'bg-slate-300 dark:bg-white/20'
        }`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'start-6' : 'start-1'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsPage({
  settings,
  user,
  developerProfile,
  onUpdateSettings,
  onChooseFolder,
  onClearHistory,
  onSignIn,
  onSignOut,
  onOpenStoreVersion,
  onOpenDeveloperPortal,
  onOpenPortal,
  detectedCountry = '',
}: SettingsPageProps) {
  const { lang, setLang, t } = useLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [folderDraft, setFolderDraft] = useState(settings.downloadFolderLabel);
  const [editingFolder, setEditingFolder] = useState(false);
  const canPickFolder = supportsDirectoryPicker();

  const themeOptions: { id: ThemePreference; label: string; icon: typeof Sun }[] = [
    { id: 'light', label: t.lightMode, icon: Sun },
    { id: 'dark', label: t.darkMode, icon: Moon },
    { id: 'system', label: t.systemTheme, icon: Laptop },
  ];

  const devBadgeText =
    developerProfile?.status === 'approved'
      ? 'Approved'
      : developerProfile?.status === 'pending'
      ? 'Pending review'
      : developerProfile?.status === 'rejected'
      ? 'Needs changes'
      : developerProfile?.status === 'revoked'
      ? 'Revoked'
      : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-10">
      <div className="px-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.storeSettings}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Customize language, theme, downloads, notifications, and privacy preferences.
        </p>
      </div>

      {/* Account Card */}
      <section className="rounded-[24px] bg-[#F5F1F1] p-5 dark:bg-[#1B1D23]">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t.accountSection}
        </h2>
        {user ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3.5">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#D91E18] text-base font-bold text-white">
                  {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {user.displayName || 'Studio Store Member'}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenDeveloperPortal}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
              >
                <Code2 className="h-3.5 w-3.5" />
                {t.developerPortal}
                {devBadgeText && (
                  <span className="rounded-full bg-[#FCE8E6] px-1.5 py-0.5 text-[10px] font-bold text-[#B81D18] dark:bg-[#D91E18]/30 dark:text-[#FF8A80]">
                    {devBadgeText}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-300 px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-200/50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t.signOut}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Browsing and downloads stay free without signing in. Sign in to write reviews, earn
              synced Diamonds, or apply as a developer.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-[#D91E18] px-5 text-sm font-semibold text-white transition hover:bg-[#B81D18]"
            >
              {t.signInGoogle}
            </button>
          </div>
        )}
      </section>

      {/* Appearance & Language */}
      <section className="rounded-[24px] bg-[#F5F1F1] p-5 dark:bg-[#1B1D23]">
        <div className="space-y-5">
          <div>
            <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <Sun className="h-3.5 w-3.5" />
              {t.appearance}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = settings.theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ theme: opt.id })}
                    className={`flex h-11 items-center justify-center gap-2 rounded-2xl text-xs font-semibold transition ${
                      active
                        ? 'bg-[#D91E18] text-white'
                        : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-[#23262E] dark:text-slate-200 dark:hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 dark:border-white/10">
            <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <Globe className="h-3.5 w-3.5" />
              {t.languageSection}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`flex h-11 items-center justify-center rounded-2xl text-sm font-semibold transition ${
                  lang === 'en'
                    ? 'bg-[#D91E18] text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-[#23262E] dark:text-slate-200 dark:hover:bg-white/10'
                }`}
              >
                English (LTR)
              </button>
              <button
                type="button"
                onClick={() => setLang('ar')}
                className={`flex h-11 items-center justify-center rounded-2xl text-sm font-semibold transition ${
                  lang === 'ar'
                    ? 'bg-[#D91E18] text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-[#23262E] dark:text-slate-200 dark:hover:bg-white/10'
                }`}
              >
                العربية (RTL)
              </button>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 dark:border-white/10">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <MapPin className="h-3.5 w-3.5" />
                {t.countryRegion}
              </span>
              {detectedCountry && (
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {getCountryLabel(detectedCountry)}
                </span>
              )}
            </div>
            <select
              aria-label={t.countryRegion}
              value={settings.preferredCountry}
              onChange={(e) => onUpdateSettings({ preferredCountry: e.target.value })}
              className="h-11 w-full rounded-2xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 dark:border-white/15 dark:bg-[#23262E] dark:text-white"
            >
              <option value="">
                {t.autoDetectCountry}
                {detectedCountry ? ` (${getCountryLabel(detectedCountry)})` : ''}
              </option>
              {COMMON_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Downloads & Storage */}
      <section className="rounded-[24px] bg-[#F5F1F1] p-5 dark:bg-[#1B1D23]">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          <Folder className="h-3.5 w-3.5" />
          {t.downloadPreferences}
        </div>
        <div className="rounded-2xl bg-white p-3.5 dark:bg-[#23262E]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t.defaultFolder}
              </p>
              {editingFolder ? (
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    value={folderDraft}
                    onChange={(e) => setFolderDraft(e.target.value)}
                    className="h-9 flex-1 rounded-xl border border-slate-300 bg-transparent px-3 font-mono text-xs text-slate-900 dark:border-white/20 dark:text-white"
                    placeholder="Downloads/StudioStore"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = folderDraft.trim() || 'Downloads/StudioStore';
                      onUpdateSettings({ downloadFolderLabel: clean });
                      setEditingFolder(false);
                    }}
                    className="h-9 rounded-full bg-[#D91E18] px-3.5 text-xs font-semibold text-white"
                  >
                    {t.save}
                  </button>
                </div>
              ) : (
                <p className="mt-0.5 truncate font-mono text-sm font-medium text-slate-900 dark:text-white">
                  {settings.downloadFolderLabel}
                </p>
              )}
            </div>
            {!editingFolder && (
              <div className="flex items-center gap-2">
                {canPickFolder && (
                  <button
                    type="button"
                    onClick={async () => {
                      const picked = await onChooseFolder();
                      if (!picked) {
                        setFolderDraft(settings.downloadFolderLabel);
                        setEditingFolder(true);
                      }
                    }}
                    className="inline-flex h-8 items-center rounded-full bg-[#ECE7E7] px-3.5 text-xs font-semibold text-slate-900 hover:bg-[#E2DBDB] dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
                  >
                    Pick folder
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setFolderDraft(settings.downloadFolderLabel);
                    setEditingFolder(true);
                  }}
                  className="inline-flex h-8 items-center rounded-full border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  Edit label
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="mt-2 divide-y divide-slate-200 dark:divide-white/10">
          <ToggleRow
            label="Ask destination before downloading"
            description="Show folder picker when supported by your browser."
            checked={settings.askFolderPerDownload}
            onChange={(val) => onUpdateSettings({ askFolderPerDownload: val })}
          />
          <ToggleRow
            label="Save local download history"
            description="Keep completed APK records listed on the Downloads page."
            checked={settings.saveDownloadHistory}
            onChange={(val) => onUpdateSettings({ saveDownloadHistory: val })}
          />
          <div className="py-3.5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Wifi className="h-4 w-4 text-[#D91E18]" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {t.downloadNetworkTitle}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'ask', label: t.networkAsk },
                  { id: 'wifi_and_data', label: t.networkWifiAndData },
                  { id: 'wifi_only', label: t.networkWifiOnly },
                ] as { id: DownloadNetworkMode; label: string }[]
              ).map((opt) => {
                const active = settings.downloadNetworkMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ downloadNetworkMode: opt.id })}
                    className={`min-h-[42px] px-3 py-2 rounded-2xl text-xs font-semibold transition ${
                      active
                        ? 'bg-[#D91E18] text-white shadow-sm'
                        : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-[#23262E] dark:text-slate-200 dark:hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Notifications & Updates */}
      <section className="rounded-[24px] bg-[#F5F1F1] p-5 dark:bg-[#1B1D23]">
        <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          <Bell className="h-3.5 w-3.5" />
          {t.notificationsSection}
        </div>
        <div className="divide-y divide-slate-200 dark:divide-white/10">
          <ToggleRow
            label="Download notifications"
            description="Show status alerts when downloads start, finish, or fail."
            checked={settings.downloadNotifications}
            onChange={(val) => onUpdateSettings({ downloadNotifications: val })}
          />
          <ToggleRow
            label="Update notifications"
            description="Alert when newer versions are published for saved apps."
            checked={settings.updateNotifications}
            onChange={(val) => onUpdateSettings({ updateNotifications: val })}
          />
          <ToggleRow
            label="Automatic update checks"
            description="Check the catalog for updates automatically on launch."
            checked={settings.autoUpdateCheck}
            onChange={(val) => onUpdateSettings({ autoUpdateCheck: val })}
          />
          <ToggleRow
            label="Automatically update installed apps"
            description="Download and install updates automatically in the Android app when new versions are published."
            checked={settings.autoInstallUpdates}
            onChange={(val) => onUpdateSettings({ autoInstallUpdates: val })}
          />
          <ToggleRow
            label="Auto-open app after install"
            description="Show a 5-second countdown after installing so you can open the app automatically or tap Stop."
            checked={settings.autoOpenAfterInstall}
            onChange={(val) => onUpdateSettings({ autoOpenAfterInstall: val })}
          />
          <ToggleRow
            label={t.backgroundAccess}
            description={t.backgroundAccessDesc}
            checked={settings.backgroundKeepAlive}
            onChange={(val) => onUpdateSettings({ backgroundKeepAlive: val })}
          />
        </div>
      </section>

      {/* Privacy & Data */}
      <section className="rounded-[24px] bg-[#F5F1F1] p-5 dark:bg-[#1B1D23]">
        <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          <Shield className="h-3.5 w-3.5" />
          {t.privacySection}
        </div>
        <div className="divide-y divide-slate-200 dark:divide-white/10">
          <div className="space-y-1.5 py-1">
            <ToggleRow
              label="Require fingerprint before downloading"
              description="Ask for device fingerprint or screen lock before downloading apps. Buying content with Diamonds always requires fingerprint verification."
              checked={settings.requireFingerprintBeforeDownload}
              onChange={(val) => onUpdateSettings({ requireFingerprintBeforeDownload: val })}
            />
            <p className="flex items-center gap-1.5 pb-2 text-[11px] font-medium text-[#B81D18] dark:text-[#FF8A85]">
              <Fingerprint className="h-3.5 w-3.5 shrink-0" />
              <span>Diamond purchases always require fingerprint verification.</span>
            </p>
          </div>
          <ToggleRow
            label="Share anonymous usage metrics"
            description="Disabled by default. Helps improve store performance."
            checked={settings.anonymousUsageMetrics}
            onChange={(val) => onUpdateSettings({ anonymousUsageMetrics: val })}
          />
          <div className="flex items-center justify-between gap-4 pt-3">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Clear download history
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Removes local Studio Store download records only.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-rose-300 px-3.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-3 text-xs font-semibold">
            <a
              href="./privacy.html"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#B81D18] hover:underline dark:text-[#FF8A80]"
            >
              Privacy Policy
            </a>
            <a
              href="./terms.html"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#B81D18] hover:underline dark:text-[#FF8A80]"
            >
              Terms of Service
            </a>
          </div>
        </div>
      </section>

      {/* Store Version */}
      <section className="rounded-[24px] bg-[#F5F1F1] p-5 dark:bg-[#1B1D23]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#B81D18] dark:bg-[#23262E] dark:text-[#FF8A80]">
              <Info className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Studio Store v{STORE_VERSION} · {STORE_RELEASE_CHANNEL}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Released {STORE_RELEASE_DATE}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={() => install()}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D91E18] px-4 text-xs font-semibold text-white transition hover:bg-[#B81D18]"
              >
                <Download className="h-3.5 w-3.5" />
                {t.installStoreApp}
              </button>
            )}
            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIosGuide(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D91E18] px-4 text-xs font-semibold text-white transition hover:bg-[#B81D18]"
              >
                <Download className="h-3.5 w-3.5" />
                {t.installOnIos}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenStoreVersion}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Check for updates
            </button>
            {onOpenPortal && (
              <button
                type="button"
                onClick={onOpenPortal}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
              >
                <Globe className="h-3.5 w-3.5 text-[#D91E18]" />
                Web Portal &amp; APK
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Company & Developer Contact */}
      <section className="rounded-[24px] bg-[#F5F1F1] p-5 dark:bg-[#1B1D23] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FCE8E6] text-[#B81D18] dark:bg-[#D91E18]/20 dark:text-[#FF8A85]">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'المطوّر والشركة' : 'Company & Developer'}
              </p>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white truncate">
                {STORE_DEVELOPER_INFO.company}
              </h3>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 dark:bg-[#23262E] dark:text-slate-100">
            <User className="h-3.5 w-3.5 text-[#D91E18] dark:text-[#FF8A85]" />
            <span>{STORE_DEVELOPER_INFO.developer}</span>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {lang === 'ar'
            ? 'تم تصميم وتطوير متجر ستوديو ستور بواسطة KM TECHNOLOGIES بإشراف خالد مقداد. للدعم الفني أو الشراكات تواصل معنا مباشرة:'
            : 'Built and maintained by KM TECHNOLOGIES (Developer: Khaled Mokdad). Reach out directly for technical support, app publishing inquiries, or business partnerships:'}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            href={STORE_DEVELOPER_INFO.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3.5 text-slate-900 transition hover:bg-emerald-50 dark:bg-[#23262E] dark:text-white dark:hover:bg-emerald-950/30 border border-transparent hover:border-emerald-500/40"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <MessageCircle className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  WhatsApp
                </p>
                <p className="truncate font-mono text-xs font-bold">
                  {STORE_DEVELOPER_INFO.whatsappDisplay}
                </p>
              </div>
            </div>
            <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
          </a>

          <a
            href={STORE_DEVELOPER_INFO.facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3.5 text-slate-900 transition hover:bg-blue-50 dark:bg-[#23262E] dark:text-white dark:hover:bg-blue-950/30 border border-transparent hover:border-blue-500/40"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1877F2] text-white">
                <Globe className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Facebook
                </p>
                <p className="truncate text-xs font-bold">
                  {STORE_DEVELOPER_INFO.company}
                </p>
              </div>
            </div>
            <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
          </a>
        </div>
      </section>

      {showIosGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-[24px] bg-white p-6 shadow-2xl dark:bg-[#1B1D23]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t.installOnIos}
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              1. Tap the <strong>Share</strong> button in Safari.
              <br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-5 h-10 w-full rounded-full bg-[#D91E18] text-sm font-semibold text-white"
            >
              {t.close}
            </button>
          </div>
        </div>
      )}

      {confirmClear && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          onClick={() => setConfirmClear(false)}
        >
          <div
            className="w-full max-w-md rounded-[24px] bg-white p-6 shadow-2xl dark:bg-[#1B1D23]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Clear local download history?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Your saved files on device storage will not be deleted.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearHistory();
                  setConfirmClear(false);
                }}
                className="inline-flex h-10 items-center rounded-full bg-[#D91E18] px-5 text-sm font-semibold text-white hover:bg-[#B81D18]"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
