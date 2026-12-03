import Skill from "../models/Skill.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const listSkills = asyncHandler(async (req, res) => {
  const { category, search } = req.query;
  const filter = {};
  if (category) filter.category = category;
  if (search) filter.$or = [
    { name: { $regex: search, $options: "i" } },
    { aliases: { $regex: search, $options: "i" } }
  ];
  const items = await Skill.find(filter).sort({ category: 1, name: 1 }).limit(200).lean();
  sendSuccess(res, { items });
});
