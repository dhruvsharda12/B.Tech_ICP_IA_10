import { asyncHandler } from '../utils/asyncHandler.js';
import * as organiserService from '../services/organiser.service.js';

export const getEventStats = asyncHandler(async (req, res) => {
  const stats = await organiserService.getEventStats(req.params.eventId, req.user);
  res.json({ success: true, data: stats });
});

export const getEventTeams = asyncHandler(async (req, res) => {
  const teams = await organiserService.getEventTeams(req.params.eventId, req.user);
  res.json({ success: true, data: teams });
});

export const reviewTeamApproval = asyncHandler(async (req, res) => {
  const team = await organiserService.reviewTeamApproval(
    req.params.teamId,
    req.user,
    req.body
  );
  res.json({ success: true, data: team });
});

export const setEventTeamsLock = asyncHandler(async (req, res) => {
  const result = await organiserService.setEventTeamsLock(
    req.params.eventId,
    req.user,
    req.body
  );
  res.json({ success: true, data: result });
});

export const exportEventTeamsCsv = asyncHandler(async (req, res) => {
  const { filename, csv } = await organiserService.exportEventTeamsCsv(
    req.params.eventId,
    req.user
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
});
