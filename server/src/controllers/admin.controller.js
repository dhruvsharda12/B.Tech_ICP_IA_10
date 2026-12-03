import User from "../models/User.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const setOrganiserApproval = asyncHandler(async (req, res) => {
  const organiser = await User.findOneAndUpdate(
    { _id: req.params.id, role: "ORGANISER" },
    { $set: { organiserApproved: req.validated.body.approved } },
    { new: true }
  );
  if (!organiser) throw new ApiError(404, "ORGANISER_NOT_FOUND", "Organiser account not found");
  sendSuccess(res, {
    organiser: {
      id: organiser._id,
      name: organiser.name,
      email: organiser.email,
      username: organiser.username,
      organiserApproved: organiser.organiserApproved
    }
  }, organiser.organiserApproved ? "Organiser approved" : "Organiser approval revoked");
});
