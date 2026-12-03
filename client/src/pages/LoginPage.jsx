import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { api } from "../lib/api.js";
import { useAuthStore } from "../store/authStore.js";
import ErrorMessage from "../components/ErrorMessage.jsx";

export default function LoginPage() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const setSession = useAuthStore((state) => state.setSession);
  const login = useMutation({
    mutationFn: async (values) => (await api.post("/auth/login", values)).data.data,
    onSuccess: (data) => { setSession(data); navigate("/events"); },
    onError: (err) => setError(err.message)
  });
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  return <main className="grid min-h-screen place-items-center bg-canvas px-4 py-12"><form onSubmit={(event) => { event.preventDefault(); setError(""); login.mutate(form); }} className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl">
    <Link to="/" className="text-2xl font-black">Team<span className="text-coral">Up</span></Link><h1 className="mt-8 text-3xl font-black">Welcome back</h1><p className="mt-2 text-slate-500">Log in to find your next teammate.</p>
    <div className="mt-5"><ErrorMessage message={error} /></div>
    <label className="mt-6 block text-sm font-semibold">Email<input name="email" type="email" required value={form.email} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo" /></label>
    <label className="mt-4 block text-sm font-semibold">Password<input name="password" type="password" required value={form.password} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo" /></label>
    <button disabled={login.isPending} className="mt-7 w-full rounded-xl bg-coral py-3.5 font-bold text-white disabled:opacity-60">{login.isPending ? "Logging in…" : "Log in"}</button><p className="mt-5 text-center text-sm text-slate-600">New to TeamUp? <Link className="font-bold text-indigo" to="/register">Create an account</Link></p>
  </form></main>;
}
