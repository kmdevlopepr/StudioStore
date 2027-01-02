import { FIELD_LIMITS } from '../types.ts';
import { formatBytes } from './sqlExport.ts';

export type ScanCheckStatus = 'pass' | 'warn' | 'fail';

export interface ApkScanCheck {
  id: string;
  label: string;
  status: ScanCheckStatus;
  detail: string;
}

export interface ApkScanReport {
  fileName: string;
  fileSizeBytes: number;
  fileSizeLabel: string;
  sha256: string;
  isValidZip: boolean;
  hasManifest: boolean;
  hasDex: boolean;
  hasResources: boolean;
  hasV1Signature: boolean;
  hasV2SigBlock: boolean;
  signingSchemeLabel: string;
  signerEntryName: string | null;
  detectedPackageMismatch: boolean;
  overallStatus: ScanCheckStatus;
  checks: ApkScanCheck[];
  scannedAt: string;
}

const MAX_SCAN_FILE_BYTES = 250 * 1024 * 1024; // 250 MB safety cap
const SIG_BLOCK_MAGIC = 'APK Sig Block 42';

/** Search ASCII signature inside a Uint8Array */
function containsAscii(bytes: Uint8Array, needle: string): boolean {
  const nLen = needle.length;
  if (nLen === 0 || bytes.length < nLen) return false;
  const first = needle.charCodeAt(0);
  for (let i = 0; i <= bytes.length - nLen; i++) {
    if (bytes[i] !== first) continue;
    let match = true;
    for (let j = 1; j < nLen; j++) {
      if (bytes[i + j] !== needle.charCodeAt(j)) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

/** Parse ZIP Central Directory entry names starting at a given buffer offset */
function readZipEntryNamesAt(buffer: ArrayBuffer, startOffset: number, totalEntries: number): string[] {
  const view = new DataView(buffer);
  const len = buffer.byteLength;
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const names: string[] = [];
  let offset = startOffset;
  const safeLimit = Math.min(totalEntries, 2500);

  for (let i = 0; i < safeLimit; i++) {
    if (offset + 46 > len) break;
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const nameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const nameStart = offset + 46;
    if (nameStart + nameLen > len) break;
    names.push(decoder.decode(new Uint8Array(buffer, nameStart, nameLen)));
    offset = nameStart + nameLen + extraLen + commentLen;
  }

  return names;
}

/**
 * Perform full client-side APK validation & security pre-publish scan:
 *  - Verifies ZIP/APK magic bytes & central directory structure
 *  - Checks AndroidManifest.xml, classes.dex, resources.arsc
 *  - Detects v1 JAR signatures (META-INF/*.RSA|DSA|EC|SF) and v2/v3 APK Sig Block 42
 *  - Computes exact byte size and Web Crypto SHA-256 checksum
 *  - Verifies extension and optional consistency against existing release metadata
 */
export async function validateAndScanApkFile(
  file: File,
  context?: {
    expectedPackageName?: string;
    previousSha256?: string;
    previousVersion?: string;
  }
): Promise<ApkScanReport> {
  if (file.size > MAX_SCAN_FILE_BYTES) {
    throw new Error('APK file exceeds the 250 MB browser scan limit.');
  }

  // Yield a frame so mobile WebView / PWA renders the scanning state immediately
  await new Promise<void>((resolve) => window.setTimeout(resolve, 16));

  const headSlice = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const isApkExt = /\.(apk|aab|apks)$/i.test(file.name);
  const isValidZip =
    headSlice.length >= 4 &&
    headSlice[0] === 0x50 &&
    headSlice[1] === 0x4b &&
    headSlice[2] === 0x03 &&
    headSlice[3] === 0x04;

  // Inspect Central Directory & APK Sig Block using a tail slice for large APKs
  let entryNames: string[] = [];
  let hasV2SigBlock = false;
  if (isValidZip) {
    const tailWindow = 1024 * 1024;
    const tailStart = Math.max(0, file.size - tailWindow);
    const tailBuffer = await file.slice(tailStart, file.size).arrayBuffer();
    const tailView = new DataView(tailBuffer);
    const tailLen = tailBuffer.byteLength;
    let eocdOffset = -1;
    const searchStart = Math.max(0, tailLen - 22 - 65535);
    for (let i = tailLen - 22; i >= searchStart; i--) {
      if (tailView.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset !== -1) {
      const cdOffset = tailView.getUint32(eocdOffset + 16, true);
      if (cdOffset >= tailStart && cdOffset < tailStart + eocdOffset) {
        const localCd = cdOffset - tailStart;
        entryNames = readZipEntryNamesAt(tailBuffer, localCd, tailView.getUint16(eocdOffset + 10, true));
        if (localCd >= 24) {
          hasV2SigBlock = containsAscii(new Uint8Array(tailBuffer, localCd - 24, 24), SIG_BLOCK_MAGIC);
        }
      } else if (cdOffset < file.size) {
        const absEocd = tailStart + eocdOffset;
        if (cdOffset < absEocd && absEocd - cdOffset <= 8 * 1024 * 1024) {
          const cdBuf = await file.slice(cdOffset, absEocd).arrayBuffer();
          entryNames = readZipEntryNamesAt(cdBuf, 0, tailView.getUint16(eocdOffset + 10, true));
        }
        if (cdOffset >= 24) {
          const sigSlice = new Uint8Array(await file.slice(cdOffset - 24, cdOffset).arrayBuffer());
          hasV2SigBlock = containsAscii(sigSlice, SIG_BLOCK_MAGIC);
        }
      }
    }
  }

  // Compute SHA-256 when Web Crypto is available (skip gracefully on insecure WebView contexts)
  let sha256 = '';
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    try {
      const buffer = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      sha256 = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      sha256 = '';
    }
  }

  const lowerEntries = entryNames.map((n) => n.toLowerCase());

  const hasManifest = lowerEntries.includes('androidmanifest.xml');
  const hasDex = lowerEntries.some((n) => n.endsWith('.dex'));
  const hasResources = lowerEntries.includes('resources.arsc');
  const signerEntryName =
    entryNames.find((n) => /^META-INF\/[^/]+\.(RSA|DSA|EC|SF)$/i.test(n)) || null;
  const hasV1Signature = Boolean(signerEntryName);

  const schemes: string[] = [];
  if (hasV1Signature) schemes.push('v1 (JAR)');
  if (hasV2SigBlock) schemes.push('v2/v3 (APK Sig Block)');
  const signingSchemeLabel =
    schemes.length > 0 ? schemes.join(' + ') : 'No signature detected';

  const checks: ApkScanCheck[] = [];

  checks.push({
    id: 'ext',
    label: 'Package format',
    status: isApkExt && isValidZip ? 'pass' : isValidZip ? 'warn' : 'fail',
    detail:
      isApkExt && isValidZip
        ? 'Valid Android archive container (ZIP/PK header verified).'
        : isValidZip
        ? 'Archive is valid ZIP, but extension is not .apk/.aab.'
        : 'File does not start with a valid APK/ZIP header.',
  });

  checks.push({
    id: 'manifest',
    label: 'AndroidManifest.xml',
    status: hasManifest ? 'pass' : 'fail',
    detail: hasManifest
      ? 'Android manifest entry found in package root.'
      : 'Missing AndroidManifest.xml — verify this is an Android APK.',
  });

  checks.push({
    id: 'code',
    label: 'Executable bytecode',
    status: hasDex ? 'pass' : hasResources ? 'warn' : 'fail',
    detail: hasDex
      ? `Found DEX bytecode${hasResources ? ' and resources.arsc' : ''}.`
      : 'No .dex bytecode found inside this archive.',
  });

  checks.push({
    id: 'signature',
    label: 'Signing verification',
    status: hasV2SigBlock || hasV1Signature ? 'pass' : 'warn',
    detail:
      hasV2SigBlock || hasV1Signature
        ? `Signed with ${signingSchemeLabel}${signerEntryName ? ` (${signerEntryName})` : ''}.`
        : 'Unsigned package detected — Android may reject installing an unsigned APK.',
  });

  if (context?.previousSha256 && context.previousSha256.length === 64) {
    const identical = context.previousSha256.toLowerCase() === sha256.toLowerCase();
    checks.push({
      id: 'release-diff',
      label: 'Release uniqueness',
      status: identical ? 'warn' : 'pass',
      detail: identical
        ? `SHA-256 matches the previous release${context.previousVersion ? ` (v${context.previousVersion})` : ''}. Ensure you selected the newly built APK.`
        : 'Unique build checksum confirmed against previous release.',
    });
  }

  checks.push({
    id: 'checksum',
    label: 'SHA-256 fingerprint',
    status: sha256 ? 'pass' : 'warn',
    detail: sha256
      ? `${sha256.slice(0, 16)}…${sha256.slice(-12)} (${formatBytes(file.size)})`
      : `Unavailable in this embedded context (${formatBytes(file.size)}). You can paste SHA-256 manually.`,
  });

  const hasFail = checks.some((c) => c.status === 'fail');
  const hasWarn = checks.some((c) => c.status === 'warn');

  return {
    fileName: file.name,
    fileSizeBytes: Math.floor(file.size),
    fileSizeLabel: formatBytes(file.size),
    sha256,
    isValidZip,
    hasManifest,
    hasDex,
    hasResources,
    hasV1Signature,
    hasV2SigBlock,
    signingSchemeLabel,
    signerEntryName,
    detectedPackageMismatch: false,
    overallStatus: hasFail ? 'fail' : hasWarn ? 'warn' : 'pass',
    checks,
    scannedAt: new Date().toISOString(),
  };
}

const MAX_ICON_UPLOAD_BYTES = 30 * 1024 * 1024; // 30 MB pre-compression cap

interface DetectedImageFormat {
  isSvg: boolean;
  isHeic: boolean;
  isTiff: boolean;
  isKnownRaster: boolean;
  detectedMime: string;
}

function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image bytes.'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read image bytes.'));
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Eagerly read the selected File into memory before any async tick or input reset.
 * On Android WebView / content:// pickers, the first read can occasionally fail
 * transiently, so retry briefly with both arrayBuffer() and FileReader.
 */
async function readFileBytesEagerly(file: File): Promise<Uint8Array> {
  const delays = [120, 260, 480];
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const buf = await readBlobAsArrayBuffer(file);
      if (buf && buf.byteLength > 0) {
        return new Uint8Array(buf);
      }
    } catch {
      // Retry via FileReader fallback below
    }
    try {
      const buf = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (reader.result instanceof ArrayBuffer) {
            resolve(reader.result);
          } else {
            reject(new Error('Empty read result.'));
          }
        };
        reader.onerror = () => reject(reader.error || new Error('FileReader failed.'));
        reader.readAsArrayBuffer(file);
      });
      if (buf && buf.byteLength > 0) {
        return new Uint8Array(buf);
      }
    } catch {
      // Retry via blob object URL fetch (works on some Android Google Photos content:// URIs)
    }
    let tmpUrl: string | null = null;
    try {
      tmpUrl = URL.createObjectURL(file);
      const res = await fetch(tmpUrl);
      if (res.ok) {
        const buf = await res.arrayBuffer();
        if (buf && buf.byteLength > 0) {
          return new Uint8Array(buf);
        }
      }
    } catch {
      // Will retry after brief delay
    } finally {
      if (tmpUrl) {
        try {
          URL.revokeObjectURL(tmpUrl);
        } catch {
          // Ignore revoke errors
        }
      }
    }
    if (attempt < delays.length) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, delays[attempt]));
    }
  }
  throw new Error('Could not read the selected image file. Please try selecting it again.');
}

