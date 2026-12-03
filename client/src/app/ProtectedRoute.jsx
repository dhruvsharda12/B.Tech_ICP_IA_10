import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "../store/authStore.js";

export default function ProtectedRoute({ roles }) {
  const { user, accessToken, isBootstrapped } = useAuthStore();
  if (!isBootstrapped) return <div className="grid min-h-screen place-items-center text-slate-500">Checking session…</div>;
  if (!accessToken) return <Navigate to="/login" replace />;
  if (roles?.length && user && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}
