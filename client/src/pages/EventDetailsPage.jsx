import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { useAuthStore } from "../store/authStore.js";
import LoadingState from "../components/LoadingState.jsx";
import ErrorMessage from "../components/ErrorMessage.jsx";

export default function EventDetailsPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const { data, isLoading, error } = useQuery({
    queryKey: ["events", id],
    queryFn: async () => (await api.get(`/events/${id}`)).data.data.event
  });
  const join = useMutation({
    mutationFn: async () => (await api.post(`/events/${id}/join`)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["events", id] })
  });
  const leave = useMutation({
    mutationFn: async () => (await api.post(`/events/${id}/leave`)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["events", id] })
  });
  if (isLoading) return <main className="mx-auto max-w-4xl p-6"><LoadingState label="Loading hackathon…" /></main>;
  if (error) return <main className="mx-auto max-w-4xl p-6"><ErrorMessage message={error.message} /></main>;
  const event = data;
  const organiserId = event.organiserId?._id || event.organiserId;
  const canEdit = user?.role === "ORGANISER" && user?._id === organiserId;

  return <main className="min-h-screen bg-canvas px-4 py-10"><div className="mx-auto max-w-4xl">
    <header className="mb-8 flex items-center justify-between"><Link to="/" className="text-2xl font-black">Team<span className="text-coral">Up</span></Link><Link to="/events" className="font-semibold text-indigo">All hackathons</Link></header>
    <section className="rounded-3xl bg-white p-8 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="font-bold text-indigo">HACKATHON</p><h1 className="mt-2 text-4xl font-black">{event.name}</h1></div>
        {canEdit && <Link to={`/org/events/${id}/edit`} className="rounded-xl border border-indigo px-4 py-2 font-bold text-indigo">Edit event</Link>}
      </div>
      <p className="mt-4 text-slate-600">{event.description}</p>
      <div className="mt-8 grid gap-5 sm:grid-cols-2"><p><span className="text-sm text-slate-500">Starts</span><br/><strong>{new Date(event.startAt).toLocaleString()}</strong></p><p><span className="text-sm text-slate-500">Ends</span><br/><strong>{new Date(event.endAt).toLocaleString()}</strong></p><p><span className="text-sm text-slate-500">Team size</span><br/><strong>{event.teamMin}–{event.teamMax} members</strong></p><p><span className="text-sm text-slate-500">Team formation deadline</span><br/><strong>{new Date(event.teamDeadline).toLocaleString()}</strong></p></div>
      <h2 className="mt-8 text-lg font-black">Themes</h2><div className="mt-3 flex flex-wrap gap-2">{event.themes?.map((theme) => <span key={theme} className="rounded-full bg-indigo/10 px-3 py-1 text-sm font-semibold text-indigo">{theme}</span>)}</div>
      {user?.role === "BUILDER" && <><div className="mt-8 flex flex-wrap gap-3"><button onClick={() => join.mutate()} disabled={join.isPending} className="rounded-xl bg-coral px-6 py-3 font-bold text-white disabled:opacity-50">{join.isPending ? "Joining…" : "Join hackathon"}</button><button onClick={() => leave.mutate()} disabled={leave.isPending} className="rounded-xl border border-slate-200 px-6 py-3 font-bold text-slate-700 disabled:opacity-50">Leave</button></div>
      <div className="mt-4"><ErrorMessage message={join.error?.message || leave.error?.message} /></div>
      {join.isSuccess && <p role="status" className="mt-3 rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-700">You joined this hackathon.</p>}
      {leave.isSuccess && <p role="status" className="mt-3 rounded-xl bg-slate-100 p-3 text-sm font-semibold text-slate-700">You left this hackathon.</p>}</>}
    </section>
  </div></main>;
}
