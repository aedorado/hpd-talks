'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { loadYouTubeIframeApi, YTPlayerInstance } from '@/lib/youtubeApi';

interface VideoDockProps {
  ytId: string | null;
  startTime?: number;
  autoplay?: boolean;
  directUrl?: string;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  ytPlayerRef: React.MutableRefObject<YTPlayerInstance | null>;
  onPlayerReady?: (player: YTPlayerInstance) => void;
  onPlayerStateChange?: (state: number) => void;
  onPlayerError?: (code: number) => void;
  onSwitchToAudio: () => void;
}

export const VideoDock: React.FC<VideoDockProps> = ({
  ytId,
  startTime = 0,
  autoplay = true,
  directUrl,
  iframeRef,
  ytPlayerRef,
  onPlayerReady,
  onPlayerStateChange,
  onPlayerError,
  onSwitchToAudio,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [useFallbackIframe, setUseFallbackIframe] = useState(false);
  const [showTip, setShowTip] = useState(true);

  const onReadyRef = useRef(onPlayerReady);
  onReadyRef.current = onPlayerReady;
  const onStateRef = useRef(onPlayerStateChange);
  onStateRef.current = onPlayerStateChange;
  const onErrorRef = useRef(onPlayerError);
  onErrorRef.current = onPlayerError;
  const initialStartRef = useRef(startTime);
  initialStartRef.current = startTime;

  // Mount official YouTube IFrame Player API when ytId changes; fall back to plain iframe if API script is blocked
  useEffect(() => {
    if (!ytId) return;
    let cancelled = false;
    let localPlayer: YTPlayerInstance | null = null;
    setUseFallbackIframe(false);
    ytPlayerRef.current = null;

    loadYouTubeIframeApi(3500).then((YT) => {
      if (cancelled) return;
      if (!YT || !mountRef.current) {
        setUseFallbackIframe(true);
        return;
      }

      mountRef.current.innerHTML = '';
      const host = document.createElement('div');
      mountRef.current.appendChild(host);

      const startSec = Math.floor(initialStartRef.current || 0);
      const playerVars: Record<string, string | number> = {
        autoplay: autoplay ? 1 : 0,
        rel: 0,
        playsinline: 1,
        enablejsapi: 1,
      };
      if (typeof window !== 'undefined' && window.location.origin) {
        playerVars.origin = window.location.origin;
      }
      if (startSec > 0) {
        playerVars.start = startSec;
      }

      try {
        localPlayer = new YT.Player(host, {
          videoId: ytId,
          playerVars,
          events: {
            onReady: (e) => {
              if (cancelled) return;
              try {
                const el = e.target.getIframe();
                if (el) {
                  el.id = 'bpPlayerIframe';
                  el.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
                  iframeRef.current = el;
                }
              } catch {}
              onReadyRef.current?.(e.target);
            },
            onStateChange: (e) => {
              if (!cancelled) onStateRef.current?.(e.data);
            },
            onError: (e) => {
              if (!cancelled) onErrorRef.current?.(e.data);
            },
          },
        });
        ytPlayerRef.current = localPlayer;
        try {
          const el = localPlayer.getIframe?.();
          if (el) {
            el.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
            iframeRef.current = el;
          }
        } catch {}
      } catch {
        setUseFallbackIframe(true);
      }
    });

    return () => {
      cancelled = true;
      ytPlayerRef.current = null;
      iframeRef.current = null;
      if (localPlayer) {
        try {
          localPlayer.destroy();
        } catch {}
      }
      if (mountRef.current) {
        mountRef.current.innerHTML = '';
      }
    };
  }, [ytId, autoplay, iframeRef, ytPlayerRef]);

  const fallbackIframeSrc = useMemo(() => {
    if (!ytId) return '';
    const originParam =
      typeof window !== 'undefined' && window.location.origin
        ? `&origin=${encodeURIComponent(window.location.origin)}`
        : '';
    const startParam = startTime > 0 ? `&start=${Math.floor(startTime)}` : '';
    const autoplayParam = autoplay ? 1 : 0;
    return `https://www.youtube.com/embed/${ytId}?autoplay=${autoplayParam}&enablejsapi=1&rel=0&playsinline=1${originParam}${startParam}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ytId, autoplay]);

  const fallbackYtUrl = ytId
    ? `${directUrl || `https://www.youtube.com/watch?v=${ytId}`}${
        startTime > 0 && !(directUrl || '').includes('t=')
          ? `${(directUrl || '').includes('?') ? '&' : '?'}t=${Math.floor(startTime)}s`
          : ''
      }`
    : '#';

  return (
    <div className="bp-video-dock" id="bpVideoDock">
      <div className="bp-video-header">
        <div className="bp-video-header-left">
          <span className="bp-video-badge">📹 Video Mode</span>
        </div>
        <div className="bp-video-header-actions">
          {ytId && (
            <a
              href={fallbackYtUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bp-video-yt-btn"
              title="Open directly on YouTube if embedded player asks to sign in"
            >
              Open in YouTube ↗
            </a>
          )}
          <button
            className="bp-switch-audio-btn"
            id="bpSwitchToAudioBtn"
            type="button"
            title="Switch to Audio Only"
            onClick={onSwitchToAudio}
          >
            <span>Switch to Audio Only</span>
            <span className="bp-chevron">∨</span>
          </button>
        </div>
      </div>

      {showTip && (
        <div className="bp-video-notice">
          <span>
            Seeing &ldquo;Sign in to confirm you&apos;re not a bot&rdquo;? Allow cookies / disable Brave Shields
            for this site, or click <strong>Open in YouTube ↗</strong>.
          </span>
          <button
            type="button"
            className="bp-video-notice-close"
            onClick={() => setShowTip(false)}
            aria-label="Dismiss tip"
          >
            ✕
          </button>
        </div>
      )}

      <div className="bp-video-frame-container">
        {ytId ? (
          useFallbackIframe ? (
            <iframe
              ref={iframeRef as any}
              id="bpPlayerIframe"
              src={fallbackIframeSrc}
              title="Katha Player"
              frameBorder="0"
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              onLoad={() => {
                try {
                  iframeRef.current?.contentWindow?.postMessage('{"event":"listening"}', '*');
                } catch {}
              }}
            />
          ) : (
            <div ref={mountRef} className="bp-video-mount" />
          )
        ) : null}
      </div>
    </div>
  );
};
