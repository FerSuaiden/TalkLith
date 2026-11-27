'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search } from 'lucide-react';
import { getExercise } from '@/lib/exercises';
import { EmptyState, formatDuration } from './ui';
export function History({
  sessions,
}: {
  sessions: {
    id: string;
    exerciseId: string;
    status: string;
    duration: number | null;
    createdAt: string;
  }[];
}) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('All sessions');
  const filtered = sessions.filter(
    (s) =>
      (getExercise(s.exerciseId)?.title || '').toLowerCase().includes(query.toLowerCase()) &&
      (status === 'All sessions' ||
        (status === 'Reviewed'
          ? ['completed', 'partial'].includes(s.status)
          : status === 'In progress'
            ? ['queued', 'processing', 'uploading'].includes(s.status)
            : s.status === 'failed')),
  );
  return (
    <>
      <div className="library-toolbar">
        <div className="search-field">
          <Search size={17} />
          <input
            aria-label="Search session history"
            value={query}
            placeholder="Find a practice session..."
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="history-select"
          aria-label="Session status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {['All sessions', 'Reviewed', 'In progress', 'Needs a retry'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      {sessions.length ? (
        <section className="panel history-table">
          <div className="history-table-header">
            <span>PRACTICE SESSION</span>
            <span>DATE</span>
            <span>DURATION</span>
            <span>STATUS</span>
            <span />
          </div>
          {filtered.map((s) => (
            <Link className="history-table-row" href={'/sessions/' + s.id} key={s.id}>
              <div>
                <strong>{getExercise(s.exerciseId)?.title}</strong>
                <span>{getExercise(s.exerciseId)?.category}</span>
              </div>
              <span>
                {new Date(s.createdAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
              <span className="mono">{s.duration ? formatDuration(s.duration) : '—'}</span>
              <span className={'status-tag ' + s.status}>
                {s.status === 'completed'
                  ? 'Reviewed'
                  : s.status === 'partial'
                    ? 'Partial feedback'
                    : s.status === 'failed'
                      ? 'Try again'
                      : s.status}
              </span>
              <ArrowUpRight size={15} />
            </Link>
          ))}
          {!filtered.length && (
            <EmptyState
              title="No matching sessions."
              description="Try a different search or status filter."
            />
          )}
        </section>
      ) : (
        <section className="panel">
          <EmptyState
            title="Your practice belongs here."
            description="Your recordings, transcripts, and feedback will appear here after your first analysis. Start with one prompt and make it yours."
            href="/practice"
            label="Find your first exercise"
          />
        </section>
      )}
    </>
  );
}
