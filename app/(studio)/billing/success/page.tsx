import Link from 'next/link';
import { ArrowRight, CheckCircle2, LoaderCircle } from 'lucide-react';
import { requirePageUser } from '@/lib/auth';
import { confirmCheckout } from '@/lib/billing';
import { billingReady, proLimit } from '@/lib/config';
import { isPro } from '@/lib/entitlement';
import { AutoRefresh } from '@/components/auto-refresh';
export const metadata = { title: 'Welcome to Pro' };

export default async function BillingSuccess({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const user = await requirePageUser();
  const { session_id } = await searchParams;
  let state: 'active' | 'processing' | 'invalid' = isPro(user) ? 'active' : 'processing';
  if (state !== 'active' && session_id && billingReady()) {
    try {
      state = await confirmCheckout(user, session_id);
    } catch {
      state = 'processing'; // Stripe unreachable: the webhook will still activate the plan
    }
  }
  if (state === 'active')
    return (
      <section className="billing-result">
        <CheckCircle2 size={40} strokeWidth={1.4} />
        <span className="eyebrow">PAYMENT CONFIRMED</span>
        <h1>Welcome to Talklith Pro.</h1>
        <p>Your plan is active. Here is what you unlocked:</p>
        <ul>
          <li>{proLimit()} analyses every billing month</li>
          <li>Every exercise and training program</li>
          <li>Progress trends across your attempts</li>
        </ul>
        <div className="billing-result-actions">
          <Link className="button primary" href="/practice">
            Start practicing <ArrowRight size={16} />
          </Link>
          <Link className="button ghost" href="/settings#plan">
            View my plan
          </Link>
        </div>
        <p className="quiet-note">A receipt is on its way to {user.email}. You can cancel anytime in Settings.</p>
      </section>
    );
  if (state === 'invalid')
    return (
      <section className="billing-result">
        <h1>We couldn’t match this checkout to your account.</h1>
        <p>No change was made to your plan. If you were charged, your plan will activate within a few minutes; otherwise try again from Settings.</p>
        <Link className="button primary" href="/settings#plan">
          Go to Settings
        </Link>
      </section>
    );
  return (
    <section className="billing-result">
      <LoaderCircle size={36} className="spin" />
      <span className="eyebrow">ALMOST THERE</span>
      <h1>Confirming your payment…</h1>
      <p>This usually takes a few seconds. This page updates on its own; you don’t need to pay again.</p>
      <AutoRefresh seconds={3} maxTimes={20} />
      <Link className="button ghost" href="/settings#plan">
        Go to Settings
      </Link>
    </section>
  );
}
