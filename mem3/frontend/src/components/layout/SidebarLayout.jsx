import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Users,
  Mail,
  UserPlus,
  Search,
  BarChart3,
  Shield,
  RotateCcw,
  Menu,
  X,
  Sparkles,
} from 'lucide-react';
import { useDemo } from '../../contexts/DemoContext.jsx';

const navItems = [
  { to: '/teams', label: 'Team Management', icon: Users },
  { to: '/recruitment', label: 'Recruitment', icon: Search },
  { to: '/invitations', label: 'Invitations', icon: Mail },
  { to: '/join-requests', label: 'Join Requests', icon: UserPlus },
  { to: '/organiser/dashboard', label: 'Organiser Dashboard', icon: BarChart3 },
  { to: '/admin/dashboard', label: 'Admin Dashboard', icon: Shield },
];

export function SidebarLayout({ children }) {
  const { state, currentUser, switchUser, resetAllDemoData } = useDemo();
  const [mobileOpen, setMobileOpen] = useState(false);

  const pendingInvitesCount = state.invites.filter(
    (i) => i.inviteeId === currentUser.id && i.status === 'pending'
  ).length;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-slate-900 text-slate-100">
      <div>
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-white">TeamUp</p>
              <p className="text-[11px] text-slate-400">Teams &amp; Dashboards</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1 p-3">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4" />
                {label}
              </span>
              {to === '/invitations' && pendingInvitesCount > 0 && (
                <span className="rounded-full bg-indigo-400/20 px-2 py-0.5 text-xs font-semibold text-indigo-200">
                  {pendingInvitesCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="space-y-3 border-t border-slate-800 p-4">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Demo Profile Switcher
          </label>
          <select
            value={currentUser.id}
            onChange={(e) => switchUser(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
          >
            {state.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.role})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={resetAllDemoData}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Demo Data
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-64">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span>Signed in (Demo):</span>
            <span className="font-semibold text-slate-900">{currentUser.name}</span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium capitalize text-slate-700">
              {currentUser.role}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
