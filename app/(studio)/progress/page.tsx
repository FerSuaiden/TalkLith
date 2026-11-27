import Link from 'next/link';
import { ArrowUpRight, ChartNoAxesCombined, Clock3, Flame } from 'lucide-react';
import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { isPro } from '@/lib/entitlement';
import { practiceStats } from '@/lib/progress';
import { isReportV2 } from '@/lib/report';
import { PageHeading } from '@/components/ui';
import { ProgressCharts } from '@/components/progress-charts';
export const metadata = { title: 'Your progress' };
export default async function ProgressPage() {
  const user = await requirePageUser();
  const pro = isPro(user);
  const sessions = await db.session.findMany({
    where: { userId: user.id, status: { in: ['completed', 'partial'] } },
    orderBy: { createdAt: 'asc' },
  });
  const stats = practiceStats(sessions);
  return (
    <>
      <PageHeading
        eyebrow="YOUR PROGRESS, WITH PERSPECTIVE"
        title="Small steps leave a trail."
        description="See how often you practice and how comparable measurements change."
      />
      <div className="progress-summary">
        {[
          { label: 'Completed analyses', value: stats.completed, icon: ChartNoAxesCombined },
          { label: 'Practice time', value: stats.minutes + ' min', icon: Clock3 },
          { label: 'Current streak (UTC)', value: stats.streak + ' days', icon: Flame },
        ].map(({ label, value, icon: Icon }) => (
          <div className="stat-card" key={label}>
            <div>
              <span>{label}</span>
              <Icon size={17} />
            </div>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {pro ? (
        <ProgressCharts
          points={sessions.flatMap((s) => {
            const r = s.report;
            if (!isReportV2(r)) return [];
            const applicable = r.content?.checks.filter((c) => c.status !== 'not_applicable') ?? [];
            return [
              {
                id: s.id,
                exerciseId: s.exerciseId,
                date: s.createdAt.toISOString(),
                pace: r.delivery.wpm,
                fillers: r.delivery.fillersPerMin,
                pitch: r.delivery.pitchSd,
                checks: applicable.length
                  ? Math.round((applicable.filter((c) => c.status === 'pass').length / applicable.length) * 100)
                  : null,
                version: r.version,
              },
            ];
          })}
        />
      ) : (
        <section className="pro-feature-panel">
          <ChartNoAxesCombined size={38} strokeWidth={1} />
          <span className="eyebrow">SEE YOUR PRACTICE IN PERSPECTIVE</span>
          <h2>Make progress easier to follow.</h2>
          <p>
            Pro adds trends for filler words, pace, pitch variation and content checks across your attempts.
            Your completed practice activity is shown above.
          </p>
          <Link href="/settings" className="button primary small">
            Explore Pro
            <ArrowUpRight size={15} />
          </Link>
        </section>
      )}
    </>
  );
}
