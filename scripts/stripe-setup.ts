/**
 * One-time Stripe setup (works in test mode first). Creates or reuses:
 *  - the "Talklith Pro" product and its $19.99 USD / month price,
 *  - a Customer Portal configuration (update card, invoices, cancel at period end; no plan or quantity changes),
 *  - optionally a webhook endpoint: pass --webhook-url https://your-domain/api/billing/webhook
 * and prints the .env lines to add.
 *
 * Usage: STRIPE_SECRET_KEY=sk_test_... npx tsx scripts/stripe-setup.ts [--webhook-url URL]
 */
import 'dotenv/config';
import Stripe from 'stripe';

const key = process.env.STRIPE_SECRET_KEY;
if (!key) throw new Error('Set STRIPE_SECRET_KEY (use a test key, sk_test_..., first).');
const stripe = new Stripe(key);
const appUrl = (process.env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/$/, '');
const webhookArg = process.argv.indexOf('--webhook-url');
const webhookUrl = webhookArg > 0 ? process.argv[webhookArg + 1] : null;
export const WEBHOOK_EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
];

async function main() {
  const lookupKey = 'talklith_pro_monthly';
  const existing = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
  let price = existing.data[0];
  if (!price || price.unit_amount !== 1999 || price.currency !== 'usd' || price.recurring?.interval !== 'month') {
    const product = await stripe.products.create({
      name: 'Talklith Pro',
      description: '30 AI feedback analyses per month, every exercise and training program, progress over time.',
      metadata: { app: 'talklith' },
    });
    price = await stripe.prices.create({
      product: product.id,
      currency: 'usd',
      unit_amount: 1999,
      recurring: { interval: 'month' },
      lookup_key: lookupKey,
      transfer_lookup_key: true,
      tax_behavior: 'exclusive',
    });
    console.log('Created product and price', price.id);
  } else console.log('Reusing price', price.id);

  const https = appUrl.startsWith('https://');
  const portal = await stripe.billingPortal.configurations.create({
    business_profile: {
      headline: 'Manage your Talklith Pro subscription',
      ...(https ? { privacy_policy_url: appUrl + '/privacy', terms_of_service_url: appUrl + '/terms' } : {}),
    },
    default_return_url: appUrl + '/settings#plan',
    features: {
      customer_update: { enabled: true, allowed_updates: ['email', 'address'] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: {
        enabled: true,
        mode: 'at_period_end',
        cancellation_reason: { enabled: true, options: ['too_expensive', 'missing_features', 'switched_service', 'unused', 'other'] },
      },
      subscription_update: { enabled: false },
    },
  });
  console.log('Created portal configuration', portal.id);

  let webhookSecret = '';
  if (webhookUrl) {
    const hook = await stripe.webhookEndpoints.create({ url: webhookUrl, enabled_events: WEBHOOK_EVENTS, description: 'Talklith billing' });
    webhookSecret = hook.secret ?? '';
    console.log('Created webhook endpoint', hook.id);
  }
  console.log('\nAdd to your .env:\n');
  console.log(`STRIPE_PRICE_ID=${price.id}`);
  console.log(`STRIPE_PORTAL_CONFIGURATION=${portal.id}`);
  if (webhookSecret) console.log(`STRIPE_WEBHOOK_SECRET=${webhookSecret}`);
  else
    console.log(
      'STRIPE_WEBHOOK_SECRET=  # local: run `stripe listen --forward-to localhost:3000/api/billing/webhook --events ' +
        WEBHOOK_EVENTS.join(',') +
        '` and copy the whsec_... it prints',
    );
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
