import type { DownloadRecord, StoreApp } from '../types.ts';
import { buildReleaseManifestText, isSafeDownloadUrl } from './sqlExport.ts';
import {
  extractGoogleDriveFileId,
  extractGoogleDriveResourceKey,
} from './googleDriveStorage.ts';
import {
  downloadNativeFile,
  hasNativeFolderPicker,
  installOrUpdateNativeApk,
  requestNativeFolderPicker,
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
  if (hasNativeFolderPicker()) {
    try {
      const pickedPath = await requestNativeFolderPicker();
      if (pickedPath) {
        return { folderName: pickedPath, handle: null };
      }
      return null;
    } catch {
      // Fall through to showDirectoryPicker if available
    }
  }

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

export function triggerBrowserSave(blob: Blob, fileName: string, folderPath?: string): string {
  const url = URL.createObjectURL(blob);
  if (saveNativeBlob(blob, fileName, folderPath)) {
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

const LARGE_STREAM_TO_DISK_BYTES = 350 * 1024 * 1024; // Avoid buffering >350 MB files in JS RAM
const PROXY_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MiB chunks stay well under Cloud Run's 32 MiB HTTP/1.1 cap

const HOSTED_API_ORIGIN =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: { VITE_API_ORIGIN?: string } }).env?.VITE_API_ORIGIN) ||
  'https://ais-pre-xxlwquuwrvf7yhsr6qnh6v-734966080533.europe-west2.run.app';