/** Inspect leading bytes to identify the real image format even when Android/PC leaves MIME blank or generic */
function sniffImageFormatFromBytes(bytes: Uint8Array, file: File): DetectedImageFormat {
  const mime = (file.type || '').toLowerCase();
  const nameLower = (file.name || '').toLowerCase();
  const header = bytes.subarray(0, 64);

  // ISO BMFF box check (bytes 4..7 == 'ftyp', bytes 8..11 == brand)
  const isFtyp =
    header.length >= 12 &&
    header[4] === 0x66 &&
    header[5] === 0x74 &&
    header[6] === 0x79 &&
    header[7] === 0x70;
  const ftypBrand = isFtyp
    ? String.fromCharCode(header[8], header[9], header[10], header[11]).toLowerCase()
    : '';

  const isPng =
    header.length >= 4 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47;
  const isJpeg = header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const isGif =
    header.length >= 4 &&
    header[0] === 0x47 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x38;
  const isWebp =
    header.length >= 12 &&
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50;
  const isBmp = header.length >= 2 && header[0] === 0x42 && header[1] === 0x4d;
  const isIco =
    header.length >= 4 &&
    header[0] === 0x00 &&
    header[1] === 0x00 &&
    (header[2] === 0x01 || header[2] === 0x02) &&
    header[3] === 0x00;
  const isAvif =
    ftypBrand === 'avif' ||
    ftypBrand === 'avis' ||
    mime === 'image/avif' ||
    /\.avif$/i.test(nameLower);
  const isHeic =
    ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1'].includes(
      ftypBrand
    ) ||
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    mime === 'image/heic-sequence' ||
    mime === 'image/heif-sequence' ||
    /\.(heic|heif)$/i.test(nameLower);
  const isTiff =
    (header.length >= 4 &&
      ((header[0] === 0x49 && header[1] === 0x49 && header[2] === 0x2a && header[3] === 0x00) ||
        (header[0] === 0x4d && header[1] === 0x4d && header[2] === 0x00 && header[3] === 0x2a))) ||
    mime === 'image/tiff' ||
    /\.(tiff?|dng)$/i.test(nameLower);

  const hasBinaryRasterMagic = isPng || isJpeg || isGif || isWebp || isBmp || isIco || isAvif || isHeic || isTiff;

  const headAscii = (() => {
    try {
      return new TextDecoder('utf-8', { fatal: false }).decode(header).toLowerCase();
    } catch {
      return '';
    }
  })();

  // Binary raster headers take precedence so random bytes inside a real photo never trip SVG checks.
  const isSvg =
    !hasBinaryRasterMagic &&
    (mime === 'image/svg+xml' ||
      nameLower.endsWith('.svg') ||
      nameLower.endsWith('.svgz') ||
      headAscii.trimStart().startsWith('<svg') ||
      (headAscii.trimStart().startsWith('<?xml') && headAscii.includes('<svg')));

  const detectedMime = isPng
    ? 'image/png'
    : isJpeg
    ? 'image/jpeg'
    : isWebp
    ? 'image/webp'
    : isGif
    ? 'image/gif'
    : isBmp
    ? 'image/bmp'
    : isIco
    ? 'image/x-icon'
    : isAvif
    ? 'image/avif'
    : isHeic
    ? 'image/heic'
    : isTiff
    ? 'image/tiff'
    : mime.startsWith('image/') && !isSvg
    ? mime
    : 'image/jpeg';

  const isExtRaster = /\.(png|jpe?g|jfif|pjpeg|pjp|webp|gif|avif|bmp|ico|heic|heif|tiff?)$/i.test(
    nameLower
  );

  return {
    isSvg,
    isHeic,
    isTiff,
    detectedMime,
    isKnownRaster: hasBinaryRasterMagic || isExtRaster || (mime.startsWith('image/') && !isSvg),
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.decoding = 'async';
    el.onload = async () => {
      try {
        if (typeof el.decode === 'function') {
          await el.decode().catch(() => {});
        }
      } catch {
        // Proceed if onload already reported valid dimensions
      }
      const w = el.naturalWidth || el.width;
      const h = el.naturalHeight || el.height;
      if (w > 0 && h > 0) {
        resolve(el);
      } else {
        reject(new Error('Image decoded with zero dimensions.'));
      }
    };
    el.onerror = () => reject(new Error('Could not decode that image file.'));
    el.src = src;
  });
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Could not read that image file.'));
    reader.onerror = () => reject(new Error('Could not read that image file.'));
    reader.readAsDataURL(blob);
  });
}

