import {
  clearDriveAccessToken,
  connectGoogleDrive,
  ensureSilentDriveToken,
  getDriveAccessToken,
  hasDriveAccessToken,
} from '../firebase.ts';

export const DRIVE_FOLDER_NAME = 'StudioStore APKs';
export const DEFAULT_MAX_DRIVE_UPLOAD_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB per APK upload
const RESUMABLE_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MB chunks (required multiple of 256 KiB)

export interface DriveStorageStatus {
  connected: boolean;
  userEmail?: string;
  userName?: string;
  quotaLimitBytes: number;
  quotaUsageBytes: number;
  quotaFreeBytes: number;
  folderId?: string;
  maxFileBytes: number;
}

export interface DriveApkFile {
  id: string;
  name: string;
  sizeBytes: number;
  appId: string;
  downloadUrl: string;
  viewUrl: string;
  modifiedTime: string;
  isPublic: boolean;
}

export interface UploadedDriveApk {
  fileId: string;
  fileName: string;
  appId: string;
  downloadUrl: string;
  viewUrl: string;
  sizeBytes: number;
  folderId: string;
  isPublic: boolean;
}

const folderCacheByToken = new Map<string, string>();
const folderPublicizedSet = new Set<string>();

export function formatDriveSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const gb = 1024 * 1024 * 1024;
  if (bytes >= gb) {
    const val = bytes / gb;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(2)} GB`;
  }
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) {
    return `${mb % 1 === 0 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  const appProxyMatch = trimmed.match(/\/api\/drive\/download\/([a-zA-Z0-9_-]{10,128})(?:\?|$|#)/i);
  if (appProxyMatch) return appProxyMatch[1];

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'drive.google.com' && host !== 'drive.usercontent.google.com') {
      return null;
    }
    const pathMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,128})/i);
    if (pathMatch) return pathMatch[1];
    const idParam = parsed.searchParams.get('id');
    return idParam && /^[a-zA-Z0-9_-]{10,128}$/.test(idParam) ? idParam : null;
  } catch {
    return null;
  }
}

export function extractGoogleDriveResourceKey(rawUrl: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const base = trimmed.startsWith('/') ? 'https://local.invalid' : undefined;
    const parsed = new URL(trimmed, base);
    const rk = parsed.searchParams.get('resourcekey') || parsed.searchParams.get('resourceKey');
    if (rk && /^[a-zA-Z0-9_-]{4,128}$/.test(rk)) {
      return rk;
    }
  } catch {
    const match = trimmed.match(/[?&]resourcekey=([a-zA-Z0-9_-]{4,128})/i);
    if (match) return match[1];
  }
  return null;
}

export function isGoogleDriveUrl(rawUrl: string): boolean {
  return Boolean(extractGoogleDriveFileId(rawUrl));
}

export function isHostedStoreUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  if (extractGoogleDriveFileId(trimmed)) return true;
  try {
    const host = new URL(trimmed).hostname.toLowerCase();
    return (
      host === 'drive.google.com' ||
      host === 'drive.usercontent.google.com' ||
      host === 'raw.githubusercontent.com' ||
      host === 'github.com'
    );
  } catch {
    return false;
  }
}

export function buildAppDirectDownloadPath(fileId: string): string {
  return `/api/drive/download/${encodeURIComponent(fileId)}`;
}

