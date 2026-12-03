import mongoose from "mongoose";

const skillSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true },
  category: { type: String, required: true, trim: true },
  aliases: { type: [String], default: [] }
}, { timestamps: true });

skillSchema.index({ name: 1 }, { unique: true });

export default mongoose.models.Skill || mongoose.model("Skill", skillSchema);
