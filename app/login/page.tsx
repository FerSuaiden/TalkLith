import { AuthPage } from '@/components/auth-page';
export const metadata = { title: 'Log in' };
export default async function Login({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const { reset } = await searchParams;
  return <AuthPage notice={reset ? 'Your password was changed. Log in with your new password.' : undefined} />;
}
