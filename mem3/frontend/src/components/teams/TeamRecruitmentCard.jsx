import { Users, Lock, Send } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge.jsx';

export function TeamRecruitmentCard({ team, onRequestJoin, disabled }) {
  const openSeats = Math.max(0, (team.maxSize || 0) - (team.currentSize || 0));
  const deadlinePassed =
    team.eventId?.teamLockDeadline && new Date() >= new Date(team.eventId.teamLockDeadline);
  const isLocked = team.isLocked || deadlinePassed;
  const canApply = team.isRecruiting && openSeats > 0 && !isLocked && !disabled;

  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-200">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{team.name}</h3>
            <p className="text-xs text-slate-500">
              {team.eventId?.title || 'Event'} • Captain: {team.captainId?.name || 'Unknown'}
            </p>
          </div>
          <StatusBadge
            status={isLocked ? 'locked' : 'open'}
            label={isLocked ? 'Locked' : `${openSeats} seat${openSeats === 1 ? '' : 's'} left`}
          />
        </div>

        <p className="mt-3 line-clamp-2 text-sm text-slate-600">
          {team.description || 'No team description provided.'}
        </p>

        {team.requiredSkills?.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {team.requiredSkills.map((skill) => (
              <span
                key={skill}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
              >
                {skill}
              </span>
            ))}
          </div>
        )}

        {team.lookingForRoles?.length > 0 && (
          <p className="mt-2 text-xs text-slate-500">
            Looking for: <span className="font-medium text-slate-700">{team.lookingForRoles.join(', ')}</span>
          </p>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Users className="h-4 w-4 text-slate-400" />
          {team.currentSize} / {team.maxSize} members
        </span>

        <button
          type="button"
          disabled={!canApply}
          onClick={() => onRequestJoin(team)}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            canApply
              ? 'bg-indigo-600 text-white hover:bg-indigo-700'
              : 'cursor-not-allowed bg-slate-100 text-slate-400'
          }`}
        >
          {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
          {isLocked ? 'Locked' : openSeats === 0 ? 'Full' : 'Request to Join'}
        </button>
      </div>
    </div>
  );
}
