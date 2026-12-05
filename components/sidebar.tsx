'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { AudioLines, ChartNoAxesCombined, House, LogOut, Menu, MessagesSquare, Settings2, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { Brand } from './brand';

/** Three destinations, named for what the user does there. Read & explain lives at the end of Practice. */
const links = [
  { href: '/dashboard', label: 'Home', icon: House, match: ['/dashboard'] },
  { href: '/practice', label: 'Practice', icon: AudioLines, match: ['/practice', '/programs', '/explain'] },
  { href: '/history', label: 'Progress', icon: ChartNoAxesCombined, match: ['/history', '/progress', '/sessions'] },
];

export function Sidebar({
  name,
  pro,
  used,
  limit,
  mockInterview = false,
}: {
  name: string;
  pro: boolean;
  used: number;
  limit: number;
  /** Feature-flagged test (MOCK_INTERVIEW_EMAILS); decided on the server. */
  mockInterview?: boolean;
}) {
  const nav = mockInterview
    ? [...links.slice(0, 2), { href: '/mock-interview', label: 'Mock interview', icon: MessagesSquare, match: ['/mock-interview'], beta: true }, ...links.slice(2)]
    : links;
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const left = Math.max(0, limit - used);
  const close = () => setOpen(false);
  return (
    <>
      <div className="studio-mobile-bar">
        <Brand />
        <button className="icon-button" onClick={() => setOpen(!open)} aria-label={open ? 'Close navigation' : 'Open navigation'}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && <button aria-label="Close navigation" className="sidebar-scrim" onClick={close} />}
      <aside className={'sidebar ' + (open ? 'is-open' : '')}>
        <div className="sidebar-brand">
          <Brand />
        </div>
        <nav aria-label="Workspace navigation" className="sidebar-nav">
          {nav.map(({ href, label, icon: Icon, match, ...rest }) => {
            const active = match.some((m) => path.startsWith(m));
            return (
              <Link key={href} href={href} onClick={close} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}>
                <Icon size={19} strokeWidth={1.6} />
                {label}
                {'beta' in rest && <span className="nav-beta">Beta</span>}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className={'plan-chip ' + (pro ? 'pro' : left === 0 ? 'empty' : '')}>
            <div className="plan-chip-top">
              <span>{pro ? 'Pro' : 'Free plan'}</span>
              <strong>
                {left} {left === 1 ? 'analysis' : 'analyses'} left
              </strong>
            </div>
            <div className="progress-track">
              <i style={{ width: `${Math.min(100, (used / Math.max(1, limit)) * 100)}%` }} />
            </div>
            {pro ? (
              <Link href="/settings#plan" onClick={close} className="plan-chip-link">
                {left === 0 ? 'Renews with your next billing month' : 'This billing month'}
              </Link>
            ) : (
              <Link href="/settings#plan" onClick={close} className="button primary small full">
                <Sparkles size={14} /> Upgrade to Pro
              </Link>
            )}
          </div>
          <Link className={'sidebar-settings ' + (path === '/settings' ? 'active' : '')} href="/settings" onClick={close}>
            <Settings2 size={18} strokeWidth={1.6} />
            Settings
          </Link>
          <div className="profile-row">
            <div className="profile-avatar">{name.charAt(0).toUpperCase()}</div>
            <strong>{name}</strong>
            <button className="icon-button" title="Log out" aria-label="Log out" onClick={() => signOut({ callbackUrl: '/' })}>
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
