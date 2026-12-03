import mongoose from "mongoose";

const eventSchema = new mongoose.Schema({
  organiserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, maxlength: 3000, default: "" },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  teamMin: { type: Number, min: 2, required: true, default: 2 },
  teamMax: { type: Number, min: 2, required: true, default: 4 },
  themes: { type: [String], default: [] },
  teamDeadline: { type: Date, required: true },
  status: { type: String, enum: ["DRAFT", "PUBLISHED", "CLOSED"], default: "PUBLISHED" }
}, { timestamps: true });

eventSchema.index({ status: 1, startAt: 1 });
export default mongoose.models.Event || mongoose.model("Event", eventSchema);
