import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../lib/api.js";
import LoadingState from "../components/LoadingState.jsx";
import ErrorMessage from "../components/ErrorMessage.jsx";

export default function EventsPage() {
  const { data, isLoading, error } = useQuery({ queryKey: ["events"], queryFn: async () => (await api.get("/events")).data.data.items });
  return <main className="min-h-screen bg-canvas"><header className="border-b bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5"><Link to="/" className="text-2xl font-black">Team<span className="text-coral">Up</span></Link><Link to="/profile" className="font-semibold text-indigo">My profile</Link></div></header><section className="mx-auto max-w-6xl px-6 py-12"><p className="font-bold text-indigo">DISCOVER</p><h1 className="mt-2 text-4xl font-black">Hackathons to build for</h1><div className="mt-8">{isLoading && <LoadingState label="Loading hackathons…" />}{error && <ErrorMessage message={error.message} />}</div>{!isLoading && !error && data?.length === 0 && <div className="mt-8 rounded-2xl bg-white p-8 text-slate-600">No hackathons are published yet. Check back soon.</div>}<div className="mt-8 grid gap-5 md:grid-cols-2">{data?.map((event) => <article key={event._id} className="rounded-2xl bg-white p-6 shadow-sm"><h2 className="text-xl font-black">{event.name}</h2><p className="mt-2 text-slate-600">{event.description}</p><p className="mt-4 text-sm text-slate-500">Team size: {event.teamMin}–{event.teamMax}</p><Link to={`/events/${event._id}`} className="mt-5 inline-block font-bold text-indigo">View event →</Link></article>)}</div></section></main>;
}
