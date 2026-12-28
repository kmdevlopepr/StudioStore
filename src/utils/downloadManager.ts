import type { DownloadRecord, StoreApp } from '../types.ts';
import { buildReleaseManifestText, isSafeDownloadUrl } from './sqlExport.ts';
import { isGoogleDriveUrl, normalizeGoogleDriveDownloadUrl } from './googleDriveHost.ts';
import {
  downloadNativeFile,
  installOrUpdateNativeApk,
  saveNativeBlob,
} from './nativeInstalledApps.ts';

const DOWNLOADS_KEY = 'buildshelf-downloads-history-v2';
const MAX_HISTORY_ITEMS = 80;

export type DownloadGroupKey = 'justNow' | 'today' | 'yesterday' | 'lastWeek' | 'older';

export interface GroupedDownloads {
  key: DownloadGroupKey;
  items: DownloadRecord[];
}

export function loadDownloadHistory(): DownloadRecord[] {
  try {
    const raw = localStorage.getItem(DOWNLOADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DownloadRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.appId === 'string')
      .map((item) => ({
        ...item,
        // Never restore stale active transfers or dead object URLs after reload
        status:
          item.status === 'downloading' || item.status === 'paused' ? 'cancelled' : item.status,
        objectUrl: undefined,
        blobStored: false,
      }))
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function saveDownloadHistory(items: DownloadRecord[]): void {
  try {
    const serializable = items.slice(0, MAX_HISTORY_ITEMS).map(({ objectUrl: _u, ...rest }) => rest);
    localStorage.setItem(DOWNLOADS_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearDownloadHistoryStorage(): void {
  try {
    localStorage.removeItem(DOWNLOADS_KEY);
  } catch {
    // Ignore
  }
}

export function groupCompletedDownloads(items: DownloadRecord[]): GroupedDownloads[] {
  const now = Date.now();
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();
  const yesterdayMs = todayMs - 86_400_000;
  const lastWeekMs = todayMs - 7 * 86_400_000;

  const buckets: Record<DownloadGroupKey, DownloadRecord[]> = {
    justNow: [],
    today: [],
    yesterday: [],
    lastWeek: [],
    older: [],
  };

  const sorted = [...items].sort(
    (a, b) => (b.completedAt || b.startedAt) - (a.completedAt || a.startedAt)
  );

  for (const item of sorted) {
    const ts = item.completedAt || item.startedAt;
    if (now - ts < 5 * 60_000) {
      buckets.justNow.push(item);
    } else if (ts >= todayMs) {
      buckets.today.push(item);
    } else if (ts >= yesterdayMs) {
      buckets.yesterday.push(item);
    } else if (ts >= lastWeekMs) {
      buckets.lastWeek.push(item);
    } else {
      buckets.older.push(item);
    }
  }

  const order: DownloadGroupKey[] = ['justNow', 'today', 'yesterday', 'lastWeek', 'older'];
  return order
    .filter((key) => buckets[key].length > 0)
    .map((key) => ({ key, items: buckets[key] }));
}

export function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return '';
  if (seconds < 60) return `${Math.ceil(seconds)}s left`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.ceil(seconds % 60);
  return secs > 0 ? `${mins}m ${secs}s left` : `${mins}m left`;
}

export interface DirectoryPickResult {
  folderName: string;
  handle: FileSystemDirectoryHandle | null;
}

export async function pickDownloadFolder(): Promise<DirectoryPickResult | null> {
  const win = window as unknown as {
    showDirectoryPicker?: (opts?: { mode?: string }) => Promise<FileSystemDirectoryHandle>;
  };
  if (typeof win.showDirectoryPicker !== 'function') {
    return null;
  }
  try {
    const handle = await win.showDirectoryPicker({ mode: 'readwrite' });
    return { folderName: handle.name, handle };
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return null;
    throw err;
  }
}

export function triggerBrowserSave(blob: Blob, fileName: string): string {
  const url = URL.createObjectURL(blob);
  if (saveNativeBlob(blob, fileName)) {
    return url;
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
  return url;
}

/** Convert GitHub webpage blob URLs and Google Drive share URLs to direct download URLs. */
export function normalizeApkDownloadUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  const githubBlob = trimmed.match(
    /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i
  );
  if (githubBlob) {
    const [, owner, repo, branch, path] = githubBlob;
    return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
  }
  if (isGoogleDriveUrl(trimmed)) {
    return normalizeGoogleDriveDownloadUrl(trimmed);
  }
  return trimmed;
}

export function createManagedRecord(
  app: StoreApp,
  destinationFolder: string
): DownloadRecord {
  const normalizedUrl = normalizeApkDownloadUrl(app.downloadUrl);
  const hasRealUrl = Boolean(normalizedUrl && isSafeDownloadUrl(normalizedUrl));
  const rawName = (app.fileName || '').trim();
  const fileName = hasRealUrl
    ? rawName || `${app.id}-${app.currentVersion}.apk`
    : `${app.id}-${app.currentVersion}-release-info.txt`;
  const isDriveHost = isGoogleDriveUrl(normalizedUrl);
  const isApk =
    hasRealUrl &&
    (/\.apk(\?.*|#.*)?$/i.test(fileName) ||
      /\.apk(\?.*|#.*)?$/i.test(normalizedUrl) ||
      /github\.com\/[^/]+\/[^/]+\/releases\/download\//i.test(normalizedUrl) ||
      (isDriveHost &&
        (app.platforms.includes('Android') || !/\.(txt|zip|pdf|json|aab)$/i.test(fileName))));
  const estimatedBytes =
    app.fileSizeBytes > 0 ? app.fileSizeBytes : hasRealUrl ? 0 : 1280;

  return {
    id: `dl-${app.id}-${Date.now()}`,
    appId: app.id,
    appTitle: app.title,
    authorName: app.authorName,
    version: app.currentVersion,
    category: app.category,
    packageName: app.packageName,
    coverUrl: app.coverUrl,
    coverPreset: app.coverPreset,
    fileName,
    fileSizeLabel: hasRealUrl ? app.fileSize : 'Release info',
    totalBytes: estimatedBytes,
    downloadedBytes: 0,
    progress: 0,
    etaSeconds: null,
    speedBps: 0,
    destinationFolder: destinationFolder || 'Downloads/StudioStore',
    downloadUrl: normalizedUrl,
    isApk,
    isManifestFallback: !hasRealUrl,
    status: 'downloading',
    startedAt: Date.now(),
  };
}

export type TransferMode =
  | 'native_streaming'
  | 'native_download_manager'
  | 'manifest_fallback'
  | 'browser_file'
  | 'browser_redirect';

export async function runManagedTransfer(options: {
  record: DownloadRecord;
  app: StoreApp;
  signal: AbortSignal;
  isPaused: () => boolean;
  directoryHandle?: FileSystemDirectoryHandle | null;
  onProgress: (patch: Partial<DownloadRecord>) => void;
}): Promise<{
  mode: TransferMode;
  blob: Blob;
  objectUrl: string;
  fileName: string;
  totalBytes: number;
  savedToFolder: boolean;
}> {
  const { record, app, signal, isPaused, directoryHandle, onProgress } = options;

  // Metadata-only / showcase fallback: emit a crisp release manifest file with short animated progress
  if (record.isManifestFallback || !isSafeDownloadUrl(record.downloadUrl)) {
    const manifest = buildReleaseManifestText(app);
    const blob = new Blob([manifest], { type: 'text/plain;charset=utf-8' });
    const total = blob.size;
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      while (isPaused()) {
        if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        await new Promise((r) => setTimeout(r, 120));
      }
      await new Promise((r) => setTimeout(r, 95));
      const downloaded = Math.round((total * i) / steps);
      onProgress({
        downloadedBytes: downloaded,
        totalBytes: total,
        progress: Math.round((i / steps) * 100),
        speedBps: total * 2,
        etaSeconds: i < steps ? 0.5 : 0,
      });
    }
    let savedToFolder = false;
    if (directoryHandle) {
      savedToFolder = await writeToDirectoryHandle(directoryHandle, record.fileName, blob);
    }
    const objectUrl = URL.createObjectURL(blob);
    return {
      mode: 'manifest_fallback',
      blob,
      objectUrl,
      fileName: record.fileName,
      totalBytes: total,
      savedToFolder,
    };
  }

  // Inside the native Android APK shell, stream HTTPS APKs directly into Android's
  // PackageInstaller.Session (Play-Store-style direct install/update), falling back
  // to DownloadManager if PackageInstaller isn't available.
  if (record.isApk && /^https:\/\//i.test(record.downloadUrl)) {
    const streamed = installOrUpdateNativeApk(
      record.downloadUrl,
      record.packageName || '',
      record.appTitle,
      app.id
    );
    if (streamed) {
      const total = record.totalBytes || 0;
      onProgress({
        downloadedBytes: 0,
        totalBytes: total,
        progress: 2,
        etaSeconds: null,
      });
      return {
        mode: 'native_streaming',
        blob: new Blob([], { type: 'application/vnd.android.package-archive' }),
        objectUrl: record.downloadUrl,
        fileName: record.fileName,
        totalBytes: total,
        savedToFolder: true,
      };
    }

    if (downloadNativeFile(record.downloadUrl, record.fileName, record.appTitle)) {
      const total = record.totalBytes || 0;
      return {
        mode: 'native_download_manager',
        blob: new Blob([], { type: 'application/vnd.android.package-archive' }),
        objectUrl: record.downloadUrl,
        fileName: record.fileName,
        totalBytes: total,
        savedToFolder: true,
      };
    }
  }

  const startTs = performance.now();
  try {
    const response = await fetch(record.downloadUrl, { signal, mode: 'cors' });
    if (!response.ok) {
      throw new Error(`Server returned HTTP ${response.status}.`);
    }
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (record.isApk && contentType.includes('text/html')) {
      throw new TypeError('Download link returned an HTML page; opening direct browser download.');
    }
    const contentLengthHeader = response.headers.get('content-length');
    const totalBytes =
      (contentLengthHeader ? parseInt(contentLengthHeader, 10) : 0) || record.totalBytes || 0;

    if (!response.body) {
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      onProgress({
        downloadedBytes: blob.size,
        totalBytes: blob.size,
        progress: 100,
        etaSeconds: 0,
      });
      return {
        mode: 'browser_file',
        blob,
        objectUrl,
        fileName: record.fileName,
        totalBytes: blob.size,
        savedToFolder: false,
      };
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    let lastEmit = 0;

    while (true) {
      while (isPaused()) {
        if (signal.aborted) {
          await reader.cancel().catch(() => {});
          throw new DOMException('Cancelled', 'AbortError');
        }
        await new Promise((r) => setTimeout(r, 150));
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        const now = performance.now();
        if (now - lastEmit >= 120 || received === totalBytes) {
          lastEmit = now;
          const elapsedSec = Math.max(0.1, (now - startTs) / 1000);
          const speedBps = received / elapsedSec;
          const pct =
            totalBytes > 0 ? Math.min(99, Math.round((received / totalBytes) * 100)) : 0;
          const remaining = totalBytes > received ? totalBytes - received : 0;
          const etaSeconds = speedBps > 0 && remaining > 0 ? remaining / speedBps : null;
          onProgress({
            downloadedBytes: received,
            totalBytes: totalBytes || received,
            progress: pct,
            speedBps,
            etaSeconds,
          });
        }
      }
    }

    const blob = new Blob(chunks as BlobPart[], {
      type: record.isApk ? 'application/vnd.android.package-archive' : 'application/octet-stream',
    });
    let savedToFolder = false;
    if (directoryHandle) {
      savedToFolder = await writeToDirectoryHandle(directoryHandle, record.fileName, blob);
    }
    const objectUrl = URL.createObjectURL(blob);
    onProgress({
      downloadedBytes: blob.size,
      totalBytes: blob.size,
      progress: 100,
      etaSeconds: 0,
    });
    return {
      mode: 'browser_file',
      blob,
      objectUrl,
      fileName: record.fileName,
      totalBytes: blob.size,
      savedToFolder,
    };
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') throw err;
    // CORS fallback: hand off to native DownloadManager or direct browser download link
    const isCorsOrNetwork = err instanceof TypeError;
    if (isCorsOrNetwork) {
      const handledNatively = downloadNativeFile(
        record.downloadUrl,
        record.fileName,
        record.appTitle
      );
      if (!handledNatively) {
        const a = document.createElement('a');
        a.href = record.downloadUrl;
        a.download = record.fileName;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      const total = record.totalBytes || 0;
      return {
        mode: handledNatively ? 'native_download_manager' : 'browser_redirect',
        blob: new Blob([], { type: 'application/octet-stream' }),
        objectUrl: record.downloadUrl,
        fileName: record.fileName,
        totalBytes: total,
        savedToFolder: handledNatively,
      };
    }
    throw err;
  }
}

async function writeToDirectoryHandle(
  handle: FileSystemDirectoryHandle,
  fileName: string,
  blob: Blob
): Promise<boolean> {
  try {
    const safeName = fileName.replace(/[\\/:*?"<>|]/g, '_');
    const fileHandle = await handle.getFileHandle(safeName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}
