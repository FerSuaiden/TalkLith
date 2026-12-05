/**
 * Transactional email. Uses Resend's HTTP API when RESEND_API_KEY is set (EMAIL_FROM must be a verified sender).
 * Without it, emails are not sent; with EMAIL_LOG_LINKS=true (local testing only) the message is printed to the
 * server log so password-reset links can still be used.
 */
export type Email = { to: string; subject: string; text: string; html: string };

export const emailReady = () => !!process.env.RESEND_API_KEY;

export async function sendEmail(m: Email) {
  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || 'Talklith <hello@talklith.com>', to: [m.to], subject: m.subject, text: m.text, html: m.html }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error('Email delivery failed (' + res.status + ')');
    return;
  }
  if (process.env.EMAIL_LOG_LINKS === 'true' || process.env.NODE_ENV === 'test') {
    console.log(`[email not configured] To: ${m.to} | ${m.subject}\n${m.text}`);
    return;
  }
  console.warn('Email is not configured (set RESEND_API_KEY); a message was not sent.');
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function passwordResetEmail(to: string, name: string, link: string): Email {
  return {
    to,
    subject: 'Reset your Talklith password',
    text: `Hi ${name},\n\nUse this link to choose a new password. It works once and expires in 1 hour:\n${link}\n\nIf you didn't ask for this, you can ignore this email; your password won't change.\n\nTalklith`,
    html: `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#1d2329;max-width:520px">
<p>Hi ${esc(name)},</p><p>Use the button below to choose a new password. It works once and expires in 1 hour.</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#2f5d4a;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">Choose a new password</a></p>
<p style="color:#5b6670;font-size:14px">If you didn't ask for this, you can ignore this email; your password won't change.</p><p>Talklith</p></div>`,
  };
}

export function verifyEmailMessage(to: string, name: string, link: string): Email {
  return {
    to,
    subject: 'Confirm your email for Talklith',
    text: `Hi ${name},\n\nConfirm your email to get feedback on your practice:\n${link}\n\nThe link works for 48 hours. If you didn't create a Talklith account, you can ignore this email.\n\nTalklith`,
    html: `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#1d2329;max-width:520px">
<p>Hi ${esc(name)},</p><p>Confirm your email to get feedback on your practice.</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#2f5d4a;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">Confirm my email</a></p>
<p style="color:#5b6670;font-size:14px">The link works for 48 hours. If you didn't create a Talklith account, you can ignore this email.</p><p>Talklith</p></div>`,
  };
}