export function buildAppDirectDownloadUrl(fileId: string, fileName?: string): string {
  const basePath = buildAppDirectDownloadPath(fileId);
  const query = fileName?.trim() ? `?filename=${encodeURIComponent(fileName.trim())}` : '';
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${basePath}${query}`;
  }
  return `${basePath}${query}`;
}

export function buildGoogleDriveDownloadUrl(fileId: string): string {
  return buildAppDirectDownloadPath(fileId);
}

export function findMatchingDriveFile(
  app: { id: string; fileName?: string; downloadUrl?: string },
  driveFiles: DriveApkFile[]
): DriveApkFile | null {
  if (!driveFiles.length) return null;
  const urlFileId = extractGoogleDriveFileId(app.downloadUrl || '');
  if (urlFileId) {
    const byId = driveFiles.find((f) => f.id === urlFileId);
    if (byId) return byId;
  }
  const appIdLower = (app.id || '').trim().toLowerCase();
  const fileLower = (app.fileName || '').trim().toLowerCase();
  for (const f of driveFiles) {
    if (appIdLower && f.appId.toLowerCase() === appIdLower) {
      if (!fileLower || f.name.toLowerCase() === fileLower) return f;
    }
    if (fileLower && f.name.toLowerCase() === fileLower) {
      return f;
    }
  }
  return null;
}

async function ensureDriveAccessToken(interactive = true): Promise<string> {
  const existing = getDriveAccessToken();
  if (existing) return existing;
  const silent = await ensureSilentDriveToken();
  if (silent) return silent;
  if (!interactive) {
    throw new Error('Google Drive is not connected yet. Click "Connect Google Drive" first.');
  }
  const res = await connectGoogleDrive();
  return res.accessToken;
}

class DriveScopeError extends Error {
  constructor(message = 'Google Drive permission is missing upload scope. Reconnect Google Drive and approve Drive access.') {
    super(message);
    this.name = 'DriveScopeError';
  }
}

function isInsufficientScopeError(status: number, message: string): boolean {
  if (status !== 403) return false;
  return /insufficient authentication scopes|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions|insufficient_scope/i.test(
    message
  );
}

function isDriveAuthRetryableError(err: unknown): boolean {
  if (err instanceof DriveScopeError) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /insufficient authentication scopes|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions|session expired/i.test(
    msg
  );
}

async function runWithDriveAuthRetry<T>(
  interactive: boolean,
  op: (token: string) => Promise<T>
): Promise<T> {
  const token = await ensureDriveAccessToken(interactive);
  try {
    return await op(token);
  } catch (err) {
    if (!interactive || !isDriveAuthRetryableError(err)) {
      throw err;
    }
    clearDriveAccessToken();
    const reconnected = await connectGoogleDrive({ forcePrompt: true, chooseAccount: false });
    return op(reconnected.accessToken);
  }
}

async function driveFetchJson<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401) {
    clearDriveAccessToken();
    throw new Error('Google Drive session expired. Click "Connect Google Drive" to continue.');
  }
  const body = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string };
  };
  if (!res.ok) {
    const errMsg = body?.error?.message || `Google Drive request failed (HTTP ${res.status}).`;
    if (isInsufficientScopeError(res.status, errMsg)) {
      clearDriveAccessToken();
      throw new DriveScopeError(
        'Google Drive permission needs to be refreshed. Click "Connect Google Drive" and allow file access to upload APKs.'
      );
    }
    throw new Error(errMsg);
  }
  return body;
}

async function ensureFolderPublicRead(token: string, folderId: string): Promise<void> {
  if (folderPublicizedSet.has(folderId)) return;
  try {
    await setPublicDriveReadPermission(token, folderId);
    folderPublicizedSet.add(folderId);
  } catch {
    // Individual file permissions are still set on upload
  }
}

export async function ensureStudioStoreDriveFolder(token: string): Promise<string> {
  const cached = folderCacheByToken.get(token);
  if (cached) {
    await ensureFolderPublicRead(token, cached);
    return cached;
  }

  const query = encodeURIComponent(
    `mimeType = 'application/vnd.google-apps.folder' and name = '${DRIVE_FOLDER_NAME}' and trashed = false`
  );
  const existing = await driveFetchJson<{ files?: Array<{ id?: string; name?: string }> }>(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=5`,
    token
  );
  const existingId = existing.files?.[0]?.id;
  if (existingId) {
    folderCacheByToken.set(token, existingId);
    await ensureFolderPublicRead(token, existingId);
    return existingId;
  }

  const created = await driveFetchJson<{ id?: string }>(
    'https://www.googleapis.com/drive/v3/files?fields=id',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );
  if (!created.id) {
    throw new Error('Could not create the StudioStore APKs folder in Google Drive.');
  }
  folderCacheByToken.set(token, created.id);
  await ensureFolderPublicRead(token, created.id);
  return created.id;
}

