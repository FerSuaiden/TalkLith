import { createHash, randomBytes } from 'node:crypto';
import type { User } from '@prisma/client';
import { db } from './db';
import { origin } from './config';
import { emailReady, sendEmail, verifyEmailMessage } from './email';
import { track } from './events';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
export const VERIFY_TTL_MS = 48 * 60 * 60 * 1000;

/**
 * Confirmation is required for analyses only when email delivery is configured (RESEND_API_KEY), so local testing
 * without email keeps working. REQUIRE_EMAIL_VERIFICATION=false turns it off explicitly.
 */
export const verificationRequired = () => emailReady() && process.env.REQUIRE_EMAIL_VERIFICATION !== 'false';
export const isEmailVerified = (user: Pick<User, 'emailVerifiedAt'>) => !verificationRequired() || !!user.emailVerifiedAt;

/** Emails a single-use confirmation link (replacing any earlier unused one). */
export async function sendVerificationEmail(user: Pick<User, 'id' | 'email' | 'name'>) {
  const token = randomBytes(32).toString('base64url');
  await db.$transaction([
    db.emailVerification.deleteMany({ where: { userId: user.id, usedAt: null } }),
    db.emailVerification.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + VERIFY_TTL_MS) } }),
  ]);
  await sendEmail(verifyEmailMessage(user.email, user.name, `${origin()}/verify-email?token=${token}`));
}

/**
 * Confirms the email for a token. Mail scanners sometimes open links before the person does, so a token that was
 * already used still reports success when the account is confirmed.
 */
export async function confirmEmail(token: string): Promise<'confirmed' | 'already' | 'invalid'> {
  if (!/^[\w-]{20,100}$/.test(token)) return 'invalid';
  const row = await db.emailVerification.findUnique({ where: { tokenHash: sha256(token) }, include: { user: { select: { emailVerifiedAt: true } } } });
  if (!row) return 'invalid';
  if (row.usedAt) return row.user.emailVerifiedAt ? 'already' : 'invalid';
  if (row.expiresAt < new Date()) return 'invalid';
  const result = await db.$transaction(async (tx) => {
    const used = await tx.emailVerification.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!used.count) return 'already' as const;
    await tx.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: row.user.emailVerifiedAt ?? new Date() } });
    return 'confirmed' as const;
  });
  if (result === 'confirmed') await track('email_verified', row.userId);
  return result;
}
