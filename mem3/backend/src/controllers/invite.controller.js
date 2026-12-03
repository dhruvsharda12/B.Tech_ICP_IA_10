import { asyncHandler } from '../utils/asyncHandler.js';
import * as inviteService from '../services/invite.service.js';

export const sendInvite = asyncHandler(async (req, res) => {
  const invite = await inviteService.sendInvite({
    teamId: req.body.teamId,
    captainId: req.user.id,
    inviteeId: req.body.inviteeId,
    message: req.body.message,
  });
  res.status(201).json({ success: true, data: invite });
});

export const listIncomingInvites = asyncHandler(async (req, res) => {
  const invites = await inviteService.listIncomingInvites(req.user.id);
  res.json({ success: true, data: invites });
});

export const listTeamInvites = asyncHandler(async (req, res) => {
  const invites = await inviteService.listTeamInvites(req.params.teamId, req.user.id);
  res.json({ success: true, data: invites });
});

export const acceptInvite = asyncHandler(async (req, res) => {
  const result = await inviteService.acceptInvite(req.params.inviteId, req.user.id);
  res.json({ success: true, data: result });
});

export const declineInvite = asyncHandler(async (req, res) => {
  const invite = await inviteService.declineInvite(req.params.inviteId, req.user.id);
  res.json({ success: true, data: invite });
});

export const cancelInvite = asyncHandler(async (req, res) => {
  const invite = await inviteService.cancelInvite(req.params.inviteId, req.user.id);
  res.json({ success: true, data: invite });
});