export async function fetchGoogleDriveStorageStatus(
  options?: { interactive?: boolean }
): Promise<DriveStorageStatus> {
  if (!hasDriveAccessToken() && !options?.interactive) {
    const silent = await ensureSilentDriveToken();
    if (!silent) {
      return {
        connected: false,
        quotaLimitBytes: 15 * 1024 * 1024 * 1024,
        quotaUsageBytes: 0,
        quotaFreeBytes: 15 * 1024 * 1024 * 1024,
        maxFileBytes: DEFAULT_MAX_DRIVE_UPLOAD_BYTES,
      };
    }
  }

  const token = await ensureDriveAccessToken(Boolean(options?.interactive));
  try {
    const about = await driveFetchJson<{
      user?: { displayName?: string; emailAddress?: string };
      storageQuota?: { limit?: string; usage?: string };
    }>(
      'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress),storageQuota(limit,usage)',
      token
    );
    const limit = Number.parseInt(about.storageQuota?.limit || '', 10) || 15 * 1024 * 1024 * 1024;
    const usage = Number.parseInt(about.storageQuota?.usage || '', 10) || 0;
    const free = Math.max(0, limit - usage);
    return {
      connected: true,
      userEmail: about.user?.emailAddress,
      userName: about.user?.displayName,
      quotaLimitBytes: limit,
      quotaUsageBytes: usage,
      quotaFreeBytes: free,
      maxFileBytes: Math.min(DEFAULT_MAX_DRIVE_UPLOAD_BYTES, free > 0 ? free : DEFAULT_MAX_DRIVE_UPLOAD_BYTES),
    };
  } catch (err) {
    if (!hasDriveAccessToken()) {
      throw err;
    }
    return {
      connected: true,
      quotaLimitBytes: 15 * 1024 * 1024 * 1024,
      quotaUsageBytes: 0,
      quotaFreeBytes: 15 * 1024 * 1024 * 1024,
      maxFileBytes: DEFAULT_MAX_DRIVE_UPLOAD_BYTES,
    };
  }
}

function hasAnyoneReaderPermission(
  permissions?: Array<{ id?: string; type?: string; role?: string }>
): boolean {
  return Boolean(
    permissions?.some(
      (p) => p.type === 'anyone' && (p.role === 'reader' || p.role === 'writer' || p.role === 'owner')
    )
  );
}

export async function listDriveApkFiles(
  options?: { interactive?: boolean }
): Promise<DriveApkFile[]> {
  const token = await ensureDriveAccessToken(Boolean(options?.interactive));
  const folderId = await ensureStudioStoreDriveFolder(token);
  const query = encodeURIComponent(
    `'${folderId}' in parents and trashed = false`
  );
  const res = await driveFetchJson<{
    files?: Array<{
      id?: string;
      name?: string;
      size?: string;
      webViewLink?: string;
      modifiedTime?: string;
      appProperties?: { appId?: string };
      permissions?: Array<{ id?: string; type?: string; role?: string }>;
    }>;
  }>(
    `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime%20desc&pageSize=100&fields=files(id,name,size,webViewLink,modifiedTime,appProperties,permissions(id,type,role))`,
    token
  );

  return (res.files || [])
    .filter((f): f is Required<Pick<typeof f, 'id' | 'name'>> & typeof f => Boolean(f.id && f.name))
    .map((f) => ({
      id: f.id,
      name: f.name,
      sizeBytes: Number.parseInt(f.size || '0', 10) || 0,
      appId: f.appProperties?.appId || '',
      downloadUrl: buildAppDirectDownloadPath(f.id),
      viewUrl: f.webViewLink || `https://drive.google.com/file/d/${encodeURIComponent(f.id)}/view`,
      modifiedTime: f.modifiedTime || '',
      isPublic: hasAnyoneReaderPermission(f.permissions),
    }));
}

