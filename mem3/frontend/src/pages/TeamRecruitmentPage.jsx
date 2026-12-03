import { useMemo, useState } from 'react';
import { Crown, Eye, Send, Users, X } from 'lucide-react';
import { useDemo } from '../contexts/DemoContext.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';

export function TeamRecruitmentPage() {
  const { state, currentUser, applyToTeam } = useDemo();

  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [openOnly, setOpenOnly] = useState(true);

  const [detailTeam, setDetailTeam] = useState(null);
  const [applyTeam, setApplyTeam] = useState(null);
  const [proposedRole, setProposedRole] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');

  const filteredTeams = useMemo(() => {
    return state.teams.filter((t) => {
      if (t.moderationStatus === 'suspended') return false;
      if (eventFilter && t.eventId !== eventFilter) return false;
      if (openOnly && (!t.isRecruiting || t.memberIds.length >= t.maxSize)) return false;
      if (
        search &&
        !t.name.toLowerCase().includes(search.toLowerCase()) &&
        !t.description.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      if (
        skillFilter &&
        !t.requiredSkills.some((s) =>
          s.toLowerCase().includes(skillFilter.toLowerCase())
        )
      ) {
        return false;
      }
      return true;
    });
  }, [state.teams, eventFilter, openOnly, search, skillFilter]);

  const handleApplySubmit = (e) => {
    e.preventDefault();
    setFormError('');
    try {
      if (proposedRole.trim().length < 2) {
        throw new Error('Please enter a proposed role (at least 2 characters).');
      }
      if (message.trim().length < 5) {
        throw new Error('Please write a short intro message (at least 5 characters).');
      }
      applyToTeam({ teamId: applyTeam.id, proposedRole, message });
      setApplyTeam(null);
      setProposedRole('');
      setMessage('');
    } catch (err) {
      setFormError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Team Recruitment</h1>
        <p className="text-sm text-slate-600">
          Browse available hackathon teams, inspect team rosters, and apply to join.
        </p>
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-4">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search teams or ideas..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Events</option>
          {state.events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={skillFilter}
          onChange={(e) => setSkillFilter(e.target.value)}
          placeholder="Filter by skill (e.g. React)"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <label className="flex items-center gap-2 px-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={openOnly}
            onChange={(e) => setOpenOnly(e.target.checked)}
          />
          Open &amp; recruiting only
        </label>
      </div>

      {filteredTeams.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No teams match your current filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredTeams.map((team) => {
            const event = state.events.find((e) => e.id === team.eventId);
            const captain = state.users.find((u) => u.id === team.captainId);
            const openSeats = Math.max(0, team.maxSize - team.memberIds.length);
            const isMember = team.memberIds.includes(currentUser.id);

            return (
              <div
                key={team.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">{team.name}</h3>
                      <p className="text-xs text-slate-500">
                        {event?.title} • Captain: {captain?.name}
                      </p>
                    </div>
                    <StatusBadge
                      status={openSeats > 0 && team.isRecruiting ? 'recruiting' : 'full'}
                      label={
                        openSeats > 0 && team.isRecruiting
                          ? `${openSeats} seat${openSeats === 1 ? '' : 's'} left`
                          : 'Full'
                      }
                    />
                  </div>

                  <p className="mt-3 line-clamp-2 text-sm text-slate-600">
                    {team.description}
                  </p>

                  {team.requiredSkills.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {team.requiredSkills.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <Users className="h-4 w-4 text-slate-400" />
                    {team.memberIds.length} / {team.maxSize}
                  </span>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailTeam(team)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" /> Details
                    </button>
                    <button
                      type="button"
                      disabled={isMember || openSeats === 0 || !team.isRecruiting}
                      onClick={() => {
                        setFormError('');
                        setApplyTeam(team);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {isMember ? 'Joined' : 'Apply'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Team Details Modal */}
      {detailTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{detailTeam.name}</h2>
                <p className="text-xs text-slate-500">
                  {state.events.find((e) => e.id === detailTeam.eventId)?.title} •{' '}
                  {detailTeam.memberIds.length} / {detailTeam.maxSize} members
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTeam(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-sm text-slate-600">{detailTeam.description}</p>

            <div className="mt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Current Members
              </h3>
              <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
                {detailTeam.memberIds.map((id) => {
                  const m = state.users.find((u) => u.id === id);
                  if (!m) return null;
                  return (
                    <div key={id} className="flex items-center justify-between px-3 py-2 text-sm">
                      <span className="font-medium text-slate-800">{m.name}</span>
                      {detailTeam.captainId === id && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                          <Crown className="h-3 w-3" /> Captain
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDetailTeam(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Close
              </button>
              {!detailTeam.memberIds.includes(currentUser.id) &&
                detailTeam.isRecruiting &&
                detailTeam.memberIds.length < detailTeam.maxSize && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailTeam;
                      setDetailTeam(null);
                      setApplyTeam(target);
                    }}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                  >
                    Apply to Join
                  </button>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Apply to Join Modal */}
      {applyTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleApplySubmit}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h2 className="text-lg font-bold text-slate-900">
              Apply to {applyTeam.name}
            </h2>
            {formError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {formError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700">Proposed Role *</label>
              <input
                required
                value={proposedRole}
                onChange={(e) => setProposedRole(e.target.value)}
                placeholder="e.g., Frontend Developer"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Intro Message *</label>
              <textarea
                required
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share your skills and how you can contribute..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApplyTeam(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Submit Application
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
