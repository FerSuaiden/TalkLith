import { AuthShell } from '@/components/auth-page';
import { ResetPasswordForm } from '@/components/password-forms';
export const metadata = { title: 'Choose a new password' };
export default async function ResetPassword({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <AuthShell eyebrow="ACCOUNT HELP" title="Choose a new password." subtitle="For your security, you’ll be signed out everywhere else.">
      <ResetPasswordForm token={token ?? ''} />
    </AuthShell>
  );
}
