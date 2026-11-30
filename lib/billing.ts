import Stripe from 'stripe';
import type { Prisma, User } from '@prisma/client';
import { db } from './db';
import { ApiError } from './http';
import { track } from './events';
export const stripe = () => {
  if (!process.env.STRIPE_SECRET_KEY)
    throw new ApiError(503, 'Billing is not available yet. No payment has been made.');
  return new Stripe(process.env.STRIPE_SECRET_KEY, { maxNetworkRetries: 1 });
};
export async function verifyPrice() {
  const price = await stripe().prices.retrieve(process.env.STRIPE_PRICE_ID!);
  if (
    !price.active ||
    price.currency !== 'usd' ||
    price.unit_amount !== 1999 ||
    price.recurring?.interval !== 'month' ||
    price.recurring.interval_count !== 1
  )
    throw new ApiError(503, 'The Pro plan is not available for purchase yet.');
  return price;
}
export async function syncSubscription(id: string, tx: Prisma.TransactionClient = db) {
  const sub = await stripe().subscriptions.retrieve(id);
  const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  const item = sub.items.data.find((i) => i.price.id === process.env.STRIPE_PRICE_ID);
  const user = await tx.user.findUnique({ where: { stripeCustomerId: customer } });
  if (!user) return;
  const start = item?.current_period_start;
  const end = item?.current_period_end;
  // Trialing and past_due never grant paid access; only a recognized paid plan does.
  const status = item && sub.status === 'active' ? 'active' : sub.status === 'active' ? 'unrecognized' : sub.status;
  if (status === 'active' && user.subscriptionStatus !== 'active') await track('subscribed', user.id);
  if (sub.cancel_at_period_end && !user.cancelAtPeriodEnd) await track('subscription_canceled', user.id);
  await tx.user.update({
    where: { id: user.id },
    data: {
      subscriptionId: sub.id,
      subscriptionStatus: status,
      periodStart: start ? new Date(start * 1000) : null,
      periodEnd: end ? new Date(end * 1000) : null,
      cancelAtPeriodEnd: sub.cancel_at_period_end,
    },
  });
}

/** Same lock as the webhook, so a redirect-time sync and a webhook never interleave. */
export async function syncSubscriptionLocked(id: string) {
  await db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('talklith-billing'))::text`;
      await syncSubscription(id, tx);
    },
    { timeout: 30000 },
  );
}

/**
 * Called when Stripe Checkout redirects back. The session id in the URL is only a hint: the session is fetched from
 * Stripe, must belong to this user's customer, and access comes from the canonical subscription state, so a forged
 * or reused URL cannot grant Pro. Activates immediately instead of waiting for the webhook.
 */
export async function confirmCheckout(
  user: Pick<User, 'id' | 'stripeCustomerId'>,
  sessionId: string,
): Promise<'active' | 'processing' | 'invalid'> {
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId) || !user.stripeCustomerId) return 'invalid';
  let checkout: Stripe.Checkout.Session;
  try {
    checkout = await stripe().checkout.sessions.retrieve(sessionId);
  } catch (e) {
    if ((e as { code?: string }).code === 'resource_missing') return 'invalid';
    throw e;
  }
  const customer = typeof checkout.customer === 'string' ? checkout.customer : checkout.customer?.id;
  if (customer !== user.stripeCustomerId || checkout.mode !== 'subscription') return 'invalid';
  const sub = typeof checkout.subscription === 'string' ? checkout.subscription : checkout.subscription?.id;
  if (checkout.status !== 'complete' || !sub) return 'processing';
  await syncSubscriptionLocked(sub);
  const fresh = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  const { isPro } = await import('./entitlement');
  return isPro(fresh) ? 'active' : 'processing';
}

/** Subscription id referenced by a webhook event, if any (subscription, checkout and invoice events). */
export function subscriptionIdFromEvent(event: Stripe.Event): string | undefined {
  const ref = (v: string | { id: string } | null | undefined) => (v ? (typeof v === 'string' ? v : v.id) : undefined);
  if (event.type.startsWith('customer.subscription.')) return (event.data.object as Stripe.Subscription).id;
  if (event.type === 'checkout.session.completed') return ref((event.data.object as Stripe.Checkout.Session).subscription);
  if (event.type.startsWith('invoice.')) return ref((event.data.object as Stripe.Invoice).parent?.subscription_details?.subscription);
  return undefined;
}
