import { useAuth } from '../../contexts/AuthContext.jsx';

export function ProtectedRoute({ allowedRoles, children }) {
  const { user } = useAuth();

  if (!user) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
        Please sign in (or select a user in the Dev Auth switcher) to access this page.
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        Access Denied: requires role <strong>{allowedRoles.join(' or ')}</strong> (current role:{' '}
        <strong>{user.role}</strong>).
      </div>
    );
  }

  return children;
}
