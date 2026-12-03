import { asyncHandler } from '../utils/asyncHandler.js';
import * as teamService from '../services/team.service.js';
import { UserModel } from '../models/external/User.stub.js';

export const createTeam = asyncHandler(async (req, res) => {
  const result = await teamService.createTeam({
    userId: req.user.id,
    ...req.body,
  });
  res.status(201).json({ success: true, data: result });
});

export const listTeams = asyncHandler(async (req, res) => {
  const teams = await teamService.listTeams(req.query);
  res.json({ success: true, data: teams });
});

export const getMyTeams = asyncHandler(async (req, res) => {
  const memberships = await teamService.getMyTeams(req.user.id);
  res.json({ success: true, data: memberships });
});

export const getTeamById = asyncHandler(async (req, res) => {
  const team = await teamService.getTeamById(req.params.teamId);
  res.json({ success: true, data: team });
});

export const updateTeam = asyncHandler(async (req, res) => {
  const team = await teamService.updateTeam(req.params.teamId, req.user.id, req.body);
  res.json({ success: true, data: team });
});

export const transferCaptaincy = asyncHandler(async (req, res) => {
  const team = await teamService.transferCaptaincy(
    req.params.teamId,
    req.user.id,
    req.body.newCaptainId
  );
  res.json({ success: true, data: team });
});

export const leaveTeam = asyncHandler(async (req, res) => {
  const result = await teamService.leaveTeam(req.params.teamId, req.user.id);
  res.json({ success: true, data: result });
});

export const disbandTeam = asyncHandler(async (req, res) => {
  const team = await teamService.disbandTeam(req.params.teamId, req.user);
  res.json({ success: true, data: team });
});

export const listEvents = asyncHandler(async (_req, res) => {
  const events = await teamService.listEvents();
  res.json({ success: true, data: events });
});

export const listParticipants = asyncHandler(async (_req, res) => {
  const users = await UserModel.find({ role: 'participant' })
    .select('name email skills')
    .sort({ name: 1 })
    .lean();
  res.json({ success: true, data: users });
});
