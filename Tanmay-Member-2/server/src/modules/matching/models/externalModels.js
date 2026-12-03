import mongoose from 'mongoose';

/**
 * Safe adapter for collections owned by Member 1 (users, events, eventParticipants),
 * Member 3 (teams, memberships), and Member 4 (blocks).
 *
 * If those modules are already loaded in the Mongoose registry, their registered models
 * are reused directly. Otherwise, compatible schemas with strict: false are registered
 * so Member 2 services and integration tests run independently without OverwriteModelError.
 */
function getOrRegisterModel(modelName, collectionName, definition, indexes = []) {
  if (mongoose.models[modelName]) {
    return mongoose.models[modelName];
  }

  const schema = new mongoose.Schema(definition, {
    timestamps: true,
    strict: false,
    collection: collectionName,
  });

  for (const [fields, options] of indexes) {
    schema.index(fields, options);
  }

  return mongoose.model(modelName, schema);
}

export function getExternalModels() {
  const User = getOrRegisterModel(
    'User',
    'users',
    {
      name: { type: String, trim: true },
      email: { type: String, trim: true, lowercase: true },
      avatarUrl: { type: String, default: '' },
      bio: { type: String, default: '' },
      college: { type: String, default: '' },
      city: { type: String, default: '' },
      roles: { type: [String], default: [] },
      needs: { type: [String], default: [] },
      skills: { type: [mongoose.Schema.Types.Mixed], default: [] },
      interests: { type: [String], default: [] },
      availability: { type: [mongoose.Schema.Types.Mixed], default: [] },
      experienceLevel: { type: Number, default: 3 },
      profileCompleted: { type: Boolean, default: true },
      isBanned: { type: Boolean, default: false },
      status: { type: String, default: 'ACTIVE' },
      lastActiveAt: { type: Date, default: Date.now },
      deckVersion: { type: Number, default: 1 },
    },
    [[{ isBanned: 1, profileCompleted: 1, lastActiveAt: -1 }, { name: 'idx_user_eligibility' }]]
  );

  const Event = getOrRegisterModel('Event', 'events', {
    title: { type: String, trim: true },
    teamFormationDeadline: { type: Date },
    registrationDeadline: { type: Date },
    deadline: { type: Date },
    requireCompleteProfile: { type: Boolean, default: false },
    maxTeamSize: { type: Number, default: 4 },
    status: { type: String, default: 'OPEN' },
    deckVersion: { type: Number, default: 1 },
  });

  const EventParticipant = getOrRegisterModel(
    'EventParticipant',
    'eventParticipants',
    {
      eventId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
      userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
      status: { type: String, default: 'ACTIVE' },
      roles: { type: [String], default: [] },
      needs: { type: [String], default: [] },
    },
    [[{ eventId: 1, userId: 1 }, { unique: true, name: 'uniq_event_participant' }]]
  );

  const Team = getOrRegisterModel(
    'Team',
    'teams',
    {
      eventId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
      name: { type: String, trim: true },
      captainId: { type: mongoose.Schema.Types.ObjectId, required: true },
      members: { type: [mongoose.Schema.Types.ObjectId], default: [] },
      maxSize: { type: Number, default: 4 },
      isFull: { type: Boolean, default: false },
      isRecruiting: { type: Boolean, default: true },
      filledRoles: { type: [String], default: [] },
      openRoles: { type: [String], default: [] },
      interests: { type: [String], default: [] },
      availability: { type: [mongoose.Schema.Types.Mixed], default: [] },
      avgExperienceLevel: { type: Number },
      college: { type: String },
      city: { type: String },
    },
    [[{ eventId: 1, isFull: 1, isRecruiting: 1 }, { name: 'idx_event_teams' }]]
  );

  const Membership = getOrRegisterModel(
    'Membership',
    'memberships',
    {
      eventId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
      teamId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
      userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
      role: { type: String, default: 'MEMBER' },
      status: { type: String, default: 'ACTIVE' },
    },
    [[{ eventId: 1, userId: 1 }, { name: 'idx_event_user_membership' }]]
  );

  const Block = getOrRegisterModel(
    'Block',
    'blocks',
    {
      blockerId: { type: mongoose.Schema.Types.ObjectId, index: true },
      blockedId: { type: mongoose.Schema.Types.ObjectId, index: true },
      // Support alternative field naming from Member 4 if needed
      fromUser: { type: mongoose.Schema.Types.ObjectId },
      toUser: { type: mongoose.Schema.Types.ObjectId },
    },
    [
      [{ blockerId: 1, blockedId: 1 }, { name: 'idx_blocker_blocked' }],
      [{ blockedId: 1, blockerId: 1 }, { name: 'idx_blocked_blocker' }],
    ]
  );

  return { User, Event, EventParticipant, Team, Membership, Block };
}
