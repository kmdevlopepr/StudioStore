const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Normalizes a pasted YouTube or promo video URL so scheme-less links like
 * "youtu.be/..." or "youtube.com/watch?v=..." work cleanly with both embeds and Firestore rules.
 */
export function normalizePromoVideoUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return `https://www.youtube.com/watch?v=${trimmed}`;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^https?:\/\//i, (m) => m.toLowerCase());
  }
  if (/^(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

/**
 * Extracts an 11-character YouTube video ID from common watch, share, shorts, or embed URLs.
 * Returns null for non-YouTube URLs or empty strings.
 */
export function extractYouTubeVideoId(rawUrl?: string | null): string | null {
  const normalized = normalizePromoVideoUrl(rawUrl);
  if (!normalized) return null;

  if (YOUTUBE_ID_REGEX.test(normalized)) {
    return normalized;
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
    return YOUTUBE_ID_REGEX.test(id) ? id : null;
  }

  if (
    host === 'youtube.com' ||
    host === 'youtube-nocookie.com' ||
    host === 'music.youtube.com'
  ) {
    const vParam = parsed.searchParams.get('v');
    if (vParam && YOUTUBE_ID_REGEX.test(vParam)) return vParam;

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (
      segments.length >= 2 &&
      (segments[0] === 'embed' ||
        segments[0] === 'shorts' ||
        segments[0] === 'live' ||
        segments[0] === 'v')
    ) {
      return YOUTUBE_ID_REGEX.test(segments[1]) ? segments[1] : null;
    }
  }

  return null;
}

/**
 * Builds a privacy-enhanced YouTube embed URL configured for silent, chromeless
 * Google Play-style autoplay looping.
 */
export function buildYouTubeAutoplayEmbedUrl(
  videoId: string,
  muted = true,
  options?: { enableJsApi?: boolean; origin?: string }
): string {
  const params = new URLSearchParams({
    autoplay: '1',
    mute: muted ? '1' : '0',
    loop: '1',
    playlist: videoId,
    controls: '0',
    modestbranding: '1',
    rel: '0',
    playsinline: '1',
    iv_load_policy: '3',
    disablekb: '1',
    fs: '0',
    cc_load_policy: '0',
    autohide: '1',
    showinfo: '0',
  });
  if (options?.enableJsApi) {
    params.set('enablejsapi', '1');
    const origin =
      options.origin ||
      (typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '');
    if (origin && /^https?:\/\//i.test(origin)) {
      params.set('origin', origin);
      params.set('widget_referrer', origin);
    }
  }
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
}
