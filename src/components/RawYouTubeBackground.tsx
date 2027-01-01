import { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { resolveImageUrl } from '../utils/imageUrl.ts';
import { buildYouTubeAutoplayEmbedUrl } from '../utils/youtube.ts';

interface RawYouTubeBackgroundProps {
  videoId: string | null;
  fallbackImageUrl?: string | null;
  fallbackBlurImageUrl?: string | null;
  gradientClass?: string;
  alt: string;
}

const VIDEO_LOAD_TIMEOUT_MS = 8500;
// Minimal 4% margin ensures zero edge bleed or iframe borders without aggressively cropping the video
const CHROME_CROP_SCALE = 1.04;

/**
 * Full-bleed raw chromeless background video player with seamless image fallback.
 * - No YouTube controls, timeline, title, or overlay buttons.
 * - Scales the iframe with cover math to avoid black bars on mobile or desktop without extreme zoom.
 * - Keeps the fallback background image visible immediately and permanently falls
 *   back to it if YouTube reports an error, refuses embedding, or times out.
 * - Provides an interactive audio/sound toggle button so the user can unmute sound.
 */
export function RawYouTubeBackground({
  videoId,
  fallbackImageUrl,
  fallbackBlurImageUrl,
  gradientClass = 'from-[#1B1D24] via-[#14161B] to-[#0D0E12]',
  alt,
}: RawYouTubeBackgroundProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [bgImgFailed, setBgImgFailed] = useState(false);
  const [blurImgFailed, setBlurImgFailed] = useState(false);

  const playerId = useMemo(
    () => `yt-raw-bg-${videoId || 'none'}-${Math.random().toString(36).slice(2, 8)}`,
    [videoId]
  );

  const embedUrl = useMemo(() => {
    if (!videoId) return '';
    return buildYouTubeAutoplayEmbedUrl(videoId, true, { enableJsApi: true });
  }, [videoId]);

  useEffect(() => {
    setVideoPlaying(false);
    setVideoFailed(false);
    setIsMuted(true);
  }, [videoId]);

  useEffect(() => {
    setBgImgFailed(false);
  }, [fallbackImageUrl]);

  useEffect(() => {
    setBlurImgFailed(false);
  }, [fallbackBlurImageUrl]);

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

  // Safety timeout: if YouTube fails to start playing, keep fallback image seamlessly
  useEffect(() => {
    if (!videoId || videoPlaying || videoFailed) return;
    const timer = window.setTimeout(() => {
      setVideoFailed(true);
    }, VIDEO_LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [videoId, videoPlaying, videoFailed]);

  const handleIframeLoad = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const post = (msg: Record<string, unknown>) => {
      try {
        win.postMessage(JSON.stringify(msg), '*');
      } catch {
        // Ignore cross-origin handshake errors
      }
    };
    post({ event: 'listening', id: playerId, channel: 'widget' });
    post({ event: 'command', func: 'addEventListener', args: ['onError'] });
    post({ event: 'command', func: 'addEventListener', args: ['onStateChange'] });
    post({ event: 'command', func: 'mute', args: [] });
    post({ event: 'command', func: 'playVideo', args: [] });
  };

  const handleToggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    try {
      if (nextMuted) {
        win.postMessage(JSON.stringify({ event: 'command', func: 'mute', args: [] }), '*');
      } else {
        win.postMessage(JSON.stringify({ event: 'command', func: 'unMute', args: [] }), '*');
        win.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [100] }), '*');
      }
    } catch {
      // Ignore cross-origin error
    }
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
        {/* Fallback background banner image (rendered when no video is playing) */}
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

        {/* Raw chromeless YouTube background video */}
        {shouldRenderVideo && (
          <iframe
            ref={iframeRef}
            key={`${videoId}-${playerId}`}
            src={embedUrl}
            title={`${alt} background video`}
            allow="autoplay; encrypted-media"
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

      {/* Interactive Sound Unmute / Mute Button */}
      {shouldRenderVideo && videoPlaying && (
        <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-30">
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={isMuted ? 'Unmute video audio' : 'Mute video audio'}
            title={isMuted ? 'Click to play sound' : 'Click to mute sound'}
            className="inline-flex items-center gap-1.5 rounded-full bg-black/60 hover:bg-black/80 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition-all shadow-lg hover:scale-105 active:scale-95 border border-white/20"
          >
            {isMuted ? (
              <>
                <VolumeX className="h-3.5 w-3.5 text-white/90" />
                <span>Play Sound</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
                <span>Sound On</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
