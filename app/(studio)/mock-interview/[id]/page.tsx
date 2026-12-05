import { notFound } from 'next/navigation';
import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { FOLLOW_UPS, mockInterviewEnabled, mockQuestions, mockView } from '@/lib/mock-interview';
import { MockRoom } from '@/components/mock-interview';
export const metadata = { title: 'Mock interview' };

export default async function MockInterviewRoom({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  if (!mockInterviewEnabled(user)) notFound();
  const { id } = await params;
  const interview = await db.mockInterview.findFirst({
    where: { id, userId: user.id },
    include: { turns: true },
  });
  if (!interview) notFound();
  return (
    <MockRoom
      initial={mockView(interview)}
      title={mockQuestions.find((e) => e.id === interview.exerciseId)?.title ?? 'Mock interview'}
      total={FOLLOW_UPS + 1}
    />
  );
}
