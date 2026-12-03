import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { env } from "../config/env.js";
import { ApiError } from "../utils/apiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";

const createAccessToken = (user) => jwt.sign(
  { sub: user._id.toString(), role: user.role, tokenVersion: user.tokenVersion || 0 },
  env.JWT_SECRET,
  { expiresIn: env.JWT_EXPIRES_IN }
);

export const register = asyncHandler(async (req, res) => {
  const { name, email, username, password } = req.validated.body;
  const existing = await User.findOne({ $or: [{ email: email.toLowerCase() }, { username: username.toLowerCase() }] });
  if (existing) throw new ApiError(409, "ACCOUNT_EXISTS", "Email or username is already registered");
  const passwordHash = await User.hashPassword(password);
  const user = await User.create({ name, email, username, passwordHash, role: "BUILDER", organiserApproved: false });
  sendSuccess(res, { user, accessToken: createAccessToken(user) }, "Account created", 201);
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validated.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordHash +tokenVersion");
  if (!user || !(await user.comparePassword(password))) throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  if (user.isBanned) throw new ApiError(403, "ACCOUNT_BANNED", "This account is suspended");
  if (user.role === "ORGANISER" && !user.organiserApproved) throw new ApiError(403, "ORGANISER_PENDING", "Organiser account awaits admin approval");
  sendSuccess(res, { user, accessToken: createAccessToken(user) }, "Login successful");
});

export const logout = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  sendSuccess(res, null, "Logged out successfully");
});

export const me = asyncHandler(async (req, res) => sendSuccess(res, { user: req.user }));
