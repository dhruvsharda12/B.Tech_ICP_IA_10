import { useState } from 'react';
import { useCreateTeam } from '../../features/teams/queries.js';

const ROLES = ['FRONTEND', 'BACKEND', 'FULLSTACK', 'ML', 'DESIGN', 'MOBILE', 'DEVOPS', 'PITCH/PM'];

export default function CreateTeamModal({ event, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [role, setRole] = useState('FULLSTACK');
  const [maxSize, setMaxSize] = useState(event?.teamMax ?? 4);
  const [openRoles, setOpenRoles] = useState(['DESIGN']);
  const createTeam = useCreateTeam();

  function toggleOpenRole(r) {
    setOpenRoles((prev) => (prev.includes(r) ? prev.filter((item) => item !== r) : [...prev, r]));
  }

  function handleSubmit(e) {
    e.preventDefault();
    createTeam.mutate(
      { eventId: event.id, name, description, role, maxSize: Number(maxSize), openRoles },
      {
        onSuccess(data) {
          onCreated?.(data.team);
          onClose();
        },
      },
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e1b35]/50 p-4" role="dialog" aria-modal="true">
      <form onSubmit={handleSubmit} className="w-full max-w-md rounded-2xl bg-white border border-[#e9e7f2] p-5 grid gap-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">Create Team for {event?.name}</h2>
          <button type="button" className="secondary text-sm" onClick={onClose}>Close</button>
        </div>

        <label className="grid gap-1 text-sm">
          <span className="font-semibold">Team name</span>
          <input
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. ChaiOps"
            className="rounded-lg border border-[#ccc7e2] px-3 py-2"
          />
        </label>

        <label className="grid gap-1 text-sm">
          <span className="font-semibold">What are you building?</span>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="AI copilot for campus teams..."
          />
        </label>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="grid gap-1">
            <span className="font-semibold">Your role</span>
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="font-semibold">Max size ({event?.teamMin ?? 2}–{event?.teamMax ?? 4})</span>
            <input
              type="number"
              min={event?.teamMin ?? 2}
              max={event?.teamMax ?? 4}
              value={maxSize}
              onChange={(e) => setMaxSize(e.target.value)}
              className="rounded-lg border border-[#ccc7e2] px-3 py-2"
            />
          </label>
        </div>

        <div className="grid gap-1.5 text-sm">
          <span className="font-semibold">Open roles to recruit</span>
          <div className="flex flex-wrap gap-1.5">
            {ROLES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => toggleOpenRole(r)}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold border ${
                  openRoles.includes(r)
                    ? 'bg-[#4f46e5] text-white border-[#4f46e5]'
                    : 'bg-white text-[#1e1b35] border-[#dad6ec]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {createTeam.isError && <p className="feedback text-sm">{createTeam.error.message}</p>}

        <button type="submit" className="primary justify-center" disabled={createTeam.isPending}>
          {createTeam.isPending ? 'Creating…' : 'Create team'}
        </button>
      </form>
    </div>
  );
}
