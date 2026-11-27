import { requirePageUser } from '@/lib/auth';
import { getUsage } from '@/lib/entitlement';
import { analysisReady, billingReady, proLimit } from '@/lib/config';
import { PageHeading } from '@/components/ui';
import { Settings } from '@/components/settings';
export const metadata = { title: 'Settings & billing' };
export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ billing?: string }>;
}) {
  const user = await requirePageUser();
  const usage = await getUsage(user);
  const { billing } = await searchParams;
  return (
    <>
      <PageHeading
        eyebrow="MAKE THIS SPACE YOURS"
        title="Your practice. Your preferences."
        description="Set your intentions, manage your plan, and stay in control of your data."
      />
      {billing === 'processing' && (
        <div className="notice">
          Your checkout has returned. Your plan will update after payment verification. If it still
          shows Free, refresh in a moment. A redirect alone does not activate Pro.
        </div>
      )}
      {billing === 'canceled' && (
        <div className="notice">Checkout was canceled. Your plan has not changed.</div>
      )}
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
        }}
        usage={usage}
        billing={billingReady()}
        analysis={analysisReady()}
        proAllowance={proLimit()}
      />
    </>
  );
}
