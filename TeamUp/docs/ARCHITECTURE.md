# Member 4 architecture

The Express HTTP listener hosts the Socket.IO gateway. HTTP controllers and socket handlers validate input with Zod and invoke shared services. Mongoose repositories own persistence. The account and match directory is an adapter for other members' data. In production the gateway initially runs as one instance, with presence derived from connected sockets in each authorized user room.

## Persistence and ordering

A chat write acquires a transaction-scoped lock by updating one guard document keyed by the two sorted user IDs. Block creation uses the same guard. The chat operation rechecks permissions inside the transaction, then inserts the message and notification together. The client retry key has a unique compound index over match, sender, and client ID. A repeated send returns the stored row. Post-commit broadcasts run after persistence so history can recover a dropped socket event.

Chat pages sort by `(createdAt, _id)`. Read receipts update messages through that same ordered tuple using `$addToSet`. Notification records have a per-recipient unique deduplication key. Flags for opening or resolving reports belong to the admin module.

## Owner integration

| Owner | Contract |
| --- | --- |
| Member 1 | Pass the shared access verifier into `installRealtime` using `accessAuth` with `authenticate(token)` and `recheck(identity)`. The default verifier also understands the foundation's `JWT_SECRET`, `tokenVersion`, and organiser approval. Call `bindTeamUpSession(useAuthStore)` from a React effect and return its cleanup. Apply `filterLanguage` before saving profile headlines. The contact disclosure handler must verify an active mutual match and call `runtime.safety.isBlocked` before returning links. |
| Member 2 | The directory reads the published `matches.users` array of two account ObjectIds on active `USER` matches. Add an index on `{ users: 1, _id: -1 }` if the conversation list needs one. Use `chat.summary(userId, matchId)` for previews and unread counts and call `publisher` after committing a match. |
| Member 2 caching | The block documents use the `blockerId` and `blockedId` fields already read by matching. Pass matching's `invalidateOnBlockOrBan` into `installRealtime` as `invalidateDecks` to bump both Upstash cache versions. Keep matching's fresh block checks on cached responses. The MongoDB deck revision is available for callers that need a durable cache key component. |
| Member 3 | Publish team and invitation events with stable dedupe keys. Inject an authenticated `inviteToTeam({ matchId, userId })` callback into `App` and enforce team membership, invite ownership, and block checks on the server. Route report administration through the shared reports collection behind ADMIN authorization. |
| App integration | The directory reads account and preview data from the foundation's `users` collection. Create the shared HTTP server with `createServer(app)` and mount `installRealtime` before the foundation's final 404 and error handlers. Pass the existing Mongoose connection and initialized Member 4 models. Render the chat and notification routes inside the existing router and scope React Query data to the current account. |

The read, join, typing, history, and delivery paths verify match access. Blocking removes both sockets from the match room, hides chat and match notifications tied to the peer, and revokes future requests. The profile peek intentionally projects safe fields and excludes contact links. A report is visible only to its submitter through the submission receipt and to the admin workflow when integrated.

Content checks mask a small set of English profanities and reject recognized shorteners and first-message URLs. They are heuristic filters. Production operations should keep the MongoDB-backed rate limiter and enforce upload and moderation policies in their owning modules.

## Security review

- HTTP and Socket.IO share the access-token verifier. It verifies the signing algorithm, token subject and expiry, then rechecks the current account state. Match and notification data are scoped to the caller on the server.
- Express uses Helmet and a strict origin allowlist. Socket.IO checks origins during handshake, bounds payload size and validates every supported client event. Realtime handlers return a structured error envelope with unexpected details kept server-side.
- Strict payload schemas accept bounded strings and ObjectId values before repository lookups. MongoDB filters are built from those parsed values. The React screens render user text as text and keep access tokens in memory.
- The combined server test verifies ADMIN report resolution, denied report access for a builder, and access to an owned event's organiser stats. The existing auth and upload modules own password hashing, token issuance and profile photo validation.
- The workspace auth service currently signs access tokens without a version and its logout endpoint clears the client session. The realtime verifier honors revocation when integrating with a versioned issuer and account store such as the published foundation branch.
