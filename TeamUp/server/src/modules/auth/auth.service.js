import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import jwt from 'jsonwebtoken';
import { ApiError } from '../../shared/errors/ApiError.js';

const scrypt = promisify(scryptCb);

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scrypt(password, salt, 64);
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const [, salt, hex] = storedHash.split(':');
  if (!salt || !hex) return false;
  const derived = await scrypt(password, salt, 64);
  const target = Buffer.from(hex, 'hex');
  if (derived.length !== target.length) return false;
  return timingSafeEqual(derived, target);
}

function slugifyUsername(name, email) {
  const base = (name || email.split('@')[0] || 'builder')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 18) || 'builder';
  const suffix = randomBytes(2).toString('hex');
  return `${base}_${suffix}`;
}

export function sanitizeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    displayName: user.displayName || user.name,
    email: user.email,
    role: user.role,
    isApproved: user.isApproved !== false,
    username: user.username,
    photoUrl: user.photoUrl ?? '',
    headline: user.headline ?? '',
    wantToBuild: user.wantToBuild ?? '',
    skills: user.skills ?? [],
    roles: user.roles ?? [],
    interests: user.interests ?? [],
    availability: user.availability ?? [],
    experienceLevel: user.experienceLevel ?? 2,
    college: user.college ?? '',
    city: user.city ?? '',
    links: user.links ?? { github: '', linkedin: '', portfolio: '' },
    completeness: user.completeness ?? 0,
    isBanned: Boolean(user.isBanned),
    createdAt: user.createdAt,
  };
}

export function createAuthService({ User, Profile, jwtSecret, jwtIssuer, jwtAudience }) {
  function signAccessToken(user) {
    const options = { algorithm: 'HS256', expiresIn: '7d' };
    if (jwtIssuer) options.issuer = jwtIssuer;
    if (jwtAudience) options.audience = jwtAudience;
    return jwt.sign({ sub: String(user._id), role: user.role, tokenVersion: user.tokenVersion ?? 0 }, jwtSecret, options);
  }

  async function register({ name, email, password, role = 'BUILDER', username }) {
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail }).lean();
    if (existing) {
      throw new ApiError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
    }

    const chosenUsername = (username ? username.trim().toLowerCase() : slugifyUsername(name, normalizedEmail))
      .replace(/[^a-z0-9_-]/g, '');
    const usernameTaken = await User.exists({ username: chosenUsername });
    const finalUsername = usernameTaken ? `${chosenUsername}_${randomBytes(2).toString('hex')}` : chosenUsername;

    const passwordHash = await hashPassword(password);
    // Organiser accounts require admin approval per PS 10; builders are active immediately.
    const isApproved = role === 'BUILDER';
    const user = await User.create({
      name: name.trim(),
      displayName: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role,
      isApproved,
      username: finalUsername,
      completeness: 10,
      lastActiveAt: new Date(),
    });

    await Profile.updateOne(
      { userId: user._id },
      { $set: { userId: user._id, displayName: user.name, headline: '', roles: [] } },
      { upsert: true },
    );

    return {
      user: sanitizeUser(user),
      accessToken: signAccessToken(user),
    };
  }

  async function login({ email, password }) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
    if (!user) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }
    if (user.isBanned) {
      throw new ApiError(403, 'ACCOUNT_BANNED', 'This account has been suspended');
    }

    user.lastActiveAt = new Date();
    await user.save();

    return {
      user: sanitizeUser(user),
      accessToken: signAccessToken(user),
    };
  }

  async function me(userId) {
    const user = await User.findById(userId).lean();
    if (!user) throw new ApiError(401, 'INVALID_ACCOUNT', 'Account unavailable');
    if (user.isBanned) throw new ApiError(403, 'ACCOUNT_BANNED', 'Account suspended');
    return sanitizeUser(user);
  }

  return { register, login, me, signAccessToken };
}
