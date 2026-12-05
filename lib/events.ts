import type { Prisma } from '@prisma/client';
import { db } from './db';

/**
 * First-party product events for the funnel: visit, sign-up, email confirmed, first analysis, retry, limit reached,
 * checkout, subscription. Stored in our own database, tied to the account (deleted with it), no third-party tracking.
 * `npm run funnel:report` summarizes them.
 */
export type EventName =
  | 'landing_view'
  | 'signup_view'
  | 'signup'
  | 'email_verified'
  | 'analysis_submitted'
  | 'analysis_completed'
  | 'analysis_failed'
  | 'limit_reached'
  | 'gate_view'
  | 'plan_view'
  | 'checkout_started'
  | 'subscribed'
  | 'subscription_canceled';

export type EventProps = Record<string, string | number | boolean | null>;

/** Records an event. Never throws: analytics must not break the product. */
export async function track(name: EventName, userId?: string | null, props?: EventProps) {
  try {
    await db.event.create({ data: { name, userId: userId ?? null, props: props as Prisma.InputJsonValue | undefined } });
  } catch {
    /* analytics is best effort */
  }
}
