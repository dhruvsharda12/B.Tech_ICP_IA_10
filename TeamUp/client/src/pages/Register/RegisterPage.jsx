import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useRegister } from '../../features/auth/queries.js';

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('BUILDER');
  const register = useRegister();
  const navigate = useNavigate();

  function submit(e) {
    e.preventDefault();
    register.mutate({ name, email, password, role }, {
      onSuccess(data) {
        navigate('/login', { replace: true, state: { registered: true, email: data.user?.email ?? email.trim() } });
      },
    });
  }

  return (
    <main className="workspace min-h-screen place-content-center">
      <section className="panel w-full max-w-md mx-auto p-6 sm:p-8 grid gap-5">
        <div className="flex items-center justify-between">
          <Link className="brand" to="/">Team<span>Up</span></Link>
          <Link to="/login" className="text-sm font-semibold text-[#4f46e5]">Sign in</Link>
        </div>
        <div>
          <h1 className="text-2xl font-black">Join TeamUp</h1>
          <p className="muted text-sm mt-1">Find your hackathon squad in minutes.</p>
        </div>

        <form onSubmit={submit} className="grid gap-4">
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">Full name</span>
            <input
              type="text"
              autoComplete="name"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aman Sharma"
              className="rounded-lg border border-[#ccc7e2] px-3 py-2"
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">Email</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@college.edu"
              className="rounded-lg border border-[#ccc7e2] px-3 py-2"
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">Password (min 6 chars)</span>
            <input
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-lg border border-[#ccc7e2] px-3 py-2"
            />
          </label>
          <button type="button" className="text-sm text-indigo-700 justify-self-end" aria-pressed={showPassword} onClick={() => setShowPassword(v => !v)}>{showPassword ? "Hide password" : "Show password"}</button>
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">Account role</span>
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="BUILDER">Builder (Find teammates & join teams)</option>
              <option value="ORGANISER">Organiser (Requires admin approval)</option>
            </select>
          </label>

          {register.isError && <p role="alert" className="feedback text-sm">{register.error.message}</p>}
          <button type="submit" className="primary justify-center" disabled={register.isPending}>
            {register.isPending ? 'Creating account…' : 'Create account'}
          </button>
        </form>
      </section>
    </main>
  );
}
