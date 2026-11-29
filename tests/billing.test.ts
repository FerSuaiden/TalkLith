/**
 * Billing flows against a real PostgreSQL test database and an in-memory fake of the Stripe API
 * (no network). Covers checkout creation, immediate activation on return from Checkout, webhook invoice events,
 * and that a forged return URL cannot grant Pro. Run with: npm run test:integration
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

const fake = vi.hoisted(() => {
  const state = {
    customers: new Map<string, { id: string; email: string }>(),
    subs: new Map<string, Record<string, unknown>>(),
    sessions: new Map<string, Record<string, unknown>>(),
    created: [] as Record<string, unknown>[],
  };
  const now = () => Math.floor(Date.now() / 1000);
  class FakeStripe {
    customers = {
      create: async (p: { email: string }) => {
        const c = { id: 'cus_' + Math.random().toString(36).slice(2, 10), email: p.email };
        state.customers.set(c.id, c);
        return c;
      },
    };
    prices = {
      retrieve: async (id: string) => ({ id, active: true, currency: 'usd', unit_amount: 1999, recurring: { interval: 'month', interval_count: 1 } }),
    };
    subscriptions = {
      list: async ({ customer }: { customer: string }) => ({ data: [...state.subs.values()].filter((s) => s.customer === customer) }),
      retrieve: async (id: string) => {
        const s = state.subs.get(id);
        if (!s) throw new Error('No such subscription');
        return s;
      },
    };
    checkout = {
      sessions: {
        list: async () => ({ data: [] }),
        create: async (p: Record<string, unknown>) => {
          const id = 'cs_test_' + Math.random().toString(36).slice(2, 14);
          state.created.push(p);
          const s = { id, url: 'https://checkout.stripe.test/' + id, mode: 'subscription', customer: p.customer, status: 'open', subscription: null };
          state.sessions.set(id, s);
          return s;
        },
        retrieve: async (id: string) => {
          const s = state.sessions.get(id);
          if (!s) throw Object.assign(new Error('No such checkout session'), { code: 'resource_missing' });
          return s;
        },
      },
    };
    webhooks = {
      constructEvent: (body: string, sig: string) => {
        if (sig !== 'valid') throw new Error('bad signature');
        return JSON.parse(body);
      },
    };
  }
  /** Simulates the customer paying: completes the Checkout session and creates the subscription. */
  function pay(sessionId: string, status = 'active') {
    const s = state.sessions.get(sessionId)!;
    const sub = {
      id: 'sub_' + Math.random().toString(36).slice(2, 10),
      customer: s.customer,
      status,
      cancel_at_period_end: false,
      items: { data: [{ price: { id: process.env.STRIPE_PRICE_ID }, current_period_start: now() - 60, current_period_end: now() + 30 * 86400 }] },
    };
    state.subs.set(sub.id, sub);
    Object.assign(s, { status: 'complete', subscription: sub.id });
    return sub;
  }
  return { state, FakeStripe, pay };
});
vi.mock('stripe', () => ({ default: fake.FakeStripe }));
const auth = vi.hoisted(() => ({ id: '' }));
vi.mock('@/lib/auth', () => ({
  requireUser: async () => {
    const { db } = await import('@/lib/db');
    return db.user.findUniqueOrThrow({ where: { id: auth.id } });
  },
}));

let db: PrismaClient;
const post = (url: string, body?: string, headers: Record<string, string> = {}) =>
  new Request('http://localhost:3000' + url, { method: 'POST', headers: { origin: 'http://localhost:3000', ...headers }, body });

beforeAll(async () => {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !new URL(url).pathname.endsWith('_test')) throw new Error('Set TEST_DATABASE_URL to a dedicated database ending in _test.');
  process.env.DATABASE_URL = url;
  process.env.NEXTAUTH_URL = 'http://localhost:3000';
  process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
  process.env.STRIPE_PRICE_ID = 'price_test_pro';
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_fake';
  db = (await import('@/lib/db')).db;
});
beforeEach(async () => {
  const u = await db.user.create({ data: { email: 'bill-' + randomUUID() + '@test.example', name: 'Buyer', passwordHash: 'x' } });
  auth.id = u.id;
});

