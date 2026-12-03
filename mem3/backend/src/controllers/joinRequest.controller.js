import { asyncHandler } from '../utils/asyncHandler.js';
import * as joinRequestService from '../services/joinRequest.service.js';

export const createJoinRequest = asyncHandler(async (req, res) => {
  const request = await joinRequestService.createJoinRequest({
    teamId: req.body.teamId,
    applicantId: req.user.id,
    message: req.body.message,
    proposedRole: req.body.proposedRole,
  });
  res.status(201).json({ success: true, data: request });
});

export const listMyJoinRequests = asyncHandler(async (req, res) => {
  const requests = await joinRequestService.listMyJoinRequests(req.user.id);
  res.json({ success: true, data: requests });
});

export const listTeamJoinRequests = asyncHandler(async (req, res) => {
  const requests = await joinRequestService.listTeamJoinRequests(
    req.params.teamId,
    req.user.id
  );
  res.json({ success: true, data: requests });
});

export const approveJoinRequest = asyncHandler(async (req, res) => {
  const result = await joinRequestService.approveJoinRequest(
    req.params.requestId,
    req.user.id
  );
  res.json({ success: true, data: result });
});

export const rejectJoinRequest = asyncHandler(async (req, res) => {
  const request = await joinRequestService.rejectJoinRequest(
    req.params.requestId,
    req.user.id
  );
  res.json({ success: true, data: request });
});

export const withdrawJoinRequest = asyncHandler(async (req, res) => {
  const request = await joinRequestService.withdrawJoinRequest(
    req.params.requestId,
    req.user.id
  );
  res.json({ success: true, data: request });
});
