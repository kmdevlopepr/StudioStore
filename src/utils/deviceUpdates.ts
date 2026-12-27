import type { StoreApp } from '../types.ts';

export type InstalledSource = 'download' | 'script' | 'manual' | 'native';

export interface InstalledDeviceApp {
  packageName: string;
  version: string;
  appId?: string;
  source: InstalledSource;
  detectedAt: string;
}

export type UpdateStatus = 'update_available' | 'up_to_date' | 'ahead';

export interface DeviceUpdateMatch {
  app: StoreApp;
  installed: InstalledDeviceApp;
  status: UpdateStatus;
  comparison: number; // >0 store is newer, 0 equal, <0 device is newer
}

export interface ParsedPhoneApp {
  packageName: string;
  version: string;
}

export interface DeviceUpdateEvaluation {
  updatesAvailable: DeviceUpdateMatch[];
  upToDate: DeviceUpdateMatch[];
  ahead: DeviceUpdateMatch[];
  unmatched: InstalledDeviceApp[];
  byAppId: Record<string, DeviceUpdateMatch>;
}

const STORAGE_KEY_INSTALLED = 'buildshelf-device-apps-v1';
const STORAGE_KEY_LAST_SCAN = 'buildshelf-last-scan-v1';
export const SYNC_HASH_PREFIX = '#sync-apps=';

const MAX_IMPORT_ENTRIES = 600;
const SAFE_PKG_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;
const SAFE_VER_REGEX = /^[vV]?[0-9][0-9a-zA-Z._+-]{0,31}$/;

/** Canonical Android package name for a catalog app */
export function getAppPackageName(app: StoreApp): string {
  const raw = (app.packageName || '').trim().toLowerCase();
  if (raw) return raw;
  return `com.buildshelf.${app.id.replace(/[^a-z0-9]/gi, '').toLowerCase()}`;
}

/** Normalize version string by stripping leading 'v' and surrounding whitespace */
export function normalizeVersion(version: string): string {
  return version.trim().replace(/^[vV](?=\d)/, '');
}

function splitVersionParts(raw: string): {
  core: number[];
  pre: string[];
} {
  const cleaned = normalizeVersion(raw).split('+')[0] || '0';
  const dashIdx = cleaned.indexOf('-');
  const coreStr = dashIdx === -1 ? cleaned : cleaned.slice(0, dashIdx);
  const preStr = dashIdx === -1 ? '' : cleaned.slice(dashIdx + 1);
  const core = coreStr
    .split('.')
    .map((part) => {
      const m = part.match(/^(\d+)/);
      return m ? parseInt(m[1], 10) : 0;
    });
  const pre = preStr ? preStr.split('.').filter(Boolean) : [];
  return { core, pre };
}

/**
 * Compare two Android / semver version strings.
 * Returns:
 *   1 if versionA > versionB
 *  -1 if versionA < versionB
 *   0 if equal
 */
export function compareVersions(versionA: string, versionB: string): number {
  const a = splitVersionParts(versionA);
  const b = splitVersionParts(versionB);

  const maxLen = Math.max(a.core.length, b.core.length);
  for (let i = 0; i < maxLen; i++) {
    const numA = a.core[i] ?? 0;
    const numB = b.core[i] ?? 0;
    if (numA > numB) return 1;
    if (numA < numB) return -1;
  }

  // Stable release beats prerelease (e.g., 1.2.0 > 1.2.0-beta.1)
  if (a.pre.length === 0 && b.pre.length > 0) return 1;
  if (a.pre.length > 0 && b.pre.length === 0) return -1;

  const preLen = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < preLen; i++) {
    const pA = a.pre[i];
    const pB = b.pre[i];
    if (pA === undefined) return -1;
    if (pB === undefined) return 1;
    const isNumA = /^\d+$/.test(pA);
    const isNumB = /^\d+$/.test(pB);
    if (isNumA && isNumB) {
      const nA = parseInt(pA, 10);
      const nB = parseInt(pB, 10);
      if (nA > nB) return 1;
      if (nA < nB) return -1;
    } else {
      const cmp = pA.localeCompare(pB);
      if (cmp !== 0) return cmp > 0 ? 1 : -1;
    }
  }

  return 0;
}

