# TeamUp — Technical Specification (PS 10)

## 1. Architecture & Conventions
- **Architecture:** Modular monolith (Express + Socket.IO + MongoDB Atlas/Mongoose + Upstash Redis/in-memory cache + React/Vite).
- **Layers:** `routes -> controllers -> services -> repositories/models`.
- **Base API URL:** `/api/v1`
- **Success Envelope:** `{ "success": true, "data": {}, "message": "Optional" }`
- **Error Envelope:** `{ "success": false, "error": { "code": "ERROR_CODE", "message": "Readable message", "details": [] } }`
- **Auth Header:** `Authorization: Bearer <accessToken>` (HS256 JWT with `sub`, `role`, `exp`).

## 2. Roles & Constants
- **Account Roles:** `BUILDER | ORGANISER | ADMIN` (organisers require admin approval before creating hackathons).
- **Team Roles:** `FRONTEND | BACKEND | FULLSTACK | ML | DESIGN | MOBILE | DEVOPS | PITCH/PM`.
- **Availability Slots:** `WEEKDAY_MORN | WEEKDAY_AFT | WEEKDAY_EVE | WEEKEND_MORN | WEEKEND_AFT | WEEKEND_EVE | WEEKEND_DAY`.
- **Swipe Actions:** `LIKE | PASS | SUPER`.
- **Team Statuses:** `OPEN | FULL | LOCKED`.
- **Invite / Join Request Statuses:** `PENDING | ACCEPTED | DECLINED | EXPIRED` (48h expiry).
- **Report Reasons:** `HARASSMENT | SPAM | INAPPROPRIATE_CONTENT | IMPERSONATION | OTHER`.
- **Report Statuses:** `OPEN | REVIEWING | RESOLVED | DISMISSED`.

## 3. Data Models (MongoDB)
- `users`: `name`, `displayName`, `email` (unique), `passwordHash`, `role`, `isApproved`, `username` (unique), `photoUrl`, `headline`, `skills[{ skillId, name, level }]`, `roles[]`, `interests[]`, `availability[]`, `experienceLevel` (1–4), `college`, `city`, `links { github, linkedin, portfolio }`, `completeness` (0–100), `isBanned`, `lastActiveAt`, `createdAt`.
- `profiles`: `{ userId, displayName, headline, roles }` synced with `users` for Member 4's `teamupDirectory`.
- `skills`: `name` (unique), `category`, `aliases[]`.
- `events`: `organiserId`, `name`, `description`, `startAt`, `endAt`, `teamMin`, `teamMax`, `themes[]`, `teamDeadline`, `participants[{ userId, needs[], joinedAt }]`.
- `swipes`: `eventId`, `fromUser`, `targetType` (`USER | TEAM`), `targetId`, `action`, `createdAt` — unique `{ eventId, fromUser, targetType, targetId }`.
- `matches`: `eventId`, `users` (`[a, b]` sorted), `participants` (`[a, b]` sorted), `pairKey` (`eventId_a_b`, unique), `createdAt`, `lastMessageAt`.
- `messages`: `matchId`, `from`, `text`, `clientId`, `readBy[]`, `createdAt` — unique `{ matchId, from, clientId }`.
- `teams`: `eventId`, `name`, `captainId`, `members[{ userId, role }]`, `maxSize`, `openRoles[]`, `status`, `createdAt`.
- `invites`: `kind` (`INVITE | JOIN_REQUEST`), `teamId`, `eventId`, `userId`, `invitedBy`, `role`, `status`, `expiresAt`, `createdAt`.
- `notifications`: `recipientId`, `type`, `payload`, `dedupeKey`, `readAt`, `createdAt` — unique `{ recipientId, dedupeKey }`.
- `reports` & `blocks`: safety moderation & bidirectional blocking (`realtimeModels.js`).

## 4. Compatibility Scoring (`0–100`)
- `complement` (40): `avg(covered(A.needs, B.roles), covered(B.needs, A.roles))` (for team cards: share of `team.openRoles` covered by `B.roles`).
- `interests` (20): Jaccard similarity `|A ∩ B| / |A ∪ B|`.
- `availability` (20): `|A.slots ∩ B.slots| / |A.slots ∪ B.slots|` (0 overlap down-ranks).
- `experience` (10): `1 - |A.level - B.level| / 4`.
- `proximity` (10): `sameCollege ? 1 : sameCity ? 0.6 : 0.3`.
- **Reranking:** Penalize profiles shown > 3 times without action; boost active `< 24h`; P2 feedback learning boosts roles frequently liked by the viewer.

## 5. Core API Endpoints (`/api/v1`)
- `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`
- `GET /skills`
- `GET/PUT /profile/me`, `POST /profile/me/photo`, `GET /profile/me/github-skills`, `GET /users/:username`
- `GET/POST /events`, `GET /events/:id`, `POST /events/:id/join`, `POST /events/:id/leave`
- `GET /events/:id/deck` (ranked candidates + score breakdown, cached 10m, cursor-paginated 20)
- `POST /events/:id/swipes` (idempotent; atomic mutual-like match + `match:new`), `POST /swipes/undo` (1/day)
- `GET /matches`, `GET /matches/:id/messages`
- `GET /teams/my`, `POST /teams`, `GET /teams/:id`, `POST /teams/:id/leave`, `POST /teams/:id/transfer-captain`
- `POST /teams/:id/invites`, `POST /invites/:id/respond`, `GET /invites/mine`
- `POST /teams/:id/requests`, `POST /requests/:id/respond`
- `POST /reports`, `POST /blocks`, `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`
- `GET /org/events/:id/stats`, `GET /org/events/:id/export.csv`, `POST /org/events/:id/announcements`
- `GET/PATCH /admin/reports`, `GET/PATCH /admin/users`, `POST/PATCH/DELETE /admin/skills`
