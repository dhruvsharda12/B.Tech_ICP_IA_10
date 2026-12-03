import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuthStore } from "../store/authStore.js";
import { api } from "../lib/api.js";
import LoadingState from "../components/LoadingState.jsx";
import ErrorMessage from "../components/ErrorMessage.jsx";

export default function MyProfilePage() {
  const navigate = useNavigate();
  const clearSession = useAuthStore((state) => state.clearSession);
  const logout = useMutation({
    mutationFn: async () => api.post("/auth/logout"),
    onSettled: () => { clearSession(); navigate("/"); }
  });
  const {data,isLoading,error} = useQuery({
    queryKey:["profile","me"],
    queryFn:async () => (await api.get("/profile/me")).data.data.profile
  });
  if (isLoading) return <main className="mx-auto max-w-3xl p-6"><LoadingState label="Loading your profile…" /></main>;
  if (error) return <main className="mx-auto max-w-3xl p-6"><ErrorMessage message={error.message} /></main>;
  return <main className="min-h-screen bg-canvas px-4 py-10"><div className="mx-auto max-w-3xl">
    <header className="mb-8 flex items-center justify-between"><Link to="/" className="text-2xl font-black">Team<span className="text-coral">Up</span></Link><Link to="/events" className="font-semibold text-indigo">Hackathons</Link></header>
    <section className="rounded-3xl bg-white p-8 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="font-bold text-indigo">MY BUILDER PROFILE</p><h1 className="mt-2 text-3xl font-black">{data.name}</h1><p className="text-slate-500">@{data.username}</p></div><div className="flex gap-2"><Link to="/profile/edit" className="rounded-xl bg-coral px-5 py-3 font-bold text-white">Edit profile</Link><button type="button" onClick={() => logout.mutate()} disabled={logout.isPending} className="rounded-xl border border-slate-200 px-4 py-3 font-bold text-slate-700">Log out</button></div></div>
      <p className="mt-5 text-lg text-slate-700">{data.headline || "Add a headline to introduce yourself."}</p>
      <div className="mt-6"><div className="mb-2 flex justify-between text-sm"><span>Profile completeness</span><strong>{data.completeness}%</strong></div><div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-coral" style={{width:`${data.completeness}%`}} /></div></div>
      <h2 className="mt-8 font-black">Roles</h2><p className="mt-2 text-slate-600">{data.roles?.join(", ") || "Not added"}</p>
      <h2 className="mt-6 font-black">Skills</h2><p className="mt-2 text-slate-600">{data.skills?.map((item) => `${item.skillId?.name || "Skill"} (${item.level}/5)`).join(", ") || "Not added"}</p>
      <h2 className="mt-6 font-black">Interests</h2><p className="mt-2 text-slate-600">{data.interests?.join(", ") || "Not added"}</p>
      <h2 className="mt-6 font-black">What I want to build</h2><p className="mt-2 text-slate-600">{data.whatToBuild || "Not added"}</p>
    </section>
  </div></main>;
}
