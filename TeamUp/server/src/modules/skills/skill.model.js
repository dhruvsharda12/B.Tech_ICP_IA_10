import mongoose from 'mongoose';

const { Schema } = mongoose;

const skillSchema = new Schema({
  name: { type: String, required: true, unique: true, trim: true },
  category: { type: String, required: true, trim: true },
  aliases: { type: [String], default: [] },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false });

skillSchema.index({ category: 1, name: 1 });

export function registerSkillModel(connection) {
  return connection.models.Skill ?? connection.model('Skill', skillSchema, 'skills');
}
