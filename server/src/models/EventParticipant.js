import mongoose from "mongoose";

const participantRoles = ["FRONTEND", "BACKEND", "FULLSTACK", "ML", "DESIGN", "MOBILE", "DEVOPS", "PITCH/PM"];
const eventParticipantSchema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  needs: { type: [{ type: String, enum: participantRoles }], default: [] },
  membershipStatus: { type: String, enum: ["ACTIVE", "LEFT"], default: "ACTIVE" },
  joinedAt: { type: Date, default: Date.now }
}, { timestamps: true });

eventParticipantSchema.index({ eventId: 1, userId: 1 }, { unique: true });
eventParticipantSchema.index({ eventId: 1, membershipStatus: 1 });
eventParticipantSchema.index({ userId: 1, membershipStatus: 1 });

export default mongoose.models.EventParticipant || mongoose.model("EventParticipant", eventParticipantSchema);