/** Match tracked/detected phone apps against the store catalog */
export function evaluateDeviceUpdates(
  catalog: StoreApp[],
  installed: InstalledDeviceApp[]
): DeviceUpdateEvaluation {
  const byPackage = new Map<string, StoreApp>();
  const byId = new Map<string, StoreApp>();

  for (const app of catalog) {
    if (app.status !== 'published') continue;
    byPackage.set(getAppPackageName(app), app);
    byId.set(app.id, app);
  }

  const updatesAvailable: DeviceUpdateMatch[] = [];
  const upToDate: DeviceUpdateMatch[] = [];
  const ahead: DeviceUpdateMatch[] = [];
  const unmatched: InstalledDeviceApp[] = [];
  const byAppId: Record<string, DeviceUpdateMatch> = {};
  const seenAppIds = new Set<string>();

  for (const item of installed) {
    const pkgKey = item.packageName.trim().toLowerCase();
    const matchedApp =
      (item.appId ? byId.get(item.appId) : undefined) || byPackage.get(pkgKey);

    if (!matchedApp) {
      unmatched.push(item);
      continue;
    }
    if (seenAppIds.has(matchedApp.id)) continue;
    seenAppIds.add(matchedApp.id);

    const cmp = compareVersions(matchedApp.currentVersion, item.version);
    const status: UpdateStatus =
      cmp > 0 ? 'update_available' : cmp < 0 ? 'ahead' : 'up_to_date';
    const match: DeviceUpdateMatch = {
      app: matchedApp,
      installed: item,
      status,
      comparison: cmp,
    };

    byAppId[matchedApp.id] = match;
    if (status === 'update_available') updatesAvailable.push(match);
    else if (status === 'ahead') ahead.push(match);
    else upToDate.push(match);
  }

  updatesAvailable.sort((a, b) => a.app.title.localeCompare(b.app.title));
  upToDate.sort((a, b) => a.app.title.localeCompare(b.app.title));
  ahead.sort((a, b) => a.app.title.localeCompare(b.app.title));

  return { updatesAvailable, upToDate, ahead, unmatched, byAppId };
}

function sanitizeParsedEntry(pkgRaw: unknown, verRaw: unknown): ParsedPhoneApp | null {
  if (typeof pkgRaw !== 'string' || typeof verRaw !== 'string') return null;
  const packageName = pkgRaw.trim().toLowerCase();
  const version = normalizeVersion(verRaw);
  if (!SAFE_PKG_REGEX.test(packageName)) return null;
  if (!SAFE_VER_REGEX.test(version)) return null;
  return { packageName, version };
}

/**
 * Safely parse output from:
 *  - BuildShelf JSON array: [{"packageName":"com.foo.bar","version":"1.2.0"}]
 *  - JSON map: {"com.foo.bar":"1.2.0"}
 *  - Raw `adb shell dumpsys package` text
 *  - Key=value / CSV / colon / whitespace lines: `com.foo.bar=1.2.0`
 */
export function parsePhoneScanInput(raw: string): ParsedPhoneApp[] {
  const input = raw.trim();
  if (!input) return [];

  const deduped = new Map<string, string>();
  const addEntry = (pkgRaw: unknown, verRaw: unknown) => {
    if (deduped.size >= MAX_IMPORT_ENTRIES) return;
    const clean = sanitizeParsedEntry(pkgRaw, verRaw);
    if (clean) deduped.set(clean.packageName, clean.version);
  };

  // 1. Try JSON first
  if (input.startsWith('[') || input.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(input);
      if (Array.isArray(parsed)) {
        for (const row of parsed) {
          if (row && typeof row === 'object') {
            const obj = row as Record<string, unknown>;
            addEntry(
              obj.packageName ?? obj.package ?? obj.pkg ?? obj.id,
              obj.version ?? obj.versionName ?? obj.ver
            );
          }
        }
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj.apps)) {
          for (const row of obj.apps) {
            if (row && typeof row === 'object') {
              const r = row as Record<string, unknown>;
              addEntry(
                r.packageName ?? r.package ?? r.pkg ?? r.id,
                r.version ?? r.versionName ?? r.ver
              );
            }
          }
        } else {
          for (const [k, v] of Object.entries(obj)) {
            addEntry(k, v);
          }
        }
      }
      if (deduped.size > 0) {
        return Array.from(deduped, ([packageName, version]) => ({ packageName, version }));
      }
    } catch {
      // Fall through to line-based parsing
    }
  }

  // 2. Parse raw `adb shell dumpsys package` blocks
  const lines = input.split(/\r?\n/);
  let currentDumpsysPkg: string | null = null;
  let foundDumpsys = false;

  for (const line of lines) {
    const pkgMatch = line.match(/Package\s+\[([a-zA-Z][a-zA-Z0-9_.]*)\]/);
    if (pkgMatch) {
      currentDumpsysPkg = pkgMatch[1];
      foundDumpsys = true;
      continue;
    }
    if (currentDumpsysPkg) {
      const verMatch = line.match(/versionName=([^\s]+)/);
      if (verMatch) {
        addEntry(currentDumpsysPkg, verMatch[1]);
        currentDumpsysPkg = null;
      }
    }
  }

  if (foundDumpsys && deduped.size > 0) {
    return Array.from(deduped, ([packageName, version]) => ({ packageName, version }));
  }

  // 3. Parse simple lines: pkg=ver, pkg,ver, pkg:ver, pkg ver
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    const m = line.match(/^([a-zA-Z][a-zA-Z0-9_.]*)\s*[=,:\s]\s*v?([0-9][0-9a-zA-Z._+-]*)/);
    if (m) addEntry(m[1], m[2]);
  }

  return Array.from(deduped, ([packageName, version]) => ({ packageName, version }));
}

function decodeBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  const normalized = mod ? padded + '='.repeat(4 - mod) : padded;
  const binary = atob(normalized);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Extract detected phone apps from URL hash (`#sync-apps=<base64url json>`) */
export function parseSyncAppsFromHash(hash: string): ParsedPhoneApp[] | null {
  if (!hash || !hash.startsWith(SYNC_HASH_PREFIX)) return null;
  const payload = hash.slice(SYNC_HASH_PREFIX.length).trim();
  if (!payload || payload.length > 24_000) return null;

  try {
    const decoded = decodeBase64Url(payload);
    const parsed = parsePhoneScanInput(decoded);
    return parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

/** Persistence helpers (device-local storage) */
export function loadInstalledApps(): InstalledDeviceApp[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_INSTALLED);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is InstalledDeviceApp => {
        if (!item || typeof item !== 'object') return false;
        const r = item as Record<string, unknown>;
        return (
          typeof r.packageName === 'string' &&
          typeof r.version === 'string' &&
          SAFE_PKG_REGEX.test(r.packageName.toLowerCase()) &&
          SAFE_VER_REGEX.test(normalizeVersion(r.version))
        );
      })
      .map((item) => ({
        ...item,
        packageName: item.packageName.toLowerCase(),
        version: normalizeVersion(item.version),
      }));
  } catch {
    return [];
  }
}

export function saveInstalledApps(list: InstalledDeviceApp[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_INSTALLED, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertInstalledApp(
  list: InstalledDeviceApp[],
  entry: Omit<InstalledDeviceApp, 'detectedAt'> & { detectedAt?: string }
): InstalledDeviceApp[] {
  const pkg = entry.packageName.trim().toLowerCase();
  const ver = normalizeVersion(entry.version);
  if (!SAFE_PKG_REGEX.test(pkg) || !SAFE_VER_REGEX.test(ver)) return list;
  const nextItem: InstalledDeviceApp = {
    packageName: pkg,
    version: ver,
    appId: entry.appId,
    source: entry.source,
    detectedAt: entry.detectedAt || new Date().toISOString(),
  };
  const idx = list.findIndex(
    (item) =>
      item.packageName.toLowerCase() === pkg ||
      (entry.appId && item.appId === entry.appId)
  );
  if (idx === -1) return [nextItem, ...list];
  const copy = [...list];
  copy[idx] = nextItem;
  return copy;
}

export function mergeScannedApps(
  existing: InstalledDeviceApp[],
  scanned: ParsedPhoneApp[],
  catalog: StoreApp[]
): { nextList: InstalledDeviceApp[]; matchedCount: number; updatedCount: number } {
  const byPkg = new Map<string, StoreApp>();
  for (const app of catalog) {
    if (app.status !== 'published') continue;
    byPkg.set(getAppPackageName(app), app);
  }

  let nextList = [...existing];
  let matchedCount = 0;
  let updatedCount = 0;
  const now = new Date().toISOString();

  for (const item of scanned) {
    const app = byPkg.get(item.packageName);
    if (app) {
      matchedCount += 1;
      if (compareVersions(app.currentVersion, item.version) > 0) {
        updatedCount += 1;
      }
    }
    nextList = upsertInstalledApp(nextList, {
      packageName: item.packageName,
      version: item.version,
      appId: app?.id,
      source: 'script',
      detectedAt: now,
    });
  }

  return { nextList, matchedCount, updatedCount };
}

export function loadLastScanTime(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY_LAST_SCAN);
  } catch {
    return null;
  }
}

export function saveLastScanTime(iso: string): void {
  try {
    localStorage.setItem(STORAGE_KEY_LAST_SCAN, iso);
  } catch {
    // Ignore storage errors
  }
}

