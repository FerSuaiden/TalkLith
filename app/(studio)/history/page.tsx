import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { PageHeading } from '@/components/ui';
import { History } from '@/components/history';
export const metadata = { title: 'Session history' };
export default async function HistoryPage() {
  const user = await requirePageUser();
  const sessions = await db.session.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: { id: true, exerciseId: true, status: true, duration: true, createdAt: true },
  });
  return (
    <>
      <PageHeading
        eyebrow="YOUR PRACTICE, COLLECTED"
        title="Every attempt is a step."
        description="Return to a response. Revisit the feedback. Notice what changes."
        action={
          <Link className="button primary small" href="/practice">
            New practice
            <ArrowUpRight size={15} />
          </Link>
        }
      />
      <History sessions={sessions.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() }))} />
    </>
  );
}