async function initiateResumableDriveUpload(
  token: string,
  file: File,
  folderId: string,
  appId?: string
): Promise<string> {
  const mimeType = 'application/vnd.android.package-archive';
  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(file.size),
      },
      body: JSON.stringify({
        name: file.name,
        parents: [folderId],
        mimeType,
        ...(appId ? { appProperties: { appId } } : {}),
      }),
    }
  );
  if (res.status === 401) {
    clearDriveAccessToken();
    throw new Error('Google Drive session expired. Reconnect Google Drive and retry.');
  }
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    const errMsg =
      errBody?.error?.message || `Could not start Google Drive upload (HTTP ${res.status}).`;
    if (isInsufficientScopeError(res.status, errMsg)) {
      clearDriveAccessToken();
      throw new DriveScopeError(
        'Google Drive permission needs to be refreshed. Click "Connect Google Drive" and allow file access to upload APKs.'
      );
    }
    throw new Error(errMsg);
  }
  const uploadUri = res.headers.get('Location');
  if (!uploadUri) {
    throw new Error('Google Drive did not return a resumable upload session URL.');
  }
  return uploadUri;
}

function uploadChunkWithProgress(
  uploadUri: string,
  chunk: Blob,
  startByte: number,
  endByte: number,
  totalBytes: number,
  onChunkProgress: (loadedInChunk: number) => void
): Promise<{ status: number; responseText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUri, true);
    xhr.setRequestHeader('Content-Range', `bytes ${startByte}-${endByte}/${totalBytes}`);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onChunkProgress(ev.loaded);
      }
    };
    xhr.onload = () => {
      resolve({ status: xhr.status, responseText: xhr.responseText || '' });
    };
    xhr.onerror = () => reject(new Error('Network error while uploading APK to Google Drive.'));
    xhr.onabort = () => reject(new Error('Google Drive upload was cancelled.'));
    xhr.send(chunk);
  });
}

