'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';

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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) =>
      `${it.question} ${it.answer_summary} ${it.lecture_title}`.toLowerCase().includes(q)
    );
  }, [items, query]);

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
