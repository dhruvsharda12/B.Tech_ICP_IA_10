import test from "node:test";
import assert from "node:assert/strict";
import { calculateProfileCompleteness } from "../src/utils/profileCompleteness.js";

const completeProfile = {
  photoUrl: "https://cdn.example.test/photo.webp",
  headline: "Full-stack builder",
  skills: [{ skillId: "skill-1", level: 4 }],
  roles: ["BACKEND"],
  interests: ["AI"],
  availability: ["WEEKEND_DAY"],
  experienceLevel: 2,
  college: "GLA University",
  city: "Mathura",
  whatToBuild: "A campus collaboration platform"
};

test("complete profile receives 100 percent", () => {
  assert.equal(calculateProfileCompleteness(completeProfile), 100);
});

test("missing photo reduces completeness by one tenth", () => {
  const profile = { ...completeProfile, photoUrl: "" };
  assert.equal(calculateProfileCompleteness(profile), 90);
});

test("empty profile receives zero percent", () => {
  assert.equal(calculateProfileCompleteness({}), 0);
});
