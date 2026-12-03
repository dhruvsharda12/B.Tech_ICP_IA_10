export const TEAM_APPROVAL_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
});

export const TEAM_MODERATION_STATUS = Object.freeze({
  ACTIVE: 'active',
  FLAGGED: 'flagged',
  DISBANDED: 'disbanded',
});

export const MEMBERSHIP_ROLE = Object.freeze({
  CAPTAIN: 'captain',
  MEMBER: 'member',
});

export const MEMBERSHIP_STATUS = Object.freeze({
  ACTIVE: 'active',
  LEFT: 'left',
  REMOVED: 'removed',
});

export const INVITE_STATUS = Object.freeze({
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  DECLINED: 'declined',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
});

export const JOIN_REQUEST_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  WITHDRAWN: 'withdrawn',
});

// Invitations expire exactly 48 hours after creation
export const INVITE_EXPIRY_HOURS = 48;
export const INVITE_EXPIRY_MS = INVITE_EXPIRY_HOURS * 60 * 60 * 1000;
