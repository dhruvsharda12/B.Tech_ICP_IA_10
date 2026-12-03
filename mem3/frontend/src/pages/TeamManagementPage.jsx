import { useMemo, useState } from 'react';
import { Crown, LogOut, Plus, Users, Calendar } from 'lucide-react';
import { useDemo } from '../contexts/DemoContext.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { ConfirmModal } from '../components/common/ConfirmModal.jsx';

export function TeamManagementPage() {
  const {
    state,
    currentUser,
    createTeam,
    toggleTeamRecruiting,
    transferCaptain,
    leaveTeam,
  } = useDemo();

  const myTeams = useMemo(
    () => state.teams.filter((t) => t.memberIds.includes(currentUser.id)),
    [state.teams, currentUser.id]
  );

  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const activeTeam =
    myTeams.find((t) => t.id === selectedTeamId) || myTeams[0] || null;

  const [showCreate, setShowCreate] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    eventId: state.events[0]?.id || '',
    name: '',
    description: '',
    maxSize: 4,
    requiredSkills: '',
    lookingForRoles: '',
    isRecruiting: true,
  });

  const [confirmState, setConfirmState] = useState({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    onConfirm: null,
  });

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    setFormError('');
    try {
      const created = createTeam({
        eventId: form.eventId,
        name: form.name,
        description: form.description,
        maxSize: Number(form.maxSize),
        requiredSkills: form.requiredSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        lookingForRoles: form.lookingForRoles
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        isRecruiting: form.isRecruiting,
      });
      setSelectedTeamId(created.id);
      setShowCreate(false);
      setForm((p) => ({
        ...p,
        name: '',
        description: '',
        requiredSkills: '',
        lookingForRoles: '',
      }));
    } catch (err) {
      setFormError(err.message);
    }
  };

  const askTransferCaptain = (member) => {
    if (!activeTeam) return;
    setConfirmState({
      open: true,
      title: 'Transfer Captaincy',
      message: `Are you sure you want to make ${member.name} the new captain of "${activeTeam.name}"?`,
      confirmLabel: 'Transfer Captain',
      onConfirm: () => {
        transferCaptain(activeTeam.id, member.id);
        setConfirmState((s) => ({ ...s, open: false }));
      },
    });
  };

  const askLeaveTeam = () => {
    if (!activeTeam) return;
    setConfirmState({
      open: true,
      title: 'Leave Team',
      message:
        activeTeam.memberIds.length === 1
          ? `You are the only member of "${activeTeam.name}". Leaving will disband the team.`
          : `Are you sure you want to leave "${activeTeam.name}"?`,
      confirmLabel: 'Leave Team',
      onConfirm: () => {
        leaveTeam(activeTeam.id);
        setConfirmState((s) => ({ ...s, open: false }));
      },
    });
  };

  const activeEvent = activeTeam
    ? state.events.find((e) => e.id === activeTeam.eventId)
    : null;
  const isCaptain = activeTeam && activeTeam.captainId === currentUser.id;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Team Management</h1>
          <p className="text-sm text-slate-600">
            Create teams, manage members, transfer captaincy, and monitor seat capacity.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError('');
            setShowCreate((v) => !v);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          {showCreate ? 'Close Form' : 'Create Team'}
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreateSubmit}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-base font-semibold text-slate-900">Create a New Team</h2>

          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Hackathon Event</label>
              <select
                value={form.eventId}
                onChange={(e) => setForm((p) => ({ ...p, eventId: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {state.events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} (Max {ev.maxTeamSize} members)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Team Name *</label>
              <input
                required
                minLength={2}
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g., Nova Builders"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Max Capacity</label>
              <input
                type="number"
                min={1}
                max={6}
                value={form.maxSize}
                onChange={(e) => setForm((p) => ({ ...p, maxSize: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Required Skills (comma-separated)
              </label>
              <input
                value={form.requiredSkills}
                onChange={(e) => setForm((p) => ({ ...p, requiredSkills: e.target.value }))}
                placeholder="React, Python, Figma"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Project Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Briefly describe what your team is building..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.isRecruiting}
                onChange={(e) => setForm((p) => ({ ...p, isRecruiting: e.target.checked }))}
              />
              Open for recruitment
            </label>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Create Team
            </button>
          </div>
        </form>
      )}

      {myTeams.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <Users className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">No Active Teams</h3>
          <p className="mt-1 text-sm text-slate-500">
            Create a team above, accept an invitation, or apply on the Recruitment page.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Your Teams ({myTeams.length})
            </h2>
            {myTeams.map((t) => {
              const ev = state.events.find((e) => e.id === t.eventId);
              const selected = activeTeam?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTeamId(t.id)}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50/60 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{t.name}</span>
                    {t.captainId === currentUser.id && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                        <Crown className="h-3 w-3" /> Captain
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{ev?.title}</p>
                  <p className="mt-2 text-xs font-medium text-slate-600">
                    {t.memberIds.length} / {t.maxSize} seats filled
                  </p>
                </button>
              );
            })}
          </div>

          {activeTeam && (
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-bold text-slate-900">{activeTeam.name}</h2>
                    <StatusBadge status={activeTeam.approvalStatus} />
                    <StatusBadge status={activeTeam.moderationStatus} />
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <Calendar className="h-3.5 w-3.5" />
                    {activeEvent?.title}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {isCaptain && (
                    <button
                      type="button"
                      onClick={() => toggleTeamRecruiting(activeTeam.id)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {activeTeam.isRecruiting ? 'Pause Recruitment' : 'Open Recruitment'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={askLeaveTeam}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Leave Team
                  </button>
                </div>
              </div>

              <p className="text-sm text-slate-600">
                {activeTeam.description || 'No team description provided.'}
              </p>

              {/* Capacity Bar */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                  <span>Team Capacity</span>
                  <span>
                    {activeTeam.memberIds.length} / {activeTeam.maxSize} seats filled
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        (activeTeam.memberIds.length / activeTeam.maxSize) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* Member Roster */}
              <div>
                <h3 className="mb-2.5 text-sm font-semibold text-slate-900">
                  Team Members ({activeTeam.memberIds.length})
                </h3>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {activeTeam.memberIds.map((memberId) => {
                    const member = state.users.find((u) => u.id === memberId);
                    if (!member) return null;
                    const memberIsCaptain = activeTeam.captainId === member.id;
                    return (
                      <div
                        key={member.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-slate-900">
                              {member.name}
                            </span>
                            {memberIsCaptain && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                                <Crown className="h-3 w-3" /> Captain
                              </span>
                            )}
                            {member.id === currentUser.id && (
                              <span className="text-xs text-slate-400">(You)</span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            {member.email} • {member.skills.join(', ')}
                          </p>
                        </div>

                        {isCaptain && !memberIsCaptain && (
                          <button
                            type="button"
                            onClick={() => askTransferCaptain(member)}
                            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                          >
                            Make Captain
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
