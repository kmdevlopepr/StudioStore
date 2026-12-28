import { clearDriveAccessToken, connectGoogleDrive, getDriveAccessToken } from '../firebase.ts';

const DRIVE_FOLDER_NAME = 'KM Studio Store APKs';
const DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_ENDPOINT = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveUploadResult {
  fileId: string;
  fileName: string;
  downloadUrl: string;
  viewUrl: string;
  sizeBytes: number;
}

/**
 * Extracts a Google Drive file ID from common Drive share/download URLs:
 * - https://drive.google.com/file/d/<ID>/view?usp=sharing
 * - https://drive.google.com/open?id=<ID>
 * - https://drive.google.com/uc?id=<ID>&export=download
 * - https://drive.usercontent.google.com/download?id=<ID>&export=download&confirm=t
 * - https://docs.google.com/uc?id=<ID>
 */
export function extractGoogleDriveFileId(rawUrl: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host !== 'drive.google.com' &&
    host !== 'drive.usercontent.google.com' &&
    host !== 'docs.google.com'
  ) {
    return null;
  }

  // Never treat folder share links as single APK files
  if (/\/drive\/(?:u\/\d+\/)?folders\//i.test(parsed.pathname)) {
    return null;
  }

  const pathMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (pathMatch) return pathMatch[1];

  const queryId = parsed.searchParams.get('id');
  if (queryId && /^[a-zA-Z0-9_-]{10,}$/.test(queryId)) {
    return queryId;
  }

  return null;
}

export function isGoogleDriveFolderUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  return /^https:\/\/drive\.google\.com\/.*\/folders\//i.test(trimmed);
}

export function isGoogleDriveUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  return /^https:\/\/drive\.(?:usercontent\.)?google\.com\//i.test(trimmed) ||
    /^https:\/\/docs\.google\.com\/uc/i.test(trimmed);
}

export function buildGoogleDriveDirectUrl(fileId: string): string {
  return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t`;
}

export function normalizeGoogleDriveDownloadUrl(rawUrl: string): string {
  const fileId = extractGoogleDriveFileId(rawUrl);
  if (fileId) {
    return buildGoogleDriveDirectUrl(fileId);
  }
  return (rawUrl || '').trim();
}

async function getOrCreateStoreApkFolder(accessToken: string): Promise<string | null> {
  const q = encodeURIComponent(
    `name = '${DRIVE_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchRes = await fetch(
    `${DRIVE_FILES_ENDPOINT}?q=${q}&fields=files(id,name)&pageSize=1`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (searchRes.status === 401) {
    clearDriveAccessToken();
    throw new Error('Google Drive authorization expired. Please reconnect Google Drive and retry.');
  }
  if (!searchRes.ok) return null;
  const searchJson = (await searchRes.json()) as { files?: { id?: string }[] };
  const existingId = searchJson.files?.[0]?.id;
  if (existingId) return existingId;

  const createRes = await fetch(`${DRIVE_FILES_ENDPOINT}?fields=id`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: DRIVE_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createRes.ok) return null;
  const createJson = (await createRes.json()) as { id?: string };
  return createJson.id || null;
}

function uploadFileToResumableSession(
  uploadUrl: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ id: string; name?: string; size?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader(
      'Content-Type',
      file.type || 'application/vnd.android.package-archive'
    );

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0 && onProgress) {
        const pct = Math.max(1, Math.min(96, Math.round((evt.loaded / evt.total) * 95)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}') as {
            id?: string;
            name?: string;
            size?: string;
          };
          if (!parsed.id) {
            reject(new Error('Google Drive upload completed without returning a file ID.'));
            return;
          }
          resolve({ id: parsed.id, name: parsed.name, size: parsed.size });
        } catch {
          reject(new Error('Could not read Google Drive upload response.'));
        }
      } else if (xhr.status === 401) {
        clearDriveAccessToken();
        reject(
          new Error('Google Drive authorization expired. Please reconnect Google Drive and try again.')
        );
      } else {
        reject(new Error(`Google Drive upload failed (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading APK to Google Drive.'));
    };

    xhr.onabort = () => {
      reject(new Error('Google Drive upload was cancelled.'));
    };

    xhr.send(file);
  });
}

async function grantPublicReadPermission(accessToken: string, fileId: string): Promise<void> {
  const permRes = await fetch(
    `${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(fileId)}/permissions?fields=id`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }
  );
  if (permRes.status === 401) {
    clearDriveAccessToken();
    throw new Error('Google Drive authorization expired before making the APK public.');
  }
  if (!permRes.ok) {
    const errText = await permRes.text().catch(() => '');
    throw new Error(
      `APK uploaded to Drive, but could not make it public for visitors (${permRes.status})${
        errText ? `: ${errText.slice(0, 140)}` : '.'
      }`
    );
  }
}

/**
 * Uploads an Android APK file to the connected user's Google Drive using a resumable upload,
 * marks it readable by anyone with the link so anonymous visitors & all users can download it,
 * and returns a direct HTTPS download URL.
 */
export async function uploadApkToGoogleDrive(
  file: File,
  options?: {
    appId?: string;
    onProgress?: (percent: number) => void;
  }
): Promise<DriveUploadResult> {
  let token = getDriveAccessToken();
  if (!token) {
    const conn = await connectGoogleDrive();
    token = conn.accessToken;
  }

  options?.onProgress?.(2);

  const folderId = await getOrCreateStoreApkFolder(token).catch(() => null);
  const metadata: Record<string, unknown> = {
    name: file.name,
    description: options?.appId
      ? `KM Studio Store APK release (${options.appId})`
      : 'KM Studio Store APK release',
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const startRes = await fetch(
    `${DRIVE_UPLOAD_ENDPOINT}?uploadType=resumable&fields=id,name,size`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': file.type || 'application/vnd.android.package-archive',
        'X-Upload-Content-Length': String(file.size),
      },
      body: JSON.stringify(metadata),
    }
  );

  if (startRes.status === 401) {
    clearDriveAccessToken();
    throw new Error('Google Drive authorization expired. Connect Google Drive again and retry.');
  }
  if (!startRes.ok) {
    const errText = await startRes.text().catch(() => '');
    throw new Error(
      `Could not start Google Drive upload (HTTP ${startRes.status})${
        errText ? `: ${errText.slice(0, 140)}` : '.'
      }`
    );
  }

  const uploadUrl = startRes.headers.get('Location');
  if (!uploadUrl) {
    throw new Error('Google Drive did not return a resumable upload session URL.');
  }

  const uploaded = await uploadFileToResumableSession(uploadUrl, file, options?.onProgress);
  options?.onProgress?.(97);

  await grantPublicReadPermission(token, uploaded.id);
  options?.onProgress?.(100);

  return {
    fileId: uploaded.id,
    fileName: uploaded.name || file.name,
    downloadUrl: buildGoogleDriveDirectUrl(uploaded.id),
    viewUrl: `https://drive.google.com/file/d/${uploaded.id}/view`,
    sizeBytes: uploaded.size ? Number(uploaded.size) || file.size : file.size,
  };
}