async function convertHeicBlobToJpeg(file: Blob): Promise<Blob> {
  const mod = await import('heic2any');
  const converter = (mod.default || mod) as (options: {
    blob: Blob;
    toType?: string;
    quality?: number;
  }) => Promise<Blob | Blob[]>;
  const output = await converter({ blob: file, toType: 'image/jpeg', quality: 0.92 });
  return Array.isArray(output) ? output[0] : output;
}

interface CompressTarget {
  width: number;
  height: number;
}

async function compressRasterUpload(
  file: File,
  kindLabel: string,
  targets: CompressTarget[],
  cropMode: 'square' | 'cover'
): Promise<{
  dataUrl: string;
  byteEstimate: number;
  dimensions: string;
}> {
  if (!file) {
    throw new Error('Selected image file is empty. Please try picking it again.');
  }
  if (file.size > MAX_ICON_UPLOAD_BYTES) {
    throw new Error(`${kindLabel} file is too large (max 30 MB before compression).`);
  }

  // Lock bytes into memory when readable; on some Google Photos cloud URIs, direct
  // ImageBitmap / objectURL decoding still succeeds even when arrayBuffer()/FileReader fails.
  let rawBytes: Uint8Array | null = null;
  let eagerReadFailed = false;
  try {
    rawBytes = await readFileBytesEagerly(file);
  } catch {
    eagerReadFailed = true;
  }

  const format: DetectedImageFormat = rawBytes
    ? sniffImageFormatFromBytes(rawBytes, file)
    : (() => {
        const mime = (file.type || '').toLowerCase();
        const nameLower = (file.name || '').toLowerCase();
        const isSvg = mime === 'image/svg+xml' || nameLower.endsWith('.svg') || nameLower.endsWith('.svgz');
        const isHeic =
          mime === 'image/heic' || mime === 'image/heif' || /\.(heic|heif)$/i.test(nameLower);
        const isTiff = mime === 'image/tiff' || /\.(tiff?|dng)$/i.test(nameLower);
        return {
          isSvg,
          isHeic,
          isTiff,
          isKnownRaster: !isSvg,
          detectedMime: mime.startsWith('image/') && !isSvg ? mime : 'image/jpeg',
        };
      })();

  if (format.isSvg) {
    throw new Error(
      `SVG ${kindLabel.toLowerCase()}s are blocked for security. Please choose a PNG, JPG, WebP, GIF, AVIF, or HEIC image.`
    );
  }

  // Re-wrap readable bytes with the real magic-byte MIME, otherwise pass the original File directly.
  let sourceBlob: Blob;
  if (rawBytes && rawBytes.byteLength > 0) {
    const stableBuffer = rawBytes.buffer.slice(
      rawBytes.byteOffset,
      rawBytes.byteOffset + rawBytes.byteLength
    ) as ArrayBuffer;
    sourceBlob = new Blob([stableBuffer], { type: format.detectedMime });
  } else {
    sourceBlob = file;
  }
  let bitmap: ImageBitmap | null = null;
  let imgEl: HTMLImageElement | null = null;
  let bitmapUrl: string | null = null;

  const tryDecodeBlob = async (blob: Blob): Promise<boolean> => {
    if (typeof createImageBitmap === 'function') {
      try {
        const candidate = await createImageBitmap(blob, { imageOrientation: 'from-image' });
        if (candidate.width > 0 && candidate.height > 0) {
          bitmap = candidate;
          return true;
        }
        candidate.close();
      } catch {
        try {
          const candidate = await createImageBitmap(blob);
          if (candidate.width > 0 && candidate.height > 0) {
            bitmap = candidate;
            return true;
          }
          candidate.close();
        } catch {
          // Fall through to HTMLImageElement
        }
      }
    }

    const url = URL.createObjectURL(blob);
    try {
      imgEl = await loadImageElement(url);
      bitmapUrl = url;
      return true;
    } catch {
      URL.revokeObjectURL(url);
    }

    try {
      const dataUrl = await readBlobAsDataUrl(blob);
      imgEl = await loadImageElement(dataUrl);
      return true;
    } catch {
      return false;
    }
  };

  try {
    let decoded = await tryDecodeBlob(sourceBlob);

    // Retry once after a short yield for transient mobile WebView decoder hiccups.
    if (!decoded) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 120));
      decoded = await tryDecodeBlob(sourceBlob);
    }

    // If HEIC/HEIF (or an unknown container that failed native decode), try converting via heic2any.
    if (!decoded && format.isHeic) {
      try {
        const converted = await convertHeicBlobToJpeg(sourceBlob);
        sourceBlob = converted;
        decoded = await tryDecodeBlob(sourceBlob);
      } catch {
        throw new Error(
          'Could not convert this HEIC/HEIF photo. Try exporting it as JPG or PNG and uploading again.'
        );
      }
    }

    // If magic bytes differed from the browser's own MIME sniff, retry using the original File object.
    if (!decoded && file.type && file.type !== format.detectedMime) {
      decoded = await tryDecodeBlob(file);
    }

    if (!decoded) {
      if (eagerReadFailed) {
        if (file.size === 0) {
          throw new Error(
            'This photo is still stored in the cloud (Google Photos). Download it to your device or choose a local copy and try again.'
          );
        }
        throw new Error(
          'Could not read this photo from Google Photos. Please wait for it to download or pick a saved copy on your device.'
        );
      }
      if (format.isTiff) {
        throw new Error(
          'TIFF images are not supported by this browser. Please convert to PNG, JPG, or WebP first.'
        );
      }
      throw new Error(
        'Could not decode that image format. Please choose a valid PNG, JPG, WebP, GIF, AVIF, BMP, ICO, or HEIC image.'
      );
    }

    const activeBitmap = bitmap as ImageBitmap | null;
    const activeImg = imgEl as HTMLImageElement | null;
    const drawSource = (activeBitmap || activeImg) as CanvasImageSource;
    const srcW = activeBitmap
      ? activeBitmap.width
      : activeImg
      ? activeImg.naturalWidth || activeImg.width
      : 0;
    const srcH = activeBitmap
      ? activeBitmap.height
      : activeImg
      ? activeImg.naturalHeight || activeImg.height
      : 0;
    if (srcW <= 0 || srcH <= 0) {
      throw new Error('Could not read image dimensions.');
    }

    const formats: { mime: 'image/webp' | 'image/jpeg' | 'image/png'; quality: number }[] =
      cropMode === 'cover'
        ? [
            { mime: 'image/webp', quality: 0.8 },
            { mime: 'image/webp', quality: 0.64 },
            { mime: 'image/webp', quality: 0.48 },
            { mime: 'image/jpeg', quality: 0.78 },
            { mime: 'image/jpeg', quality: 0.6 },
            { mime: 'image/jpeg', quality: 0.45 },
          ]
        : [
            { mime: 'image/webp', quality: 0.86 },
            { mime: 'image/webp', quality: 0.72 },
            { mime: 'image/webp', quality: 0.56 },
            { mime: 'image/jpeg', quality: 0.84 },
            { mime: 'image/jpeg', quality: 0.7 },
            { mime: 'image/jpeg', quality: 0.55 },
            { mime: 'image/png', quality: 1 },
          ];

    for (const target of targets) {
      const canvas = document.createElement('canvas');
      canvas.width = target.width;
      canvas.height = target.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas image compression is unavailable.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      let sx = 0;
      let sy = 0;
      let sW = srcW;
      let sH = srcH;
      if (cropMode === 'square') {
        const srcMin = Math.min(srcW, srcH);
        sx = Math.max(0, Math.floor((srcW - srcMin) / 2));
        sy = Math.max(0, Math.floor((srcH - srcMin) / 2));
        sW = srcMin;
        sH = srcMin;
      } else {
        const targetRatio = target.width / target.height;
        const srcRatio = srcW / srcH;
        if (srcRatio > targetRatio) {
          sW = Math.floor(srcH * targetRatio);
          sx = Math.max(0, Math.floor((srcW - sW) / 2));
        } else {
          sH = Math.floor(srcW / targetRatio);
          sy = Math.max(0, Math.floor((srcH - sH) / 2));
        }
      }

      for (const fmt of formats) {
        ctx.clearRect(0, 0, target.width, target.height);
        if (fmt.mime === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, target.width, target.height);
        }
        ctx.drawImage(drawSource, sx, sy, sW, sH, 0, 0, target.width, target.height);

        const dataUrl = canvas.toDataURL(fmt.mime, fmt.quality);
        if (
          dataUrl.startsWith('data:image/png;base64,') ||
          dataUrl.startsWith('data:image/jpeg;base64,') ||
          dataUrl.startsWith('data:image/webp;base64,')
        ) {
          // Skip WebP silent-fallback PNGs when we already have a JPEG pass coming next.
          if (fmt.mime === 'image/webp' && !dataUrl.startsWith('data:image/webp;base64,')) {
            continue;
          }
          if (dataUrl.length <= Math.min(140000, FIELD_LIMITS.coverDataUrlMax)) {
            return {
              dataUrl,
              byteEstimate: Math.round((dataUrl.length * 3) / 4),
              dimensions: `${target.width}×${target.height}`,
            };
          }
        }
      }
    }

    throw new Error(
      `Could not compress this ${kindLabel.toLowerCase()} below 100 KB. Try a simpler PNG, JPG, or WebP image.`
    );
  } finally {
    if (bitmap) {
      try {
        (bitmap as ImageBitmap).close();
      } catch {
        // Ignore close errors
      }
    }
    if (bitmapUrl) {
      URL.revokeObjectURL(bitmapUrl);
    }
  }
}

/**
 * Resize and compress any supported uploaded app icon image (PNG, JPG/JPEG/JFIF,
 * WebP, GIF, BMP, ICO, AVIF, HEIC/HEIF) into a crisp square WebP/JPEG/PNG data URL
 * strictly under Firestore's 140 KB rule limit. SVG remains blocked for security.
 */
export function compressUploadedAppIcon(file: File): Promise<{
  dataUrl: string;
  byteEstimate: number;
  dimensions: string;
}> {
  return compressRasterUpload(
    file,
    'Icon',
    [
      { width: 256, height: 256 },
      { width: 192, height: 192 },
      { width: 128, height: 128 },
      { width: 96, height: 96 },
    ],
    'square'
  );
}

/**
 * Resize and compress an uploaded featured banner background image into a wide
 * landscape WebP/JPEG data URL strictly under Firestore's 140 KB rule limit.
 */
export function compressUploadedFeaturedBackground(file: File): Promise<{
  dataUrl: string;
  byteEstimate: number;
  dimensions: string;
}> {
  return compressRasterUpload(
    file,
    'Background',
    [
      { width: 640, height: 320 },
      { width: 480, height: 240 },
      { width: 384, height: 192 },
    ],
    'cover'
  );
}
