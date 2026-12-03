import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { api } from "../lib/api.js";
import { useAuthStore } from "../store/authStore.js";
import ErrorMessage from "../components/ErrorMessage.jsx";

export default function RegisterPage() {
  const [form, setForm] = useState({ name: "", username: "", email: "", password: "" });
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const setSession = useAuthStore((state) => state.setSession);
  const register = useMutation({
    mutationFn: async (values) => (await api.post("/auth/register", values)).data.data,
    onSuccess: (data) => { setSession(data); navigate("/onboarding"); },
    onError: (err) => setError(err.message)
  });
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  return <main className="grid min-h-screen place-items-center bg-canvas px-4 py-12"><form onSubmit={(event) => { event.preventDefault(); setError(""); register.mutate(form); }} className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl">
    <Link to="/" className="text-2xl font-black">Team<span className="text-coral">Up</span></Link><h1 className="mt-8 text-3xl font-black">Create your builder profile</h1><p className="mt-2 text-slate-500">Start finding people to build with.</p><div className="mt-5"><ErrorMessage message={error} /></div>
    {[["name","Full name","text"],["username","Username","text"],["email","Email","email"],["password","Password","password"]].map(([name,label,type]) => <label key={name} className="mt-4 block text-sm font-semibold">{label}<input name={name} type={type} required minLength={name === "password" ? 8 : name === "name" ? 2 : name === "username" ? 3 : undefined} maxLength={name === "password" ? 72 : name === "username" ? 30 : name === "name" ? 80 : undefined} pattern={name === "username" ? "[A-Za-z0-9_]+" : undefined} value={form[name]} onChange={update} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-indigo" /></label>)}
    <button disabled={register.isPending} className="mt-7 w-full rounded-xl bg-coral py-3.5 font-bold text-white disabled:opacity-60">{register.isPending ? "Creating…" : "Create account"}</button><p className="mt-5 text-center text-sm text-slate-600">Already registered? <Link className="font-bold text-indigo" to="/login">Log in</Link></p>
  </form></main>;
}
