import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import CreateTeamModal from '../../components/teams/CreateTeamModal.jsx';
import { useCreateEvent, useEvent, useEvents, useJoinEvent, useLeaveEvent } from '../../features/events/queries.js';
import { useSession } from '../../store/session.js';

const ROLES = ['FRONTEND', 'BACKEND', 'FULLSTACK', 'ML', 'DESIGN', 'MOBILE', 'DEVOPS', 'PITCH/PM'];

export function EventsPage() {
  const user = useSession((s) => s.user);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: '', description: '', location: 'Hybrid', teamMin: 2, teamMax: 4, themes: 'AI, EdTech',
    startAt: '', endAt: '', teamDeadline: '',
  });
  const eventsQuery = useEvents(search);
  const createEvent = useCreateEvent();

  const canCreate = user?.role === 'ADMIN' || (user?.role === 'ORGANISER' && user?.isApproved);

  function handleCreate(e) {
    e.preventDefault();
    const now = Date.now();
    createEvent.mutate({
      name: form.name,
      description: form.description,
      location: form.location,
      teamMin: Number(form.teamMin),
      teamMax: Number(form.teamMax),
      themes: form.themes.split(',').map((t) => t.trim()).filter(Boolean),
      startAt: form.startAt || new Date(now + 2 * 86400000).toISOString(),
      endAt: form.endAt || new Date(now + 4 * 86400000).toISOString(),
      teamDeadline: form.teamDeadline || new Date(now + 5 * 86400000).toISOString(),
    }, {
      onSuccess() {
        setShowCreate(false);
        setForm({ ...form, name: '', description: '' });
      },
    });
  }

  const items = eventsQuery.data?.items ?? [];
  const [phase, setPhase] = useState('all');
  const phaseOf = (ev) => new Date(ev.endAt).getTime() < Date.now() ? 'past' : new Date(ev.startAt).getTime() > Date.now() ? 'upcoming' : 'live';
  const visibleItems = items.filter(ev => phase === 'all' || phaseOf(ev) === phase);

  return (
    <div className="grid gap-5">
      <div className="page-title">
        <div>
          <h1>Hackathons</h1>
          <p className="muted text-sm">
            {user?.role === 'ORGANISER' || user?.role === 'ADMIN'
              ? 'Manage hackathon spaces, review team formation, and send announcements.'
              : 'Pick an event, set your team role needs, and start swiping.'}
          </p>
        </div>
        {canCreate && (
          <button type="button" className="primary" onClick={() => setShowCreate((v) => !v)}>
            {showCreate ? 'Cancel' : '+ Create Hackathon'}
          </button>
        )}
      </div>

      {user?.role === 'BUILDER' && (user.completeness ?? 0) < 60 && <section className="panel p-5 flex flex-wrap justify-between items-center gap-3"><div><h2 className="font-extrabold">Welcome to your workspace</h2><p className="muted text-sm">Explore hackathons now. Complete your profile when you are ready to match with teammates.</p></div><Link className="secondary" to="/onboarding">Complete profile →</Link></section>}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-label="Event filters">
        {[['all','All events'],['upcoming','Upcoming'],['live','In progress'],['past','Past events']].map(([value,label]) => <button key={value} type="button" aria-pressed={phase === value} onClick={() => setPhase(value)} className={phase === value ? 'primary' : 'secondary'}>{label}</button>)}
      </section>
      {user?.role === 'ORGANISER' && !user?.isApproved && (
        <p className="connection">Your organiser account is awaiting admin approval before creating events.</p>
      )}

      {showCreate && (
        <form onSubmit={handleCreate} className="panel p-5 grid gap-3">
          <h2 className="text-base font-extrabold">New Hackathon Space</h2>
          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <input
              required
              placeholder="Event name (e.g. GLA HackFest 2026)"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-lg border border-[#ccc7e2] px-3 py-2"
            />
            <input
              placeholder="Themes (comma-separated)"
              value={form.themes}
              onChange={(e) => setForm({ ...form, themes: e.target.value })}
              className="rounded-lg border border-[#ccc7e2] px-3 py-2"
            />
          </div>
          <textarea
            rows={2}
            placeholder="Event description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
            <label className="grid gap-1">
              <span>Min team size</span>
              <input type="number" min={1} max={10} value={form.teamMin} onChange={(e) => setForm({ ...form, teamMin: e.target.value })} className="rounded-lg border border-[#ccc7e2] px-3 py-2" />
            </label>
            <label className="grid gap-1">
              <span>Max team size</span>
              <input type="number" min={2} max={10} value={form.teamMax} onChange={(e) => setForm({ ...form, teamMax: e.target.value })} className="rounded-lg border border-[#ccc7e2] px-3 py-2" />
            </label>
            <label className="grid gap-1">
              <span>Location</span>
              <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="rounded-lg border border-[#ccc7e2] px-3 py-2" />
            </label>
            <label className="grid gap-1">
              <span>Start date</span>
              <input type="date" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} className="rounded-lg border border-[#ccc7e2] px-3 py-2" />
            </label>
            <label className="grid gap-1">
              <span>End date</span>
              <input type="date" value={form.endAt} onChange={(e) => setForm({ ...form, endAt: e.target.value })} className="rounded-lg border border-[#ccc7e2] px-3 py-2" />
            </label>
            <label className="grid gap-1">
              <span>Team deadline</span>
              <input type="date" value={form.teamDeadline} onChange={(e) => setForm({ ...form, teamDeadline: e.target.value })} className="rounded-lg border border-[#ccc7e2] px-3 py-2" />
            </label>
          </div>
          {createEvent.isError && <p className="feedback text-sm">{createEvent.error.message}</p>}
          <button type="submit" className="primary w-fit" disabled={createEvent.isPending}>
            {createEvent.isPending ? 'Creating…' : 'Publish Hackathon'}
          </button>
        </form>
      )}

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search hackathons by name, theme, or location…"
        className="rounded-xl border border-[#ccc7e2] bg-white px-4 py-2.5 text-sm"
      />

      {eventsQuery.isLoading && <p className="muted">Loading hackathons…</p>}
      {eventsQuery.isError && <div className="panel p-5"><p role="alert" className="feedback">{eventsQuery.error.message}</p><button type="button" className="secondary mt-3" onClick={() => eventsQuery.refetch()}>Retry connection</button></div>}
      {eventsQuery.isSuccess && !visibleItems.length && (
        <div className="panel p-8 text-center muted">No hackathons matched your search.</div>
      )}

      <div className="grid sm:grid-cols-2 gap-4">
        {visibleItems.map((ev) => (
          <article key={ev.id} className="panel p-5 grid gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-indigo-700">{phaseOf(ev)}{ev.name.startsWith("[Demo]") ? " · Practice event" : ""}</p>
                <h2 className="text-lg font-extrabold">{ev.name}</h2>
                <p className="muted text-xs">{new Date(ev.startAt).toLocaleDateString()} – {new Date(ev.endAt).toLocaleDateString()}</p>
                <p className="text-xs text-[#636178]">
                  {ev.location} · {ev.participantCount} builders · Teams {ev.teamMin}–{ev.teamMax}
                </p>
              </div>
              {!ev.joined && ev.joinRequestStatus && <span className="text-xs font-bold">Request: {ev.joinRequestStatus}</span>}
              {ev.joined && (
                <span className="rounded-full bg-[#22c55e]/15 text-[#15803d] px-2.5 py-0.5 text-xs font-bold">
                  Joined
                </span>
              )}
            </div>
            <p className="text-sm text-[#636178]">{ev.description || 'Open hackathon space.'}</p>
            <div className="flex flex-wrap gap-1.5">
              {ev.themes.map((t) => (
                <span key={t} className="rounded-full bg-[#f1efff] text-[#4f46e5] px-2.5 py-0.5 text-xs font-semibold">{t}</span>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Link to={`/events/${ev.id}`} className="primary text-sm">View Event</Link>
              {ev.joined && !ev.deadlinePassed && (
                <Link to={`/events/${ev.id}/swipe`} className="secondary text-sm">Open Deck</Link>
              )}
              {(user?.role === 'ADMIN' || ev.organiserId === user?.id) && (
                <Link to={`/org/events/${ev.id}`} className="secondary text-sm">Organiser Dashboard</Link>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function EventDetailPage() {
  const { id } = useParams();
  const user = useSession((s) => s.user);
  const eventQuery = useEvent(id);
  const joinEvent = useJoinEvent(id);
  const leaveEvent = useLeaveEvent(id);
  const [needs, setNeeds] = useState(['BACKEND', 'DESIGN']);
  const [mode, setMode] = useState('HYBRID');
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [allowPracticeReview, setAllowPracticeReview] = useState(false);

  const ev = eventQuery.data?.event;
  useEffect(() => {
    if (!ev?.joined) return;
    if (Array.isArray(ev.myNeeds)) setNeeds(ev.myNeeds);
    if (ev.myMode) setMode(ev.myMode);
  }, [ev?.id, ev?.joined, ev?.myNeeds, ev?.myMode]);
  if (eventQuery.isLoading) return <p className="muted">Loading event…</p>;
  if (eventQuery.isError) return <p className="feedback">{eventQuery.error.message}</p>;
  if (!ev) return null;

  function toggleNeed(r) {
    setNeeds((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));
  }

  return (
    <div className="grid gap-6">
      <div className="page-title">
        <div>
          <Link to="/events" className="text-xs font-bold text-[#4f46e5]">← All hackathons</Link>
          <h1>{ev.name}</h1>
          <p className="muted text-sm">
            {ev.location} · Teams {ev.teamMin}–{ev.teamMax} · Deadline {new Date(ev.teamDeadline).toLocaleDateString()}
          </p>
        </div>
        <div className="actions">
          {ev.joined && !ev.deadlinePassed && (
            <Link to={`/events/${ev.id}/swipe`} className="primary">Swipe Ranked Deck →</Link>
          )}
          {ev.myTeamId && (
            <Link to={`/teams/${ev.myTeamId}`} className="secondary">My Team</Link>
          )}
          {ev.joined && !ev.myTeamId && !ev.deadlinePassed && (
            <button type="button" className="secondary" onClick={() => setShowTeamModal(true)}>
              Create Team
            </button>
          )}
          {(user?.role === 'ADMIN' || ev.organiserId === user?.id) && (
            <Link to={`/org/events/${ev.id}`} className="secondary">Organiser Stats</Link>
          )}
        </div>
      </div>

      <section className="panel p-5 grid gap-3">
        <p className="text-sm">{ev.description}</p>
        <div className="flex flex-wrap gap-2">
          {ev.themes.map((t) => (
            <span key={t} className="rounded-full bg-[#f1efff] text-[#4f46e5] px-3 py-1 text-xs font-bold">{t}</span>
          ))}
        </div>
      </section>

      {user?.role === 'BUILDER' && (
        <section className="panel p-5 grid gap-4">
          <h2 className="text-base font-extrabold">
            {ev.joined ? 'Update your team needs for this hackathon' : 'Request to join this hackathon'}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {ROLES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => toggleNeed(r)}
                className={`rounded-full px-3 py-1 text-xs font-bold border ${
                  needs.includes(r)
                    ? 'bg-[#ff5a5f] text-white border-[#ff5a5f]'
                    : 'bg-white text-[#1e1b35] border-[#dad6ec]'
                }`}
              >
                Need {r}
              </button>
            ))}
          </div>
          <label className="grid gap-1 text-sm max-w-xs">
            <span className="font-semibold">Participation mode</span>
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="HYBRID">Hybrid</option>
              <option value="IN_PERSON">In-person</option>
              <option value="REMOTE">Remote</option>
            </select>
          </label>
          {!ev.joined && ev.joinRequestStatus === 'PENDING' && <p role="status">Request pending — waiting for {ev.demoReviewAllowed ? 'an anonymous practice reviewer or real administrator' : 'an authorised organiser or administrator'}.</p>}
          {ev.practiceReviewAvailable && !ev.joined && !ev.deadlinePassed && (!ev.joinRequestStatus || ev.joinRequestStatus === 'PENDING') && <div className="grid gap-2">
            <p className="muted text-sm">Practice event: public demo reviewers may approve or reject an anonymous request only if you opt in. Your name, email, profile and messages are not shared.</p>
            {ev.joinRequestStatus === 'PENDING' ? <button type="button" className="secondary w-fit" disabled={joinEvent.isPending} onClick={() => joinEvent.mutate({ demoReviewAllowed: !ev.demoReviewAllowed })}>{ev.demoReviewAllowed ? 'Withdraw demo review permission' : 'Allow anonymous demo review'}</button> : <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={allowPracticeReview} onChange={e => setAllowPracticeReview(e.target.checked)}/> Allow anonymous demo review</label>}
          </div>}
          {!ev.joined && ev.joinRequestStatus === 'REJECTED' && <p role="status">Your join request was rejected.</p>}
          {ev.deadlinePassed && <p className="muted">Registration is closed.</p>}
          {joinEvent.isError && <p className="feedback text-sm">{joinEvent.error.message}</p>}
          {leaveEvent.isError && <p className="feedback text-sm">{leaveEvent.error.message}</p>}
          <div className="actions">
            <button
              type="button"
              className="primary"
              disabled={joinEvent.isPending || ev.deadlinePassed || (!ev.joined && ['PENDING', 'REJECTED'].includes(ev.joinRequestStatus))}
              onClick={() => joinEvent.mutate({ needs, mode, ...(ev.practiceReviewAvailable && !ev.joined ? { demoReviewAllowed: allowPracticeReview } : {}) })}
            >
              {ev.joined ? 'Update preferences' : ev.joinRequestStatus === 'PENDING' ? 'Request sent' : ev.joinRequestStatus === 'REJECTED' ? 'Request rejected' : 'Request to join'}
            </button>
            {ev.joined && !ev.myTeamId && (
              <button type="button" className="secondary" disabled={leaveEvent.isPending} onClick={() => leaveEvent.mutate()}>
                Leave event
              </button>
            )}
          </div>
        </section>
      )}

      {showTeamModal && <CreateTeamModal event={ev} onClose={() => setShowTeamModal(false)} />}
    </div>
  );
}
