import { uploadProfilePhoto } from '../../config/cloudinary.js';
import { ApiError } from '../../shared/errors/ApiError.js';
import { sanitizeUser } from '../auth/auth.service.js';
import { filterLanguage } from '../safety/contentPolicy.js';

export function computeCompleteness(profile) {
  let score = 10; // Base account created
  if (profile.headline?.trim().length >= 6) score += 15;
  if (Array.isArray(profile.roles) && profile.roles.length >= 1) score += 20;
  if (Array.isArray(profile.skills) && profile.skills.length >= 2) score += 25;
  else if (Array.isArray(profile.skills) && profile.skills.length === 1) score += 12;
  if (Array.isArray(profile.availability) && profile.availability.length >= 1) score += 10;
  if (Array.isArray(profile.interests) && profile.interests.length >= 1) score += 10;
  if (profile.college?.trim() || profile.city?.trim()) score += 5;
  if (profile.wantToBuild?.trim() || profile.links?.github || profile.links?.linkedin) score += 5;
  return Math.min(100, score);
}

export function createProfileService({ User, Profile, Skill, Match, safety }) {
  async function getMe(userId) {
    const user = await User.findById(userId).lean();
    if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'Profile not found');
    return sanitizeUser(user);
  }

  async function updateMe(userId, input) {
    const user = await User.findById(userId);
    if (!user) throw new ApiError(404, 'USER_NOT_FOUND', 'Profile not found');

    if (input.name !== undefined) {
      user.name = input.name;
      user.displayName = input.name;
    }
    if (input.headline !== undefined) user.headline = filterLanguage(input.headline);
    if (input.wantToBuild !== undefined) user.wantToBuild = filterLanguage(input.wantToBuild);
    if (input.photoUrl !== undefined) user.photoUrl = input.photoUrl;
    if (input.skills !== undefined) user.skills = input.skills;
    if (input.roles !== undefined) user.roles = [...new Set(input.roles)];
    if (input.interests !== undefined) user.interests = [...new Set(input.interests)];
    if (input.availability !== undefined) user.availability = [...new Set(input.availability)];
    if (input.experienceLevel !== undefined) user.experienceLevel = input.experienceLevel;
    if (input.college !== undefined) user.college = input.college;
    if (input.city !== undefined) user.city = input.city;
    if (input.links !== undefined) {
      user.links = {
        github: input.links.github ?? user.links?.github ?? '',
        linkedin: input.links.linkedin ?? user.links?.linkedin ?? '',
        portfolio: input.links.portfolio ?? user.links?.portfolio ?? '',
      };
    }

    user.completeness = computeCompleteness(user);
    user.profileVersion = (user.profileVersion ?? 0) + 1;
    user.lastActiveAt = new Date();
    await user.save();

    await Profile.updateOne(
      { userId: user._id },
      {
        $set: {
          userId: user._id,
          displayName: user.displayName || user.name,
          headline: user.headline ?? '',
          roles: user.roles ?? [],
        },
      },
      { upsert: true },
    );

    return sanitizeUser(user);
  }

  async function uploadAvatar(userId, imagePayload) {
    const uploaded = await uploadProfilePhoto(imagePayload);
    const updated = await updateMe(userId, { photoUrl: uploaded.url });
    return { photoUrl: updated.photoUrl, provider: uploaded.provider, user: updated };
  }

  async function getPublicProfile(usernameOrId, viewerId) {
    const isObjectId = /^[a-f\d]{24}$/i.test(usernameOrId);
    const filter = isObjectId ? { _id: usernameOrId } : { username: usernameOrId.toLowerCase() };
    const target = await User.findOne(filter).lean();
    if (!target || target.isBanned) {
      throw new ApiError(404, 'PROFILE_UNAVAILABLE', 'Profile unavailable');
    }

    const targetId = String(target._id);
    if (viewerId && viewerId !== targetId && safety?.isBlocked) {
      const blocked = await safety.isBlocked(viewerId, targetId);
      if (blocked) throw new ApiError(404, 'PROFILE_UNAVAILABLE', 'Profile unavailable');
    }

    const isSelf = viewerId === targetId;
    const isMatched = Boolean(
      viewerId && !isSelf && Match && await Match.exists({ participants: { $all: [viewerId, targetId] } }),
    );
    const revealContacts = isSelf || isMatched;

    return {
      id: targetId,
      name: target.name,
      displayName: target.displayName || target.name,
      username: target.username,
      role: target.role,
      photoUrl: target.photoUrl ?? '',
      headline: filterLanguage(target.headline ?? ''),
      wantToBuild: filterLanguage(target.wantToBuild ?? ''),
      skills: target.skills ?? [],
      roles: target.roles ?? [],
      interests: target.interests ?? [],
      availability: target.availability ?? [],
      experienceLevel: target.experienceLevel ?? 2,
      college: target.college ?? '',
      city: target.city ?? '',
      completeness: target.completeness ?? 0,
      matched: isMatched,
      links: revealContacts ? (target.links ?? {}) : null,
      email: revealContacts ? target.email : null,
    };
  }

  async function importGithubSkills(githubUsername) {
    const cleanHandle = githubUsername.trim().replace(/^@/, '');
    if (!/^[a-zA-Z0-9-]{1,39}$/.test(cleanHandle)) {
      throw new ApiError(400, 'INVALID_GITHUB_USERNAME', 'Enter a valid GitHub username');
    }

    const response = await fetch(
      `https://api.github.com/users/${encodeURIComponent(cleanHandle)}/repos?sort=updated&per_page=20`,
      { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'TeamUp-App' } },
    );
    if (response.status === 404) {
      throw new ApiError(404, 'GITHUB_USER_NOT_FOUND', 'GitHub user not found');
    }
    if (!response.ok) {
      throw new ApiError(502, 'GITHUB_UNAVAILABLE', 'Could not fetch GitHub repositories right now');
    }

    const repos = await response.json();
    const counts = new Map();
    for (const repo of Array.isArray(repos) ? repos : []) {
      if (repo?.language) counts.set(repo.language, (counts.get(repo.language) ?? 0) + 1);
    }

    const taxonomy = await Skill.find().lean();
    const suggestions = [];
    for (const [language, repoCount] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
      const lower = language.toLowerCase();
      const matched = taxonomy.find((s) =>
        s.name.toLowerCase() === lower || (s.aliases ?? []).some((a) => a.toLowerCase() === lower));
      suggestions.push({
        skillId: matched ? String(matched._id) : undefined,
        name: matched ? matched.name : language,
        level: Math.min(5, Math.max(2, repoCount + 1)),
        repos: repoCount,
      });
    }
    return { username: cleanHandle, suggestions: suggestions.slice(0, 8) };
  }

  return { getMe, updateMe, uploadAvatar, getPublicProfile, importGithubSkills };
}
