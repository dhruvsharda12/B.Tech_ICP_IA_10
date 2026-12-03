import User from "../models/User.js";
import Skill from "../models/Skill.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { calculateProfileCompleteness } from "../utils/profileCompleteness.js";

export const getMyProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate("skills.skillId", "name category aliases");
  sendSuccess(res, { profile: user });
});

export const updateMyProfile = asyncHandler(async (req, res) => {
  const updates = req.validated.body;
  if (updates.skills) {
    const ids = updates.skills.map((entry) => entry.skillId);
    const validCount = await Skill.countDocuments({ _id: { $in: ids } });
    if (validCount !== new Set(ids).size) throw new ApiError(400, "INVALID_SKILL", "One or more selected skills do not exist");
  }

  const user = await User.findById(req.user._id);
  if (!user) throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  Object.assign(user, updates);
  user.completeness = calculateProfileCompleteness(user);
  await user.save();
  await user.populate("skills.skillId", "name category aliases");
  sendSuccess(res, { profile: user }, "Profile updated");
});

export const getPublicProfile = asyncHandler(async (req, res) => {
  const user = await User.findOne({ username: req.params.username.toLowerCase(), isBanned: false })
    .select("name username photoUrl headline skills roles interests availability experienceLevel college city whatToBuild completeness createdAt")
    .populate("skills.skillId", "name category");
  if (!user) throw new ApiError(404, "PROFILE_NOT_FOUND", "Profile not found");
  // Contact links are deliberately omitted. Matching module can add an authorized mutual-match reveal later.
  sendSuccess(res, { profile: user });
});
