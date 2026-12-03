import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { env } from "../config/env.js";

const skillEntrySchema = new mongoose.Schema({
  skillId: { type: mongoose.Schema.Types.ObjectId, ref: "Skill", required: true },
  level: { type: Number, min: 1, max: 5, required: true }
}, { _id: false });

const linksSchema = new mongoose.Schema({
  github: { type: String, trim: true, default: "" },
  linkedin: { type: String, trim: true, default: "" },
  portfolio: { type: String, trim: true, default: "" }
}, { _id: false });

const roleOptions = ["FRONTEND", "BACKEND", "FULLSTACK", "ML", "DESIGN", "MOBILE", "DEVOPS", "PITCH/PM"];
const availabilityOptions = ["WEEKDAY_MORNING", "WEEKDAY_EVE", "WEEKEND_DAY", "WEEKEND_EVE"];

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  username: { type: String, required: true, unique: true, lowercase: true, trim: true, minlength: 3, maxlength: 30 },
  role: { type: String, enum: ["BUILDER", "ORGANISER", "ADMIN"], default: "BUILDER", required: true },
  photoUrl: { type: String, default: "" },
  headline: { type: String, maxlength: 140, default: "" },
  skills: { type: [skillEntrySchema], default: [] },
  roles: { type: [{ type: String, enum: roleOptions }], default: [] },
  interests: { type: [String], default: [] },
  availability: { type: [{ type: String, enum: availabilityOptions }], default: [] },
  experienceLevel: { type: Number, min: 1, max: 4, default: 1 },
  college: { type: String, trim: true, default: "" },
  city: { type: String, trim: true, default: "" },
  links: { type: linksSchema, default: () => ({}) },
  whatToBuild: { type: String, maxlength: 500, default: "" },
  completeness: { type: Number, min: 0, max: 100, default: 0 },
  isBanned: { type: Boolean, default: false },
  organiserApproved: { type: Boolean, default: false },
  tokenVersion: { type: Number, default: 0, select: false }
}, { timestamps: true });

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.passwordHash);
};
userSchema.statics.hashPassword = function (password) {
  return bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);
};
userSchema.set("toJSON", {
  transform(_doc, ret) {
    delete ret.passwordHash;
    delete ret.tokenVersion;
    delete ret.__v;
    return ret;
  }
});

export default mongoose.models.User || mongoose.model("User", userSchema);
