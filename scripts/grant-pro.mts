/**
 * Gives an account Pro for a number of days without Stripe: for local testing, beta testers or a comped customer.
 * It does not create a subscription, so nothing is charged and the billing portal is not available for it.
 * Usage: npm run admin:grant-pro -- someone@example.com [days=30]
 *        npm run admin:grant-pro -- someone@example.com --revoke
 */
import 'dotenv/config';
import { db } from '../lib/db';

const [email, arg] = process.argv.slice(2);
if (!email) {
  console.error('Usage: npm run admin:grant-pro -- someone@example.com [days=30 | --revoke]');
  process.exit(1);
}
const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
if (!user) {
  console.error('No account with that email.');
  process.exit(1);
}
if (user.subscriptionId) {
  console.error('This account has a Stripe subscription; manage it in Stripe instead.');
  process.exit(1);
}
if (arg === '--revoke') {
  await db.user.update({ where: { id: user.id }, data: { subscriptionStatus: 'free', periodStart: null, periodEnd: null } });
  console.log(`Pro removed from ${user.email}.`);
} else {
  const days = Math.max(1, Math.min(366, Number(arg) || 30));
  const periodStart = new Date();
  const periodEnd = new Date(Date.now() + days * 86400000);
  await db.user.update({ where: { id: user.id }, data: { subscriptionStatus: 'active', periodStart, periodEnd, cancelAtPeriodEnd: true } });
  console.log(`${user.email} has Pro until ${periodEnd.toISOString().slice(0, 10)} (${days} days, no charge).`);
}
await db.$disconnect();
