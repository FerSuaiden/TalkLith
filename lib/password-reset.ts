import { createHash, randomBytes } from 'node:crypto';
import { hash } from 'bcryptjs';
import { db } from './db';
import { origin } from './config';
import { passwordResetEmail, sendEmail } from './email';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
export const RESET_TTL_MS = 60 * 60 * 1000;

/** Creates a single-use reset link and emails it. Silent for unknown emails (no account enumeration). */
export async function requestPasswordReset(email: string) {
  const user = await db.user.findUnique({ where: { email } });
  if (!user) return;
  const token = randomBytes(32).toString('base64url');
  await db.$transaction([
    db.passwordReset.deleteMany({ where: { userId: user.id, usedAt: null } }),
    db.passwordReset.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) } }),
  ]);
  await sendEmail(passwordResetEmail(user.email, user.name, `${origin()}/reset-password?token=${token}`));
}

/** Sets a new password from a valid token, signs out every existing session, and consumes the token. */
export async function resetPassword(token: string, password: string) {
  const row = await db.passwordReset.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return false;
  const passwordHash = await hash(password, 12);
  return db.$transaction(async (tx) => {
    const used = await tx.passwordReset.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!used.count) return false;
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash, sessionVersion: { increment: 1 } } });
    await tx.passwordReset.deleteMany({ where: { userId: row.userId, usedAt: null } });
    return true;
  });
}
