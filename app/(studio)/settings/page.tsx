import { requirePageUser } from '@/lib/auth';
import { getUsage } from '@/lib/entitlement';
import { analysisReady, billingReady, freeOffer, proLimit } from '@/lib/config';
import { PageHeading } from '@/components/ui';
import { Settings } from '@/components/settings';
import { track } from '@/lib/events';
export const metadata = { title: 'Settings' };
export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ billing?: string; upgrade?: string }>;
}) {
  const user = await requirePageUser();
  const usage = await getUsage(user);
  const { billing, upgrade } = await searchParams;
  if (!usage.pro) await track('plan_view', user.id, { from: upgrade ?? null });
  return (
    <>
      <PageHeading title="Settings" description="Your plan, practice preferences, password and data." />
      {upgrade === 'exercise' && !usage.pro && (
        <div className="notice">That exercise is included with Pro. Upgrade below, or keep practicing with the free exercises.</div>
      )}
      {upgrade === 'question' && !usage.pro && (
        <div className="notice">Your free practice is one question, answered twice. Pro unlocks every question and Read &amp; explain topic.</div>
      )}
      {billing === 'canceled' && <div className="notice">Checkout was canceled. You were not charged and your plan has not changed.</div>}
      <Settings
        user={{
          name: user.name,
          email: user.email,
          weeklyGoal: user.weeklyGoal,
          focus: user.focus,
          stripeCustomerId: !!user.stripeCustomerId,
          hasSubscription:
            !!user.subscriptionId &&
            !['canceled', 'incomplete_expired'].includes(user.subscriptionStatus),
          periodEnd: user.periodEnd?.toISOString() || null,
          cancelAtPeriodEnd: user.cancelAtPeriodEnd,
          subscriptionStatus: user.subscriptionStatus,
        }}
        usage={usage}
        billing={billingReady()}
        analysis={analysisReady()}
        proAllowance={proLimit()}
        freeOfferLine={freeOffer().line}
      />
    </>
  );
}
