import Link from 'next/link';
import { ArrowRight, Check, LockKeyhole, Shuffle } from 'lucide-react';
import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { canAnswer, getPlan } from '@/lib/entitlement';
import { listedExercises, type Exercise } from '@/lib/exercises';
import { PageHeading } from '@/components/ui';
import { CustomQuestions } from '@/components/custom-questions';
import { ExpandableGrid } from '@/components/expandable-grid';
export const metadata = { title: 'Practice' };

const CUSTOM_SOURCE: Record<string, string> = {
  own: 'Your question',
  job_posting: 'Job posting',
  follow_up: 'Follow-up',
};

/** Three groups instead of seven filters: interviews first (the core use), then work speaking, then everyday. */
const GROUPS: { title: string; note: string; categories: string[] }[] = [
  {
    title: 'Job interviews',
    note: 'Start with the first three, in order.',
    categories: ['Job Interviews'],
  },
  {
    title: 'Speaking at work',
    note: 'Openings, updates, recommendations and pitches.',
    categories: ['Public Speaking', 'Presentations', 'Leadership Communication', 'Sales Pitches'],
  },
  {
    title: 'Explaining and everyday',
    note: 'Make complex ideas simple and requests clear.',
    categories: ['Explaining Complex Topics', 'Everyday Communication'],
  },
];

export default async function Practice() {
  const user = await requirePageUser();
  const plan = await getPlan(user);
  const pro = plan.pro;
  const done = await db.session.findMany({
    where: { userId: user.id, status: { in: ['completed', 'partial'] } },
    select: { exerciseId: true, customQuestionId: true },
  });
  const practiced = new Set(done.map((s) => s.exerciseId));
  const practicedCustom = new Set(done.map((s) => s.customQuestionId).filter(Boolean));
  const custom = pro
    ? await db.customQuestion.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
      })
    : [];
  const freeQuestion = !pro && plan.questions.length > 0;
  // One clearly dominant action: the free question once it's chosen, otherwise the first question (interviews first)
  // the user can answer and hasn't practiced yet.
  const ordered = GROUPS.flatMap((g) =>
    listedExercises.filter((e) => g.categories.includes(e.category)),
  );
  // Pro: a saved question for their own job that hasn't been practiced yet comes first; it's the most relevant one.
  const nextCustom = pro ? custom.find((q) => !practicedCustom.has(q.id)) : undefined;
  const next =
    nextCustom || (!pro && plan.left === 0)
      ? undefined
      : ((freeQuestion ? ordered.find((e) => plan.questions.includes(e.id)) : undefined) ??
        ordered.find((e) => (e.free || pro) && canAnswer(plan, e.id) && !practiced.has(e.id)));
  const card = (e: Exercise, step?: number) => {
    const proOnly = !e.free && !pro;
    // free plan: one question, so the others are shown as Pro once it's chosen
    const locked = proOnly || !canAnswer(plan, e.id);
    const isFreeQuestion = freeQuestion && plan.questions.includes(e.id);
    return (
      <Link
        key={e.id}
        href={proOnly ? '/settings?upgrade=exercise#plan' : '/practice/' + e.id}
        className={'q-card' + (locked ? ' locked' : '') + (isFreeQuestion ? ' current' : '')}
      >
        <span className="q-top">
          {step ? (
            <span className="q-step">{step}</span>
          ) : (
            <span className="q-cat">{e.category}</span>
          )}
          {isFreeQuestion && plan.left > 0 ? (
            <span className="q-done">
              <Check size={13} />{' '}
              {plan.left === 1 ? '1 free try left' : `${plan.left} free tries left`}
            </span>
          ) : practiced.has(e.id) ? (
            <span className="q-done">
              <Check size={13} /> Practiced
            </span>
          ) : locked ? (
            <span className="q-lock">
              <LockKeyhole size={12} /> Pro
            </span>
          ) : null}
        </span>
        <strong>{e.title}</strong>
        <span className="q-prompt">{e.prompt}</span>
        <span className="q-foot">
          {Math.round(e.seconds / 30) / 2} min answer
          <ArrowRight size={15} />
        </span>
      </Link>
    );
  };
  return (
    <>
      <PageHeading
        title="Practice"
        description={
          !pro && !freeQuestion
            ? 'Pick one question for your free practice. You can answer it twice and see what improved.'
            : 'Pick a question, answer it out loud and get feedback in about a minute.'
        }
      />
      {nextCustom ? (
        <section className="up-next" aria-labelledby="up-next-title">
          <div className="up-next-body">
            <span className="up-next-label">
              Up next · {CUSTOM_SOURCE[nextCustom.source] ?? 'Your question'}
              {nextCustom.context && nextCustom.source === 'job_posting'
                ? ' · ' + nextCustom.context
                : ''}
            </span>
            <h2 id="up-next-title">{nextCustom.prompt}</h2>
          </div>
          <Link className="button primary" href={'/practice/q/' + nextCustom.id}>
            Answer this question <ArrowRight size={17} />
          </Link>
        </section>
      ) : (
        next && (
          <section className="up-next" aria-labelledby="up-next-title">
            <div className="up-next-body">
              <span className="up-next-label">
                {practiced.has(next.id)
                  ? 'Answer it again'
                  : freeQuestion
                    ? 'Your free question'
                    : 'Up next'}{' '}
                · {next.category} · {Math.round(next.seconds / 30) / 2} min answer
              </span>
              <h2 id="up-next-title">{next.title}</h2>
              <p>{next.prompt}</p>
            </div>
            <Link className="button primary" href={'/practice/' + next.id}>
              Answer this question <ArrowRight size={17} />
            </Link>
          </section>
        )
      )}
      {GROUPS.map((g, gi) => {
        const items = listedExercises.filter((e) => g.categories.includes(e.category));
        // The free question must stay in the visible first row.
        const pinned = items.findIndex((e) => freeQuestion && plan.questions.includes(e.id));
        if (pinned >= 3) items.unshift(...items.splice(pinned, 1));
        return (
          <section className="q-group" key={g.title}>
            <div className="q-group-head">
              <h2>{g.title}</h2>
              <p>{g.note}</p>
            </div>
            <ExpandableGrid
              label="questions"
              items={items.map((e, i) => card(e, gi === 0 && i < 3 ? i + 1 : undefined))}
            />
          </section>
        );
      })}
      <div className="practice-extras">
        <CustomQuestions
          pro={pro}
          questions={custom.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            source: q.source,
            context: q.context,
            practiced: practicedCustom.has(q.id),
          }))}
        />
        <Link
          href="/explain"
          className={
            'explain-promo' +
            (!pro && freeQuestion && !plan.questions.some((q) => q.startsWith('explain:'))
              ? ' locked'
              : '')
          }
        >
          <Shuffle size={18} />
          <span>
            <strong>Read &amp; explain</strong> Spin a real topic, read it for five minutes, then
            explain it from memory.
          </span>
          <ArrowRight size={16} />
        </Link>
      </div>
    </>
  );
}
