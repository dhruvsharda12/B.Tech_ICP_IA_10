import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.js";
import LoadingState from "../components/LoadingState.jsx";
import ErrorMessage from "../components/ErrorMessage.jsx";

export default function PublicProfilePage() {
  const { username } = useParams();
  const {data,isLoading,error} = useQuery({
    queryKey:["profile",username],
    queryFn:async () => (await api.get(`/profile/${username}`)).data.data.profile
  });
  if (isLoading) return <main className="mx-auto max-w-3xl p-6"><LoadingState label="Loading builder profile…" /></main>;
  if (error) return <main className="mx-auto max-w-3xl p-6"><ErrorMessage message={error.message} /></main>;
  return <main className="min-h-screen bg-canvas px-4 py-10"><div className="mx-auto max-w-3xl">
    <header className="mb-8 flex items-center justify-between"><Link to="/" className="text-2xl font-black">Team<span className="text-coral">Up</span></Link><Link to="/events" className="font-semibold text-indigo">Hackathons</Link></header>
    <section className="rounded-3xl bg-white p-8 shadow-sm">
      <div className="flex items-center gap-5"><div className="grid h-20 w-20 place-items-center overflow-hidden rounded-full bg-indigo/10 text-3xl font-black text-indigo">{data.photoUrl ? <img src={data.photoUrl} alt="" className="h-full w-full object-cover" /> : data.name?.slice(0,1)}</div><div><h1 className="text-3xl font-black">{data.name}</h1><p className="text-slate-500">@{data.username}</p></div></div>
      <p className="mt-6 text-lg text-slate-700">{data.headline || "TeamUp builder"}</p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2"><p><span className="text-sm text-slate-500">College</span><br/><strong>{data.college || "Not added"}</strong></p><p><span className="text-sm text-slate-500">City</span><br/><strong>{data.city || "Not added"}</strong></p><p><span className="text-sm text-slate-500">Experience</span><br/><strong>Level {data.experienceLevel}</strong></p><p><span className="text-sm text-slate-500">Profile completeness</span><br/><strong>{data.completeness}%</strong></p></div>
      <h2 className="mt-8 text-lg font-black">Roles</h2><div className="mt-2 flex flex-wrap gap-2">{data.roles?.map((role) => <span key={role} className="rounded-full bg-indigo/10 px-3 py-1 text-sm font-semibold text-indigo">{role}</span>)}</div>
      <h2 className="mt-8 text-lg font-black">Skills</h2><div className="mt-3 grid gap-3 sm:grid-cols-2">{data.skills?.map((item) => <div key={item.skillId?._id} className="rounded-xl bg-canvas p-3"><div className="flex justify-between text-sm font-semibold"><span>{item.skillId?.name || "Skill"}</span><span>{item.level}/5</span></div><div className="mt-2 h-2 rounded-full bg-slate-200"><div className="h-2 rounded-full bg-coral" style={{width:`${item.level*20}%`}} /></div></div>)}</div>
      <h2 className="mt-8 text-lg font-black">Interests</h2><p className="mt-2 text-slate-600">{data.interests?.join(", ") || "Not added"}</p>
      <h2 className="mt-8 text-lg font-black">What I want to build</h2><p className="mt-2 whitespace-pre-wrap text-slate-600">{data.whatToBuild || "Not added"}</p>
      <p className="mt-8 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Contact links remain private until a mutual match is confirmed.</p>
    </section>
  </div></main>;
}
