import { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { loadDemoState, saveDemoState, resetDemoState } from '../data/demoStore.js';
import { useToast } from './ToastContext.jsx';

const DemoContext = createContext(null);

export function DemoProvider({ children }) {
  const [state, setState] = useState(() => loadDemoState());
  const { addToast } = useToast();

  const commit = useCallback((updater) => {
    setState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveDemoState(next);
      return next;
    });
  }, []);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) || state.users[0],
    [state.users, state.currentUserId]
  );

  const switchUser = useCallback(
    (userId) => {
      const target = state.users.find((u) => u.id === userId);
      commit((prev) => ({ ...prev, currentUserId: userId }));
      if (target) {
        addToast(`Switched demo profile to ${target.name} (${target.role})`, 'info');
      }
    },
    [state.users, commit, addToast]
  );

  const resetAllDemoData = useCallback(() => {
    const fresh = resetDemoState();
    setState(fresh);
    addToast('Demo data reset to initial state.', 'info');
  }, [addToast]);

  const createTeam = useCallback(
    ({ eventId, name, description, maxSize, requiredSkills, lookingForRoles, isRecruiting }) => {
      const trimmed = name.trim();
      if (trimmed.length < 2) {
        throw new Error('Team name must be at least 2 characters.');
      }
      const event = state.events.find((e) => e.id === eventId);
      if (!event) throw new Error('Please select a valid event.');
      if (maxSize < 1 || maxSize > event.maxTeamSize) {
        throw new Error(`Team capacity must be between 1 and ${event.maxTeamSize} for ${event.title}.`);
      }

      const alreadyInTeam = state.teams.some(
        (t) =>
          t.eventId === eventId &&
          t.moderationStatus !== 'suspended' &&
          t.memberIds.includes(currentUser.id)
      );
      if (alreadyInTeam) {
        throw new Error(`You are already in a team for ${event.title} (one team per event).`);
      }

      const duplicateName = state.teams.some(
        (t) =>
          t.eventId === eventId &&
          t.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (duplicateName) {
        throw new Error(`A team named "${trimmed}" already exists in ${event.title}.`);
      }

      const newTeam = {
        id: `t-${Date.now()}`,
        eventId,
        name: trimmed,
        description: description.trim(),
        captainId: currentUser.id,
        memberIds: [currentUser.id],
        maxSize: Number(maxSize),
        isRecruiting: Boolean(isRecruiting),
        requiredSkills,
        lookingForRoles,
        approvalStatus: 'pending',
        moderationStatus: 'active',
        createdAt: new Date().toISOString(),
      };

      commit((prev) => ({
        ...prev,
        teams: [newTeam, ...prev.teams],
      }));
      addToast(`Team "${trimmed}" created!`);
      return newTeam;
    },
    [state.events, state.teams, currentUser.id, commit, addToast]
  );

  const toggleTeamRecruiting = useCallback(
    (teamId) => {
      commit((prev) => ({
        ...prev,
        teams: prev.teams.map((t) =>
          t.id === teamId ? { ...t, isRecruiting: !t.isRecruiting } : t
        ),
      }));
      addToast('Recruitment status updated.');
    },
    [commit, addToast]
  );

  const transferCaptain = useCallback(
    (teamId, newCaptainId) => {
      commit((prev) => ({
        ...prev,
        teams: prev.teams.map((t) =>
          t.id === teamId ? { ...t, captainId: newCaptainId } : t
        ),
      }));
      const target = state.users.find((u) => u.id === newCaptainId);
      addToast(`Captaincy transferred to ${target?.name || 'teammate'}.`);
    },
    [commit, state.users, addToast]
  );

  const leaveTeam = useCallback(
    (teamId) => {
      const team = state.teams.find((t) => t.id === teamId);
      if (!team) return;
      if (team.captainId === currentUser.id && team.memberIds.length > 1) {
        addToast('Transfer captaincy to another member before leaving.', 'error');
        return;
      }

      commit((prev) => ({
        ...prev,
        teams: prev.teams
          .map((t) => {
            if (t.id !== teamId) return t;
            const remaining = t.memberIds.filter((id) => id !== currentUser.id);
            return remaining.length === 0 ? null : { ...t, memberIds: remaining };
          })
          .filter(Boolean),
      }));
      addToast(
        team.memberIds.length === 1
          ? `Team "${team.name}" disbanded as last member left.`
          : `You left "${team.name}".`
      );
    },
    [state.teams, currentUser.id, commit, addToast]
  );

  const sendInvite = useCallback(
    ({ teamId, inviteeId, message }) => {
      const team = state.teams.find((t) => t.id === teamId);
      if (!team) throw new Error('Select a valid team.');
      if (team.memberIds.length >= team.maxSize) {
        throw new Error('Team is already at full capacity.');
      }
      if (team.memberIds.includes(inviteeId)) {
        throw new Error('User is already a member of this team.');
      }
      const duplicate = state.invites.some(
        (i) => i.teamId === teamId && i.inviteeId === inviteeId && i.status === 'pending'
      );
      if (duplicate) {
        throw new Error('A pending invitation already exists for this user.');
      }

      const now = Date.now();
      const newInvite = {
        id: `inv-${now}`,
        teamId,
        eventId: team.eventId,
        invitedBy: currentUser.id,
        inviteeId,
        message: message.trim(),
        status: 'pending',
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
      };

      commit((prev) => ({
        ...prev,
        invites: [newInvite, ...prev.invites],
      }));
      addToast('Invitation sent (48-hour demo expiry).');
    },
    [state.teams, state.invites, currentUser.id, commit, addToast]
  );

  const acceptInvite = useCallback(
    (inviteId) => {
      const inv = state.invites.find((i) => i.id === inviteId);
      if (!inv) return;
      if (inv.status === 'expired' || new Date(inv.expiresAt).getTime() <= Date.now()) {
        commit((prev) => ({
          ...prev,
          invites: prev.invites.map((i) =>
            i.id === inviteId ? { ...i, status: 'expired' } : i
          ),
        }));
        addToast('Cannot accept: invitation has expired (48-hour limit).', 'error');
        return;
      }

      const team = state.teams.find((t) => t.id === inv.teamId);
      if (!team || team.memberIds.length >= team.maxSize) {
        addToast('Cannot accept: team is full or unavailable.', 'error');
        return;
      }

      const alreadyInEventTeam = state.teams.some(
        (t) =>
          t.eventId === inv.eventId &&
          t.moderationStatus !== 'suspended' &&
          t.memberIds.includes(currentUser.id)
      );
      if (alreadyInEventTeam) {
        addToast('You already belong to a team in this event.', 'error');
        return;
      }

      commit((prev) => ({
        ...prev,
        teams: prev.teams.map((t) =>
          t.id === inv.teamId
            ? { ...t, memberIds: [...t.memberIds, currentUser.id] }
            : t
        ),
        invites: prev.invites.map((i) =>
          i.id === inviteId ? { ...i, status: 'accepted' } : i
        ),
      }));
      addToast(`Joined "${team.name}"!`);
    },
    [state.invites, state.teams, currentUser.id, commit, addToast]
  );

  const declineInvite = useCallback(
    (inviteId) => {
      commit((prev) => ({
        ...prev,
        invites: prev.invites.map((i) =>
          i.id === inviteId ? { ...i, status: 'declined' } : i
        ),
      }));
      addToast('Invitation declined.', 'info');
    },
    [commit, addToast]
  );

  const cancelInvite = useCallback(
    (inviteId) => {
      commit((prev) => ({
        ...prev,
        invites: prev.invites.map((i) =>
          i.id === inviteId ? { ...i, status: 'cancelled' } : i
        ),
      }));
      addToast('Invitation cancelled.', 'info');
    },
    [commit, addToast]
  );

  const applyToTeam = useCallback(
    ({ teamId, proposedRole, message }) => {
      const team = state.teams.find((t) => t.id === teamId);
      if (!team) throw new Error('Team not found.');
      if (!team.isRecruiting || team.memberIds.length >= team.maxSize) {
        throw new Error('This team is not accepting new requests.');
      }
      const alreadyInEventTeam = state.teams.some(
        (t) =>
          t.eventId === team.eventId &&
          t.moderationStatus !== 'suspended' &&
          t.memberIds.includes(currentUser.id)
      );
      if (alreadyInEventTeam) {
        throw new Error('You already belong to a team in this event.');
      }
      const duplicate = state.joinRequests.some(
        (r) =>
          r.teamId === teamId &&
          r.applicantId === currentUser.id &&
          r.status === 'pending'
      );
      if (duplicate) {
        throw new Error('You already have a pending join request for this team.');
      }

      const req = {
        id: `jr-${Date.now()}`,
        teamId,
        eventId: team.eventId,
        applicantId: currentUser.id,
        proposedRole: proposedRole.trim(),
        message: message.trim(),
        status: 'pending',
        createdAt: new Date().toISOString(),
      };

      commit((prev) => ({
        ...prev,
        joinRequests: [req, ...prev.joinRequests],
      }));
      addToast(`Join request sent to "${team.name}".`);
    },
    [state.teams, state.joinRequests, currentUser.id, commit, addToast]
  );

  const approveJoinRequest = useCallback(
    (requestId) => {
      const req = state.joinRequests.find((r) => r.id === requestId);
      if (!req) return;
      const team = state.teams.find((t) => t.id === req.teamId);
      if (!team || team.memberIds.length >= team.maxSize) {
        addToast('Team is already at full capacity.', 'error');
        return;
      }
      const alreadyInEventTeam = state.teams.some(
        (t) =>
          t.eventId === req.eventId &&
          t.moderationStatus !== 'suspended' &&
          t.memberIds.includes(req.applicantId)
      );
      if (alreadyInEventTeam) {
        addToast('Applicant already joined another team in this event.', 'error');
        return;
      }

      commit((prev) => ({
        ...prev,
        teams: prev.teams.map((t) =>
          t.id === req.teamId
            ? { ...t, memberIds: [...t.memberIds, req.applicantId] }
            : t
        ),
        joinRequests: prev.joinRequests.map((r) =>
          r.id === requestId ? { ...r, status: 'approved' } : r
        ),
      }));
      addToast('Join request approved! Member added to team.');
    },
    [state.joinRequests, state.teams, commit, addToast]
  );

  const rejectJoinRequest = useCallback(
    (requestId) => {
      commit((prev) => ({
        ...prev,
        joinRequests: prev.joinRequests.map((r) =>
          r.id === requestId ? { ...r, status: 'rejected' } : r
        ),
      }));
      addToast('Join request rejected.', 'info');
    },
    [commit, addToast]
  );

  const withdrawJoinRequest = useCallback(
    (requestId) => {
      commit((prev) => ({
        ...prev,
        joinRequests: prev.joinRequests.map((r) =>
          r.id === requestId ? { ...r, status: 'withdrawn' } : r
        ),
      }));
      addToast('Join request withdrawn.', 'info');
    },
    [commit, addToast]
  );

  const moderateTeamAction = useCallback(
    (teamId, action) => {
      commit((prev) => ({
        ...prev,
        teams: prev.teams.map((t) => {
          if (t.id !== teamId) return t;
          if (action === 'approve') {
            return { ...t, approvalStatus: 'approved', moderationStatus: 'active' };
          }
          if (action === 'reject') {
            return { ...t, approvalStatus: 'rejected' };
          }
          if (action === 'suspend') {
            return { ...t, moderationStatus: 'suspended', isRecruiting: false };
          }
          if (action === 'restore') {
            return { ...t, moderationStatus: 'active' };
          }
          return t;
        }),
      }));
      addToast(`Team status updated (${action}).`);
    },
    [commit, addToast]
  );

  return (
    <DemoContext.Provider
      value={{
        state,
        currentUser,
        switchUser,
        resetAllDemoData,
        createTeam,
        toggleTeamRecruiting,
        transferCaptain,
        leaveTeam,
        sendInvite,
        acceptInvite,
        declineInvite,
        cancelInvite,
        applyToTeam,
        approveJoinRequest,
        rejectJoinRequest,
        withdrawJoinRequest,
        moderateTeamAction,
      }}
    >
      {children}
    </DemoContext.Provider>
  );
}

export function useDemo() {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error('useDemo must be used within DemoProvider');
  return ctx;
}
