import { ApiError } from '../../shared/errors/ApiError.js';

export function createSafetyService({ directory, repository, revokePair, invalidateDecks, reportError }) {
  async function checkTarget(actorId, targetId) {
    if (actorId === targetId) throw new ApiError(400, 'SELF_TARGET', 'Choose another user');
    if (!(await directory.findAccount(targetId))) {
      throw new ApiError(404, 'ACCOUNT_NOT_FOUND', 'Account unavailable');
    }
  }

  const receipt = (row) => ({ id: String(row._id), status: row.status, createdAt: row.createdAt });

  async function report(actorId, { reportedId, reason, details, clientId }) {
    if (clientId) {
      const prior = await repository.findReport(actorId, clientId);
      if (prior) return receipt(prior);
    }
    await repository.limit('report:' + actorId, 5, 60 * 60 * 1000);
    await checkTarget(actorId, reportedId);
    const row = await repository.createReport({ reporterId: actorId, reportedId, reason, details, clientId });
    return receipt(row);
  }

  async function block(actorId, { blockedId }) {
    await repository.limit('block:' + actorId, 20, 60 * 1000);
    await checkTarget(actorId, blockedId);
    await repository.blockPair(actorId, blockedId);
    await revokePair(actorId, blockedId);
    if (invalidateDecks) {
      try {
        await invalidateDecks({ userId: actorId, targetUserId: blockedId });
      } catch (error) {
        reportError(error);
      }
    }
    return { blocked: true };
  }

  return { report, block };
}
