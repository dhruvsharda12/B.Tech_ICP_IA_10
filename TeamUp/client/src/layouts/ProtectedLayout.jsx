import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useId } from 'react';
import { useNotifications } from '../features/chat/queries.js';
import { useRealtime } from '../hooks/useRealtime.js';
import { useSession } from '../store/session.js';
import { useLogout } from '../features/auth/queries.js';

function Workspace({ accessToken }) {
  const connectionStatusId = useId();
  const logout = useLogout();
  const user = useSession((session) => session.user);
  const demo = useSession((session) => session.demo);
  const isPendingOrganiser = user?.role === 'ORGANISER' && user?.isApproved === false;
  const status = useRealtime(isPendingOrganiser ? null : accessToken);
  const notifications = useNotifications({ enabled: !isPendingOrganiser });
  const unread = notifications.data?.pages[0]?.unreadCount ?? 0;
  const effectiveStatus = isPendingOrganiser ? 'pending-approval' : status;
  return <>
    <header className="topbar">
      <div className="topbar-inner">
        <NavLink className="brand" to="/">Team<span>Up</span></NavLink>
        <nav aria-label="Workspace">
          <NavLink to="/events">Hackathons</NavLink>
          {user?.role === 'BUILDER' && <NavLink to="/onboarding">Profile</NavLink>}
          {user?.role === 'BUILDER' && <NavLink to="/chat">Messages</NavLink>}
          {user?.role === 'BUILDER' && <NavLink to="/teams">Teams</NavLink>}
          {user?.role === 'BUILDER' && <NavLink to="/invitations">Invitations</NavLink>}
          {user?.role === 'ADMIN' && <NavLink to="/admin">Admin</NavLink>}
          {!isPendingOrganiser && (
            <NavLink to="/notifications">Notifications {unread > 0 && <span className="badge">{unread}</span>}</NavLink>
          )}
          <button type="button" disabled={logout.isPending} onClick={() => logout.mutate()}>Sign out</button>
        </nav>
      </div>
    </header>
    <main className="workspace" aria-describedby={effectiveStatus === 'online' ? undefined : connectionStatusId}>
      {effectiveStatus !== 'online' && <p id={connectionStatusId} className="connection" role="status">
        {effectiveStatus === 'pending-approval'
          ? 'Your organiser account is awaiting admin approval. Protected features will unlock once approved.'
          : effectiveStatus === 'sign-in-required' ? 'Your session needs to be renewed.'
            : effectiveStatus === 'connecting' ? 'Connecting…' : 'Offline. Reconnecting when available.'}
      </p>}
      <div className="workspace-top">
        <div className="flex items-center gap-3">
          <span className="avatar">{(user?.displayName || user?.name || 'U').slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{user?.displayName || user?.name || 'Builder'}</strong>
            <p className="muted text-xs">{user?.role === 'ADMIN' ? 'Administration' : user?.role === 'ORGANISER' ? 'Organiser workspace' : 'Builder workspace'}</p>
          </div>
        </div>
        <span className={`text-xs font-semibold ${effectiveStatus === 'online' ? 'text-[#15803d]' : 'muted'}`}>
          {effectiveStatus === 'online' ? '● Connected' : effectiveStatus === 'pending-approval' ? 'Awaiting approval' : 'Connection pending'}
        </span>
      </div>
      {demo && <p className="connection" role="status">Demo workspace — sample data only; changes are shared with other demo visitors.</p>}
      <Outlet context={{ status: effectiveStatus }} />
    </main>
  </>;
}

export default function ProtectedLayout({ signInPath }) {
  const { pathname } = useLocation();
  const user = useSession((session) => session.user);
  const accessToken = useSession((session) => session.accessToken);
  if (!user || !accessToken) return <Navigate to={signInPath || '/login'} replace state={{ returnTo: pathname }} />;
  return <Workspace key={user.id} accessToken={accessToken} />;
}
