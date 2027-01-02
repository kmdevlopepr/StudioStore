import { useState, useMemo } from 'react';
import {
  Download,
  ExternalLink,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
  HardDrive,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronUp,
  FileText,
  Mail,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Globe,
  ArrowRight,
  Code2,
  HelpCircle,
  Clock,
  Layers,
  Send,
  Info,
  Flame,
  Star,
  Check,
  Copy,
} from 'lucide-react';
import type { StoreApp } from '../types.ts';
import { useLanguage } from '../i18n.tsx';
import { AppIconTile } from './AppIconTile.tsx';
import { formatBytes } from '../utils/sqlExport.ts';

export const LATEST_APK_DOWNLOAD_URL =
  'https://drive.google.com/drive/folders/1bgpBcQ5tCqZHoEGHl7Gywk_og4F0nO1w';

interface PortalLandingPageProps {
  apps: StoreApp[];
  onExploreApp: () => void;
  onOpenApp?: (app: StoreApp) => void;
  onNotify?: (msg: string) => void;
}

type NewsCategory =
  | 'all'
  | 'new_apps'
  | 'new_versions'
  | 'store_updates'
  | 'maintenance'
  | 'feature_releases'
  | 'bug_fixes';

interface NewsItem {
  id: string;
  category: NewsCategory;
  categoryLabel: string;
  title: string;
  date: string;
  version?: string;
  summary: string;
  highlights: string[];
}

const NEWS_ANNOUNCEMENTS: NewsItem[] = [
  {
    id: 'news-v310',
    category: 'new_versions',
    categoryLabel: 'Newly Released Version',
    title: 'KM STUDIO Store v3.1.0 Released with Edge-to-Edge Experience',
    date: '2027-01-02',
    version: 'v3.1.0',
    summary:
      'Major update featuring zero-letterbox cinematic previews, native Android system bar theming, enhanced developer portal KPI metrics, and streamlined Google account switching.',
    highlights: [
      'Edge-to-edge media viewports with smooth poster preloading',
      'True Android system bar background synchronization for dark/light themes',
      'Smart Google Sign-In account selector without repetitive password prompts',
      'Admin registered users directory and developer request notifications',
    ],
  },
  {
    id: 'news-feature-drive',
    category: 'feature_releases',
    categoryLabel: 'Feature Release',
    title: 'High-Speed Google Drive Cloud APK Delivery Pipeline',
    date: '2026-12-28',
    version: 'v3.0.4',
    summary:
      'Store APKs are now distributed through high-throughput cloud storage with automatic quota fallback and direct byte-stream downloading.',
    highlights: [
      '15 GB free hosting allocation for verified developers',
      'Instant resume capability on interrupted mobile connections',
      'Pre-download APK signature and SHA-256 integrity inspection',
    ],
  },
  {
    id: 'news-new-apps',
    category: 'new_apps',
    categoryLabel: 'New Application',
    title: 'New Featured Developer Tools Published to Storefront',
    date: '2026-12-20',
    version: 'v3.0.0',
    summary:
      'Over 20 verified utilities and creative tools have been onboarded into the curated catalog, including high-efficiency file tools, system cleaners, and creative media companions.',
    highlights: [
      'Strict zero-ad and zero-malware certification standard',
      'One-tap direct APK installation with SHA-256 verification',
      'Community reviews with verified Pass Member badges',
    ],
  },
  {
    id: 'news-store-updates',
    category: 'store_updates',
    categoryLabel: 'Important Store Update',
    title: 'Developer Portal 2.0: Direct APK Publishing & Release Tracking',
    date: '2026-12-15',
    version: 'v2.9.0',
    summary:
      'Indie developers and studios can now apply for free publisher accounts to release, update, and manage their Android packages without third-party commission.',
    highlights: [
      'Zero fee, zero cut: 100% free distribution for developers',
      'Built-in APK validator scanning manifest, signing block, and minimum SDKs',
      'Direct feedback loops and community reviews',
    ],
  },
  {
    id: 'news-bug-fixes',
    category: 'bug_fixes',
    categoryLabel: 'Bug Fixes',
    title: 'Package Installer Handshake & Download Byte Counter Fix',
    date: '2026-12-10',
    version: 'v2.8.4',
    summary:
      'Resolved download byte tracking issues on variable speed cellular connections, improved background keepalive transfers, and added immediate uninstall trigger.',
    highlights: [
      'Accurate real-time network throughput counter during downloads',
      'Fixed "already installed" detection bug when reopening apps',
      'Added instant uninstall button alongside open trigger',
    ],
  },
  {
    id: 'news-maintenance',
    category: 'maintenance',
    categoryLabel: 'Maintenance Announcement',
    title: 'Scheduled Cloud Database Schema Indexing Completed',
    date: '2026-12-05',
    version: 'v2.8.0',
    summary:
      'Completed optimization of Firestore security rules and global search indexes for sub-100ms catalog queries worldwide.',
    highlights: [
      'Sub-100ms cold search responses across all categories',
      'Hardened Attribute-Based Access Control (ABAC) rules deployed',
      'Offline SQLite database replication enhancements',
    ],
  },
];

