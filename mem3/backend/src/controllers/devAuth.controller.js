import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { UserModel } from '../models/external/User.stub.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function assertDevAuthAllowed() {
  if (env.NODE_ENV === 'production' || !env.ENABLE_DEV_AUTH) {
    throw new ApiError(403, 'Development authentication is disabled.');
  }
}

export const listDevUsers = asyncHandler(async (_req, res) => {
  assertDevAuthAllowed();
  const users = await UserModel.find({}).select('name email role skills').lean();
  res.json({ success: true, data: users });
});

export const devLogin = asyncHandler(async (req, res) => {
  assertDevAuthAllowed();
  const { userId, email } = req.body || {};

  if (!userId && !email) {
    throw new ApiError(400, 'Provide userId or email for development login.');
  }

  const query = userId ? { _id: userId } : { email: String(email).toLowerCase() };
  const user = await UserModel.findOne(query).lean();

  if (!user) {
    throw new ApiError(404, 'Development user not found.');
  }

  const token = jwt.sign(
    {
      id: String(user._id),
      role: user.role,
      email: user.email,
      name: user.name,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );

  res.json({
    success: true,
    data: {
      token,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        skills: user.skills || [],
      },
    },
  });
});
