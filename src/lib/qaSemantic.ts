// Opt-in "deeper search": a small sentence-embedding model (~25 MB, downloaded once and cached
// by the browser) scores meaning, not just words. Loaded lazily; never part of the main bundle.

import type { SearchableQa } from './qaSearch';

const MODEL = 'Xenova/all-MiniLM-L6-v2';

type Embedder = (text: string | string[], opts: { pooling: 'mean'; normalize: boolean }) => Promise<{ tolist: () => number[][] }>;

let embedderPromise: Promise<Embedder> | null = null;

function loadEmbedder(onProgress?: (pct: number) => void): Promise<Embedder> {
  if (!embedderPromise) {
    embedderPromise = import('@huggingface/transformers').then(async ({ pipeline }) => {
      const extractor = await pipeline('feature-extraction', MODEL, {
        dtype: 'q8',
        progress_callback: (p: { status?: string; progress?: number }) => {
          if (p.status === 'progress' && typeof p.progress === 'number') onProgress?.(Math.round(p.progress));
        },
      });
      return extractor as unknown as Embedder;
    });
    embedderPromise.catch(() => {
      embedderPromise = null;
    });
  }
  return embedderPromise;
}

// Vector cache (IndexedDB): keyed by model + entry id and validated by a hash of the embedded text,
// so edited or new Q&A is re-embedded and unchanged entries are never recomputed.
const DB_NAME = 'hpd_talks_qa_vectors_v1';
const STORE = 'vectors';

function hashText(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

function idbGet(db: IDBDatabase, key: string): Promise<{ h: string; v: number[] } | undefined> {
  return new Promise((resolve) => {
    const req = db.transaction(STORE).objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(undefined);
  });
}

function idbPutMany(db: IDBDatabase, entries: [string, { h: string; v: number[] }][]): void {
  const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
  entries.forEach(([k, val]) => store.put(val, k));
}

export interface SemanticIndex {
  vectors: Map<string, number[]>;
  embed: (text: string) => Promise<number[]>;
}

export async function buildSemanticIndex(
  items: SearchableQa[],
  onProgress?: (pct: number) => void
): Promise<SemanticIndex> {
  const embedder = await loadEmbedder(onProgress);
  const db = await openDb();
  const vectors = new Map<string, number[]>();
  const textOf = (it: SearchableQa) => `${it.question} ${it.answer_summary}`;
  const missing: SearchableQa[] = [];
  for (const it of items) {
    const hit = db ? await idbGet(db, `${MODEL}:${it.id}`) : undefined;
    if (hit && hit.h === hashText(textOf(it))) vectors.set(it.id, hit.v);
    else missing.push(it);
  }
  const BATCH = 16;
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    const out = await embedder(batch.map(textOf), { pooling: 'mean', normalize: true });
    const fresh: [string, { h: string; v: number[] }][] = [];
    out.tolist().forEach((v, k) => {
      vectors.set(batch[k].id, v);
      fresh.push([`${MODEL}:${batch[k].id}`, { h: hashText(textOf(batch[k])), v }]);
    });
    if (db) idbPutMany(db, fresh);
  }
  const embed = async (text: string) => {
    const out = await embedder(text, { pooling: 'mean', normalize: true });
    return out.tolist()[0];
  };
  return { vectors, embed };
}

// Vectors are normalized, so the dot product is cosine similarity.
export function cosine(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}
