'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { Lecture } from '@/types/lecture';
import { parseDurationToSeconds } from '@/lib/formatters';
import type { YTPlayerInstance } from '@/lib/youtubeApi';

interface UsePlayerProps {
  onProgress?: (ytId: string, currentTime: number, duration: number) => void;
  onLectureEnd?: (ytId: string) => void;
  onPlay?: (ytId: string) => void;
  onError?: (errorCode: number) => void;
  getProgress?: (ytId: string) => number;
}

export function usePlayer({ onProgress, onLectureEnd, onPlay, onError, getProgress }: UsePlayerProps = {}) {
  const [activeLecture, setActiveLecture] = useState<Lecture | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [isVideoExpanded, setIsVideoExpanded] = useState(true);
  const [initialStartTime, setInitialStartTime] = useState(0);
  const [shouldAutoplay, setShouldAutoplay] = useState(true);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const isSeekingRef = useRef(false);

  // Synchronous refs to avoid stale closure values during seeks and callbacks
  const activeLectureRef = useRef<Lecture | null>(activeLecture);
  activeLectureRef.current = activeLecture;

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;

  const durationRef = useRef(duration);
  durationRef.current = duration;

  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  const onLectureEndRef = useRef(onLectureEnd);
  onLectureEndRef.current = onLectureEnd;

  const onPlayRef = useRef(onPlay);
  onPlayRef.current = onPlay;

  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const getProgressRef = useRef(getProgress);
  getProgressRef.current = getProgress;

  // Send command to YouTube player (prefers official YT.Player API, falls back to postMessage)
  const sendIframeCommand = useCallback((command: string, args: any[] = []) => {
    const player = ytPlayerRef.current;
    if (player) {
      try {
        if (command === 'playVideo') {
          player.playVideo();
          return;
        }
        if (command === 'pauseVideo') {
          player.pauseVideo();
          return;
        }
        if (command === 'seekTo' && typeof args[0] === 'number') {
          player.seekTo(args[0], Boolean(args[1] ?? true));
          return;
        }
        if (command === 'setPlaybackRate' && typeof args[0] === 'number') {
          player.setPlaybackRate(args[0]);
          return;
        }
      } catch {}
    }
    if (iframeRef.current && iframeRef.current.contentWindow) {
      try {
        iframeRef.current.contentWindow.postMessage(
          JSON.stringify({
            event: 'command',
            func: command,
            args: args,
          }),
          '*'
        );
      } catch {}
    }
  }, []);

  const handlePlayerStateChange = useCallback((state: number) => {
    if (state === 1) {
      setIsPlaying(true);
      isPlayingRef.current = true;
    } else if (state === 2) {
      setIsPlaying(false);
      isPlayingRef.current = false;
    } else if (state === 0) {
      setIsPlaying(false);
      isPlayingRef.current = false;
      if (activeLectureRef.current) {
        onLectureEndRef.current?.(activeLectureRef.current.yt_id || activeLectureRef.current.id);
      }
    }
  }, []);

  const handlePlayerReady = useCallback((player: YTPlayerInstance) => {
    ytPlayerRef.current = player;
    try {
      const dur = player.getDuration();
      if (typeof dur === 'number' && dur > 0) {
        durationRef.current = dur;
        setDuration(dur);
      }
    } catch {}
  }, []);

  const handlePlayerError = useCallback((code: number) => {
    setIsPlaying(false);
    isPlayingRef.current = false;
    onErrorRef.current?.(code);
  }, []);

  // Poll time & duration via official YT.Player API (no postMessage spam) while playing
  useEffect(() => {
    if (!activeLecture || !isPlaying) return;

    const interval = setInterval(() => {
      const player = ytPlayerRef.current;
      if (player) {
        try {
          const curr = player.getCurrentTime();
          const dur = player.getDuration();
          if (typeof dur === 'number' && dur > 0) {
            durationRef.current = dur;
            setDuration(dur);
          }
          if (typeof curr === 'number' && curr >= 0) {
            currentTimeRef.current = curr;
            if (!isSeekingRef.current) {
              setCurrentTime(curr);
            }
            if (activeLectureRef.current) {
              onProgressRef.current?.(
                activeLectureRef.current.yt_id || activeLectureRef.current.id,
                curr,
                durationRef.current
              );
            }
          }
        } catch {}
      } else if (iframeRef.current) {
        sendIframeCommand('getCurrentTime');
        sendIframeCommand('getDuration');
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [activeLecture, isPlaying, sendIframeCommand]);

  // Listen to fallback postMessage events if iframe fallback is used
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (ytPlayerRef.current) return;
      let data = event.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }

      if (data && data.event === 'infoDelivery' && data.info) {
        if (data.info.currentTime !== undefined && typeof data.info.currentTime === 'number') {
          const curr = data.info.currentTime;
          if (curr >= 0) {
            currentTimeRef.current = curr;
            if (!isSeekingRef.current) {
              setCurrentTime(curr);
            }
            if (activeLectureRef.current) {
              onProgressRef.current?.(
                activeLectureRef.current.yt_id || activeLectureRef.current.id,
                curr,
                durationRef.current
              );
            }
          }
        }

        if (data.info.duration !== undefined && typeof data.info.duration === 'number' && data.info.duration > 0) {
          durationRef.current = data.info.duration;
          setDuration(data.info.duration);
        }

        if (data.info.playerState !== undefined) {
          handlePlayerStateChange(data.info.playerState);
        }
      } else if (data && data.event === 'onStateChange') {
        const state = typeof data.info === 'number' ? data.info : data.info?.playerState;
        if (typeof state === 'number') handlePlayerStateChange(state);
      } else if (data && data.event === 'onError' && typeof data.info === 'number') {
        handlePlayerError(data.info);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [handlePlayerStateChange, handlePlayerError]);

  const pause = useCallback(() => {
    sendIframeCommand('pauseVideo');
    setIsPlaying(false);
    isPlayingRef.current = false;
  }, [sendIframeCommand]);

  const resume = useCallback(() => {
    sendIframeCommand('playVideo');
    setIsPlaying(true);
    isPlayingRef.current = true;
  }, [sendIframeCommand]);

  const togglePlayPause = useCallback(() => {
    if (isPlayingRef.current) {
      pause();
    } else {
      resume();
    }
  }, [pause, resume]);

  const seekTo = useCallback(
    (seconds: number) => {
      isSeekingRef.current = false;
      currentTimeRef.current = seconds;
      setCurrentTime(seconds);
      sendIframeCommand('seekTo', [seconds, true]);
      if (activeLectureRef.current) {
        onProgressRef.current?.(
          activeLectureRef.current.yt_id || activeLectureRef.current.id,
          seconds,
          durationRef.current
        );
      }
    },
    [sendIframeCommand]
  );

  const stepSeek = useCallback(
    (deltaSeconds: number) => {
      const curr = currentTimeRef.current;
      const dur = durationRef.current;
      const nextTime = Math.max(0, Math.min(curr + deltaSeconds, dur > 0 ? dur : Infinity));
      seekTo(nextTime);
    },
    [seekTo]
  );

  const play = useCallback(
    (
      lecture: Lecture,
      { showVideo = true, startTime, autoplay = true }: { showVideo?: boolean; startTime?: number; autoplay?: boolean } = {}
    ) => {
      const ytId = lecture.yt_id || lecture.id;
      const currentActiveYtId = activeLectureRef.current
        ? activeLectureRef.current.yt_id || activeLectureRef.current.id
        : null;

      // If lecture is ALREADY active in player, don't restart or reload the iframe!
      if (currentActiveYtId === ytId) {
        setIsVideoExpanded(showVideo);
        if (typeof startTime === 'number') {
          seekTo(startTime);
        }
        if (autoplay && !isPlayingRef.current) {
          resume();
        }
        return;
      }

      // Determine initial start timestamp
      let effectiveStartTime = 0;
      if (typeof startTime === 'number') {
        effectiveStartTime = Math.max(0, Math.floor(startTime));
      } else {
        effectiveStartTime = getProgressRef.current?.(ytId) ?? 0;
      }

      const parsedDur = parseDurationToSeconds(lecture.duration);
      setActiveLecture(lecture);
      activeLectureRef.current = lecture;
      setIsVideoExpanded(showVideo);
      setShouldAutoplay(autoplay);
      setIsPlaying(autoplay);
      isPlayingRef.current = autoplay;
      setInitialStartTime(effectiveStartTime);

      setDuration(parsedDur);
      durationRef.current = parsedDur;
      setCurrentTime(effectiveStartTime);
      currentTimeRef.current = effectiveStartTime;

      onPlayRef.current?.(ytId);

      // Update URL hash without pushing history state
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', `#v=${ytId}`);
      }
    },
    [resume, seekTo]
  );

  const cyclePlaybackRate = useCallback(() => {
    const rates = [1.0, 1.25, 1.5, 1.75, 2.0];
    const nextIdx = (rates.indexOf(playbackRate) + 1) % rates.length;
    const nextRate = rates[nextIdx];
    setPlaybackRate(nextRate);
    sendIframeCommand('setPlaybackRate', [nextRate]);
  }, [playbackRate, sendIframeCommand]);

  const toggleVideoExtension = useCallback(() => {
    setIsVideoExpanded((prev) => !prev);
  }, []);

  const close = useCallback(() => {
    sendIframeCommand('pauseVideo');
    setActiveLecture(null);
    activeLectureRef.current = null;
    setIsPlaying(false);
    setCurrentTime(0);
    currentTimeRef.current = 0;
    setDuration(0);
    durationRef.current = 0;
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [sendIframeCommand]);

  return {
    activeLecture,
    isPlaying,
    currentTime,
    duration,
    playbackRate,
    isVideoExpanded,
    initialStartTime,
    shouldAutoplay,
    iframeRef,
    ytPlayerRef,
    isSeekingRef,
    handlePlayerReady,
    handlePlayerStateChange,
    handlePlayerError,
    play,
    pause,
    resume,
    togglePlayPause,
    seekTo,
    stepSeek,
    cyclePlaybackRate,
    toggleVideoExtension,
    setIsVideoExpanded,
    close,
  };
}
