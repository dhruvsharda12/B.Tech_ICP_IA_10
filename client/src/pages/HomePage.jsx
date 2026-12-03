import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.js";

export default function HomePage() {
  const { data: events = [] } = useQuery({
    queryKey: ["events", "featured"],
    queryFn: async () => (await api.get("/events?limit=3")).data.data.items
  });
  return (
    <main className="min-h-screen bg-canvas text-slate-900">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link to="/" className="text-2xl font-black tracking-tight">Team<span className="text-coral">Up</span></Link>
        <div className="flex items-center gap-3"><Link className="rounded-full px-4 py-2 font-semibold text-slate-700 hover:bg-white" to="/login">Log in</Link><Link className="rounded-full bg-coral px-5 py-2.5 font-semibold text-white shadow-sm" to="/register">Find your team</Link></div>
      </nav>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-24 pt-16 md:grid-cols-2 md:pt-24">
        <div><p className="mb-5 inline-flex rounded-full bg-indigo/10 px-4 py-2 text-sm font-bold text-indigo">Build better things, together</p><h1 className="text-5xl font-black leading-tight tracking-tight md:text-6xl">Your next great hackathon team starts <span className="text-coral">here.</span></h1><p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">Meet builders with skills that complement yours, share ideas, and turn a good hackathon idea into a great team.</p><div className="mt-8 flex flex-wrap gap-3"><Link to="/register" className="rounded-full bg-coral px-7 py-3.5 font-bold text-white shadow-lg">Create your profile</Link><a href="#how-it-works" className="rounded-full border border-slate-200 bg-white px-7 py-3.5 font-bold">How it works</a></div></div>
        <div className="rounded-[2rem] bg-gradient-to-br from-coral/15 via-white to-indigo/15 p-8"><div className="rounded-3xl bg-white p-7 shadow-xl"><div className="flex items-center justify-between"><span className="text-sm font-bold text-slate-500">YOUR TEAMUP DECK</span><span className="rounded-full bg-green-100 px-3 py-1 text-sm font-bold text-green-700">COMPATIBLE</span></div><div className="mt-8 flex h-44 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo/10 to-coral/10 text-6xl">👩‍💻</div><h2 className="mt-5 text-2xl font-black">A builder who completes your team</h2><p className="mt-2 text-slate-600">Backend · Node.js · MongoDB</p><div className="mt-6 flex gap-3"><span className="flex-1 rounded-xl bg-slate-100 py-3 text-center font-bold text-slate-500">PASS</span><span className="flex-1 rounded-xl bg-coral py-3 text-center font-bold text-white">LIKE</span></div></div></div>
      </section>
      <section className="mx-auto max-w-6xl px-6 py-16"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="font-bold text-indigo">UPCOMING</p><h2 className="mt-2 text-3xl font-black">Live hackathons</h2></div><Link to="/events" className="font-bold text-indigo">Explore all events →</Link></div><div className="mt-8 grid gap-4 md:grid-cols-3">{events.slice(0,3).map((event) => <article key={event._id} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"><h3 className="text-lg font-black">{event.name}</h3><p className="mt-2 line-clamp-2 text-sm text-slate-600">{event.description}</p><p className="mt-4 text-xs font-semibold text-slate-500">Team size {event.teamMin}–{event.teamMax}</p><Link to={`/events/${event._id}`} className="mt-4 inline-block text-sm font-bold text-indigo">View hackathon →</Link></article>)}</div>{events.length === 0 && <p className="mt-6 text-sm text-slate-500">New hackathons will appear here as organisers publish them.</p>}</section>
      <section id="how-it-works" className="bg-white py-20"><div className="mx-auto max-w-6xl px-6"><h2 className="text-3xl font-black">From solo builder to dream team</h2><p className="mt-3 max-w-2xl text-slate-600">Create a profile, join a hackathon, discover compatible builders and start collaborating.</p><div className="mt-10 grid gap-5 md:grid-cols-3">{[["01","Show what you build","Add your skills, interests and availability."],["02","Find your match","Discover people with complementary skills."],["03","Build together","Connect with matches and form your team."]].map(([n,t,d]) => <article key={n} className="rounded-2xl border border-slate-100 bg-canvas p-6"><p className="font-black text-coral">{n}</p><h3 className="mt-3 text-xl font-bold">{t}</h3><p className="mt-2 text-slate-600">{d}</p></article>)}</div></div></section>
    </main>
  );
}
