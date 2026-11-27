import Stripe from 'stripe';
import type { Prisma } from '@prisma/client';
import { db } from './db';
import { ApiError } from './http';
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
  await tx.user.update({
    where: { id: user.id },
    data: {
      subscriptionId: sub.id,
      subscriptionStatus:
        item && sub.status === 'active'
          ? 'active'
          : sub.status === 'active'
            ? 'unrecognized'
            : sub.status,
      periodStart: start ? new Date(start * 1000) : null,
      periodEnd: end ? new Date(end * 1000) : null,
      cancelAtPeriodEnd: sub.cancel_at_period_end,
    },
  });
}
