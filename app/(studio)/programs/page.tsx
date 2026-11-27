import Link from 'next/link';
import { ArrowRight, Check, LockKeyhole } from 'lucide-react';
import { requirePageUser } from '@/lib/auth';
import { isPro } from '@/lib/entitlement';
import { db } from '@/lib/db';
import { getExercise } from '@/lib/exercises';
import { PageHeading } from '@/components/ui';
export const metadata = { title: 'Training programs' };
const programs = [
  {
    title: 'Your next interview',
    intro:
      'A focused path from your introduction to the experience that makes you a useful teammate.',
    steps: ['tell-your-story', 'a-challenge-you-solved', 'why-this-role'],
    label: 'INTERVIEW FOUNDATIONS',
  },
  {
    title: 'Ideas that land',
    intro:
      'Practice an opening, a clear explanation, and a recommendation with a practical next step.',
    steps: ['open-with-purpose', 'explain-ai', 'make-your-case'],
    label: 'PROFESSIONAL SPEAKING',
  },
  {
    title: 'Everyday influence',
    intro: 'Build a clear request, share a useful update, and communicate the value of an idea.',
    steps: ['a-clear-request', 'the-project-update', 'the-one-minute-pitch'],
    label: 'COMMUNICATION AT WORK',
  },
];
export default async function Programs() {
  const user = await requirePageUser();
  const pro = isPro(user);
  const sessions = await db.session.findMany({
    where: { userId: user.id, status: 'completed' },
    select: { exerciseId: true },
  });
  const done = new Set(sessions.map((s) => s.exerciseId));
  return (
    <>
      <PageHeading
        eyebrow="A LITTLE STRUCTURE GOES A LONG WAY"
        title="Practice with a direction."
        description="Focused sequences that turn individual exercises into a deliberate routine."
      />
      <div className="program-grid">
        {programs.map((program, index) => {
          const completed = program.steps.filter((s) => done.has(s)).length;
          const next = program.steps.find((s) => !done.has(s)) || program.steps[0];
          return (
            <section className="program-card" key={program.title}>
              <div className="program-top">
                <span>0{index + 1}</span>
                <span className="tag">
                  {pro ? (
                    'PROGRAM'
                  ) : (
                    <>
                      <LockKeyhole size={11} />
                      PRO PROGRAM
                    </>
                  )}
                </span>
              </div>
              <span className="eyebrow">{program.label}</span>
              <h2>{program.title}</h2>
              <p>{program.intro}</p>
              <div className="program-steps">
                {program.steps.map((id, i) => (
                  <div key={id}>
                    <span className={done.has(id) ? 'finished' : ''}>
                      {done.has(id) ? <Check size={12} /> : i + 1}
                    </span>
                    <p>{getExercise(id)?.title}</p>
                  </div>
                ))}
              </div>
              <div className="program-progress">
                <span>
                  {completed} of {program.steps.length} exercises complete
                </span>
                <div className="progress-track">
                  <i style={{ width: (completed / program.steps.length) * 100 + '%' }} />
                </div>
              </div>
              <Link
                href={pro ? '/practice/' + next : '/settings'}
                className={'button ' + (pro ? 'primary' : 'secondary') + ' full small'}
              >
                {pro
                  ? completed === program.steps.length
                    ? 'Practice again'
                    : 'Continue your program'
                  : 'Explore Pro'}
                <ArrowRight size={15} />
              </Link>
            </section>
          );
        })}
      </div>
      <p className="quiet-note program-disclaimer">
        A program is a suggested exercise sequence. Completion reflects practice activity, not a
        certification of communication skill.
      </p>
    </>
  );
}