async function setPublicDriveReadPermission(token: string, fileId: string): Promise<void> {
  const existing = await driveFetchJson<{
    permissions?: Array<{ id?: string; type?: string; role?: string }>;
  }>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions?fields=permissions(id,type,role)`,
    token
  ).catch(() => ({ permissions: [] }));

  if (!hasAnyoneReaderPermission(existing.permissions)) {
    await driveFetchJson(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`,
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'reader',
          type: 'anyone',
          allowFileDiscovery: false,
        }),
      }
    );
  }

  await driveFetchJson(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id`,
    token,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        copyRequiresWriterPermission: false,
        viewersCanCopyContent: true,
      }),
    }
  ).catch(() => {});
}

export async function authorizeDriveFileForAllUsers(
  fileId: string,
  options?: { interactiveAuth?: boolean }
): Promise<{ fileId: string; downloadUrl: string; isPublic: boolean }> {
  const cleanId = (fileId || '').trim();
  if (!cleanId) {
    throw new Error('Missing Google Drive file ID.');
  }
  const token = await ensureDriveAccessToken(options?.interactiveAuth ?? true);
  await setPublicDriveReadPermission(token, cleanId);
  return {
    fileId: cleanId,
    downloadUrl: buildAppDirectDownloadPath(cleanId),
    isPublic: true,
  };
}

export async function authorizeAllDriveApkFiles(): Promise<{
  authorizedCount: number;
  total: number;
}> {
  const token = await ensureDriveAccessToken(true);
  const files = await listDriveApkFiles({ interactive: true });
  let authorizedCount = 0;
  for (const file of files) {
    if (!file.isPublic) {
      await setPublicDriveReadPermission(token, file.id);
      authorizedCount += 1;
    }
  }
  return { authorizedCount, total: files.length };
}

export async function uploadApkToGoogleDrive(
  file: File,
  options?: {
    appId?: string;
    interactiveAuth?: boolean;
    onProgress?: (percent: number) => void;
  }
): Promise<UploadedDriveApk> {
  if (!file || file.size === 0) {
    throw new Error('Selected APK file is empty.');
  }
  if (!/\.(apk|aab|apks|zip)$/i.test(file.name)) {
    throw new Error('Only .apk, .aab, .apks, or .zip files can be uploaded to Google Drive.');
  }
  if (file.size > DEFAULT_MAX_DRIVE_UPLOAD_BYTES) {
    throw new Error(
      `This APK is ${formatDriveSize(file.size)}, which exceeds the ${formatDriveSize(
        DEFAULT_MAX_DRIVE_UPLOAD_BYTES
      )} upload limit.`
    );
  }

  const interactiveAuth = options?.interactiveAuth ?? true;
  const performUpload = async (token: string) => {
    options?.onProgress?.(2);
    const folderId = await ensureStudioStoreDriveFolder(token);
    const uploadUri = await initiateResumableDriveUpload(
      token,
      file,
      folderId,
      options?.appId?.trim() || undefined
    );
    return { token, folderId, uploadUri };
  };
  const { token, folderId, uploadUri } = await runWithDriveAuthRetry(interactiveAuth, performUpload);

  let uploadedId = '';
  let uploadedName = file.name;
  let uploadedSize = file.size;
  let viewUrl = '';

  let offset = 0;
  while (offset < file.size) {
    const endExclusive = Math.min(file.size, offset + RESUMABLE_CHUNK_BYTES);
    const chunk = file.slice(offset, endExclusive);
    const res = await uploadChunkWithProgress(
      uploadUri,
      chunk,
      offset,
      endExclusive - 1,
      file.size,
      (loadedInChunk) => {
        const totalLoaded = Math.min(file.size, offset + loadedInChunk);
        const pct = Math.min(94, Math.max(3, Math.round((totalLoaded / file.size) * 94)));
        options?.onProgress?.(pct);
      }
    );

    if (res.status === 308) {
      offset = endExclusive;
      continue;
    }

    if (res.status >= 200 && res.status < 300) {
      const parsed = JSON.parse(res.responseText || '{}') as {
        id?: string;
        name?: string;
        size?: string;
        webViewLink?: string;
      };
      if (!parsed.id) {
        throw new Error('Google Drive upload completed without a file ID.');
      }
      uploadedId = parsed.id;
      uploadedName = parsed.name || file.name;
      uploadedSize = Number.parseInt(parsed.size || '', 10) || file.size;
      viewUrl =
        parsed.webViewLink ||
        `https://drive.google.com/file/d/${encodeURIComponent(parsed.id)}/view`;
      break;
    }

    if (res.status === 401) {
      clearDriveAccessToken();
      throw new Error('Google Drive session expired. Reconnect Google Drive and retry.');
    }

    let message = `Google Drive upload failed (HTTP ${res.status}).`;
    try {
      const errJson = JSON.parse(res.responseText || '{}') as { error?: { message?: string } };
      if (errJson?.error?.message) message = errJson.error.message;
    } catch {
      // Keep default status message
    }
    if (isInsufficientScopeError(res.status, message)) {
      clearDriveAccessToken();
      throw new DriveScopeError(
        'Google Drive permission needs to be refreshed. Click "Connect Google Drive" and allow file access to upload APKs.'
      );
    }
    throw new Error(message);
  }

  if (!uploadedId) {
    throw new Error('Google Drive upload did not finish cleanly.');
  }

  options?.onProgress?.(96);
  await setPublicDriveReadPermission(token, uploadedId);
  options?.onProgress?.(100);

  return {
    fileId: uploadedId,
    fileName: uploadedName,
    appId: options?.appId?.trim() || '',
    downloadUrl: buildAppDirectDownloadPath(uploadedId),
    viewUrl,
    sizeBytes: uploadedSize,
    folderId,
    isPublic: true,
  };
}

export async function deleteDriveApkFile(fileId: string): Promise<void> {
  const cleanId = (fileId || '').trim();
  if (!cleanId) return;
  const token = await ensureDriveAccessToken(true);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(cleanId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (res.status === 401) {
    clearDriveAccessToken();
    throw new Error('Google Drive session expired. Reconnect Google Drive and retry.');
  }
  if (!res.ok && res.status !== 404) {
    const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    const errMsg = body?.error?.message || `Could not delete file from Google Drive (HTTP ${res.status}).`;
    if (isInsufficientScopeError(res.status, errMsg)) {
      clearDriveAccessToken();
      throw new DriveScopeError(
        'Google Drive permission needs to be refreshed. Click "Connect Google Drive" and allow file access.'
      );
    }
    throw new Error(errMsg);
  }
}
