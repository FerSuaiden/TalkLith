import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { getUsage } from '@/lib/entitlement';
import { Sidebar } from '@/components/sidebar';
export const dynamic = 'force-dynamic';
export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect('/login');
  const usage = await getUsage(user);
  return (
    <div className="studio-layout">
      <Sidebar name={user.name} {...usage} />
      <div className="studio-body">
        <header className="studio-topbar">
          <span>Your voice. A work in progress.</span>
          <div>
            <i />A space to practice
          </div>
        </header>
        <main id="main" className="studio-main">
          {children}
        </main>
        <footer className="studio-footer">
          <span>Speak with impact.</span>
          <span>Small steps. Real practice.</span>
        </footer>
      </div>
    </div>
  );
}
