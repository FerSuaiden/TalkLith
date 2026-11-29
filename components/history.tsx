import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { getExercise } from '@/lib/exercises';
import { EmptyState, formatDuration } from './ui';

const STATUS: Record<string, string> = {
  completed: 'Feedback ready',
  partial: 'Partial feedback',
  failed: 'Didn’t finish',
  queued: 'Analyzing…',
  processing: 'Analyzing…',
  uploading: 'Uploading…',
};

export function History({
  sessions,
}: {
  sessions: { id: string; exerciseId: string; status: string; duration: number | null; createdAt: string }[];
}) {
  if (!sessions.length)
    return (
      <section className="panel">
        <EmptyState
          title="No practice yet."
          description="Your recordings and feedback appear here after your first practice."
          href="/practice/tell-your-story"
          label="Start with “Tell your story”"
        />
      </section>
    );
  return (
    <section className="panel history-table">
      <div className="history-table-header">
        <span>Practice</span>
        <span>Date</span>
        <span>Length</span>
        <span>Status</span>
        <span />
      </div>
      {sessions.map((s) => {
        const e = getExercise(s.exerciseId);
        return (
          <Link className="history-table-row" href={'/sessions/' + s.id} key={s.id}>
            <div>
              <strong>{e?.title ?? 'Practice'}</strong>
              <span>{e?.category}</span>
            </div>
            <span>{new Date(s.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
            <span>{s.duration ? formatDuration(s.duration) : '—'}</span>
            <span className={'status-tag ' + s.status}>{STATUS[s.status] ?? s.status}</span>
            <ChevronRight size={17} />
          </Link>
        );
      })}
    </section>
  );
}