export function clearDeviceScanStorage(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_INSTALLED);
    localStorage.removeItem(STORAGE_KEY_LAST_SCAN);
  } catch {
    // Ignore storage errors
  }
}

/** Generate downloadable real shell script for Android (Termux / adb shell) */
export function buildDetectAppsShellScript(
  storeUrl: string,
  packageNames: string[]
): string {
  const cleanUrl = storeUrl.replace(/[#?].*$/, '').replace(/\/$/, '');
  const pkgList = packageNames.slice(0, 120).join(' ');

  return `#!/usr/bin/env sh
# Studio Store Android App Version Detector
# Scans installed packages on your phone and generates a sync link
# or JSON file you can import inside the Studio Store Updates tab.
#
# Works with:
#   - ADB shell (from computer or wireless debugging): sh detect-apps.sh
#   - Termux with Shizuku/rish or root: sh detect-apps.sh

STORE_URL="${cleanUrl}"
FILTER_PKGS="${pkgList}"
OUT_FILE="studiostore-scan.json"

detect_pkgs() {
  if [ -n "$FILTER_PKGS" ]; then
    for pkg in $FILTER_PKGS; do
      ver=$(dumpsys package "$pkg" 2>/dev/null | sed -n 's/.*versionName=\\([^ ]*\\).*/\\1/p' | head -n 1)
      if [ -n "$ver" ]; then
        printf '%s=%s\\n' "$pkg" "$ver"
      fi
    done
  else
    pm list packages -3 2>/dev/null | sed 's/package://' | while read -r pkg; do
      ver=$(dumpsys package "$pkg" 2>/dev/null | sed -n 's/.*versionName=\\([^ ]*\\).*/\\1/p' | head -n 1)
      if [ -n "$ver" ]; then
        printf '%s=%s\\n' "$pkg" "$ver"
      fi
    done
  fi
}

RESULTS=$(detect_pkgs)

if [ -z "$RESULTS" ]; then
  echo "No matching Studio Store apps detected on this device."
  exit 0
fi

# Build JSON array safely (newline-only splitting, no globbing)
JSON="["
FIRST=1
OLD_IFS=$IFS
IFS='
'
set -f
for line in $RESULTS; do
  PKG="\${line%%=*}"
  VER="\${line#*=}"
  SAFE_VER=$(printf '%s' "$VER" | tr -d '"\\\\')
  if [ -n "$PKG" ] && [ -n "$SAFE_VER" ]; then
    if [ "$FIRST" -eq 1 ]; then
      FIRST=0
    else
      JSON="$JSON,"
    fi
    JSON="$JSON{\\"packageName\\":\\"$PKG\\",\\"version\\":\\"$SAFE_VER\\"}"
  fi
done
set +f
IFS=$OLD_IFS
JSON="$JSON]"

printf '%s\\n' "$JSON" > "$OUT_FILE"
echo "Saved detected apps to $OUT_FILE"
echo ""
echo "Detected apps:"
printf '%s\\n' "$RESULTS"

# Generate one-tap browser sync link if base64 is available
if command -v base64 >/dev/null 2>&1; then
  B64=$(printf '%s' "$JSON" | base64 | tr -d '\\n' | tr '+/' '-_' | tr -d '=')
  SYNC_URL="\${STORE_URL}#sync-apps=\${B64}"
  echo ""
  echo "Open this link on your phone to check updates automatically:"
  echo "$SYNC_URL"
  if command -v am >/dev/null 2>&1; then
    am start -a android.intent.action.VIEW -d "$SYNC_URL" >/dev/null 2>&1 || true
  fi
fi
`;
}

/** One-line ADB command for macOS/Linux terminal */
export function buildAdbBashCommand(packageNames: string[]): string {
  const pkgList = packageNames.slice(0, 80).join(' ');
  return `adb shell 'for p in ${pkgList}; do v=$(dumpsys package "$p" | sed -n "s/.*versionName=\\([^ ]*\\).*/\\1/p" | head -n1); [ -n "$v" ] && echo "$p=$v"; done'`;
}

/** One-line ADB command for Windows PowerShell */
export function buildAdbPowerShellCommand(packageNames: string[]): string {
  const quoted = packageNames
    .slice(0, 80)
    .map((p) => `'${p}'`)
    .join(',');
  return `@(${quoted}) | ForEach-Object { $v = adb shell dumpsys package $_ | Select-String 'versionName=' | Select-Object -First 1; if ($v) { "$_=$($v.Line.Split('=')[1].Trim())" } }`;
}

/** Simple all-installed-apps ADB dump command */
export const ADB_ALL_APPS_COMMAND =
  'adb shell dumpsys package | grep -E "Package \\[|versionName="';
