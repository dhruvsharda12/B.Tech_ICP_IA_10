import { NavLink } from 'react-router-dom';
import { Users, Mail, UserPlus, Search, BarChart3, Shield } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useSocket } from '../../contexts/SocketContext.jsx';

const navItems = [
  { to: '/teams', label: 'My Team', icon: Users },
  { to: '/recruitment', label: 'Recruitment', icon: Search },
  { to: '/invitations', label: 'Invitations', icon: Mail },
  { to: '/join-requests', label: 'Join Requests', icon: UserPlus },
  { to: '/organiser/dashboard', label: 'Organiser', icon: BarChart3 },
  { to: '/admin/dashboard', label: 'Admin', icon: Shield },
];

export function Navbar() {
  const { user, devUsers, isDevAuthEnabled, loginAsDevUser, logout } = useAuth();
  const { connected } = useSocket();

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-6">
          <NavLink to="/" className="text-lg font-bold tracking-tight text-indigo-600">
            TeamUp <span className="text-xs font-medium text-slate-500">Teams &amp; Dashboards</span>
          </NavLink>

          <nav className="flex flex-wrap items-center gap-1">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              connected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                connected ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            {connected ? 'Socket Connected' : 'Socket Standby'}
          </span>

          {isDevAuthEnabled && (
            <div className="flex items-center gap-2">
              <select
                aria-label="Dev user switcher"
                value={user?.id || ''}
                onChange={(e) => {
                  if (e.target.value) loginAsDevUser(e.target.value);
                  else logout();
                }}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
              >
                <option value="">Dev Auth: Select User</option>
                {devUsers.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
