import Skill from "../models/Skill.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const listSkills = asyncHandler(async (req, res) => {
  const { category, search } = req.query;
  const filter = {};
  if (category) filter.category = String(category).slice(0, 60);
  if (search) {
    const safeSearch = escapeRegex(String(search).slice(0, 80));
    filter.$or = [
      { name: { $regex: safeSearch, $options: "i" } },
      { aliases: { $regex: safeSearch, $options: "i" } }
    ];
  }
  const items = await Skill.find(filter).sort({ category: 1, name: 1 }).limit(200).lean();
  sendSuccess(res, { items });
});
