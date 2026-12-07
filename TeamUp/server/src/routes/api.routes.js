import { createCacheClient } from '../config/redis.js';
import { createRequireAuth, createOptionalAuth } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { createAccessAuth } from '../realtime/socketAuth.js';
import { DEFAULT_DAILY_SWIPE_LIMIT, DEFAULT_DECK_CACHE_SECONDS } from '../shared/constants/index.js';
import { registerDomainModels } from '../modules/domainModels.js';
import { createAuthService } from '../modules/auth/auth.service.js';
import { createAuthRoutes } from '../modules/auth/auth.routes.js';
import { createSkillsService } from '../modules/skills/skills.service.js';
import { createSkillsRoutes } from '../modules/skills/skills.routes.js';
import { createProfileService } from '../modules/profiles/profile.service.js';
import { createProfileRoutes } from '../modules/profiles/profile.routes.js';
import { createEventsService } from '../modules/events/events.service.js';
import { createEventsRoutes } from '../modules/events/events.routes.js';
import { createDeckCache } from '../modules/matching/deck.cache.js';
import { createDeckService } from '../modules/matching/deck.service.js';
import { createDeckRoutes } from '../modules/matching/deck.routes.js';
import { createSwipesService } from '../modules/swipes/swipes.service.js';
import { createSwipesRoutes } from '../modules/swipes/swipes.routes.js';
import { createMatchesService } from '../modules/matches/matches.service.js';
import { createMatchesRoutes } from '../modules/matches/matches.routes.js';
import { createTeamsService } from '../modules/teams/teams.service.js';
import { createTeamsRoutes } from '../modules/teams/teams.routes.js';
import { createInvitesService } from '../modules/invites/invites.service.js';
import { createInvitesRoutes } from '../modules/invites/invites.routes.js';
import { createOrganiserService } from '../modules/organiser/organiser.service.js';
import { createOrganiserRoutes } from '../modules/organiser/organiser.routes.js';
import { createAdminService } from '../modules/admin/admin.service.js';
import { createAdminRoutes } from '../modules/admin/admin.routes.js';

export async function installDomainModules({ app, connection, realtimeModels, realtime, env, getDemoEvent, getDemoPublisher, productionEventsService }) {
  const domainModels = await registerDomainModels(connection);
  const { User, Profile, Skill, Event, Swipe, DeckImpression, Match, Team, Invite } = domainModels;

  const findUserById = (id) =>
    User.findById(id).select('_id role isApproved organiserApproved isBanned tokenVersion email username name displayName').lean();

  const auth = createAccessAuth({
    secret: env.JWT_ACCESS_SECRET,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    findAccount: findUserById,
  });

  const requireAuth = createRequireAuth({ auth, findUserById });
  const optionalAuth = createOptionalAuth({ auth, findUserById });

  const cacheClient = createCacheClient({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  });
  const deckCache = createDeckCache(
    cacheClient,
    Number(process.env.DECK_CACHE_SECONDS || DEFAULT_DECK_CACHE_SECONDS),
  );

  const authLimiter = createRateLimiter({
    prefix: 'auth',
    max: 30,
    windowMs: 15 * 60 * 1000,
    keyBy: (req) => req.ip ?? 'unknown',
  });

  const authService = createAuthService({
    User,
    Profile,
    jwtSecret: env.JWT_ACCESS_SECRET,
    jwtIssuer: env.JWT_ISSUER,
    jwtAudience: env.JWT_AUDIENCE,
  });
  const skillsService = createSkillsService({ Skill });
  const profileService = createProfileService({ User, Profile, Skill, Match, safety: realtime.safety });
  const eventsService = createEventsService({ Event, Team, User, publisher: realtime.publisher, getDemoEvent, getDemoPublisher, productionEventsService });
  const deckService = createDeckService({
    User,
    Event,
    Swipe,
    Team,
    DeckImpression,
    deckCache,
    safety: realtime.safety,
  });
  const swipesService = createSwipesService({
    User,
    Event,
    Swipe,
    Match,
    Team,
    Invite,
    safety: realtime.safety,
    publisher: realtime.publisher,
    deckCache,
    dailyLimit: Number(process.env.DAILY_SWIPE_LIMIT || DEFAULT_DAILY_SWIPE_LIMIT),
  });
  const matchesService = createMatchesService({
    Match,
    User,
    Event,
    safety: realtime.safety,
    chat: realtime.chat,
  });
  const teamsService = createTeamsService({
    Team,
    Event,
    User,
    Invite,
    publisher: realtime.publisher,
  });
  const invitesService = createInvitesService({
    Invite,
    Team,
    Event,
    User,
    Match,
    safety: realtime.safety,
    publisher: realtime.publisher,
  });
  const organiserService = createOrganiserService({
    Event,
    Team,
    User,
    publisher: realtime.publisher,
  });
  const adminService = createAdminService({
    Report: realtimeModels.Report,
    User,
    Skill,
  });

  const apiRouters = [
    createAuthRoutes({ authService, requireAuth, authLimiter }),
    createSkillsRoutes({ skillsService }),
    createProfileRoutes({ profileService, requireAuth, optionalAuth }),
    createEventsRoutes({ eventsService, requireAuth, optionalAuth }),
    createDeckRoutes({ deckService, requireAuth }),
    createSwipesRoutes({ swipesService, requireAuth }),
    createMatchesRoutes({ matchesService, requireAuth }),
    createTeamsRoutes({ teamsService, requireAuth }),
    createInvitesRoutes({ invitesService, requireAuth }),
    createOrganiserRoutes({ organiserService, requireAuth }),
    createAdminRoutes({ adminService, requireAuth }),
  ];

  for (const router of apiRouters) {
    app.use('/api/v1', router);
  }

  return { domainModels, services: { authService, skillsService, profileService, eventsService, deckService, swipesService, matchesService, teamsService, invitesService, organiserService, adminService } };
}
