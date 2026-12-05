import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { stripe, subscriptionIdFromEvent, syncSubscription } from '@/lib/billing';
import { db } from '@/lib/db';
import { alert } from '@/lib/alert';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  if (!process.env.STRIPE_WEBHOOK_SECRET || !process.env.STRIPE_SECRET_KEY)
    return NextResponse.json({ error: 'Billing unavailable' }, { status: 503 });
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(
      await request.text(),
      request.headers.get('stripe-signature') || '',
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }
  try {
    // The transaction lock serializes webhook application; canonical fetch happens under
    // this lock so old events cannot overwrite newer state with an earlier snapshot.
    await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('talklith-billing'))::text`;
        if (await tx.billingEvent.findUnique({ where: { id: event.id } })) return;
        const id = subscriptionIdFromEvent(event);
        if (id) await syncSubscription(id, tx);
        await tx.billingEvent.create({ data: { id: event.id } });
      },
      { timeout: 30000 },
    );
    return NextResponse.json({ received: true });
  } catch (error) {
    await alert('billing_webhook', `Processing ${event.type} failed: ${error instanceof Error ? error.name + ' ' + error.message.slice(0, 200) : 'unknown'}`);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
