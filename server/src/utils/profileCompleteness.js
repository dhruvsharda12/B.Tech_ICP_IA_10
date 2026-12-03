const hasText = (value) => typeof value === "string" && value.trim().length > 0;

export function calculateProfileCompleteness(profile) {
  const checks = [
    hasText(profile.photoUrl),
    hasText(profile.headline),
    Array.isArray(profile.skills) && profile.skills.length > 0,
    Array.isArray(profile.roles) && profile.roles.length > 0,
    Array.isArray(profile.interests) && profile.interests.length > 0,
    Array.isArray(profile.availability) && profile.availability.length > 0,
    Number.isInteger(profile.experienceLevel),
    hasText(profile.college),
    hasText(profile.city),
    hasText(profile.whatToBuild)
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}
