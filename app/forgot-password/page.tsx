import { AuthShell } from '@/components/auth-page';
import { ForgotPasswordForm } from '@/components/password-forms';
export const metadata = { title: 'Reset your password' };
export default function ForgotPassword() {
  return (
    <AuthShell eyebrow="ACCOUNT HELP" title="Forgot your password?" subtitle="Enter your email and we’ll send you a link to choose a new one.">
      <ForgotPasswordForm />
    </AuthShell>
  );
}
