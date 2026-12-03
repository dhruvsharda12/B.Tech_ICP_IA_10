import { ApiError } from '../../shared/errors/ApiError.js';
import { sanitizeUser } from '../auth/auth.service.js';

export function createAdminService({ Report, User, Skill }) {
  async function listReports({ status, page = 1, limit = 20 } = {}) {
    const filter = {};
    if (status) filter.status = status;
    const skip = (page - 1) * limit;

    const [rows, total] = await Promise.all([
      Report.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Report.countDocuments(filter),
    ]);

    const userIds = [...new Set(rows.flatMap((r) => [r.reporterId, r.reportedId]))];
    const users = userIds.length
      ? await User.find({ _id: { $in: userIds } }).select('_id name displayName email username isBanned role').lean()
      : [];
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    const items = rows.map((row) => {
      const reporter = userMap.get(String(row.reporterId));
      const reported = userMap.get(String(row.reportedId));
      return {
        id: String(row._id),
        reason: row.reason,
        details: row.details ?? '',
        status: row.status,
        createdAt: row.createdAt,
        reporter: reporter
          ? { id: String(reporter._id), displayName: reporter.displayName || reporter.name, email: reporter.email }
          : { id: String(row.reporterId), displayName: 'Unknown', email: '' },
        reported: reported
          ? {
            id: String(reported._id),
            displayName: reported.displayName || reported.name,
            email: reported.email,
            isBanned: Boolean(reported.isBanned),
          }
          : { id: String(row.reportedId), displayName: 'Unknown', email: '', isBanned: false },
      };
    });

    return { items, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  async function updateReport(reportId, { status, banReported = false }) {
    const report = await Report.findByIdAndUpdate(
      reportId,
      { $set: { status } },
      { new: true },
    ).lean();
    if (!report) throw new ApiError(404, 'REPORT_NOT_FOUND', 'Report not found');

    if (banReported) {
      await User.updateOne({ _id: report.reportedId }, { $set: { isBanned: true } });
    }

    return {
      id: String(report._id),
      status: report.status,
      reportedId: String(report.reportedId),
      banApplied: Boolean(banReported),
    };
  }

  async function listUsers({ role, search = '', page = 1, limit = 20 } = {}) {
    const filter = {};
    if (role) filter.role = role;
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { email: regex }, { username: regex }];
    }
    const skip = (page - 1) * limit;
    const [rows, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    return {
      items: rows.map(sanitizeUser),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async function updateUser(userId, actorId, { isBanned, isApproved }) {
    if (userId === actorId && isBanned === true) {
      throw new ApiError(400, 'CANNOT_BAN_SELF', 'You cannot ban your own admin account');
    }
    const update = {};
    if (typeof isBanned === 'boolean') update.isBanned = isBanned;
    if (typeof isApproved === 'boolean') update.isApproved = isApproved;

    const user = await User.findByIdAndUpdate(userId, { $set: update }, { new: true }).lean();
    if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
    return sanitizeUser(user);
  }

  async function createSkill({ name, category, aliases = [] }) {
    const skill = await Skill.create({ name: name.trim(), category: category.trim(), aliases });
    return { id: String(skill._id), name: skill.name, category: skill.category, aliases: skill.aliases };
  }

  async function updateSkill(skillId, input) {
    const skill = await Skill.findByIdAndUpdate(skillId, { $set: input }, { new: true }).lean();
    if (!skill) throw new ApiError(404, 'SKILL_NOT_FOUND', 'Skill not found');
    return { id: String(skill._id), name: skill.name, category: skill.category, aliases: skill.aliases };
  }

  async function deleteSkill(skillId) {
    const deleted = await Skill.findByIdAndDelete(skillId).lean();
    if (!deleted) throw new ApiError(404, 'SKILL_NOT_FOUND', 'Skill not found');
    return { deleted: true, id: skillId };
  }

  return { listReports, updateReport, listUsers, updateUser, createSkill, updateSkill, deleteSkill };
}
