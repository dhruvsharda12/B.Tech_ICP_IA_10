import { asyncHandler } from '../utils/asyncHandler.js';
import * as adminService from '../services/admin.service.js';

export const getPlatformAnalytics = asyncHandler(async (_req, res) => {
  const analytics = await adminService.getPlatformAnalytics();
  res.json({ success: true, data: analytics });
});

export const listAllTeams = asyncHandler(async (req, res) => {
  const teams = await adminService.listAllTeams(req.query);
  res.json({ success: true, data: teams });
});

export const forceLockTeam = asyncHandler(async (req, res) => {
  const team = await adminService.forceLockTeam(req.params.teamId, req.body);
  res.json({ success: true, data: team });
});

export const moderateTeam = asyncHandler(async (req, res) => {
  const team = await adminService.moderateTeam(req.params.teamId, req.body);
  res.json({ success: true, data: team });
});

export const removeMemberFromTeam = asyncHandler(async (req, res) => {
  const team = await adminService.removeMemberFromTeam(
    req.params.teamId,
    req.params.userId
  );
  res.json({ success: true, data: team });
});
