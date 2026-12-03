import { useMemo, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useDemo } from '../contexts/DemoContext.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { ConfirmModal } from '../components/common/ConfirmModal.jsx';

export function JoinRequestsPage() {
  const {
    state,
    currentUser,
    approveJoinRequest,
    rejectJoinRequest,
    withdrawJoinRequest,
  } = useDemo();

  const [confirmState, setConfirmState] = useState({
    open: false,
    title: '',
    message: '',
    onConfirm: null,
  });

  const captainedTeamIds = useMemo(
    () =>
      state.teams
        .filter((t) => t.captainId === currentUser.id)
        .map((t) => t.id),
    [state.teams, currentUser.id]
  );

  const incomingRequests = state.joinRequests.filter((r) =>
    captainedTeamIds.includes(r.teamId)
  );
  const myRequests = state.joinRequests.filter(
    (r) => r.applicantId === currentUser.id
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Join Requests</h1>
        <p className="text-sm text-slate-600">
          Review incoming applications for teams you captain and track your own sent requests.
        </p>
      </div>

      {/* Incoming Requests for Captain */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          Incoming Requests ({incomingRequests.length})
        </h2>

        {incomingRequests.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <UserPlus className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm text-slate-500">
              No incoming join requests for teams you captain.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm">
            {incomingRequests.map((req) => {
              const applicant = state.users.find((u) => u.id === req.applicantId);
              const team = state.teams.find((t) => t.id === req.teamId);

              return (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {applicant?.name}
                      </span>
                      <span className="text-xs text-slate-500">
                        → {team?.name}
                      </span>
                      <StatusBadge status={req.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Skills: {applicant?.skills.join(', ')}
                      {req.proposedRole ? ` • Proposed Role: ${req.proposedRole}` : ''}
                    </p>
                    {req.message && (
                      <p className="mt-2 text-sm text-slate-600">&ldquo;{req.message}&rdquo;</p>
                    )}
                  </div>

                  {req.status === 'pending' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => approveJoinRequest(req.id)}
                        className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            title: 'Reject Join Request',
                            message: `Reject ${applicant?.name}'s request to join "${team?.name}"?`,
                            onConfirm: () => {
                              rejectJoinRequest(req.id);
                              setConfirmState((s) => ({ ...s, open: false }));
                            },
                          })
                        }
                        className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* My Sent Requests */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          My Sent Requests ({myRequests.length})
        </h2>

        {myRequests.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            You have not submitted any join requests yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm">
            {myRequests.map((req) => {
              const team = state.teams.find((t) => t.id === req.teamId);
              const event = state.events.find((e) => e.id === req.eventId);

              return (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-5"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{team?.name}</p>
                    <p className="text-xs text-slate-500">
                      {event?.title}
                      {req.proposedRole ? ` • Role: ${req.proposedRole}` : ''}
                    </p>
                    {req.message && (
                      <p className="mt-1 text-sm text-slate-600">{req.message}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={req.status} />
                    {req.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            title: 'Withdraw Request',
                            message: `Withdraw your join request to "${team?.name}"?`,
                            onConfirm: () => {
                              withdrawJoinRequest(req.id);
                              setConfirmState((s) => ({ ...s, open: false }));
                            },
                          })
                        }
                        className="text-xs font-medium text-rose-600 hover:underline"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel="Confirm"
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
