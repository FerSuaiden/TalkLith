import { AuthPage } from '@/components/auth-page';
import { PageBeacon } from '@/components/page-beacon';
export const metadata = { title: 'Create your free account' };
export default async function Signup({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const { plan } = await searchParams;
  // "Get Pro" on the pricing section: create the account, then land on the plan card
  return (
    <>
      <PageBeacon name="signup_view" />
      <AuthPage register next={plan === 'pro' ? '/settings#plan' : undefined} />
    </>
  );
}
