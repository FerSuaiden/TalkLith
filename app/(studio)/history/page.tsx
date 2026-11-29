import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { PageHeading, ProgressTabs } from '@/components/ui';
import { History } from '@/components/history';
export const metadata = { title: 'Progress' };
export default async function HistoryPage() {
  const user = await requirePageUser();
  const sessions = await db.session.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: { id: true, exerciseId: true, status: true, duration: true, createdAt: true },
  });
  return (
    <>
      <PageHeading title="Progress" description="Every practice you’ve recorded. Open one to see its feedback again." />
      <ProgressTabs active="sessions" />
      <History sessions={sessions.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() }))} />
    </>
  );
}
