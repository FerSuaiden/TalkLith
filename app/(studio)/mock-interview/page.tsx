import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { analysisReady } from '@/lib/config';
import { FOLLOW_UPS, mockInterviewEnabled, mockQuestions } from '@/lib/mock-interview';
import { PageHeading } from '@/components/ui';
import { MockStart } from '@/components/mock-interview';
export const metadata = { title: 'Mock interview' };

export default async function MockInterviewPage() {
  const user = await requirePageUser();
  if (!mockInterviewEnabled(user)) notFound();
  const past = await db.mockInterview.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 8,
    include: { _count: { select: { turns: true } } },
  });
  return (
    <>
      <PageHeading
        title="Mock interview"
        description={`The interviewer asks a question, listens to your answer and asks ${FOLLOW_UPS} follow-ups about what you said. At the end you get a debrief of the whole conversation.`}
      />
      <p className="mock-beta-note">
        Beta, visible only to you while we test it. It doesn’t use your analyses and doesn’t appear
        in Progress.
      </p>
      <MockStart
        questions={mockQuestions.map((e) => ({ id: e.id, title: e.title, prompt: e.prompt }))}
        ready={analysisReady()}
      />
      {past.length > 0 && (
        <section className="mock-past">
          <h2>Your mock interviews</h2>
          <ul>
            {past.map((m) => (
              <li key={m.id}>
                <Link href={'/mock-interview/' + m.id}>
                  <span>
                    {mockQuestions.find((e) => e.id === m.exerciseId)?.title ?? 'Mock interview'}
                  </span>
                  <span className="mock-past-meta">
                    {m.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ·{' '}
                    {m.status === 'completed'
                      ? `${m._count.turns} questions · debrief ready`
                      : 'in progress'}
                  </span>
                  <ArrowRight size={15} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
