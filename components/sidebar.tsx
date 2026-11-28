'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import {
  Shuffle,
  AudioLines,
  BookOpen,
  ChartNoAxesCombined,
  ChevronRight,
  History,
  LayoutGrid,
  LogOut,
  Menu,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Brand } from './brand';
const links = [
  { href: '/dashboard', label: 'Overview', icon: LayoutGrid },
  { href: '/practice', label: 'Practice studio', icon: AudioLines },
  { href: '/explain', label: 'Read & explain', icon: Shuffle },
  { href: '/programs', label: 'Training programs', icon: BookOpen },
  { href: '/history', label: 'Session history', icon: History },
  { href: '/progress', label: 'Your progress', icon: ChartNoAxesCombined },
];
export function Sidebar({
  name,
  pro,
  used,
  limit,
}: {
  name: string;
  pro: boolean;
  used: number;
  limit: number;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="studio-mobile-bar">
        <Brand />
        <button
          className="icon-button"
          onClick={() => setOpen(!open)}
          aria-label={open ? 'Close navigation' : 'Open navigation'}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && (
        <button
          aria-label="Close navigation"
          className="sidebar-scrim"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={'sidebar ' + (open ? 'is-open' : '')}>
        <div className="sidebar-brand">
          <Brand />
        </div>
        <div className="workspace-label">
          <span className="workspace-avatar">{name.charAt(0).toUpperCase()}</span>
          <div>
            Your workspace<span>Personal practice</span>
          </div>
          <span className="tag">{pro ? 'PRO' : 'FREE'}</span>
        </div>
        <span className="sidebar-section-label">YOUR TRAINING</span>
        <nav aria-label="Workspace navigation">
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className={path.startsWith(href) ? 'active' : ''}
            >
              <Icon size={18} strokeWidth={1.5} />
              {label}
              {path.startsWith(href) && <span className="nav-active-dot" />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="usage-card">
            <div>
              <Sparkles size={14} />
              <span>{pro ? 'Your Pro allowance' : 'Room to find your voice'}</span>
            </div>
            <p>
              {used} of {limit} analyses used
            </p>
            <div className="progress-track">
              <i style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} />
            </div>
            <Link href="/settings" onClick={() => setOpen(false)}>
              {pro ? 'Manage your plan' : 'Explore Talklith Pro'}
              <ChevronRight size={14} />
            </Link>
          </div>
          <Link
            className={'sidebar-settings ' + (path === '/settings' ? 'active' : '')}
            href="/settings"
            onClick={() => setOpen(false)}
          >
            <Settings2 size={18} strokeWidth={1.5} />
            Settings & billing
          </Link>
          <div className="profile-row">
            <div className="profile-avatar">{name.charAt(0).toUpperCase()}</div>
            <div>
              <strong>{name}</strong>
              <span>{pro ? 'Pro membership' : 'Free membership'}</span>
            </div>
            <button
              className="icon-button"
              title="Log out"
              aria-label="Log out"
              onClick={() => signOut({ callbackUrl: '/' })}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
