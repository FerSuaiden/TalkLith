import Link from 'next/link';
import { ArrowRight, Check, LockKeyhole, Shuffle } from 'lucide-react';
import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { isPro } from '@/lib/entitlement';
import { exercises, type Exercise } from '@/lib/exercises';
import { PageHeading } from '@/components/ui';
export const metadata = { title: 'Practice' };

/** Three groups instead of seven filters: interviews first (the core use), then work speaking, then everyday. */
const GROUPS: { title: string; note: string; categories: string[] }[] = [
  { title: 'Job interviews', note: 'Start with these three, in order.', categories: ['Job Interviews'] },
  { title: 'Speaking at work', note: 'Openings, updates, recommendations and pitches.', categories: ['Public Speaking', 'Presentations', 'Leadership Communication', 'Sales Pitches'] },
  { title: 'Explaining and everyday', note: 'Make complex ideas simple and requests clear.', categories: ['Explaining Complex Topics', 'Everyday Communication'] },
];

export default async function Practice() {
  const user = await requirePageUser();
  const pro = isPro(user);
  const practiced = new Set(
    (await db.session.findMany({ where: { userId: user.id, status: { in: ['completed', 'partial'] } }, select: { exerciseId: true } })).map((s) => s.exerciseId),
  );
  const card = (e: Exercise, step?: number) => {
    const locked = !e.free && !pro;
    return (
      <Link key={e.id} href={locked ? '/settings?upgrade=exercise#plan' : '/practice/' + e.id} className={'q-card' + (locked ? ' locked' : '')}>
        <span className="q-top">
          {step ? <span className="q-step">{step}</span> : <span className="q-cat">{e.category}</span>}
          {practiced.has(e.id) ? (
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
      <PageHeading title="Practice" description="Pick a question, answer it out loud and get feedback in about a minute." />
      {GROUPS.map((g, gi) => (
        <section className="q-group" key={g.title}>
          <div className="q-group-head">
            <h2>{g.title}</h2>
            <p>{g.note}</p>
          </div>
          <div className="q-grid">
            {exercises
              .filter((e) => g.categories.includes(e.category) && e.id !== 'read-and-explain')
              .map((e, i) => card(e, gi === 0 ? i + 1 : undefined))}
          </div>
          {gi === 0 && (
            <Link href="/explain" className="explain-promo">
              <Shuffle size={20} />
              <span>
                <strong>Read &amp; explain</strong>
                <span>Spin a real topic, read it for five minutes, then explain it from memory.</span>
              </span>
              <ArrowRight size={17} />
            </Link>
          )}
        </section>
      ))}
    </>
  );
}
