'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { loadYouTubeIframeApi, YTPlayerInstance } from '@/lib/youtubeApi';
import { readPlaybackProgress, writeLastPlayed, writePlaybackProgress } from '@/lib/playbackStorage';

export interface TranscriptSegment {
  t: number;
  text: string;
}

interface LectureTranscriptProps {
  ytId: string;
  segments: TranscriptSegment[];
  disclaimer: string;
}

const POLL_MS = 250;

/** Index of the last segment whose start time is <= now (segments sorted by t). */
const activeIndexAt = (segments: TranscriptSegment[], now: number) => {
  let lo = 0;
  let hi = segments.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid].t <= now) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
};

export const LectureTranscript: React.FC<LectureTranscriptProps> = ({ ytId, segments, disclaimer }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const lineRefs = useRef<Map<number, HTMLLIElement>>(new Map());
  const listRef = useRef<HTMLOListElement | null>(null);
  const [active, setActive] = useState(-1);
  const [follow, setFollow] = useState(true);
  const [query, setQuery] = useState('');
  const [playerError, setPlayerError] = useState(false);

  // Start at #t=<sec> (from Q&A links), else where the lecture was left on home.
  const startAt = useMemo(() => {
    if (typeof window === 'undefined') return 0;
    const m = window.location.hash.match(/^#t=(\d+)$/);
    return m ? Number(m[1]) : readPlaybackProgress(ytId);
  }, [ytId]);

  // Create the official YouTube player once.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    loadYouTubeIframeApi().then((YT) => {
      if (cancelled || !mountRef.current) return;
      if (!YT) {
        setPlayerError(true);
        return;
      }
      const host = document.createElement('div');
      mountRef.current.appendChild(host);
      playerRef.current = new YT.Player(host, {
        videoId: ytId,
        playerVars: {
          rel: 0,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin,
          ...(startAt > 0 ? { start: startAt } : {}),
        },
        events: {
          onError: () => setPlayerError(true),
        },
      });
      let ticks = 0;
      timer = setInterval(() => {
        const p = playerRef.current;
        if (!p) return;
        try {
          const now = p.getCurrentTime();
          setActive(activeIndexAt(segments, now));
          // Save position every ~5 s while playing; same keys the home page reads.
          if (p.getPlayerState() === 1) {
            writeLastPlayed(ytId);
            if (++ticks % Math.round(5000 / POLL_MS) === 0) {
              writePlaybackProgress(ytId, now, p.getDuration());
            }
          }
        } catch {}
      }, POLL_MS);
    });
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      try {
        const p = playerRef.current;
        if (p) writePlaybackProgress(ytId, p.getCurrentTime(), p.getDuration());
        p?.destroy();
      } catch {}
      playerRef.current = null;
    };
    // Player is created once per lecture; segments and startAt are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ytId]);

  // Keep the spoken line centred inside the transcript list only (never scroll the page).
  useEffect(() => {
    if (!follow || active < 0) return;
    const list = listRef.current;
    const line = lineRefs.current.get(active);
    if (!list || !line) return;
    const top = line.offsetTop - list.clientHeight / 2 + line.clientHeight / 2;
    list.scrollTo({ top, behavior: 'smooth' });
  }, [active, follow]);

  const seekTo = (sec: number) => {
    const p = playerRef.current;
    if (!p) return;
    try {
      p.seekTo(sec, true);
      p.playVideo();
    } catch {}
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return segments
      .map((seg, i) => ({ ...seg, index: i }))
      .filter((seg) => !q || seg.text.toLowerCase().includes(q));
  }, [segments, query]);

  return (
    <div className="lecture-main">
      <div className="lecture-player controls-card" ref={mountRef}>
        {playerError && (
          <p className="transcript-status">
            Video could not load. <a href={`https://www.youtube.com/watch?v=${ytId}`}>Open on YouTube</a>
          </p>
        )}
      </div>

      <section className="controls-card transcript-card" aria-label="Transcript">
      <div className="transcript-toolbar">
        <input
          type="search"
          placeholder="Search this transcript…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search transcript"
        />
        <button
          type="button"
          className={`transcript-follow ${follow ? 'on' : ''}`}
          onClick={() => setFollow((f) => !f)}
          aria-pressed={follow}
        >
          {follow ? 'Following' : 'Follow'}
        </button>
      </div>

      <ol className="transcript-list" ref={listRef}>
        {visible.map((seg) => (
          <li
            key={seg.index}
            ref={(el) => {
              if (el) lineRefs.current.set(seg.index, el);
              else lineRefs.current.delete(seg.index);
            }}
            className={`transcript-line ${seg.index === active ? 'is-active' : ''}`}
            onClick={() => seekTo(seg.t)}
          >
            {seg.text}
          </li>
        ))}
      </ol>
      <p className="transcript-disclaimer">{disclaimer}</p>
      </section>
    </div>
  );
};
