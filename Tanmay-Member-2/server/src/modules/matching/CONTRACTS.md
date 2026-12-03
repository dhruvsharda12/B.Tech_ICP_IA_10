# TeamUp Member 2 — API & Integration Contracts (For Members 3 & 4)

## 1. REST Endpoints (`/api/v1`)

All endpoints expect an authenticated user (`req.user` from Member 1 JWT middleware, `Authorization: Bearer <token>`, or `x-user-id` in non-production testing).

### `GET /api/v1/events/:id/deck`
Query params:
- `cursor` (string, optional)
- `limit` (number, default `20`, max `50`)
- `targetType` (`USER | TEAM | ALL`, default `ALL`)
- `roles` (comma-separated or array, e.g. `BACKEND,ML`)
- `availability` (comma-separated or array, e.g. `SAT_DAY`)
- `skills` (comma-separated or array, e.g. `Node.js,React`)

Response (`200 OK`):
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "targetType": "USER",
        "targetId": "674f...",
        "compatibilityScore": 64,
        "scoreBreakdown": {
          "complementarity": 30,
          "interests": 6.7,
          "availability": 10,
          "experience": 7.5,
          "proximity": 10
        },
        "reasons": [
          "Covers your BACKEND need",
          "You cover their FRONTEND need",
          "Both interested in AI"
        ],
        "rankScore": 67,
        "profile": { "_id": "...", "name": "Sara", "roles": ["BACKEND"] }
      }
    ],
    "nextCursor": "eyJvZmZzZXQiOjIwfQ",
    "hasMore": true,
    "totalRanked": 42,
    "cacheStatus": "HIT",
    "quota": {
      "dateKey": "2026-12-03",
      "swipes": { "used": 3, "limit": 100, "remaining": 97 },
      "undos": { "used": 0, "limit": 1, "remaining": 1 }
    }
  }
}
```

### `POST /api/v1/events/:id/swipes`
Request body:
```json
{
  "targetType": "USER",
  "targetId": "USER_ID",
  "action": "LIKE"
}
```
Response (`201 Created` or `200 OK` on idempotent retry):
```json
{
  "success": true,
  "data": {
    "matched": true,
    "matchId": "MATCH_ID",
    "swipeId": "SWIPE_ID",
    "action": "LIKE",
    "idempotent": false,
    "quota": { "swipes": { "used": 4, "limit": 100, "remaining": 96 } }
  }
}
```

### `POST /api/v1/swipes/undo`
Request body (optional): `{ "eventId": "EVENT_ID" }`  
Response (`200 OK`):
```json
{
  "success": true,
  "data": {
    "undone": true,
    "swipeId": "SWIPE_ID",
    "eventId": "EVENT_ID",
    "targetType": "USER",
    "targetId": "TARGET_ID",
    "quota": { "undos": { "used": 1, "limit": 1, "remaining": 0 } }
  }
}
```

### `GET /api/v1/matches` & `GET /api/v1/matches/:id`
Returns active matches enriched with `partner`, `team`, `compatibilityScore`, `scoreBreakdown`, `reasons`, `chatConversationId`, and `unreadCount` (supplied by Member 4).

### `GET /api/v1/events/:id/matching/stats`
Returns per-event matching stats (`likesSent`, `superLikesSent`, `passesSent`, `activePassCooldowns`, `matchesCount`) and live `quota` status for the authenticated user.

### Local Demo Seed Script
Run `npm run seed` inside `Tanmay-Member-2/server/` to idempotently seed a sample event, Aman, Sara (score 64), Kabir, and the `Neural Ninjas` team.

---

## 2. Member 3 (Team Management) Integration Points

- **Full-team exclusion**: `deck.service.js` excludes any team where `isFull === true` or `members.length >= maxSize`, and excludes all members of full teams from solo user decks.
- **Team-card swipes**: `POST /api/v1/events/:id/swipes` supports `targetType: "TEAM"` with `targetId: teamId`, checking `team.captainId` for mutual match.
- **Cache invalidation**: Member 3 should call `invalidateOnTeamMembershipChange({ eventId, userIds })` from `server/src/modules/matching/cache.service.js` whenever a user joins, leaves, or fills a team.

## 3. Member 4 (Real-time & Safety) Integration Points

- **Socket `match:new` & Chat Conversation**: During server startup, Member 4 calls `registerRealtimeHooks({ onMatchNew, createChatConversation, getUnreadCounts })` from `server/src/modules/matching/matching.events.js`.
- **Idempotency guarantee**: Member 2 invokes `createChatConversation` and `onMatchNew` **only** on the single request that wins atomic `Match` insertion under the unique `{ eventId, pairKey }` index.
- **Block/Ban invalidation**: Member 4 should call `invalidateOnBlockOrBan({ userId, targetUserId, eventIds })` whenever a block or ban is created.