describe('Stripe billing (fake Stripe API, real database)', () => {
  it('creates a checkout that returns to the confirmation page, then activates Pro immediately on return', async () => {
    const { POST } = await import('@/app/api/billing/checkout/route');
    const r = await POST(post('/api/billing/checkout'));
    expect(r.status).toBe(200);
    const { url } = await r.json();
    const sessionId = url.split('/').pop();
    const params = fake.state.created.at(-1)!;
    expect(params.success_url).toBe('http://localhost:3000/billing/success?session_id={CHECKOUT_SESSION_ID}');
    expect(params.line_items).toEqual([{ price: 'price_test_pro', quantity: 1 }]);
    const { confirmCheckout } = await import('@/lib/billing');
    const user = await db.user.findUniqueOrThrow({ where: { id: auth.id } });
    expect(await confirmCheckout(user, sessionId)).toBe('processing'); // not paid yet
    fake.pay(sessionId);
    expect(await confirmCheckout(user, sessionId)).toBe('active');
    const { isPro } = await import('@/lib/entitlement');
    expect(isPro(await db.user.findUniqueOrThrow({ where: { id: auth.id } }))).toBe(true);
    // a second checkout is refused while the subscription exists
    expect((await POST(post('/api/billing/checkout'))).status).toBe(409);
  });
  it('ignores a return URL with someone else’s or a made-up checkout session', async () => {
    const { POST } = await import('@/app/api/billing/checkout/route');
    const other = await db.user.create({ data: { email: 'other-' + randomUUID() + '@test.example', name: 'Other', passwordHash: 'x' } });
    const mine = auth.id;
    auth.id = other.id;
    const { url } = await (await POST(post('/api/billing/checkout'))).json();
    const othersSession = url.split('/').pop();
    fake.pay(othersSession);
    auth.id = mine;
    await (await POST(post('/api/billing/checkout'))).json(); // creates my customer
    const { confirmCheckout } = await import('@/lib/billing');
    const me = await db.user.findUniqueOrThrow({ where: { id: mine } });
    expect(await confirmCheckout(me, othersSession)).toBe('invalid');
    expect(await confirmCheckout(me, 'cs_test_doesnotmatter')).toBe('invalid');
    expect(await confirmCheckout(me, '../../etc')).toBe('invalid');
    expect((await db.user.findUniqueOrThrow({ where: { id: mine } })).subscriptionStatus).toBe('free');
  });
  it('pauses Pro when an invoice payment fails and restores it when paid (webhook)', async () => {
    const { POST: checkout } = await import('@/app/api/billing/checkout/route');
    const { url } = await (await checkout(post('/api/billing/checkout'))).json();
    const sub = fake.pay(url.split('/').pop());
    const { POST: hook } = await import('@/app/api/billing/webhook/route');
    const event = (type: string) =>
      JSON.stringify({ id: 'evt_' + randomUUID(), type, data: { object: { object: 'invoice', parent: { subscription_details: { subscription: sub.id } } } } });
    sub.status = 'past_due';
    expect((await hook(post('/api/billing/webhook', event('invoice.payment_failed'), { 'stripe-signature': 'valid' }))).status).toBe(200);
    const { isPro } = await import('@/lib/entitlement');
    let u = await db.user.findUniqueOrThrow({ where: { id: auth.id } });
    expect(u.subscriptionStatus).toBe('past_due');
    expect(isPro(u)).toBe(false);
    sub.status = 'active';
    expect((await hook(post('/api/billing/webhook', event('invoice.paid'), { 'stripe-signature': 'valid' }))).status).toBe(200);
    u = await db.user.findUniqueOrThrow({ where: { id: auth.id } });
    expect(isPro(u)).toBe(true);
    expect((await hook(post('/api/billing/webhook', event('invoice.paid'), { 'stripe-signature': 'forged' }))).status).toBe(400);
  });
});
