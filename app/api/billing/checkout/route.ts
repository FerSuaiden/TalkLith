import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { sameOrigin, apiError, ApiError } from '@/lib/http';
import { billingReady, origin } from '@/lib/config';
import { stripe, verifyPrice } from '@/lib/billing';
import { isPro } from '@/lib/entitlement';
import { db } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { track } from '@/lib/events';
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const account = await requireUser();
    await rateLimit('checkout:' + account.id, 5, 3600);
    if (!billingReady())
      throw new ApiError(503, 'Billing is not configured yet. No payment has been made.');
    const result = await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${account.id}))::text`;
        const user = await tx.user.findUniqueOrThrow({ where: { id: account.id } });
        if (
          isPro(user) ||
          ['active', 'past_due', 'unpaid', 'trialing', 'incomplete', 'paused'].includes(
            user.subscriptionStatus,
          )
        )
          throw new ApiError(409, 'Manage your existing subscription in the billing portal.');
        await verifyPrice();
        const client = stripe();
        let customer = user.stripeCustomerId;
        if (!customer) {
          const created = await client.customers.create(
            { email: user.email, metadata: { userId: user.id } },
            { idempotencyKey: 'customer:' + user.id },
          );
          customer = created.id;
          await tx.user.update({ where: { id: user.id }, data: { stripeCustomerId: customer } });
        }
        // Canonical customer subscriptions also prevent duplicate purchase before webhook delivery.
        const subscriptions = await client.subscriptions.list({
          customer,
          status: 'all',
          limit: 100,
        });
        if (subscriptions.data.some((s) => !['canceled', 'incomplete_expired'].includes(s.status)))
          throw new ApiError(
            409,
            'A subscription already exists or is awaiting payment verification. Please use the billing portal or refresh shortly.',
          );
        const open = await client.checkout.sessions.list({ customer, status: 'open', limit: 10 });
        const existing = open.data.find((s) => s.mode === 'subscription');
        if (existing?.url) return { url: existing.url };
        const checkout = await client.checkout.sessions.create(
          {
            customer,
            mode: 'subscription',
            line_items: [{ price: process.env.STRIPE_PRICE_ID!, quantity: 1 }],
            success_url: origin() + '/billing/success?session_id={CHECKOUT_SESSION_ID}',
            cancel_url: origin() + '/settings?billing=canceled#plan',
            allow_promotion_codes: process.env.STRIPE_PROMOTION_CODES === 'true',
            // US sales tax: enable after turning on Stripe Tax and registering where required
            ...(process.env.STRIPE_AUTOMATIC_TAX === 'true'
              ? { automatic_tax: { enabled: true }, customer_update: { address: 'auto' as const }, billing_address_collection: 'required' as const }
              : {}),
            subscription_data: { metadata: { userId: user.id } },
          },
          { idempotencyKey: 'checkout:' + user.id + ':' + Math.floor(Date.now() / 300000) },
        );
        return { url: checkout.url };
      },
      { timeout: 60000 },
    );
    await track('checkout_started', account.id);
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error);
  }
}
