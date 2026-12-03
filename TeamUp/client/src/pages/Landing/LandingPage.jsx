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
              <Link to={user.role === 'ADMIN' ? '/admin' : '/events'} className="primary text-sm">Open Workspace</Link>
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
        <section className="hero">
          <div className="hero-copy">
            <span className="hero-kicker">Built for hackathon builders</span>
            <h1>Great ideas need <em>great teammates.</em></h1>
            <p>Find people who complement your skills, share your interests and can actually build with you. Match, chat and form your next hackathon team.</p>
            <div className="flex flex-wrap gap-3">
              <Link to={user ? '/events' : '/register'} className="primary">{user ? 'Find teammates' : 'Get started free'} →</Link>
              <Link to="/events" className="secondary">Explore hackathons</Link>
            </div>
          </div>
          <div className="hero-preview" aria-label="Illustrative compatibility card">
            <div className="hero-preview-head"><span>Discovery deck</span><span>✦ TeamUp</span></div>
            <div className="hero-person"><span className="avatar">S</span><div><strong>Sample builder</strong><p className="muted text-sm">Backend developer · AI &amp; DevTools</p></div></div>
            <div className="hero-score"><strong>87%</strong><p className="text-sm font-semibold">Example compatibility score</p><div className="score-track"><span /></div></div>
            <div className="hero-tags"><span>Node.js</span><span>MongoDB</span><span>Weekend available</span></div>
            <p className="hero-sample">Illustrative preview — real matches are calculated from your profile.</p>
          </div>
        </section>

        <section className="grid sm:grid-cols-3 gap-4">
          {[
            ['1. Explainable Scoring', 'Complementarity (40%), interests (20%), availability (20%), experience & proximity — every card answers "Why this person?".'],
            ['2. Mutual Match & Chat', 'Simultaneous right-swipes create exactly one match, unlock GitHub/LinkedIn links, and open real-time Socket.IO chat.'],
            ['3. Atomic Team Formation', 'Turn matches into teams with role slots, 48h invites, join requests, and race-safe seat caps.'],
          ].map(([title, desc]) => (
            <article key={title} className="panel feature-tile">
              <span className="feature-index">{title.split('.')[0].padStart(2, '0')}</span>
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
          {eventsQuery.isError && <div className="panel p-5"><p className="muted">Live hackathons are temporarily unavailable.</p><button className="secondary mt-3" onClick={() => eventsQuery.refetch()}>Try again</button></div>}
          {eventsQuery.isSuccess && !events.length && <div className="panel p-5 muted">No hackathons have been published yet.</div>}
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
        <footer className="landing-footer"><strong>TeamUp · Build better together.</strong><span>Hackathon teammate matching platform</span></footer>
      </main>
    </div>
  );
}
