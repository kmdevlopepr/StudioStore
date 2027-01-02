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

const VIDEO_LOAD_TIMEOUT_MS = 10000;
const SOUND_AUTOPLAY_FALLBACK_MS = 1600;
// Delay revealing the video slightly after PLAYING fires so YouTube finishes painting its
// first real frame instead of flashing a black frame or play button overlay.
const PLAYING_REVEAL_DELAY_MS = 380;
// 18% overscan guarantees zero black edges, letterbox bars, or iframe chrome bleed at any aspect ratio.
const CHROME_CROP_SCALE = 1.18;

/**
 * Full-bleed raw chromeless background video player with seamless image fallback.
 * - Priority is always given to the video when a valid YouTube ID is provided.
 * - No YouTube controls, timeline, title, or "Play Sound" button.
 * - The background picture stays strictly ON TOP (z-10) until YouTube confirms active
 *   frame playback, preventing any black screen or play-button flash while loading/buffering.
 * - Uses true cover sizing without width clamping so the video fills 100% width and height
 *   with zero black edges on every screen ratio (mobile portrait, desktop hero, wide banners).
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
  const revealTimerRef = useRef<number | null>(null);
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

  const clearRevealTimer = () => {
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  };

  const scheduleRevealPlaying = (immediate = false) => {
    if (videoPlayingRef.current) return;
    if (immediate) {
      clearRevealTimer();
      videoPlayingRef.current = true;
      setVideoPlaying(true);
      return;
    }
    if (revealTimerRef.current !== null) return;
    revealTimerRef.current = window.setTimeout(() => {
      revealTimerRef.current = null;
      videoPlayingRef.current = true;
      setVideoPlaying(true);
    }, PLAYING_REVEAL_DELAY_MS);
  };

  const hideVideoToPoster = () => {
    clearRevealTimer();
    if (videoPlayingRef.current) {
      videoPlayingRef.current = false;
      setVideoPlaying(false);
    }
  };

  useEffect(() => {
    videoPlayingRef.current = videoPlaying;
  }, [videoPlaying]);

  useEffect(() => {
    clearRevealTimer();
    setVideoPlaying(false);
    videoPlayingRef.current = false;
    setVideoFailed(false);
    needsGestureUnmuteRef.current = false;
    return () => clearRevealTimer();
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

  // Track container dimensions so the 16:9 iframe always covers edge-to-edge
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
        clearRevealTimer();
        setVideoFailed(true);
        setVideoPlaying(false);
        videoPlayingRef.current = false;
        return;
      }

      if (payload.event === 'onStateChange') {
        const state = Number(payload.info);
        if (state === 1) {
          // Wait briefly after PLAYING fires so first frame is painted before fading out poster
          scheduleRevealPlaying(false);
        } else if (state === -1 || state === 0 || state === 2 || state === 3 || state === 5) {
          // Keep background picture visible during unstarted, ended, paused, buffering, or cued states
          hideVideoToPoster();
        }
        return;
      }

      if (payload.event === 'infoDelivery' && payload.info && typeof payload.info === 'object') {
        const info = payload.info as Record<string, unknown>;
        if (info.error !== undefined && info.error !== null && info.error !== 0) {
          clearRevealTimer();
          setVideoFailed(true);
          setVideoPlaying(false);
          videoPlayingRef.current = false;
          return;
        }
        const hasState = info.playerState !== undefined && info.playerState !== null;
        const playerState = Number(info.playerState);
        const currentTime = Number(info.currentTime);
        if (Number.isFinite(currentTime) && currentTime > 0.25 && (!hasState || playerState === 1)) {
          scheduleRevealPlaying(true);
        } else if (hasState) {
          if (playerState === 1) {
            scheduleRevealPlaying(false);
          } else if (playerState === -1 || playerState === 0 || playerState === 2 || playerState === 3 || playerState === 5) {
            hideVideoToPoster();
          }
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

  // Safety timeout: if YouTube fails to start playing at all, stay cleanly on fallback image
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

  // True full-bleed 16:9 cover dimensions with zero width clamp so black edges never appear
  const coverStyle = useMemo(() => {
    const w = size.width;
    const h = size.height;
    if (w <= 0 || h <= 0) {
      return {
        width: '120%',
        height: '120%',
        minWidth: '120%',
        minHeight: '120%',
      };
    }
    const videoRatio = 16 / 9;
    const requiredH = Math.max(h, w / videoRatio);
    const finalH = Math.ceil(requiredH * CHROME_CROP_SCALE);
    const finalW = Math.ceil(finalH * videoRatio);

    return {
      width: `${finalW}px`,
      height: `${finalH}px`,
      minWidth: `${finalW}px`,
      minHeight: `${finalH}px`,
    };
  }, [size.width, size.height]);

  const showPrimaryImg = Boolean(fallbackImageUrl && !bgImgFailed);
  const showBlurImg = !showPrimaryImg && Boolean(fallbackBlurImageUrl && !blurImgFailed);
  const shouldRenderVideo = Boolean(videoId && embedUrl && !videoFailed);

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 isolate overflow-hidden bg-gradient-to-br ${gradientClass}`}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {/* Raw chromeless YouTube background video underneath the poster until playback is confirmed */}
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
              clearRevealTimer();
              setVideoFailed(true);
              setVideoPlaying(false);
              videoPlayingRef.current = false;
            }}
            style={coverStyle}
            className="pointer-events-none absolute left-1/2 top-1/2 z-0 -translate-x-1/2 -translate-y-1/2 border-0"
          />
        )}

        {/* Cover poster layer stays strictly ON TOP (z-10) until video actively plays,
            eliminating any black frame or YouTube play button flash during load/buffer. */}
        <div
          className={`absolute inset-0 z-10 overflow-hidden bg-gradient-to-br ${gradientClass} transition-opacity duration-500 ${
            shouldRenderVideo && videoPlaying ? 'opacity-0' : 'opacity-100'
          }`}
        >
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
        </div>

        {/* Shield layer so touches never interact with YouTube chrome directly */}
        <div className="pointer-events-none absolute inset-0 z-20" />
      </div>
    </div>
  );
}