export function resolveHostedApiUrl(url: string): string {
  if (!url.startsWith('/')) return url;
  if (typeof window === 'undefined') return url;
  const proto = window.location?.protocol || '';
  const host = window.location?.hostname || '';
  const win = window as unknown as {
    StudioStoreNative?: unknown;
    BuildShelfNative?: unknown;
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  const isCapacitorOrLocalShell =
    proto === 'capacitor:' ||
    proto === 'file:' ||
    ((host === 'localhost' || host === '127.0.0.1') &&
      (proto === 'https:' ||
        Boolean(win.StudioStoreNative || win.BuildShelfNative || win.Capacitor?.isNativePlatform?.())));
  if (isCapacitorOrLocalShell) {
    return `${HOSTED_API_ORIGIN.replace(/\/+$/, '')}${url}`;
  }
  if (window.location?.origin) {
    return `${window.location.origin}${url}`;
  }
  return url;
}

function isEphemeralDriveCdnUrl(url: string): boolean {
  return /\.googleusercontent\.com\/.*(?:securesc|download)/i.test(url);
}

function parseTotalFromContentRange(header: string | null): number {
  if (!header) return 0;
  const match = header.match(/\/(\d+)$/);
  return match?.[1] ? Number.parseInt(match[1], 10) || 0 : 0;
}

async function resolveDirectDriveInfo(
  fileId: string,
  fileName: string,
  signal: AbortSignal,
  resourceKey?: string | null
): Promise<{ directUrl: string; sizeBytes: number }> {
  const rkParam = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : '';
  const statelessDirect = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t${rkParam}`;
  const resolveUrl = resolveHostedApiUrl(
    `/api/drive/resolve/${encodeURIComponent(fileId)}?filename=${encodeURIComponent(fileName)}${rkParam}`
  );
  const res = await fetch(resolveUrl, { signal });
  if (res.ok) {
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      directUrl?: string;
      sizeBytes?: number;
    };
    const candidate = data.directUrl || '';
    const safeUrl = candidate && !isEphemeralDriveCdnUrl(candidate) ? candidate : statelessDirect;
    if (data.ok) {
      return { directUrl: safeUrl, sizeBytes: data.sizeBytes || 0 };
    }
  } else if (res.status === 403 || res.status === 404) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    if (errBody.error) {
      throw new Error(errBody.error);
    }
  }
  return {
    directUrl: statelessDirect,
    sizeBytes: 0,
  };
}

async function readStreamChunks(options: {
  response: Response;
  signal: AbortSignal;
  isPaused: () => boolean;
  chunks: Uint8Array[];
  initialReceived: number;
  expectedTotal: number;
  startTs: number;
  onProgress: (patch: Partial<DownloadRecord>) => void;
}): Promise<number> {
  const { response, signal, isPaused, chunks, initialReceived, expectedTotal, startTs, onProgress } = options;
  if (!response.body) {
    const buf = new Uint8Array(await response.arrayBuffer());
    if (buf.byteLength > 0) chunks.push(buf);
    return buf.byteLength;
  }

  const reader = response.body.getReader();
  let chunkBytes = 0;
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
    if (value && value.byteLength > 0) {
      chunks.push(value);
      chunkBytes += value.byteLength;
      const totalReceived = initialReceived + chunkBytes;
      const now = performance.now();
      if (now - lastEmit >= 120 || (expectedTotal > 0 && totalReceived >= expectedTotal)) {
        lastEmit = now;
        const elapsedSec = Math.max(0.1, (now - startTs) / 1000);
        const speedBps = totalReceived / elapsedSec;
        const pct =
          expectedTotal > 0 ? Math.min(99, Math.round((totalReceived / expectedTotal) * 100)) : 0;
        const remaining = expectedTotal > totalReceived ? expectedTotal - totalReceived : 0;
        const etaSeconds = speedBps > 0 && remaining > 0 ? remaining / speedBps : null;
        onProgress({
          downloadedBytes: totalReceived,
          totalBytes: expectedTotal || totalReceived,
          progress: pct,
          speedBps,
          etaSeconds,
        });
      }
    }
  }
  return chunkBytes;
}

/** Convert GitHub blob URLs and Google Drive links to direct in-app download URLs. */
export function normalizeApkDownloadUrl(rawUrl: string, fileName?: string): string {
  const trimmed = (rawUrl || '').trim().replace(/^https?:\/\//i, (m) => m.toLowerCase());
  if (!trimmed) return '';
  const githubBlob = trimmed.match(
    /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i
  );
  if (githubBlob) {
    const [, owner, repo, branch, path] = githubBlob;
    return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
  }
  const driveFileId = extractGoogleDriveFileId(trimmed);
  if (driveFileId) {
    const cleanFileName = (fileName || '').trim().replace(/[\r\n"\\/:*?<>|\x00-\x1f]/g, '_');
    const resourceKey = extractGoogleDriveResourceKey(trimmed);
    const params = new URLSearchParams();
    if (cleanFileName) params.set('filename', cleanFileName);
    if (resourceKey) params.set('resourcekey', resourceKey);
    const query = params.toString();
    const base = `/api/drive/download/${encodeURIComponent(driveFileId)}`;
    return query ? `${base}?${query}` : base;
  }
  if (/^https:\/\/(?:www\.)?dropbox\.com\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      u.searchParams.set('dl', '1');
      return u.toString();
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export function createManagedRecord(
  app: StoreApp,
  destinationFolder: string
): DownloadRecord {
  const rawName = (app.fileName || '').trim();
  const normalizedUrl = normalizeApkDownloadUrl(app.downloadUrl, rawName || `${app.id}-${app.currentVersion}.apk`);
  const hasRealUrl = Boolean(normalizedUrl && isSafeDownloadUrl(normalizedUrl));
  const fileName = hasRealUrl
    ? rawName || `${app.id}-${app.currentVersion}.apk`
    : `${app.id}-${app.currentVersion}-release-info.txt`;
  const isApk =
    hasRealUrl &&
    (/\.apk(\?.*|#.*)?$/i.test(fileName) ||
      /\.apk(\?.*|#.*)?$/i.test(normalizedUrl) ||
      /\/api\/drive\/download\//i.test(normalizedUrl) ||
      /github\.com\/[^/]+\/[^/]+\/releases\/download\//i.test(normalizedUrl));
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

  const isSameOriginProxy = record.downloadUrl.startsWith('/api/drive/download/');
  const driveFileId = extractGoogleDriveFileId(record.downloadUrl);
  const driveResourceKey = extractGoogleDriveResourceKey(record.downloadUrl);
  const driveRkParam = driveResourceKey ? `&resourcekey=${encodeURIComponent(driveResourceKey)}` : '';

  // Inside the native Android APK shell, stream HTTPS APKs directly into Android's
  // PackageInstaller.Session (Play-Store-style direct install/update), falling back
  // to DownloadManager if PackageInstaller isn't available.
  if (record.isApk) {
    let nativeTargetUrl = resolveHostedApiUrl(record.downloadUrl);
    if (isSameOriginProxy && driveFileId) {
      try {
        const resolved = await resolveDirectDriveInfo(
          driveFileId,
          record.fileName,
          signal,
          driveResourceKey
        );
        nativeTargetUrl = resolved.directUrl;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') throw err;
        // If Drive explicitly rejected access (403/404), bubble the clear message instead of passing a JSON error page to Android PackageInstaller.
        if (err instanceof Error && /(not authorized|not found|private)/i.test(err.message)) {
          throw err;
        }
        // Fallback to direct Drive download URL which Android's native bridge resolves with confirm-form & cookie support.
        nativeTargetUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveFileId)}&export=download&confirm=t${driveRkParam}`;
      }
    }

    if (/^https?:\/\//i.test(nativeTargetUrl)) {
      const streamed = installOrUpdateNativeApk(
        nativeTargetUrl,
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
          objectUrl: nativeTargetUrl,
          fileName: record.fileName,
          totalBytes: total,
          savedToFolder: true,
        };
      }

      if (downloadNativeFile(nativeTargetUrl, record.fileName, record.appTitle, record.destinationFolder)) {
        const total = record.totalBytes || 0;
        return {
          mode: 'native_download_manager',
          blob: new Blob([], { type: 'application/vnd.android.package-archive' }),
          objectUrl: nativeTargetUrl,
          fileName: record.fileName,
          totalBytes: total,
          savedToFolder: true,
        };
      }
    }
  }

  // For huge files (>350 MB) hosted via Google Drive, resolve the direct CDN stream
  // and hand off directly to the browser's disk download without buffering gigabytes in RAM.
  if (isSameOriginProxy && driveFileId && record.totalBytes > LARGE_STREAM_TO_DISK_BYTES) {
    const resolved = await resolveDirectDriveInfo(
      driveFileId,
      record.fileName,
      signal,
      driveResourceKey
    );
    const a = document.createElement('a');
    a.href = resolved.directUrl;
    a.download = record.fileName;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    const total = resolved.sizeBytes || record.totalBytes;
    onProgress({
      downloadedBytes: total,
      totalBytes: total,
      progress: 100,
      etaSeconds: 0,
    });
    return {
      mode: 'browser_redirect',
      blob: new Blob([], { type: 'application/octet-stream' }),
      objectUrl: resolved.directUrl,
      fileName: record.fileName,
      totalBytes: total,
      savedToFolder: true,
    };
  }

  const startTs = performance.now();

  // Chunked Range download for our proxy (and direct Drive CDN fallback) so no single HTTP
  // response ever exceeds Cloud Run's 32 MiB HTTP/1.1 response cap.
  if (isSameOriginProxy) {
    const downloadChunkedFromUrl = async (targetUrl: string, useCors: boolean) => {
      const chunks: Uint8Array[] = [];
      let received = 0;
      let totalBytes = record.totalBytes || 0;

      while (true) {
        while (isPaused()) {
          if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
          await new Promise((r) => setTimeout(r, 150));
        }

        const endByte =
          totalBytes > 0
            ? Math.min(totalBytes - 1, received + PROXY_CHUNK_BYTES - 1)
            : received + PROXY_CHUNK_BYTES - 1;

        const response = await fetch(targetUrl, {
          signal,
          ...(useCors ? { mode: 'cors' as RequestMode } : {}),
          headers: {
            Range: `bytes=${received}-${endByte}`,
          },
        });

        if (!response.ok) {
          const contentTypeErr = (response.headers.get('content-type') || '').toLowerCase();
          if (contentTypeErr.includes('application/json')) {
            const errBody = (await response.json().catch(() => ({}))) as { error?: string };
            if (errBody.error) {
              throw new Error(errBody.error);
            }
          }
          const httpErr = new Error(
            response.status === 404
              ? 'APK file not found (HTTP 404). Verify the download link or re-upload the APK in Admin Studio.'
              : `Server returned HTTP ${response.status}.`
          ) as Error & {
            status?: number;
          };
          httpErr.status = response.status;
          throw httpErr;
        }

        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (record.isApk && contentType.includes('text/html')) {
          throw new TypeError('Download link returned an HTML page.');
        }

        if (response.status === 206) {
          const rangeTotal = parseTotalFromContentRange(response.headers.get('content-range'));
          if (rangeTotal > 0) {
            totalBytes = rangeTotal;
          }
        } else {
          const lenHeader = response.headers.get('content-length');
          const parsedLen = lenHeader ? parseInt(lenHeader, 10) : 0;
          if (received === 0 && parsedLen > 0) {
            totalBytes = parsedLen;
          }
        }

        const chunkBytes = await readStreamChunks({
          response,
          signal,
          isPaused,
          chunks,
          initialReceived: received,
          expectedTotal: totalBytes,
          startTs,
          onProgress,
        });

        received += chunkBytes;

        if (response.status !== 206 || chunkBytes === 0 || (totalBytes > 0 && received >= totalBytes)) {
          break;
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
        mode: 'browser_file' as TransferMode,
        blob,
        objectUrl,
        fileName: record.fileName,
        totalBytes: blob.size,
        savedToFolder,
      };
    };

    try {
      return await downloadChunkedFromUrl(resolveHostedApiUrl(record.downloadUrl), false);
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') throw err;
      const status = (err as { status?: number })?.status;
      if (driveFileId && (status === 404 || status === 500 || status === 502 || err instanceof TypeError)) {
        try {
          const resolved = await resolveDirectDriveInfo(
            driveFileId,
            record.fileName,
            signal,
            driveResourceKey
          );
          return await downloadChunkedFromUrl(resolved.directUrl, true);
        } catch (fallbackErr) {
          if ((fallbackErr as DOMException)?.name === 'AbortError') throw fallbackErr;
          const fallbackStatus = (fallbackErr as { status?: number })?.status;
          if (fallbackStatus === 404 || fallbackErr instanceof TypeError) {
            const directUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveFileId)}&export=download&confirm=t${driveRkParam}`;
            const a = document.createElement('a');
            a.href = directUrl;
            a.download = record.fileName;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            document.body.appendChild(a);
            a.click();
            a.remove();
            return {
              mode: 'browser_redirect',
              blob: new Blob([], { type: 'application/octet-stream' }),
              objectUrl: directUrl,
              fileName: record.fileName,
              totalBytes: record.totalBytes || 0,
              savedToFolder: false,
            };
          }
          throw fallbackErr;
        }
      }
      throw err;
    }
  }

  try {
    const response = await fetch(record.downloadUrl, { signal, mode: 'cors' });
    if (!response.ok) {
      const contentTypeErr = (response.headers.get('content-type') || '').toLowerCase();
      if (contentTypeErr.includes('application/json')) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        if (errBody.error) {
          throw new Error(errBody.error);
        }
      }
      if (response.status === 404) {
        throw new Error(
          'APK file not found (HTTP 404). Verify the download link or re-upload the APK in Admin Studio.'
        );
      }
      throw new Error(`Server returned HTTP ${response.status}.`);
    }
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (record.isApk && contentType.includes('text/html')) {
      throw new TypeError('Download link returned an HTML page; opening direct browser download.');
    }
    const contentLengthHeader = response.headers.get('content-length');
    const totalBytes =
      (contentLengthHeader ? parseInt(contentLengthHeader, 10) : 0) || record.totalBytes || 0;

    const chunks: Uint8Array[] = [];
    await readStreamChunks({
      response,
      signal,
      isPaused,
      chunks,
      initialReceived: 0,
      expectedTotal: totalBytes,
      startTs,
      onProgress,
    });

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
        record.appTitle,
        record.destinationFolder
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
