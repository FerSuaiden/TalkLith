import Link from 'next/link';
import { ArrowUpRight, ChartNoAxesCombined, Clock3, Flame } from 'lucide-react';
import { requirePageUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { isPro } from '@/lib/entitlement';
import { practiceStats } from '@/lib/progress';
import type { Report } from '@/lib/schemas';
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
          points={sessions
            .filter((s) => s.report)
            .map((s) => {
              const r = s.report as Report;
              return {
                id: s.id,
                exerciseId: s.exerciseId,
                date: s.createdAt.toISOString(),
                pace: r.audio.wordsPerMinute,
                fillers: r.audio.fillersPer100Words,
                structure:
                  r.content?.rubric.find((x) => x.dimension === 'Structure')?.score ?? null,
                version: s.analysisVersion,
              };
            })}
        />
      ) : (
        <section className="pro-feature-panel">
          <ChartNoAxesCombined size={38} strokeWidth={1} />
          <span className="eyebrow">SEE YOUR PRACTICE IN PERSPECTIVE</span>
          <h2>Make progress easier to follow.</h2>
          <p>
            Pro adds comparable speaking metrics, structure rubric trends, and attempt comparisons.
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
