import { requirePageUser } from '@/lib/auth';
import { getUsage } from '@/lib/entitlement';
import { analysisReady, billingReady, proLimit } from '@/lib/config';
import { PageHeading } from '@/components/ui';
import { Settings } from '@/components/settings';
export const metadata = { title: 'Settings & billing' };
export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ billing?: string; upgrade?: string }>;
}) {
  const user = await requirePageUser();
  const usage = await getUsage(user);
  const { billing, upgrade } = await searchParams;
  return (
    <>
      <PageHeading
        eyebrow="MAKE THIS SPACE YOURS"
        title="Your practice. Your preferences."
        description="Set your intentions, manage your plan, and stay in control of your data."
      />
      {upgrade === 'exercise' && !usage.pro && (
        <div className="notice">That exercise is included with Pro. Upgrade below, or keep practicing with the free exercises.</div>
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
      />
    </>
  );
}
