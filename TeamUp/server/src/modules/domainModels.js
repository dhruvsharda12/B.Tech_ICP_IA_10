import { registerAuthModels } from './auth/user.model.js';
import { registerEventModel } from './events/event.model.js';
import { registerInviteModel } from './invites/invite.model.js';
import { registerMatchModel } from './matches/match.model.js';
import { registerSkillModel } from './skills/skill.model.js';
import { registerSwipeModels } from './swipes/swipe.model.js';
import { registerTeamModel } from './teams/team.model.js';

export async function registerDomainModels(connection) {
  const { User, Profile } = registerAuthModels(connection);
  const Skill = registerSkillModel(connection);
  const Event = registerEventModel(connection);
  const { Swipe, DeckImpression } = registerSwipeModels(connection);
  const Match = registerMatchModel(connection);
  const Team = registerTeamModel(connection);
  const Invite = registerInviteModel(connection);

  const models = { User, Profile, Skill, Event, Swipe, DeckImpression, Match, Team, Invite };
  await Promise.all(Object.values(models).map((model) => model.init()));
  return models;
}
