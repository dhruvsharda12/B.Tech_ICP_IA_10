import mongoose from 'mongoose';
import { ACCOUNT_ROLES, TEAM_ROLES } from '../../shared/constants/index.js';

const { Schema } = mongoose;

const userSkillSchema = new Schema({
  skillId: { type: Schema.Types.ObjectId, ref: 'Skill' },
  name: { type: String, required: true, trim: true },
  level: { type: Number, min: 1, max: 5, required: true },
}, { _id: false });

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  displayName: { type: String, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ACCOUNT_ROLES, default: 'BUILDER' },
  isApproved: { type: Boolean, default: true },
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  photoUrl: { type: String, default: '' },
  headline: { type: String, default: '', maxlength: 160, trim: true },
  wantToBuild: { type: String, default: '', maxlength: 400, trim: true },
  skills: { type: [userSkillSchema], default: [] },
  roles: { type: [String], enum: TEAM_ROLES, default: [] },
  interests: { type: [String], default: [] },
  availability: { type: [String], default: [] },
  experienceLevel: { type: Number, min: 1, max: 4, default: 2 },
  college: { type: String, default: '', trim: true, maxlength: 120 },
  city: { type: String, default: '', trim: true, maxlength: 80 },
  links: {
    github: { type: String, default: '', trim: true },
    linkedin: { type: String, default: '', trim: true },
    portfolio: { type: String, default: '', trim: true },
  },
  completeness: { type: Number, min: 0, max: 100, default: 0 },
  profileVersion: { type: Number, default: 0 },
  tokenVersion: { type: Number, default: 0 },
  isBanned: { type: Boolean, default: false },
  lastActiveAt: { type: Date, default: Date.now },
  createdAt: { type: Date, default: Date.now, immutable: true },
});

userSchema.index({ role: 1, isBanned: 1 });
userSchema.index({ roles: 1 });

// Synced public-safe projection table read by Member 4's teamupDirectory.js
const profileSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true, unique: true },
  displayName: { type: String, required: true },
  headline: { type: String, default: '' },
  roles: { type: [String], default: [] },
}, { versionKey: false });

export function registerAuthModels(connection) {
  const User = connection.models.User ?? connection.model('User', userSchema, 'users');
  const Profile = connection.models.Profile ?? connection.model('Profile', profileSchema, 'profiles');
  return { User, Profile };
}
