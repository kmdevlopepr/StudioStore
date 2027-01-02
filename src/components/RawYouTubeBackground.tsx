import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveImageUrl } from '../utils/imageUrl.ts';
import { buildYouTubeAutoplayEmbedUrl } from '../utils/youtube.ts';

interface RawYouTubeBackgroundProps {
  videoId: string | null;
  fallbackImageUrl?: string | null;
  fallbackBlurImageUrl?: string | null;
  gradientClass?: string;
  alt: string;
  /** Attempt to start playback with sound immediately (e.g., on the single app detail page). */
  autoplayWithSound?: boolean;
}

const VIDEO_LOAD_TIMEOUT_MS = 9500;
const SOUND_AUTOPLAY_FALLBACK_MS = 1600;
// Minimal 4% margin ensures zero edge bleed or iframe borders without aggressively cropping the video
const CHROME_CROP_SCALE = 1.04;

/**
 * Full-bleed raw chromeless background video player with seamless image fallback.
 * - Priority is always given to the video when a valid YouTube ID is provided.
 * - No YouTube controls, timeline, title, or "Play Sound" button.
 * - When `autoplayWithSound` is enabled, starts unmuted immediately. If the browser's
 *   autoplay policy blocks unmuted playback, falls back to muted playback so the video
 *   still renders and silently unmutes on the user's very first interaction.
 * - If no video is provided or the video errors / fails to play, seamlessly shows
 *   the fallback background or thumbnail image instead.
 */
