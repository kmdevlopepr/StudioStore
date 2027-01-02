/// <reference types="node" />
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import express, { type NextFunction, type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DRIVE_FILE_ID_REGEX = /^[a-zA-Z0-9_-]{10,128}$/;
const DRIVE_RESOURCE_KEY_REGEX = /^[a-zA-Z0-9_-]{4,128}$/;

function sanitizeResourceKey(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  return DRIVE_RESOURCE_KEY_REGEX.test(str) ? str : '';
}

function buildDriveCandidateUrls(fileId: string, resourceKey = ''): string[] {
  const encodedId = encodeURIComponent(fileId);
  const rkParam = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : '';
  return [
    `https://drive.usercontent.google.com/download?id=${encodedId}&export=download&confirm=t${rkParam}`,
    `https://drive.google.com/uc?export=download&confirm=t&id=${encodedId}${rkParam}`,
    `https://drive.google.com/uc?export=download&id=${encodedId}${rkParam}`,
  ];
}

function isAllowedGoogleDriveHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'drive.google.com' ||
    host === 'drive.usercontent.google.com' ||
    host === 'docs.google.com' ||
    host.endsWith('.googleusercontent.com')
  );
}

function sanitizeDownloadFilename(rawName: unknown, fallback = 'studiostore-app.apk'): string {
  const str = typeof rawName === 'string' ? rawName : '';
  const cleaned = str
    .replace(/[\r\n"\\/:*?<>|\x00-\x1f]/g, '_')
    .trim()
    .slice(0, 160);
  return cleaned || fallback;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function extractDriveConfirmUrl(html: string): string | null {
  const formMatch = html.match(/<form[^>]*id=["']download-form["'][^>]*action=["']([^"']+)["'][^>]*>([\s\S]*?)<\/form>/i);
  if (formMatch) {
    const actionUrl = decodeHtmlEntities(formMatch[1]);
    const formBody = formMatch[2];
    try {
      const target = new URL(actionUrl);
      if (!isAllowedGoogleDriveHost(target.hostname)) return null;
      const inputMatches = formBody.matchAll(/<input[^>]*type=["']hidden["'][^>]*>/gi);
      for (const m of inputMatches) {
        const tag = m[0];
        const nameMatch = tag.match(/name=["']([^"']+)["']/i);
        const valueMatch = tag.match(/value=["']([^"']*)["']/i);
        if (nameMatch?.[1]) {
          target.searchParams.set(nameMatch[1], decodeHtmlEntities(valueMatch?.[1] ?? ''));
        }
      }
      if (!target.searchParams.has('confirm')) {
        target.searchParams.set('confirm', 't');
      }
      return target.toString();
    } catch {
      return null;
    }
  }
  const confirmHref = html.match(/href=["'](https:\/\/drive(?:\.usercontent)?\.google\.com\/[^"']*confirm=[^"']+)["']/i);
  if (confirmHref?.[1]) {
    return decodeHtmlEntities(confirmHref[1]);
  }
  return null;
}

async function fetchDriveUpstream(
  initialUrl: string,
  method: 'GET' | 'HEAD',
  rangeHeader: string | undefined,
  signal: AbortSignal
): Promise<globalThis.Response> {
  let currentUrl = initialUrl;
  let cookieJar = '';

  for (let hop = 0; hop < 6; hop += 1) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !isAllowedGoogleDriveHost(parsed.hostname)) {
      throw new Error('Blocked redirect to non-Google Drive host.');
    }

    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
    };
    if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader)) {
      headers.Range = rangeHeader;
    }
    if (cookieJar) {
      headers.Cookie = cookieJar;
    }

    const upstream = await fetch(currentUrl, {
      method: hop === 0 && method === 'HEAD' ? 'GET' : method,
      headers,
      redirect: 'manual',
      signal,
    });

    const setCookie = upstream.headers.get('set-cookie');
    if (setCookie) {
      const pairs = setCookie
        .split(/,(?=[^ ;]+=)/)
        .map((c) => c.split(';')[0].trim())
        .filter(Boolean);
      if (pairs.length > 0) {
        cookieJar = pairs.join('; ');
      }
    }

    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get('location');
      await upstream.body?.cancel().catch(() => {});
      if (!location) {
        throw new Error('Google Drive returned an empty redirect.');
      }
      const nextUrl = new URL(location, currentUrl);
      if (nextUrl.hostname.toLowerCase() === 'accounts.google.com') {
        const authErr = new Error('PRIVATE_DRIVE_FILE');
        throw authErr;
      }
      currentUrl = nextUrl.toString();
      continue;
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    if (upstream.ok && contentType.includes('text/html')) {
      const html = await upstream.text();
      if (
        html.includes('accounts.google.com') ||
        html.includes('ServiceLogin') ||
        html.includes('You need access')
      ) {
        throw new Error('PRIVATE_DRIVE_FILE');
      }
      const confirmUrl = extractDriveConfirmUrl(html);
      if (confirmUrl) {
        currentUrl = confirmUrl;
        continue;
      }
      throw new Error('HTML_INTERSTITIAL');
    }

    return upstream;
  }

  throw new Error('Too many redirects from Google Drive.');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, storage: 'google-drive' });
  });

  const portalFilePath = path.join(__dirname, 'public', 'portal.html');
  app.get(['/portal', '/download', '/portal.html'], (_req: Request, res: Response) => {
    res.sendFile(portalFilePath);
  });

  async function resolveDriveFinalInfo(
    fileId: string,
    signal: AbortSignal,
    resourceKey = ''
  ): Promise<{ directUrl: string; upstream: globalThis.Response }> {
    const entryCandidates = buildDriveCandidateUrls(fileId, resourceKey);

    let lastUpstream: globalThis.Response | null = null;
    let lastCandidate = entryCandidates[0];

    for (const candidateUrl of entryCandidates) {
      const rangeModes: (string | undefined)[] = ['bytes=0-0', undefined];
      for (const rangeValue of rangeModes) {
        let currentUrl = candidateUrl;
        let cookieJar = '';
        let shouldRetryWithoutRange = false;

        for (let hop = 0; hop < 6; hop += 1) {
          const parsed = new URL(currentUrl);
          if (parsed.protocol !== 'https:' || !isAllowedGoogleDriveHost(parsed.hostname)) {
            throw new Error('Blocked redirect to non-Google Drive host.');
          }

          const headers: Record<string, string> = {
            'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
          };
          if (rangeValue) {
            headers.Range = rangeValue;
          }
          if (cookieJar) {
            headers.Cookie = cookieJar;
          }

          const upstream = await fetch(currentUrl, {
            method: 'GET',
            headers,
            redirect: 'manual',
            signal,
          });

          const setCookie = upstream.headers.get('set-cookie');
          if (setCookie) {
            const pairs = setCookie
              .split(/,(?=[^ ;]+=)/)
              .map((c) => c.split(';')[0].trim())
              .filter(Boolean);
            if (pairs.length > 0) {
              cookieJar = pairs.join('; ');
            }
          }

          if (upstream.status >= 300 && upstream.status < 400) {
            const location = upstream.headers.get('location');
            await upstream.body?.cancel().catch(() => {});
            if (!location) {
              throw new Error('Google Drive returned an empty redirect.');
            }
            const nextUrl = new URL(location, currentUrl);
            if (nextUrl.hostname.toLowerCase() === 'accounts.google.com') {
              throw new Error('PRIVATE_DRIVE_FILE');
            }
            currentUrl = nextUrl.toString();
            continue;
          }

          const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
          if (upstream.ok && contentType.includes('text/html')) {
            const html = await upstream.text();
            if (
              html.includes('accounts.google.com') ||
              html.includes('ServiceLogin') ||
              html.includes('You need access')
            ) {
              throw new Error('PRIVATE_DRIVE_FILE');
            }
            const confirmUrl = extractDriveConfirmUrl(html);
            if (confirmUrl) {
              currentUrl = confirmUrl;
              continue;
            }
            throw new Error('HTML_INTERSTITIAL');
          }

          if ((upstream.status === 404 || upstream.status === 416) && rangeValue) {
            await upstream.body?.cancel().catch(() => {});
            shouldRetryWithoutRange = true;
            break;
          }

          if (upstream.status === 404 && candidateUrl !== entryCandidates[entryCandidates.length - 1]) {
            await upstream.body?.cancel().catch(() => {});
            lastUpstream = null;
            break;
          }

          // Return the stateless entry URL (not the cookie/IP-bound googleusercontent securesc redirect)
          // so the Android client or browser can initiate its own valid download session.
          return { directUrl: candidateUrl, upstream };
        }

        if (!shouldRetryWithoutRange) {
          break;
        }
      }

      lastUpstream = null;
      lastCandidate = candidateUrl;
    }

    if (lastUpstream) {
      return { directUrl: lastCandidate, upstream: lastUpstream };
    }
    throw new Error('Too many redirects from Google Drive.');
  }

  app.get('/api/drive/resolve/:fileId', async (req: Request, res: Response) => {
    const fileId = typeof req.params.fileId === 'string' ? req.params.fileId.trim() : '';
    if (!DRIVE_FILE_ID_REGEX.test(fileId)) {
      res.status(400).json({ error: 'Invalid file ID.' });
      return;
    }

    const resourceKey = sanitizeResourceKey(req.query.resourcekey ?? req.query.resourceKey);
    const requestedName = sanitizeDownloadFilename(req.query.filename, `app-${fileId.slice(0, 8)}.apk`);
    const controller = new AbortController();
    const onResClose = () => {
      if (!res.writableFinished) controller.abort();
    };
    res.on('close', onResClose);

    try {
      const { directUrl, upstream } = await resolveDriveFinalInfo(fileId, controller.signal, resourceKey);
      const status = upstream.status;
      const contentRange = upstream.headers.get('content-range') || '';
      const contentLengthHeader = upstream.headers.get('content-length') || '';
      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      await upstream.body?.cancel().catch(() => {});

      if (status === 401 || status === 403) {
        res.status(403).json({
          error: 'This APK is not authorized for public download yet. Open Admin Studio → Google Drive and click "Authorize for all users".',
        });
        return;
      }
      if (status === 404) {
        res.status(404).json({ error: 'APK file not found in Google Drive.' });
        return;
      }
      if (status < 200 || status >= 300) {
        res.status(502).json({ error: `Could not fetch APK file (HTTP ${status}).` });
        return;
      }

      const rangeTotalMatch = contentRange.match(/\/(\d+)$/);
      const sizeBytes = rangeTotalMatch?.[1]
        ? Number.parseInt(rangeTotalMatch[1], 10)
        : Number.parseInt(contentLengthHeader, 10) || 0;

      res.json({
        ok: true,
        directUrl,
        fallbackUrl: `/api/drive/download/${encodeURIComponent(fileId)}?filename=${encodeURIComponent(requestedName)}`,
        fileName: requestedName,
        sizeBytes,
        contentType,
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'PRIVATE_DRIVE_FILE' || msg === 'HTML_INTERSTITIAL') {
        res.status(403).json({
          error: 'This APK is not authorized for public download yet. Open Admin Studio → Google Drive and click "Authorize for all users".',
        });
        return;
      }
      res.status(502).json({ error: 'Could not resolve APK download link from storage.' });
    } finally {
      res.off('close', onResClose);
    }
  });

  const handleDriveDownload = async (req: Request, res: Response) => {
    const fileId = typeof req.params.fileId === 'string' ? req.params.fileId.trim() : '';
    if (!DRIVE_FILE_ID_REGEX.test(fileId)) {
      res.status(400).json({ error: 'Invalid file ID.' });
      return;
    }

    const requestedName = sanitizeDownloadFilename(req.query.filename, `app-${fileId.slice(0, 8)}.apk`);
    const isHead = req.method === 'HEAD';
    const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : undefined;

    const controller = new AbortController();
    const onResClose = () => {
      if (!res.writableFinished) controller.abort();
    };
    res.on('close', onResClose);

    try {
      const resourceKey = sanitizeResourceKey(req.query.resourcekey ?? req.query.resourceKey);
      const candidates = buildDriveCandidateUrls(fileId, resourceKey);
      let upstream: globalThis.Response | null = null;
      for (const candidateUrl of candidates) {
        const attempt = await fetchDriveUpstream(
          candidateUrl,
          isHead ? 'HEAD' : 'GET',
          rangeHeader,
          controller.signal
        );
        if (attempt.status === 404 && candidateUrl !== candidates[candidates.length - 1]) {
          await attempt.body?.cancel().catch(() => {});
          continue;
        }
        upstream = attempt;
        break;
      }
      if (!upstream) {
        res.status(404).json({ error: 'APK file not found in Google Drive.' });
        return;
      }

      if (upstream.status === 401 || upstream.status === 403) {
        await upstream.body?.cancel().catch(() => {});
        res.status(403).json({
          error: 'This APK is not authorized for public download yet. Open Admin Studio → Google Drive and click "Authorize for all users".',
        });
        return;
      }
      if (upstream.status === 404) {
        await upstream.body?.cancel().catch(() => {});
        res.status(404).json({ error: 'APK file not found in Google Drive.' });
        return;
      }
      if (!upstream.ok) {
        await upstream.body?.cancel().catch(() => {});
        res.status(502).json({ error: `Could not fetch APK file (HTTP ${upstream.status}).` });
        return;
      }

      const upstreamDisposition = upstream.headers.get('content-disposition') || '';
      const utf8Match = upstreamDisposition.match(/filename\*=UTF-8''([^;\r\n]+)/i);
      const asciiMatch = upstreamDisposition.match(/filename="?([^";\r\n]+)"?/i);
      let resolvedName = requestedName;
      if (!req.query.filename) {
        if (utf8Match?.[1]) {
          try {
            resolvedName = sanitizeDownloadFilename(decodeURIComponent(utf8Match[1]), requestedName);
          } catch {
            resolvedName = requestedName;
          }
        } else if (asciiMatch?.[1]) {
          resolvedName = sanitizeDownloadFilename(asciiMatch[1], requestedName);
        }
      }

      const asciiFallbackName = resolvedName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '') || 'studiostore-app.apk';
      const isApkName = /\.apk$/i.test(resolvedName);
      const upstreamType = upstream.headers.get('content-type');
      const contentType = isApkName
        ? 'application/vnd.android.package-archive'
        : upstreamType && !upstreamType.includes('text/html')
        ? upstreamType
        : 'application/octet-stream';

      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${asciiFallbackName}"; filename*=UTF-8''${encodeURIComponent(resolvedName)}`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');

      const contentLength = upstream.headers.get('content-length');
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }
      const acceptRanges = upstream.headers.get('accept-ranges');
      if (acceptRanges) {
        res.setHeader('Accept-Ranges', acceptRanges);
      } else {
        res.setHeader('Accept-Ranges', 'bytes');
      }
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }

      if (isHead || !upstream.body) {
        await upstream.body?.cancel().catch(() => {});
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeReadableStream<Uint8Array>);
      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).end();
        } else {
          res.destroy();
        }
      });
      nodeStream.pipe(res);
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'PRIVATE_DRIVE_FILE' || msg === 'HTML_INTERSTITIAL') {
        res.status(403).json({
          error: 'This APK is not authorized for public download yet. Open Admin Studio → Google Drive and click "Authorize for all users".',
        });
        return;
      }
      res.status(502).json({ error: 'Could not stream APK download from storage.' });
    } finally {
      res.off('close', onResClose);
    }
  };

  app.head('/api/drive/download/:fileId', handleDriveDownload);
  app.get('/api/drive/download/:fileId', handleDriveDownload);

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.path.startsWith('/api/')) {
      res.status(502).json({ error: 'Storage proxy encountered an unexpected error.' });
      return;
    }
    next(err);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    // Vite 8 still calls transport.connect(...) inside /@vite/client when hmr/ws are false in
    // middlewareMode, causing the browser to dial unreachable port 24678 and reject on close.
    app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR disabled in middleware mode */'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number.parseInt(process.env.PORT || '3000', 10) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Studio Store server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Studio Store server:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
