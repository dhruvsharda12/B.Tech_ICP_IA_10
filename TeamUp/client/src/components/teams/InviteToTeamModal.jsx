import { useState } from 'react';
import { useMyTeams, useSendInvite } from '../../features/teams/queries.js';
import { useSession } from '../../store/session.js';

const ROLES = ['FRONTEND', 'BACKEND', 'FULLSTACK', 'ML', 'DESIGN', 'MOBILE', 'DEVOPS', 'PITCH/PM'];

function TeamInviteForm({ team, targetUserId, onClose }) {
  const [role, setRole] = useState(team.openRoles?.[0] ?? 'FULLSTACK');
  const sendInvite = useSendInvite(team.id);

  function submit(e) {
    e.preventDefault();
    sendInvite.mutate({ userId: targetUserId, role }, { onSuccess: onClose });
  }

  return (
    <form onSubmit={submit} className="grid gap-3 pt-3 border-t border-[#e9e7f2]">
      <div className="text-sm">
        <strong>{team.name}</strong> ({team.members.length}/{team.maxSize} members)
      </div>
      <label className="grid gap-1 text-sm">
        <span>Role for invitee</span>
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </label>
      {sendInvite.isError && <p className="feedback text-xs">{sendInvite.error.message}</p>}
      <button type="submit" className="primary justify-center" disabled={sendInvite.isPending}>
        {sendInvite.isPending ? 'Sending invite…' : 'Send team invite'}
      </button>
    </form>
  );
}

export default function InviteToTeamModal({ target, onClose }) {
  const me = useSession((s) => s.user);
  const teamsQuery = useMyTeams();
  const captainTeams = (teamsQuery.data?.items ?? []).filter(
    (t) => t.captainId === me?.id && t.status === 'OPEN',
  );

  if (!target) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e1b35]/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#e9e7f2] p-5 grid gap-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">Invite {target.displayName ?? 'teammate'}</h2>
          <button type="button" className="secondary text-sm" onClick={onClose}>Close</button>
        </div>

        {teamsQuery.isLoading && <p className="muted text-sm">Loading your teams…</p>}
        {!teamsQuery.isLoading && !captainTeams.length && (
          <p className="muted text-sm">
            You do not captain an open team right now. Create a team from an event page first.
          </p>
        )}
        {captainTeams.map((team) => (
          <TeamInviteForm key={team.id} team={team} targetUserId={target.userId} onClose={onClose} />
        ))}
      </div>
    </div>
  );
}
