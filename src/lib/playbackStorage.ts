import { STORAGE_KEYS } from '@/lib/constants';

/**
 * Writes playback position and last-played lecture in the same format as useSadhana,
 * so the home page resumes correctly when a lecture is opened from its transcript page.
 */
export function writePlaybackProgress(ytId: string, currentTime: number, duration: number) {
  if (!ytId || isNaN(currentTime) || currentTime < 5) return;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROGRESS);
    const map = raw ? JSON.parse(raw) : {};
    map[ytId] = {
      currentTime: Math.floor(currentTime),
      duration: Math.floor(duration),
      updatedAt: Date.now(),
    };
    localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(map));
  } catch {}
}

export function readPlaybackProgress(ytId: string): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROGRESS);
    const entry = raw ? JSON.parse(raw)[ytId] : null;
    return entry?.currentTime ?? 0;
  } catch {
    return 0;
  }
}

export function writeLastPlayed(ytId: string) {
  if (!ytId) return;
  try {
    localStorage.setItem(STORAGE_KEYS.LAST_PLAYED, ytId);
  } catch {}
}
