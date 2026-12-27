import type { StoreOfferItem } from '../types.ts';

export const DEFAULT_OFFER_BANNER = '/src/assets/images/offer_hero_banner_1798403523247.jpg';

const nowMs = Date.now();
const hoursAgo = (h: number) => new Date(nowMs - h * 3600_000).toISOString();
const daysAgo = (d: number) => new Date(nowMs - d * 86400_000).toISOString();

export const SHOWCASE_OFFERS: StoreOfferItem[] = [
  {
    id: 'offer-diamonds-welcome-50',
    kind: 'offer',
    badgeKind: 'gift',
    title: 'Bonus +50 Diamonds on eligible apps',
    summary:
      'Save this offer and install any featured Android app to claim +50 bonus Diamonds for your Studio Store account.',
    description:
      'Claim your +50 Diamonds bonus reward and put it toward unlocking higher collector tiers in Studio Store. Saved offers stay linked to your account automatically.',
    terms:
      'Available once per account or browser profile. Eligible apps must be published on Studio Store. Reward Diamonds are credited immediately upon claiming.',
    howToUse: [
      'Tap Save / Claim offer on this page before the end date.',
      'Download or open any eligible app listed below from Studio Store.',
      'Track your Diamonds total from the top bar or My Library.',
    ],
    endsAtLabel: 'Ends Jan 10, 2027',
    createdAt: hoursAgo(8),
    appId: 'note-studio',
    eligibleAppIds: ['note-studio', 'git-deck', 'pixel-forge'],
    rewardDiamonds: 50,
    bannerUrl: DEFAULT_OFFER_BANNER,
    enabled: true,
  },
  {
    id: 'offer-tools-boost-35',
    kind: 'offer',
    badgeKind: 'gift',
    title: 'Developer & Utility Pack: +35 Diamonds',
    summary:
      'Explore open-source developer tools and offline utilities with an instant +35 Diamonds boost.',
    description:
      'Power up your Android toolkit with verified developer terminals, Git clients, and local privacy utilities curated by Studio Store.',
    terms:
      'Single-claim promotional bonus for Studio Store members and guests. Cannot be claimed twice on the same profile.',
    howToUse: [
      'Claim this developer pack offer to save it to your profile.',
      'Pick any eligible tool below and download its verified APK.',
      'Bonus Diamonds stack with your regular +25 per-app download rewards.',
    ],
    endsAtLabel: 'Ends Feb 15, 2027',
    createdAt: daysAgo(3),
    appId: 'git-deck',
    eligibleAppIds: ['git-deck', 'pocket-term', 'net-guard'],
    rewardDiamonds: 35,
    bannerUrl: DEFAULT_OFFER_BANNER,
    targetSection: 'tools',
    enabled: true,
  },
  {
    id: 'offer-games-spotlight-25',
    kind: 'offer',
    badgeKind: 'diamonds',
    title: 'More Diamonds, more fun in Games',
    summary:
      'Claim +25 Diamonds and jump into top offline racing and tactical strategy releases.',
    description:
      'Start a Diamonds boost across Studio Store Games. Save this perk now and earn extra rewards as you try featured titles.',
    terms:
      'Valid across listed Studio Store game titles. Offline APK installs and SHA-256 checks are included at no cost.',
    howToUse: [
      'Tap Claim offer to lock in your +25 Diamonds reward.',
      'Choose any eligible game below to view screenshots and release notes.',
      'Install via Downloads with built-in progress and integrity checks.',
    ],
    endsAtLabel: 'Ends Mar 1, 2027',
    createdAt: daysAgo(7),
    appId: 'drift-circuit',
    eligibleAppIds: ['drift-circuit', 'citadel-tactics', 'pulse-arena'],
    rewardDiamonds: 25,
    bannerUrl: DEFAULT_OFFER_BANNER,
    targetSection: 'games',
    enabled: true,
  },
  {
    id: 'notif-trending-spotlight',
    kind: 'notification',
    badgeKind: 'store',
    title: 'Trending this week spotlight is live',
    summary:
      'New verified APK releases and Material Design 3 spotlights are ready to explore on Home.',
    description:
      'Discover breakout releases, updated changelogs, and newly verified developer builds highlighted in Trending this week.',
    terms:
      'All spotlighted releases pass Studio Store manifest and checksum verification.',
    howToUse: [
      'Browse the Trending this week spotlight from the Apps home screen.',
      'Check app details for screenshots, PEGI ratings, and version history.',
    ],
    endsAtLabel: '',
    createdAt: daysAgo(10),
    appId: 'pixel-forge',
    eligibleAppIds: ['pixel-forge', 'breeze-chat', 'wave-player'],
    rewardDiamonds: 0,
    bannerUrl: DEFAULT_OFFER_BANNER,
    targetSection: 'apps',
    enabled: true,
  },
  {
    id: 'notif-cleanup-downloads',
    kind: 'notification',
    badgeKind: 'cleanup',
    title: 'Review downloaded APKs & free up space',
    summary:
      'Open Downloads to install saved APKs or remove older installers you no longer need.',
    description:
      'Keep your Android storage tidy by clearing completed APK installers from your Studio Store download history after installing.',
    terms:
      'Removing an item from history lets you choose whether to delete only the history entry or cached file data.',
    howToUse: [
      'Open the Downloads tab from the bottom navigation or top bar.',
      'Tap Install on any pending APK or remove finished installers.',
    ],
    endsAtLabel: '',
    createdAt: daysAgo(21),
    appId: '',
    eligibleAppIds: [],
    rewardDiamonds: 0,
    bannerUrl: DEFAULT_OFFER_BANNER,
    targetSection: 'downloads',
    enabled: true,
  },
];
