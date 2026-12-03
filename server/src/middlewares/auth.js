import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { env } from "../config/env.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new ApiError(401, "UNAUTHENTICATED", "Authentication required");

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch {
    throw new ApiError(401, "INVALID_TOKEN", "Access token is invalid or expired");
  }

  const user = await User.findById(payload.sub).select("+tokenVersion");
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Account no longer exists");
  if (user.isBanned) throw new ApiError(403, "ACCOUNT_BANNED", "This account is suspended");
  if (user.role === "ORGANISER" && !user.organiserApproved) throw new ApiError(403, "ORGANISER_PENDING", "Organiser account awaits admin approval");
  if (payload.tokenVersion !== user.tokenVersion) throw new ApiError(401, "SESSION_REVOKED", "This session has been logged out");
  req.user = user;
  next();
});

export const authorize = (...roles) => (req, res, next) => {
  if (!req.user) return next(new ApiError(401, "UNAUTHENTICATED", "Authentication required"));
  if (!roles.includes(req.user.role)) return next(new ApiError(403, "FORBIDDEN", "You do not have permission for this action"));
  next();
};
