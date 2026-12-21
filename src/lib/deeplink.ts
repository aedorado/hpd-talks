/**
 * Parse a lecture deep-link hash: `#v=<yt_id>` or `#v=<yt_id>&t=<seconds>`.
 * Returns null when the hash is not a lecture link.
 */
export function parseLectureHash(hash: string): { id: string; t?: number } | null {
  if (!hash.startsWith('#v=')) return null;
  const [idPart, ...rest] = hash.slice(1).split('&');
  const id = idPart.replace(/^v=/, '').trim();
  if (!id) return null;
  const tParam = rest.find((p) => p.startsWith('t='));
  const t = tParam ? Number(tParam.slice(2)) : NaN;
  return { id, t: Number.isFinite(t) && t >= 0 ? Math.floor(t) : undefined };
}
