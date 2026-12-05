import Link from 'next/link';
import { ArrowRight, LockKeyhole, RotateCcw } from 'lucide-react';
import { questionHref, questionTitle, type Plan } from '@/lib/entitlement';

/**
 * Shown instead of a new question when a free user's analyses are already on another question.
 * Offers the retry they still have (if any) next to the upgrade, so the page is never a dead end.
 */
export function FreeGate({ plan, what = 'question' }: { plan: Plan; what?: 'question' | 'topic' }) {
  const key = plan.questions[0];
  const title = key ? questionTitle(key) : null;
  return (
    <section className="free-gate">
      <LockKeyhole size={26} strokeWidth={1.6} />
      <h1>{what === 'topic' ? 'More Read & explain topics come with Pro' : 'More questions come with Pro'}</h1>
      <p>
        Your free practice is one question, answered twice.
        {title ? (
          <>
            {' '}
            You chose <strong>“{title}”</strong>.
          </>
        ) : null}{' '}
        Pro unlocks every question and Read &amp; explain topic, with 30 analyses a month.
      </p>
      <div className="free-gate-actions">
        <Link className="button primary" href="/settings?upgrade=question#plan">
          Upgrade to Pro · $19.99/mo <ArrowRight size={16} />
        </Link>
        {key && plan.left > 0 && (
          <Link className="button secondary" href={questionHref(key)}>
            <RotateCcw size={15} /> Answer “{title}” again (free)
          </Link>
        )}
      </div>
    </section>
  );
}