export function RawYouTubeBackground({
  videoId,
  fallbackImageUrl,
  fallbackBlurImageUrl,
  gradientClass = 'from-[#1B1D24] via-[#14161B] to-[#0D0E12]',
  alt,
  autoplayWithSound = false,
}: RawYouTubeBackgroundProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const videoPlayingRef = useRef(false);
  const needsGestureUnmuteRef = useRef(false);

  const [size, setSize] = useState({ width: 0, height: 0 });
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [bgImgFailed, setBgImgFailed] = useState(false);
  const [blurImgFailed, setBlurImgFailed] = useState(false);

  const playerId = useMemo(
    () => `yt-raw-bg-${videoId || 'none'}-${Math.random().toString(36).slice(2, 8)}`,
    [videoId]
  );

  const embedUrl = useMemo(() => {
    if (!videoId) return '';
    return buildYouTubeAutoplayEmbedUrl(videoId, !autoplayWithSound, { enableJsApi: true });
  }, [videoId, autoplayWithSound]);

  useEffect(() => {
    videoPlayingRef.current = videoPlaying;
  }, [videoPlaying]);

  useEffect(() => {
    setVideoPlaying(false);
    videoPlayingRef.current = false;
    setVideoFailed(false);
    needsGestureUnmuteRef.current = false;
  }, [videoId, autoplayWithSound]);

  useEffect(() => {
    setBgImgFailed(false);
  }, [fallbackImageUrl]);

  useEffect(() => {
    setBlurImgFailed(false);
  }, [fallbackBlurImageUrl]);

  const postPlayerCommand = (msg: Record<string, unknown>) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(JSON.stringify(msg), '*');
    } catch {
      // Ignore cross-origin handshake errors
    }
  };

  // Track container dimensions so the 16:9 iframe always fills edge-to-edge
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Listen for YouTube IFrame API postMessage events (playing confirmation & errors)
  useEffect(() => {
    if (!videoId || videoFailed) return;

    const handleMessage = (event: MessageEvent) => {
      if (
        typeof event.origin !== 'string' ||
        (!event.origin.includes('youtube-nocookie.com') &&
          !event.origin.includes('youtube.com'))
      ) {
        return;
      }
      if (iframeRef.current?.contentWindow && event.source !== iframeRef.current.contentWindow) {
        return;
      }

      let payload: Record<string, unknown> | null = null;
      if (typeof event.data === 'string') {
        try {
          payload = JSON.parse(event.data) as Record<string, unknown>;
        } catch {
          return;
        }
      } else if (event.data && typeof event.data === 'object') {
        payload = event.data as Record<string, unknown>;
      }
      if (!payload) return;

      if (payload.event === 'onError') {
        setVideoFailed(true);
        setVideoPlaying(false);
        return;
      }

      if (payload.event === 'onStateChange') {
        const state = Number(payload.info);
        if (state === 1) {
          setVideoPlaying(true);
        }
        return;
      }

      if (payload.event === 'infoDelivery' && payload.info && typeof payload.info === 'object') {
        const info = payload.info as Record<string, unknown>;
        if (info.error !== undefined && info.error !== null && info.error !== 0) {
          setVideoFailed(true);
          setVideoPlaying(false);
          return;
        }
        const playerState = Number(info.playerState);
        const currentTime = Number(info.currentTime);
        if (playerState === 1 || (Number.isFinite(currentTime) && currentTime > 0.05)) {
          setVideoPlaying(true);
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [videoId, videoFailed]);

  // If unmuted autoplay is blocked by browser policy, fall back to muted playback so the
  // video still appears, and silently unlock audio on the user's next interaction.
  useEffect(() => {
    if (!videoId || !autoplayWithSound || videoFailed) return;

    const unlockSoundOnGesture = () => {
      if (!needsGestureUnmuteRef.current) return;
      needsGestureUnmuteRef.current = false;
      postPlayerCommand({ event: 'command', func: 'unMute', args: [] });
      postPlayerCommand({ event: 'command', func: 'setVolume', args: [100] });
      postPlayerCommand({ event: 'command', func: 'playVideo', args: [] });
      window.removeEventListener('pointerdown', unlockSoundOnGesture, true);
      window.removeEventListener('touchstart', unlockSoundOnGesture, true);
      window.removeEventListener('keydown', unlockSoundOnGesture, true);
    };

    const fallbackTimer = window.setTimeout(() => {
      if (!videoPlayingRef.current) {
        needsGestureUnmuteRef.current = true;
        postPlayerCommand({ event: 'command', func: 'mute', args: [] });
        postPlayerCommand({ event: 'command', func: 'playVideo', args: [] });
        window.addEventListener('pointerdown', unlockSoundOnGesture, { capture: true, passive: true });
        window.addEventListener('touchstart', unlockSoundOnGesture, { capture: true, passive: true });
        window.addEventListener('keydown', unlockSoundOnGesture, { capture: true, passive: true });
      }
    }, SOUND_AUTOPLAY_FALLBACK_MS);

    return () => {
      window.clearTimeout(fallbackTimer);
      window.removeEventListener('pointerdown', unlockSoundOnGesture, true);
      window.removeEventListener('touchstart', unlockSoundOnGesture, true);
      window.removeEventListener('keydown', unlockSoundOnGesture, true);
    };
  }, [videoId, autoplayWithSound, videoFailed]);

  // Safety timeout: if YouTube fails to start playing at all, show fallback image seamlessly
  useEffect(() => {
    if (!videoId || videoPlaying || videoFailed) return;
    const timer = window.setTimeout(() => {
      setVideoFailed(true);
    }, VIDEO_LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [videoId, videoPlaying, videoFailed]);

  const handleIframeLoad = () => {
    postPlayerCommand({ event: 'listening', id: playerId, channel: 'widget' });
    postPlayerCommand({ event: 'command', func: 'addEventListener', args: ['onError'] });
    postPlayerCommand({ event: 'command', func: 'addEventListener', args: ['onStateChange'] });
    if (autoplayWithSound) {
      postPlayerCommand({ event: 'command', func: 'unMute', args: [] });
      postPlayerCommand({ event: 'command', func: 'setVolume', args: [100] });
    } else {
      postPlayerCommand({ event: 'command', func: 'mute', args: [] });
    }
    postPlayerCommand({ event: 'command', func: 'playVideo', args: [] });
  };

  // Compute exact 16:9 cover dimensions with minimal crop margin to avoid over-zooming
  const coverStyle = useMemo(() => {
    const w = size.width;
    const h = size.height;
    if (w <= 0 || h <= 0) {
      return {
        width: '100%',
        height: '100%',
        minWidth: '100%',
        minHeight: '100%',
      };
    }
    const containerRatio = w / h;
    const videoRatio = 16 / 9;
    let finalW: number;
    let finalH: number;

    if (containerRatio >= videoRatio) {
      finalW = Math.ceil(w * CHROME_CROP_SCALE);
      finalH = Math.ceil(finalW / videoRatio);
    } else {
      finalH = Math.ceil(h * CHROME_CROP_SCALE);
      finalW = Math.ceil(finalH * videoRatio);
      // Prevent horizontal blowout on narrow tall mobile viewports
      const maxAllowedW = Math.ceil(w * 1.32);
      if (finalW > maxAllowedW && w >= 280) {
        finalW = maxAllowedW;
        finalH = Math.ceil(finalW / videoRatio);
      }
    }

    return {
      width: `${finalW}px`,
      height: `${finalH}px`,
    };
  }, [size.width, size.height]);

  const showPrimaryImg = Boolean(fallbackImageUrl && !bgImgFailed);
  const showBlurImg = !showPrimaryImg && Boolean(fallbackBlurImageUrl && !blurImgFailed);
  const shouldRenderVideo = Boolean(videoId && embedUrl && !videoFailed);

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 overflow-hidden bg-gradient-to-br ${gradientClass}`}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {/* Fallback background banner / thumbnail image (visible immediately and whenever video is absent or fails) */}
        {showPrimaryImg && (
          <img
            src={resolveImageUrl(fallbackImageUrl!)}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setBgImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        )}

        {showBlurImg && (
          <img
            src={resolveImageUrl(fallbackBlurImageUrl!)}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setBlurImgFailed(true)}
            className="absolute inset-0 h-full w-full scale-110 object-cover object-center blur-2xl opacity-80"
          />
        )}

        {/* Raw chromeless YouTube background video (takes priority above the image once playing) */}
        {shouldRenderVideo && (
          <iframe
            ref={iframeRef}
            key={`${videoId}-${playerId}`}
            src={embedUrl}
            title={`${alt} background video`}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen={false}
            tabIndex={-1}
            onLoad={handleIframeLoad}
            onError={() => {
              setVideoFailed(true);
              setVideoPlaying(false);
            }}
            style={coverStyle}
            className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border-0 transition-opacity duration-700 ${
              videoPlaying ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}

        {/* Shield layer so touches never interact with YouTube chrome directly */}
        <div className="absolute inset-0 pointer-events-none" />
      </div>
    </div>
  );
}
