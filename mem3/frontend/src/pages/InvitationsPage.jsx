import { useMemo, useState } from 'react';
import { Clock, Mail, Send } from 'lucide-react';
import { useDemo } from '../contexts/DemoContext.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { ConfirmModal } from '../components/common/ConfirmModal.jsx';

function formatExpiry(expiresAt) {
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return 'Expired (48h limit reached)';
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return `Expires in ${hours}h ${mins}m (48h window)`;
}

export function InvitationsPage() {
  const {
    state,
    currentUser,
    sendInvite,
    acceptInvite,
    declineInvite,
    cancelInvite,
  } = useDemo();

  const [tab, setTab] = useState('received');
  const [confirmState, setConfirmState] = useState({ open: false, title: '', message: '', onConfirm: null });

  const captainedTeams = useMemo(
    () => state.teams.filter((t) => t.captainId === currentUser.id),
    [state.teams, currentUser.id]
  );

  const [teamId, setTeamId] = useState(captainedTeams[0]?.id || '');
  const [inviteeId, setInviteeId] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');

  const receivedInvites = state.invites.filter((i) => i.inviteeId === currentUser.id);
  const sentInvites = state.invites.filter((i) => i.invitedBy === currentUser.id);

  const participantCandidates = state.users.filter(
    (u) => u.role === 'participant' && u.id !== currentUser.id
  );

  const handleSend = (e) => {
    e.preventDefault();
    setFormError('');
    try {
      const targetTeamId = teamId || captainedTeams[0]?.id;
      if (!targetTeamId) throw new Error('You must be a team captain to send invites.');
      if (!inviteeId) throw new Error('Please select a participant to invite.');
      sendInvite({ teamId: targetTeamId, inviteeId, message });
      setMessage('');
      setInviteeId('');
    } catch (err) {
      setFormError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Invitations</h1>
        <p className="text-sm text-slate-600">
          Manage received and sent team invitations. All invitations carry a 48-hour expiry window.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('received')}
          className={`border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            tab === 'received'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Received ({receivedInvites.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('sent')}
          className={`border-b-2 px-4 py-2.5 text-sm font-medium transition ${
            tab === 'sent'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Sent ({sentInvites.length})
        </button>
      </div>

      {tab === 'received' ? (
        receivedInvites.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <Mail className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm text-slate-500">No invitations received yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {receivedInvites.map((inv) => {
              const team = state.teams.find((t) => t.id === inv.teamId);
              const event = state.events.find((e) => e.id === inv.eventId);
              const sender = state.users.find((u) => u.id === inv.invitedBy);
              const isExpired =
                inv.status === 'expired' || new Date(inv.expiresAt).getTime() <= Date.now();

              return (
                <div
                  key={inv.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-slate-900">
                          {team?.name || 'Team'}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {event?.title} • Invited by {sender?.name}
                        </p>
                      </div>
                      <StatusBadge status={isExpired && inv.status === 'pending' ? 'expired' : inv.status} />
                    </div>

                    {inv.message && (
                      <p className="mt-3 text-sm text-slate-600">&ldquo;{inv.message}&rdquo;</p>
                    )}

                    <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-amber-500" />
                      {formatExpiry(inv.expiresAt)}
                    </p>
                  </div>

                  {inv.status === 'pending' && (
                    <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => acceptInvite(inv.id)}
                        className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            title: 'Decline Invitation',
                            message: `Decline invitation to join "${team?.name}"?`,
                            onConfirm: () => {
                              declineInvite(inv.id);
                              setConfirmState((s) => ({ ...s, open: false }));
                            },
                          })
                        }
                        className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-6">
          {captainedTeams.length > 0 && (
            <form
              onSubmit={handleSend}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h2 className="text-sm font-semibold text-slate-900">
                Send New 48-Hour Invitation
              </h2>
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <select
                  value={teamId || captainedTeams[0]?.id}
                  onChange={(e) => setTeamId(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {captainedTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <select
                  value={inviteeId}
                  onChange={(e) => setInviteeId(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select participant...</option>
                  {participantCandidates.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Optional message..."
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  <Send className="h-3.5 w-3.5" /> Send Invite
                </button>
              </div>
            </form>
          )}

          {sentInvites.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No sent invitations yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm">
              {sentInvites.map((inv) => {
                const team = state.teams.find((t) => t.id === inv.teamId);
                const invitee = state.users.find((u) => u.id === inv.inviteeId);
                return (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {invitee?.name} → {team?.name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5" />
                        {formatExpiry(inv.expiresAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={inv.status} />
                      {inv.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: 'Cancel Invitation',
                              message: `Cancel pending invitation to ${invitee?.name}?`,
                              onConfirm: () => {
                                cancelInvite(inv.id);
                                setConfirmState((s) => ({ ...s, open: false }));
                              },
                            })
                          }
                          className="text-xs font-medium text-rose-600 hover:underline"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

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
