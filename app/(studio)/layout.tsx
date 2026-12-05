import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { getUsage } from '@/lib/entitlement';
import { Sidebar } from '@/components/sidebar';
import { ConsentGate } from '@/components/consent-gate';
import { CONSENT_POINTS, TERMS_VERSION, hasAcceptedTerms } from '@/lib/legal';
import { isEmailVerified } from '@/lib/email-verification';
import { VerifyBanner } from '@/components/verify-banner';
import { mockInterviewEnabled } from '@/lib/mock-interview';
export const dynamic = 'force-dynamic';
export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect('/login');
  const usage = await getUsage(user);
  return (
    <div className="studio-layout">
      <Sidebar name={user.name} {...usage} mockInterview={mockInterviewEnabled(user)} />
      <div className="studio-body">
        <main id="main" className="studio-main">
          {hasAcceptedTerms(user) && !isEmailVerified(user) && <VerifyBanner email={user.email} />}
          {hasAcceptedTerms(user) ? (
            children
          ) : (
            <ConsentGate version={TERMS_VERSION} points={CONSENT_POINTS} firstTime={!user.termsAcceptedAt} />
          )}
        </main>
      </div>
    </div>
  );
}
