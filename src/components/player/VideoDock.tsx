'use client';

import React, { useMemo } from 'react';

interface VideoDockProps {
  ytId: string | null;
  startTime?: number;
  autoplay?: boolean;
  directUrl?: string;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  onSwitchToAudio: () => void;
}

export const VideoDock: React.FC<VideoDockProps> = ({
  ytId,
  startTime = 0,
  autoplay = true,
  directUrl,
  iframeRef,
  onSwitchToAudio,
}) => {
  // Reconstruct iframe src when ytId or autoplay changes, including initial start time and origin
  const iframeSrc = useMemo(() => {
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
        startTime > 0 && !(directUrl || '').includes('t=') ? `${(directUrl || '').includes('?') ? '&' : '?'}t=${Math.floor(startTime)}s` : ''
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

      <div className="bp-video-frame-container">
        {ytId ? (
          <iframe
            ref={iframeRef as any}
            id="bpPlayerIframe"
            src={iframeSrc}
            title="Katha Player"
            frameBorder="0"
            referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            onLoad={() => {
              try {
                iframeRef.current?.contentWindow?.postMessage('{"event":"listening"}', '*');
              } catch (e) {}
            }}
          />
        ) : null}
      </div>
    </div>
  );
};
