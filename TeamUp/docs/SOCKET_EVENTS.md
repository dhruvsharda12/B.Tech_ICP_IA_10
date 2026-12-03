# TeamUp Socket.IO contract

The Socket.IO gateway shares the Express HTTP server at the default `/socket.io` path. Pass `auth: { token: accessToken }` when connecting. The gateway verifies an expiring HS256 access JWT with the user ObjectId in `sub` and checks the account's current `tokenVersion`. On connection it joins `user:USER_ID`. Joining `match:MATCH_ID` requires backend membership, an active user match, and no block in either direction. Both handshake transports enforce the browser origin allowlist.

## Client to server

Use an acknowledgement callback for each event. Successful actions return `{ success: true, data }` and errors return the REST error envelope.

| Event | Input | Acknowledged result |
| --- | --- | --- |
| `match:join` | `{ matchId }` | `{ matchId }` |
| `match:leave` | `{ matchId }` | `{ matchId }` |
| `chat:message` | `{ matchId, text, clientId }` | `{ message, duplicate }` |
| `chat:typing` | `{ matchId }` | `{ matchId }` |
| `chat:read` | `{ matchId, upToMessageId }` | `{ updatedCount }` |

Messages are limited to 2,000 characters. Use a UUID for `clientId` and keep it stable across retries. A repeated ID for the same sender and match returns the original persisted message. Each send checks match access, rate limits, and content rules.

## Server to client

| Event | Payload |
| --- | --- |
| `match:new` | `{ matchId, user, eventId }` |
| `chat:message` | Persisted message, including its ID and timestamps |
| `chat:typing` | `{ matchId, userId }` |
| `chat:read` | `{ matchId, userId, upToMessageId }` |
| `team:invite` | Team invitation payload with `eventId` |
| `team:updated` | Team or invitation update payload with `eventId` |
| `notify` | Durable notification with `eventId` matching its ID |
| `match:unavailable` | `{ matchId }`. Drop cached conversation data and close the chat. |
| `auth:expired` | Renew the access JWT through the auth flow, then reconnect. |

On reconnect, rejoin the active match and reload authorized message and notification history. Chat clients can use the forward cursor to recover only newer messages. Notification clients can page forward or reload their current pages. Deduplicate by message ID or `eventId`. Typing state is temporary. Socket delivery is best effort. MongoDB provides durable recovery.

## Publishing after domain writes

`installRealtime(...)` returns `publisher`. Member 2 and Member 3 can call `publisher.publish({ recipientId, type, dedupeKey, payload })` after a committed write. For atomic persistence use `publisher.record(input, session)` inside the existing domain transaction, then call `publisher.dispatch(notification)` after commit. Use one record per recipient per domain event. Supply stable `dedupeKey` values such as `match:<matchId>` or `invite:<inviteId>:accepted`. Retries may re-deliver a live event with the same immutable ID.

- `MATCH_NEW` takes `{ matchId, user: { id, displayName } }`. Supply public profile fields only.
- `CHAT_MESSAGE` is internal to chat and uses `{ matchId, messageId, peerId }`.
- `TEAM_INVITE`, `INVITE_ACCEPTED`, and `INVITE_REJECTED` require `teamId`, `inviteId`, and `peerId`. `TEAM_UPDATED` requires `teamId` and accepts an optional `peerId`. All four accept optional `teamName` and `message` fields.
- `ANNOUNCEMENT` takes a scoped audience resolved by the organiser service, with `{ eventId, message }` as the stored payload. The outer notification `eventId` is the stable notification ID.
