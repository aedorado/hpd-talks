'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { buildIndex, lexicalScores } from '@/lib/qaSearch';
import { buildSemanticIndex, cosine, type SemanticIndex } from '@/lib/qaSemantic';

export interface QaItem {
  id: string;
  yt_id: string;
  lecture_title: string;
  start_sec: number;
  question: string;
  answer_summary: string;
  confidence: 'high' | 'medium' | 'low';
}

interface QaLibraryProps {
  items: QaItem[];
  onHearAnswer: (ytId: string, startSec: number) => void;
}

const formatTime = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
};

export const QaLibrary: React.FC<QaLibraryProps> = ({ items, onHearAnswer }) => {
  const [query, setQuery] = useState('');
  const [deep, setDeep] = useState(false);
  const [deepState, setDeepState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [deepPct, setDeepPct] = useState(0);
  const [queryVec, setQueryVec] = useState<number[] | null>(null);
  const semantic = useRef<SemanticIndex | null>(null);

  const index = useMemo(() => buildIndex(items), [items]);

  // Download the model and embed all Q&A only after the user opts in.
  useEffect(() => {
    if (!deep || deepState !== 'idle') return;
    setDeepState('loading');
    buildSemanticIndex(items, setDeepPct)
      .then((s) => {
        semantic.current = s;
        setDeepState('ready');
      })
      .catch(() => {
        setDeep(false);
        setDeepState('error');
      });
  }, [deep, deepState, items]);

  // Embed the query (debounced) once the model is ready.
  useEffect(() => {
    const q = query.trim();
    if (deepState !== 'ready' || !semantic.current || !q) {
      setQueryVec(null);
      return;
    }
    let cancelled = false;
    const h = setTimeout(() => {
      semantic.current!.embed(q).then((v) => {
        if (!cancelled) setQueryVec(v);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(h);
    };
  }, [query, deepState]);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return items;
    const lex = lexicalScores(q, index);
    const vecs = deep && queryVec ? semantic.current?.vectors : null;
    const scored: { it: QaItem; score: number }[] = [];
    for (const it of items) {
      const l = lex.get(it.id) ?? 0;
      let score = l;
      if (vecs) {
        const v = vecs.get(it.id);
        const sim = v && queryVec ? Math.max(0, cosine(queryVec, v)) : 0;
        if (sim < 0.3 && l === 0) continue;
        score = 0.5 * l + 0.5 * sim;
      } else if (l === 0) {
        continue;
      }
      scored.push({ it, score });
    }
    return scored.sort((a, b) => b.score - a.score).map((s) => s.it);
  }, [items, query, index, deep, queryVec]);

  return (
    <section className="qa-library" aria-label="Q&A Library">
      <div className="qa-search">
        <input
          type="search"
          placeholder="Search questions and answers…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search Q&A"
        />
        <span className="qa-count">
          {filtered.length} of {items.length}
        </span>
      </div>
      <label className="qa-deep">
        <input
          type="checkbox"
          checked={deep}
          disabled={deepState === 'loading'}
          onChange={(e) => {
            if (e.target.checked && deepState === 'error') setDeepState('idle');
            setDeep(e.target.checked);
          }}
        />
        <span>
          Deeper search (matches meaning, not just words
          {deepState === 'idle' && !deep ? '; one-time ~25 MB download' : ''})
        </span>
        {deepState === 'loading' && <span className="qa-deep-status">Loading model… {deepPct}%</span>}
        {deepState === 'ready' && deep && <span className="qa-deep-status">On</span>}
        {deepState === 'error' && <span className="qa-deep-status">Could not load the model. Tick to retry.</span>}
      </label>

      {filtered.length === 0 ? (
        <p className="qa-empty">No Q&A matches “{query}”.</p>
      ) : (
        <ul className="qa-list">
          {filtered.map((it) => (
            <li key={it.id} className="qa-card">
              <p className="qa-question">{it.question}</p>
              <p className="qa-answer">{it.answer_summary}</p>
              <div className="qa-meta">
                <span className="qa-lecture">{it.lecture_title}</span>
                <span className="qa-time">at {formatTime(it.start_sec)}</span>
                <Link className="qa-link" href={`/lecture/${it.yt_id}#t=${it.start_sec}`}>Read transcript</Link>
                {it.confidence === 'low' && <span className="qa-unverified">unverified</span>}
                <button
                  type="button"
                  className="qa-hear-btn"
                  onClick={() => onHearAnswer(it.yt_id, it.start_sec)}
                >
                  ▶ Hear answer
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
