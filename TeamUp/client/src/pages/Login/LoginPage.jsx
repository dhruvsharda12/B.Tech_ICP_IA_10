import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLogin } from '../../features/auth/queries.js';

const DEMO_ACCOUNTS = [
  { label: 'Demo Student (Aman)', email: 'aman@demo.com', pass: 'Builder@123' },
  { label: 'Demo Student (Sara)', email: 'sara@demo.com', pass: 'Builder@123' },
  { label: 'Demo Organiser', email: 'organiser@demo.com', pass: 'Organiser@123' },
  { label: 'Demo Admin', email: 'admin@demo.com', pass: 'Admin@123' },
];

export default function LoginPage() {
  const { state } = useLocation();
  const [email, setEmail] = useState(state?.registered ? state.email ?? '' : '');
  const [password, setPassword] = useState('');
  const login = useLogin();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  function submit(e) {
    e.preventDefault();
    void login.mutateAsync({ email, password }).then((data) => {
      const returnTo = state?.returnTo;
      const validReturn = typeof returnTo === 'string' && /^\/(?:events(?:\/[a-f\d]{24}(?:\/swipe)?)?|teams(?:\/[a-f\d]{24})?|chat(?:\/[a-f\d]{24})?|matches|notifications|invitations|onboarding|admin|org\/events\/[a-f\d]{24})$/i.test(returnTo);
      const role = data.user.role;
      const roleAllowed = validReturn && (
        role === 'ADMIN'
          ? returnTo.startsWith('/admin')
          : !returnTo.startsWith('/admin') && !(role === 'BUILDER' && returnTo.startsWith('/org/'))
      );
      if (roleAllowed) {
        navigate(returnTo, { replace: true });
      } else if (role === 'ADMIN') navigate('/admin', { replace: true });
      else navigate('/events', { replace: true });
    }).catch(() => {});
  }

  return (
    <main className="workspace min-h-screen place-content-center">
      <section className="panel w-full max-w-md mx-auto p-6 sm:p-8 grid gap-5">
        <div className="flex items-center justify-between">
          <Link className="brand" to="/">Team<span>Up</span></Link>
          <Link to="/register" className="text-sm font-semibold text-[#4f46e5]">Create account</Link>
        </div>
        <div>
          <h1 className="text-2xl font-black">Welcome back</h1>
          <p className="muted text-sm mt-1">Sign in to swipe, chat, and manage your team.</p>
        </div>

        {state?.registered && <p role="status" className="rounded-xl bg-green-50 text-green-800 p-3 text-sm">Account created successfully. Sign in to start exploring.</p>}
        <form onSubmit={submit} className="grid gap-4">
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">Email</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="aman@demo.com"
              className="rounded-lg border border-[#ccc7e2] px-3 py-2"
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">Password</span>
            <input
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="rounded-lg border border-[#ccc7e2] px-3 py-2"
            />
          </label>
          <button type="button" className="text-sm text-indigo-700 justify-self-end" onClick={() => setShowPassword(v => !v)}>{showPassword ? "Hide password" : "Show password"}</button>
          {login.isError && <p role="alert" className="feedback text-sm">{login.error.message}</p>}
          <button type="submit" className="primary justify-center" disabled={login.isPending}>
            {login.isPending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {(import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO === 'true') && <div className="pt-3 border-t border-[#e9e7f2] grid gap-2">
          <p className="text-xs font-bold uppercase text-[#636178]">Quick demo credentials</p>
          <p className="muted text-xs">Explore sample accounts in a shared demo workspace. Do not enter personal information.</p>
          <div className="flex flex-wrap gap-1.5">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.email}
                type="button"
                className="secondary text-xs py-1 px-2.5 min-h-0"
                onClick={() => {
                  setEmail(acct.email);
                  setPassword(acct.pass);
                }}
              >
                {acct.label}
              </button>
            ))}
          </div>
        </div>}
      </section>
    </main>
  );
}
