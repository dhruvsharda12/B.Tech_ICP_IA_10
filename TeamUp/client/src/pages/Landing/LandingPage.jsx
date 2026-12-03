import { Link } from 'react-router-dom';
import { useEvents } from '../../features/events/queries.js';
import { useSession } from '../../store/session.js';

export default function LandingPage() {
  const user = useSession((s) => s.user);
  const eventsQuery = useEvents();
  const events = eventsQuery.data?.items ?? [];

  return (
    <div className="min-h-screen bg-[#fafafb] text-[#1e1b35]">
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="brand" to="/">Team<span>Up</span></Link>
          <nav aria-label="Primary">
            <Link to="/events">Hackathons</Link>
            {user ? (
              <Link to="/onboarding" className="primary text-sm">Open Workspace</Link>
            ) : (
              <>
                <Link to="/login">Sign in</Link>
                <Link to="/register" className="primary text-sm">Get started</Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="workspace grid gap-10 py-10">
        <section className="rounded-3xl bg-gradient-to-br from-[#4f46e5] via-[#6366f1] to-[#ff5a5f] text-white p-7 sm:p-12 shadow-xl grid gap-6">
          <span className="w-fit rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider">
            Hackathon Teammate Matching
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight max-w-2xl">
            Swipe right on the backend dev your team is missing.
          </h1>
          <p className="text-base sm:text-lg text-white/90 max-w-2xl">
            Stop digging through noisy Discord channels. TeamUp ranks teammates by complementary roles,
            shared hackathon interests, and overlapping availability — with explainable compatibility scores.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to={user ? '/events' : '/register'}
              className="rounded-xl bg-white text-[#4f46e5] px-5 py-3 font-extrabold shadow hover:scale-[1.02] transition"
            >
              {user ? 'Browse Hackathons' : 'Create Builder Profile'}
            </Link>
            <Link
              to="/events"
              className="rounded-xl bg-white/15 border border-white/30 text-white px-5 py-3 font-bold hover:bg-white/25 transition"
            >
              Explore Live Events
            </Link>
          </div>
        </section>

        <section className="grid sm:grid-cols-3 gap-4">
          {[
            ['1. Explainable Scoring', 'Complementarity (40%), interests (20%), availability (20%), experience & proximity — every card answers "Why this person?".'],
            ['2. Mutual Match & Chat', 'Simultaneous right-swipes create exactly one match, unlock GitHub/LinkedIn links, and open real-time Socket.IO chat.'],
            ['3. Atomic Team Formation', 'Turn matches into teams with role slots, 48h invites, join requests, and race-safe seat caps.'],
          ].map(([title, desc]) => (
            <article key={title} className="panel p-5 grid gap-2">
              <h2 className="text-base font-extrabold text-[#4f46e5]">{title}</h2>
              <p className="text-sm text-[#636178]">{desc}</p>
            </article>
          ))}
        </section>

        <section className="grid gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold">Live Hackathons</h2>
            <Link to="/events" className="text-sm font-bold text-[#4f46e5]">View all →</Link>
          </div>
          {eventsQuery.isLoading && <p className="muted text-sm">Loading hackathons…</p>}
          <div className="grid sm:grid-cols-2 gap-4">
            {events.slice(0, 4).map((ev) => (
              <Link key={ev.id} to={`/events/${ev.id}`} className="panel p-5 grid gap-2 hover:border-[#4f46e5] transition">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-base">{ev.name}</strong>
                  <span className="rounded-full bg-[#f1efff] text-[#4f46e5] px-2.5 py-0.5 text-xs font-bold">
                    Teams {ev.teamMin}–{ev.teamMax}
                  </span>
                </div>
                <p className="text-sm text-[#636178] line-clamp-2">{ev.description || ev.location}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ev.themes.map((t) => (
                    <span key={t} className="rounded-full bg-[#fafafb] border border-[#e9e7f2] px-2 py-0.5 text-xs">
                      {t}
                    </span>
                  ))}
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
