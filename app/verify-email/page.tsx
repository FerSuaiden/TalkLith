import Link from 'next/link';
import { AuthShell } from '@/components/auth-page';
import { confirmEmail } from '@/lib/email-verification';
export const metadata = { title: 'Confirm your email' };
export const dynamic = 'force-dynamic';

export default async function VerifyEmail({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const result = token ? await confirmEmail(token) : 'invalid';
  const ok = result !== 'invalid';
  return (
    <AuthShell
      title={ok ? 'Your email is confirmed' : 'This link doesn’t work anymore'}
      subtitle={
        ok
          ? 'You can get feedback on your practice now. If you have a recording waiting in another tab, go back and press “Get my feedback”.'
          : 'Confirmation links work once and for 48 hours. Log in and we’ll offer to send a new one.'
      }
    >
      <Link className="button primary full" href={ok ? '/dashboard' : '/login'}>
        {ok ? 'Go to Talklith' : 'Log in'}
      </Link>
    </AuthShell>
  );
}
