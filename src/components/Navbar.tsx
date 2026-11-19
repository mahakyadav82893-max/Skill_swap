import { useState } from 'react';
import { GraduationCap, LayoutDashboard, Compass, HandHeart, CalendarDays, MessagesSquare, Target, ClipboardCheck, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Avatar } from './ui';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'skills', label: 'My Skills', icon: HandHeart },
  { id: 'sessions', label: 'Sessions', icon: CalendarDays },
  { id: 'messages', label: 'Messages', icon: MessagesSquare },
  { id: 'progress', label: 'Progress', icon: Target },
  { id: 'assessments', label: 'Verify', icon: ClipboardCheck },
  { id: 'forum', label: 'Forum', icon: MessagesSquare },
] as const;

export function Navbar({
  active,
  go,
}: {
  active: string;
  go: (t: string) => void;
}) {
  const { profile, signOut } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/80 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <button onClick={() => go('dashboard')} className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-white">
            <GraduationCap className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900">SkillSwap</span>
        </button>

        {/* Desktop nav */}
        <nav className="hidden lg:flex items-center gap-1 ml-6">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => go(id)}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                active === id
                  ? 'bg-violet-50 text-violet-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          {profile && (
            <button onClick={() => go('skills')} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-slate-100 transition-colors">
              <Avatar name={profile.display_name} url={profile.avatar_url} size="sm" />
              <span className="hidden sm:block text-sm font-medium text-slate-700">{profile.display_name}</span>
            </button>
          )}
          <button
            onClick={signOut}
            className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4.5 w-4.5" />
          </button>
          <button
            onClick={() => setOpen(!open)}
            className="lg:hidden flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label="Menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile nav */}
      {open && (
        <nav className="lg:hidden border-t border-slate-100 bg-white px-4 py-3 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => {
                go(id);
                setOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                active === id ? 'bg-violet-50 text-violet-700' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
          <button
            onClick={signOut}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </nav>
      )}
    </header>
  );
}