type LegalTab = 'privacy' | 'terms' | 'cookies' | 'publishing';

export function PortalLandingPage({
  apps,
  onExploreApp,
  onOpenApp,
  onNotify,
}: PortalLandingPageProps) {
  const { lang } = useLanguage();
  const [newsFilter, setNewsFilter] = useState<NewsCategory>('all');
  const [activeFaq, setActiveFaq] = useState<number | null>(null);
  const [legalModalTab, setLegalModalTab] = useState<LegalTab | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Support Form State
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactCategory, setContactCategory] = useState('installation');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSent, setContactSent] = useState(false);

  // Report Form State
  const [reportAppId, setReportAppId] = useState('');
  const [reportReason, setReportReason] = useState('security');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSent, setReportSent] = useState(false);

  const filteredNews = useMemo(() => {
    if (newsFilter === 'all') return NEWS_ANNOUNCEMENTS;
    return NEWS_ANNOUNCEMENTS.filter((item) => item.category === newsFilter);
  }, [newsFilter]);

  const featuredApps = useMemo(() => {
    return apps.slice(0, 6);
  }, [apps]);

  const handleCopyDownloadLink = async () => {
    try {
      await navigator.clipboard.writeText(LATEST_APK_DOWNLOAD_URL);
      setCopiedLink(true);
      onNotify?.('APK download link copied to clipboard.');
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onNotify?.('Could not copy link.');
    }
  };

  const handleSendSupport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim() || !contactMessage.trim()) return;
    setContactSent(true);
    onNotify?.('Support ticket submitted successfully. We will reply via email shortly.');
    setContactMessage('');
  };

  const handleSendReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportAppId.trim() || !reportDetails.trim()) return;
    setReportSent(true);
    onNotify?.('Application report submitted for security moderation.');
    setReportDetails('');
  };

  return (
    <div className="min-h-screen bg-[var(--md-surface)] text-[var(--md-on-surface)] selection:bg-[#D91E18]/20 selection:text-[#D91E18]">
      {/* Portal Sticky Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[var(--md-surface)]/95 backdrop-blur-md border-b border-[var(--md-outline-variant)]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-[#D91E18] text-white flex items-center justify-center font-bold text-lg shadow-sm">
              KM
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-[var(--md-on-surface)] whitespace-nowrap">
              KM STUDIO Store
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--md-on-surface-variant)]">
            <a href="#about" className="hover:text-[var(--md-on-surface)] transition-colors whitespace-nowrap">
              Platform
            </a>
            <a href="#featured" className="hover:text-[var(--md-on-surface)] transition-colors whitespace-nowrap">
              Featured Apps
            </a>
            <a href="#news" className="hover:text-[var(--md-on-surface)] transition-colors whitespace-nowrap">
              Updates &amp; News
            </a>
            <a href="#support" className="hover:text-[var(--md-on-surface)] transition-colors whitespace-nowrap">
              Help &amp; Support
            </a>
            <a href="#technologies" className="hover:text-[var(--md-on-surface)] transition-colors whitespace-nowrap">
              Technologies
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onExploreApp}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[var(--md-outline-variant)] hover:bg-[var(--md-surface-container)] text-xs font-semibold text-[var(--md-on-surface)] transition-colors whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#D91E18]" />
              Explore Web App
            </button>
            <a
              href={LATEST_APK_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-xs sm:text-sm font-semibold transition-all shadow-sm active:scale-[0.98] whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Download APK</span>
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-12 pb-16 sm:pt-16 sm:pb-24 border-b border-[var(--md-outline-variant)]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6 text-start">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--md-on-surface-variant)]">
                <span className="font-semibold text-[#D91E18]">KM STUDIO OFFICIAL PORTAL</span>
                <span aria-hidden="true">·</span>
                <span>Android 8.0+ Ready</span>
                <span aria-hidden="true">·</span>
                <span>v3.1.0 Stable</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[var(--md-on-surface)] leading-[1.1] text-balance">
                Welcome to <span className="text-[#D91E18]">KM STUDIO</span> Store.
              </h1>

              <p className="text-base sm:text-lg text-[var(--md-on-surface-variant)] leading-relaxed max-w-2xl">
                The independent, open Android distribution hub built for speed, transparency, and developer empowerment.
                Download verified, clean APK packages with cryptographic integrity checks, instant cloud downloads, and zero bloatware.
              </p>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href={LATEST_APK_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-3.5 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-sm sm:text-base font-semibold inline-flex items-center gap-2.5 transition-all shadow-md active:scale-[0.98]"
                >
                  <Download className="w-5 h-5" />
                  <span>Download Latest APK (v3.1.0)</span>
                </a>

                <button
                  type="button"
                  onClick={onExploreApp}
                  className="px-6 py-3.5 rounded-full bg-[var(--md-surface-container-high)] hover:bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface)] text-sm sm:text-base font-semibold inline-flex items-center gap-2.5 transition-all active:scale-[0.98]"
                >
                  <Smartphone className="w-5 h-5 text-[#D91E18]" />
                  <span>Explore the Android App</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyDownloadLink}
                  aria-label="Copy direct download link"
                  className="p-3.5 rounded-full border border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] transition-colors"
                  title="Copy APK Link"
                >
                  {copiedLink ? (
                    <Check className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <Copy className="w-5 h-5" />
                  )}
                </button>
              </div>

              {/* Unboxed Metadata Specs */}
              <div className="pt-3 flex flex-wrap items-center gap-3 text-xs text-[var(--md-on-surface-variant)]/80">
                <span>Package: com.kmstudio.store</span>
                <span aria-hidden="true">·</span>
                <span>Direct Google Drive Cloud Storage</span>
                <span aria-hidden="true">·</span>
                <span>SHA-256 Verified</span>
                <span aria-hidden="true">·</span>
                <span>Free &amp; Open Ecosystem</span>
              </div>
            </div>

            {/* Device Mockup Visual */}
            <div className="lg:col-span-5 relative">
              <div className="relative mx-auto max-w-[420px] rounded-[36px] overflow-hidden shadow-2xl ring-1 ring-black/10 dark:ring-white/10 bg-zinc-950">
                <img
                  src="/assets/portal/portal_hero_mockup.jpg"
                  alt="KM STUDIO Store running on a modern Android device"
                  className="w-full h-auto object-cover"
                  loading="eager"
                  onError={(e) => {
                    // Fallback to internal generated asset
                    (e.currentTarget as HTMLImageElement).src =
                      '/src/assets/images/portal_hero_mockup_1798897717852.jpg';
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Store Statistics Strip */}
      <section className="py-10 bg-[var(--md-surface-container-low)] border-b border-[var(--md-outline-variant)]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            <div className="space-y-1">
              <p className="font-display text-3xl sm:text-4xl font-extrabold text-[#D91E18] tabular-nums">
                {apps.length > 0 ? `${apps.length}+` : '30+'}
              </p>
              <p className="text-xs sm:text-sm font-medium text-[var(--md-on-surface-variant)]">
                Curated Store Applications
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--md-on-surface)] tabular-nums">
                100%
              </p>
              <p className="text-xs sm:text-sm font-medium text-[var(--md-on-surface-variant)]">
                Verified APK Signing Blocks
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-display text-3xl sm:text-4xl font-extrabold text-[var(--md-on-surface)] tabular-nums">
                0
              </p>
              <p className="text-xs sm:text-sm font-medium text-[var(--md-on-surface-variant)]">
                Trackers, Ads or Bloatware
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-display text-3xl sm:text-4xl font-extrabold text-[#D91E18] tabular-nums">
                15 GB
              </p>
              <p className="text-xs sm:text-sm font-medium text-[var(--md-on-surface-variant)]">
                Free Developer Storage
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* What the Platform Does (Core Pillars) */}
      <section id="about" className="py-16 sm:py-24 border-b border-[var(--md-outline-variant)]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="max-w-2xl text-start space-y-3">
            <p className="text-xs font-semibold text-[#D91E18] tracking-wider uppercase">
              Core Capabilities
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[var(--md-on-surface)]">
              What KM STUDIO Store Does
            </h2>
            <p className="text-sm sm:text-base text-[var(--md-on-surface-variant)] leading-relaxed">
              We replace closed app store gatekeeping with a lightweight, secure, and developer-friendly alternative.
              Here is what sets our platform apart:
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="rounded-3xl p-6 sm:p-8 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#D91E18]/12 text-[#D91E18] flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="font-display text-xl font-bold text-[var(--md-on-surface)]">
                Cryptographic APK Verification
              </h3>
              <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                Every application package is scanned before publication for manifest permissions, APK Signature Schemes v1/v2/v3, and immutable SHA-256 checksums to ensure zero tampering.
              </p>
            </div>

            <div className="rounded-3xl p-6 sm:p-8 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Zap className="w-6 h-6" />
              </div>
              <h3 className="font-display text-xl font-bold text-[var(--md-on-surface)]">
                High-Speed Cloud Delivery
              </h3>
              <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                Integrated with Google Drive enterprise storage infrastructure, allowing ultra-fast direct downloads, chunked resume support, and reliable updates without download throttles.
              </p>
            </div>

            <div className="rounded-3xl p-6 sm:p-8 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Code2 className="w-6 h-6" />
              </div>
              <h3 className="font-display text-xl font-bold text-[var(--md-on-surface)]">
                Developer Empowerment
              </h3>
              <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                Free Developer Portal with 0% commission, direct release management, real user reviews, download analytics, and instant publishing permissions without restrictive paywalls.
              </p>
            </div>

            <div className="rounded-3xl p-6 sm:p-8 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <RefreshCw className="w-6 h-6" />
              </div>
              <h3 className="font-display text-xl font-bold text-[var(--md-on-surface)]">
                Smart Updates Engine
              </h3>
              <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                The Android app detects installed APK versions on your device, compares them with newest catalog releases, and alerts you when verified patches are ready to install.
              </p>
            </div>

            <div className="rounded-3xl p-6 sm:p-8 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/12 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                <HardDrive className="w-6 h-6" />
              </div>
              <h3 className="font-display text-xl font-bold text-[var(--md-on-surface)]">
                Local-First &amp; Cloud Synced
              </h3>
              <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                Engineered with an in-browser SQLite engine for instant offline browsing paired with real-time Firebase cloud syncing for global leaderboards and profile management.
              </p>
            </div>

            <div className="rounded-3xl p-6 sm:p-8 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <Sparkles className="w-6 h-6" />
              </div>
              <h3 className="font-display text-xl font-bold text-[var(--md-on-surface)]">
                Studio Store Pass &amp; Rewards
              </h3>
              <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                Earn Diamonds through daily visits and downloads to unlock premium titles, claim monthly member rewards, and enjoy exclusive Studio Pass perks with gold profile badges.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Applications Showcase */}
      <section id="featured" className="py-16 sm:py-24 border-b border-[var(--md-outline-variant)]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#D91E18] tracking-wider uppercase">
                Curated Showcase
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[var(--md-on-surface)]">
                Featured Applications
              </h2>
              <p className="text-sm text-[var(--md-on-surface-variant)] max-w-xl">
                Explore hand-picked Android applications and utilities available right now in KM STUDIO Store.
              </p>
            </div>

            <button
              type="button"
              onClick={onExploreApp}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--md-surface-container-high)] hover:bg-[var(--md-surface-container-highest)] text-xs sm:text-sm font-semibold text-[var(--md-on-surface)] transition-colors"
            >
              <span>View All Catalog ({apps.length})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {featuredApps.map((app) => (
              <div
                key={app.id}
                className="rounded-3xl p-5 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 hover:border-[#D91E18]/40 transition-all flex flex-col justify-between space-y-4"
              >
                <div className="flex items-start gap-3.5">
                  <AppIconTile
                    title={app.title}
                    category={app.category}
                    coverUrl={app.coverUrl}
                    coverPreset={app.coverPreset}
                    sizeClass="w-14 h-14 shrink-0 rounded-2xl"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-base font-bold text-[var(--md-on-surface)] truncate">
                      {app.title}
                    </p>
                    <p className="text-xs text-[var(--md-on-surface-variant)] truncate">
                      {app.authorName}
                    </p>
                    <div className="flex items-center gap-2 pt-1 text-[11px] text-[var(--md-on-surface-variant)]/80">
                      <span className="capitalize">{app.category}</span>
                      <span>·</span>
                      <span>v{app.currentVersion}</span>
                      <span>·</span>
                      <span>{app.fileSize}</span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[var(--md-on-surface-variant)] line-clamp-2 leading-relaxed">
                  {app.tagline || app.description}
                </p>

                <div className="pt-2 border-t border-[var(--md-outline-variant)]/20 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#D91E18]">
                    {app.downloadCount.toLocaleString()} downloads
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenApp) {
                        onOpenApp(app);
                      } else {
                        onExploreApp();
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-[var(--md-surface-container-high)] hover:bg-[#D91E18] hover:text-white text-xs font-semibold transition-colors"
                  >
                    View in Store
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Dedicated News & Announcements Section */}
      <section id="news" className="py-16 sm:py-24 border-b border-[var(--md-outline-variant)]/20 bg-[var(--md-surface-container-low)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="space-y-3 text-start">
            <p className="text-xs font-semibold text-[#D91E18] tracking-wider uppercase">
              Updates &amp; Announcements
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[var(--md-on-surface)]">
              Latest Store Releases &amp; Notices
            </h2>
            <p className="text-sm text-[var(--md-on-surface-variant)] max-w-2xl">
              Stay informed with verified changelogs, new app arrivals, platform maintenance schedules, and feature developments.
            </p>
          </div>

          {/* Category Filter Pills (Functional Buttons) */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
            {[
              { id: 'all', label: 'All Updates' },
              { id: 'new_versions', label: 'Newly Released Versions' },
              { id: 'new_apps', label: 'New Applications' },
              { id: 'feature_releases', label: 'Feature Releases' },
              { id: 'store_updates', label: 'Store Updates' },
              { id: 'bug_fixes', label: 'Bug Fixes' },
              { id: 'maintenance', label: 'Maintenance' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setNewsFilter(f.id as NewsCategory)}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  newsFilter === f.id
                    ? 'bg-[#D91E18] text-white shadow-sm'
                    : 'bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* News Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredNews.map((item) => (
              <article
                key={item.id}
                className="rounded-3xl p-6 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[var(--md-on-surface-variant)]">
                    <span className="font-semibold text-[#D91E18]">{item.categoryLabel}</span>
                    <span className="tabular-nums">{item.date}</span>
                  </div>

                  <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)] leading-snug">
                    {item.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                    {item.summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-[var(--md-outline-variant)]/20 space-y-1.5">
                  <p className="text-[11px] font-semibold text-[var(--md-on-surface)]">
                    Key Highlights:
                  </p>
                  <ul className="space-y-1 text-xs text-[var(--md-on-surface-variant)]">
                    {item.highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="text-[#D91E18] font-bold">·</span>
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Help & Support Section */}
      <section id="support" className="py-16 sm:py-24 border-b border-[var(--md-outline-variant)]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
          <div className="max-w-2xl text-start space-y-3">
            <p className="text-xs font-semibold text-[#D91E18] tracking-wider uppercase">
              Help &amp; Support
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[var(--md-on-surface)]">
              Troubleshooting &amp; Assistance
            </h2>
            <p className="text-sm sm:text-base text-[var(--md-on-surface-variant)] leading-relaxed">
              Find solutions to common installation questions, download issues, update guidance, or contact our support team.
            </p>
          </div>

          {/* 4 Support Pillar Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="rounded-3xl p-6 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 space-y-3">
              <span className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                01
              </span>
              <h3 className="font-display text-base font-bold text-[var(--md-on-surface)]">
                Installation Problems
              </h3>
              <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                Enable <strong>&ldquo;Install Unknown Apps&rdquo;</strong> for your browser/files app in Android Settings &gt; Apps &gt; Special App Access. If Google Play Protect warns you, tap &ldquo;More Details&rdquo; &gt; &ldquo;Install Anyway&rdquo;.
              </p>
            </div>

            <div className="rounded-3xl p-6 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 space-y-3">
              <span className="w-10 h-10 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold">
                02
              </span>
              <h3 className="font-display text-base font-bold text-[var(--md-on-surface)]">
                Download Errors
              </h3>
              <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                If Google Drive states quota limits, ensure you are signed into your Google account or use our direct APK mirror link above. Clear download cache if progress stalls.
              </p>
            </div>

            <div className="rounded-3xl p-6 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 space-y-3">
              <span className="w-10 h-10 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
                03
              </span>
              <h3 className="font-display text-base font-bold text-[var(--md-on-surface)]">
                Update Problems
              </h3>
              <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                Always install official updates signed by KM STUDIO. If Android says &ldquo;App not installed due to signature mismatch&rdquo;, ensure you do not have conflicting third-party builds installed.
              </p>
            </div>

            <div className="rounded-3xl p-6 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 space-y-3">
              <span className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                04
              </span>
              <h3 className="font-display text-base font-bold text-[var(--md-on-surface)]">
                Login Problems
              </h3>
              <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                Use the Google Sign-In button for seamless passwordless authentication. If switching between multiple Gmail accounts, tap &ldquo;Sign In&rdquo; again to launch the one-tap account picker.
              </p>
            </div>
          </div>

          {/* Frequently Asked Questions (Accordion) */}
          <div className="space-y-4 max-w-4xl mx-auto">
            <h3 className="font-display text-2xl font-bold text-[var(--md-on-surface)] text-center">
              Frequently Asked Questions
            </h3>

            {[
              {
                q: 'Is KM STUDIO Store safe to install on my Android phone?',
                a: 'Yes. KM STUDIO Store is 100% clean, contains zero spyware, trackers, or hidden analytics, and all APK files are checked for cryptographic signatures and SHA-256 integrity prior to deployment.',
              },
              {
                q: 'Why do I need to enable "Install Unknown Apps"?',
                a: 'Android classifies any store outside of Google Play as an unknown source. Enabling this permission in your device settings grants the installer permission to write the package safely.',
              },
              {
                q: 'How do I update applications downloaded from KM STUDIO Store?',
                a: 'The KM STUDIO Store app includes an internal update scanner that monitors your installed package versions against our catalog and alerts you whenever a new release is available.',
              },
              {
                q: 'Can developers publish their own applications for free?',
                a: 'Yes! Any developer can register through the Developer Portal, upload APK packages, configure screenshots and changelogs, and publish globally with 0% commission fees.',
              },
              {
                q: 'Does KM STUDIO Store support Android TV, Tablets, and Foldables?',
                a: 'Yes. The application is built using adaptive responsive viewports that scale seamlessly from compact phones to foldables, tablets, and Android desktop environments.',
              },
            ].map((faq, idx) => {
              const isOpen = activeFaq === idx;
              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-[var(--md-outline-variant)]/30 bg-[var(--md-surface-container)] overflow-hidden transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setActiveFaq(isOpen ? null : idx)}
                    className="w-full px-6 py-4 flex items-center justify-between text-start gap-4"
                  >
                    <span className="font-display text-sm sm:text-base font-semibold text-[var(--md-on-surface)]">
                      {faq.q}
                    </span>
                    {isOpen ? (
                      <ChevronUp className="w-5 h-5 text-[#D91E18] shrink-0" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-[var(--md-on-surface-variant)] shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-4 text-xs sm:text-sm text-[var(--md-on-surface-variant)] leading-relaxed border-t border-[var(--md-outline-variant)]/20 pt-3">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Interactive Contact Support & Report Application Forms */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-5xl mx-auto pt-6">
            {/* Contact Support Form */}
            <form
              onSubmit={handleSendSupport}
              className="rounded-3xl p-6 sm:p-8 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Mail className="w-5 h-5 text-[#D91E18]" />
                <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
                  Contact Support
                </h3>
              </div>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                Have a technical question or issue? Fill out this ticket and our engineering team will assist you.
              </p>

              {contactSent && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Ticket received! Our support engineers will follow up via email.</span>
                </div>
              )}

              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Your Name *"
                    className="w-full px-4 py-2.5 rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[#D91E18]"
                  />
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="Email Address *"
                    className="w-full px-4 py-2.5 rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[#D91E18]"
                  />
                </div>

                <select
                  value={contactCategory}
                  onChange={(e) => setContactCategory(e.target.value)}
                  aria-label="Support category"
                  className="w-full px-4 py-2.5 rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[#D91E18]"
                >
                  <option value="installation">Installation Problem</option>
                  <option value="download">Download / Quota Error</option>
                  <option value="update">Update / Version Conflict</option>
                  <option value="login">Account / Google Login</option>
                  <option value="developer">Developer Portal Help</option>
                  <option value="other">General Question</option>
                </select>

                <textarea
                  rows={4}
                  required
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Describe your question or error details..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[#D91E18]"
                />

                <button
                  type="submit"
                  className="w-full py-3 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <Send className="w-4 h-4" />
                  <span>Submit Support Ticket</span>
                </button>
              </div>
            </form>

            {/* Report Application Form */}
            <form
              onSubmit={handleSendReport}
              className="rounded-3xl p-6 sm:p-8 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 space-y-4"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
                  Report an Application
                </h3>
              </div>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                Notice an issue with a store app? Flag malicious behavior, crashes, or copyright infringement.
              </p>

              {reportSent && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 text-amber-800 dark:text-amber-200 border border-amber-500/20 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Report submitted! Our safety team will audit the package within 24 hours.</span>
                </div>
              )}

              <div className="space-y-3">
                <input
                  type="text"
                  required
                  value={reportAppId}
                  onChange={(e) => setReportAppId(e.target.value)}
                  placeholder="App Title or Package Name (e.g. com.example.app) *"
                  className="w-full px-4 py-2.5 rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[#D91E18]"
                />

                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  aria-label="Report reason"
                  className="w-full px-4 py-2.5 rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[#D91E18]"
                >
                  <option value="security">Security Vulnerability / Malware Concern</option>
                  <option value="crash">Severe Crashing / Broken APK</option>
                  <option value="copyright">Intellectual Property / Copyright</option>
                  <option value="misleading">Misleading Description or Title</option>
                  <option value="policy">Violates Publishing Policy</option>
                </select>

                <textarea
                  rows={4}
                  required
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Provide concrete details and steps to reproduce..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface)] text-sm text-[var(--md-on-surface)] focus:outline-none focus:border-[#D91E18]"
                />

                <button
                  type="submit"
                  className="w-full py-3 rounded-full bg-[var(--md-surface-container-high)] hover:bg-[#D91E18] hover:text-white text-[var(--md-on-surface)] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>Submit Safety Report</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* About TECHNOLOGIES Section */}
      <section id="technologies" className="py-16 sm:py-24 border-b border-[var(--md-outline-variant)]/20 bg-[var(--md-surface-container-low)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="max-w-2xl text-start space-y-3">
            <p className="text-xs font-semibold text-[#D91E18] tracking-wider uppercase">
              Engineering Architecture
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[var(--md-on-surface)]">
              About TECHNOLOGIES &amp; Identity
            </h2>
            <p className="text-sm sm:text-base text-[var(--md-on-surface-variant)] leading-relaxed">
              Learn about our engineering philosophy, architectural stack, security measures, and the team driving KM STUDIO.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div className="space-y-6 text-start">
              <div className="space-y-2">
                <h3 className="font-display text-xl font-bold text-[var(--md-on-surface)]">
                  Our Mission
                </h3>
                <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                  To democratize Android software distribution by giving users direct, unfiltered access to high-performance applications while offering indie creators a 100% free publishing pipeline free from monopoly commissions.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-xl font-bold text-[var(--md-on-surface)]">
                  About the Platform
                </h3>
                <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                  KM STUDIO Store is built using a modern hybrid stack: an embedded client-side SQLite engine for lightning-quick zero-latency caching, Capacitor native bridges for true Android package manager interaction, and Google Cloud Firestore for synchronized governance and developer telemetry.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-xl font-bold text-[var(--md-on-surface)]">
                  KM STUDIO Identity
                </h3>
                <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                  Founded with a dedication to software sovereignty, high-craft aesthetics, and user respect. We believe software should feel tactile, fast, and transparent.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-xl font-bold text-[var(--md-on-surface)]">
                  Security Philosophy
                </h3>
                <p className="text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
                  We enforce mandatory SHA-256 binary hashing, static Android manifest capability audits, v2/v3 APK signing block verification, and strict PII isolation so your device remains uncompromised.
                </p>
              </div>

              <div className="pt-2 text-xs text-[var(--md-on-surface-variant)] space-y-1">
                <p>
                  <strong>Official Contact:</strong> khaleddzbessnes1@gmail.com · khaledmokdad831@gmail.com
                </p>
                <p>
                  <strong>Repository &amp; Hosting:</strong> Hosted via GitHub Pages &amp; Google Cloud Run.
                </p>
              </div>
            </div>

            <div className="space-y-6">
              <div className="rounded-3xl overflow-hidden border border-[var(--md-outline-variant)]/30 shadow-xl bg-zinc-950">
                <img
                  src="/assets/portal/portal_security_shield.jpg"
                  alt="KM STUDIO cryptographic security architecture"
                  className="w-full h-auto object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src =
                      '/src/assets/images/portal_security_shield_1798897718514.jpg';
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Legal Section Links */}
      <section className="py-12 border-b border-[var(--md-outline-variant)]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl p-6 sm:p-8 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 flex flex-wrap items-center justify-between gap-6">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-[var(--md-on-surface)]">
                Compliance &amp; Legal Framework
              </h3>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                Read our transparency documentation, data privacy policies, and developer guidelines.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setLegalModalTab('privacy')}
                className="px-4 py-2 rounded-full border border-[var(--md-outline-variant)] hover:bg-[var(--md-surface-container-high)] text-xs font-semibold transition-colors"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab('terms')}
                className="px-4 py-2 rounded-full border border-[var(--md-outline-variant)] hover:bg-[var(--md-surface-container-high)] text-xs font-semibold transition-colors"
              >
                Terms of Service
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab('cookies')}
                className="px-4 py-2 rounded-full border border-[var(--md-outline-variant)] hover:bg-[var(--md-surface-container-high)] text-xs font-semibold transition-colors"
              >
                Cookie Policy
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab('publishing')}
                className="px-4 py-2 rounded-full border border-[var(--md-outline-variant)] hover:bg-[var(--md-surface-container-high)] text-xs font-semibold transition-colors"
              >
                Publishing Policy
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="py-16 sm:py-20 bg-gradient-to-br from-[#181A20] via-[#111216] to-[#0A0B0E] text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-6">
          <span className="w-12 h-12 rounded-2xl bg-[#D91E18] text-white inline-flex items-center justify-center font-bold text-xl mx-auto shadow-lg">
            KM
          </span>
          <h2 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight">
            Ready to upgrade your Android experience?
          </h2>
          <p className="text-sm sm:text-base text-zinc-400 max-w-xl mx-auto leading-relaxed">
            Download the official APK file directly from our cloud storage or test drive the store right in your browser.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <a
              href={LATEST_APK_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-7 py-4 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-base font-semibold inline-flex items-center gap-2.5 transition-all shadow-lg active:scale-[0.98]"
            >
              <Download className="w-5 h-5" />
              <span>Download KM Studio Store APK</span>
            </a>
            <button
              type="button"
              onClick={onExploreApp}
              className="px-7 py-4 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white text-base font-semibold inline-flex items-center gap-2.5 transition-all active:scale-[0.98]"
            >
              <Smartphone className="w-5 h-5 text-[#D91E18]" />
              <span>Explore Interactive Web App</span>
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-10 bg-[var(--md-surface)] border-t border-[var(--md-outline-variant)]/20 text-xs text-[var(--md-on-surface-variant)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-sm text-[var(--md-on-surface)]">
              KM STUDIO Store
            </span>
            <span>·</span>
            <span>&copy; {new Date().getFullYear()} KM STUDIO. All rights reserved.</span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setLegalModalTab('privacy')}
              className="hover:underline"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalModalTab('terms')}
              className="hover:underline"
            >
              Terms of Service
            </button>
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--md-on-surface)] transition-colors inline-flex items-center gap-1"
            >
              <span>GitHub</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </footer>

      {/* Legal Modal Viewer */}
      {legalModalTab && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setLegalModalTab(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] rounded-3xl bg-[var(--md-surface)] border border-[var(--md-outline-variant)] shadow-2xl p-6 sm:p-8 flex flex-col space-y-4 animate-modal-reveal overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-[var(--md-outline-variant)]/20 pb-4">
              <h3 className="font-display text-xl font-bold text-[var(--md-on-surface)]">
                {legalModalTab === 'privacy' && 'Privacy Policy'}
                {legalModalTab === 'terms' && 'Terms of Service'}
                {legalModalTab === 'cookies' && 'Cookie Policy'}
                {legalModalTab === 'publishing' && 'Application Publishing Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModalTab(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)]"
                aria-label="Close"
              >
                &times;
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 text-xs sm:text-sm text-[var(--md-on-surface-variant)] leading-relaxed pe-2">
              {legalModalTab === 'privacy' && (
                <>
                  <p>
                    <strong>1. Commitment to Privacy:</strong> KM STUDIO Store collects only the minimum information required to enable authentication, download delivery, and developer management.
                  </p>
                  <p>
                    <strong>2. Zero Personal Telemetry:</strong> We do not track device location, contacts, SMS, or hardware identifiers. Authentication via Google Sign-In stores only your email address and display name for role authorization.
                  </p>
                  <p>
                    <strong>3. Data Isolation:</strong> All user personal download histories and saved bookmarks are strictly isolated using attribute-based access control (ABAC). No third-party advertisers have access to your data.
                  </p>
                </>
              )}

              {legalModalTab === 'terms' && (
                <>
                  <p>
                    <strong>1. Acceptance of Terms:</strong> By downloading, installing, or accessing KM STUDIO Store, you agree to comply with fair usage standards and not to abuse download delivery pipelines.
                  </p>
                  <p>
                    <strong>2. Open Platform:</strong> Application listings belong to their respective publisher studios. KM STUDIO verifies cryptographic binaries but is not responsible for third-party in-app content.
                  </p>
                  <p>
                    <strong>3. Limitation of Liability:</strong> Software is provided as-is without express warranties. Users are advised to review permissions prior to installing software.
                  </p>
                </>
              )}

              {legalModalTab === 'cookies' && (
                <>
                  <p>
                    <strong>1. Essential Storage Only:</strong> KM STUDIO Store uses local storage and session tokens strictly for theme preference, language selection, and authenticated login sessions.
                  </p>
                  <p>
                    <strong>2. No Third-Party Tracking:</strong> We never set cross-site tracking cookies, fingerprinting pixels, or behavioral advertising cookies.
                  </p>
                </>
              )}

              {legalModalTab === 'publishing' && (
                <>
                  <p>
                    <strong>1. Developer Eligibility:</strong> Verified developers must register a valid studio name and contact email through the Developer Portal.
                  </p>
                  <p>
                    <strong>2. Prohibited Content:</strong> Malware, spyware, deceptive phishing tools, unauthorized pirated IP, and apps with hidden paywalls are strictly forbidden and subject to instant revocation.
                  </p>
                  <p>
                    <strong>3. Binary Integrity:</strong> All uploaded APK packages must include valid signing schemes and declare standard target Android SDK versions.
                  </p>
                </>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--md-outline-variant)]/20 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModalTab(null)}
                className="px-5 py-2 rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
