# Member 4 API

Base path is `/api/v1`. Supply `Authorization: Bearer ACCESS_TOKEN`. IDs are MongoDB ObjectId strings. The success body is `{"success":true,"data":{}}`. Errors use `{"success":false,"error":{"code":"…","message":"…","details":[]}}`.

| Method and path | Input | Success data |
| --- | --- | --- |
| GET `/matches/:id/messages` | Optional `before` or `after` opaque cursor, `limit` 1–100, default 30 | `items`, `nextCursor`, `newestCursor` |
| GET `/chat/conversations` | Optional `before` match ID and `limit` | Visible `items`, `nextCursor`. Continue when an entire page was filtered by safety rules. |
| GET `/chat/conversations/:id` | Match ID | `matchId`, safe `peer`, `lastMessage`, `unreadCount` |
| POST `/reports` | `reportedId`, `reason`, optional `details` up to 1,000 characters and a stable `clientId` for retries | 201 with report `id`, `status`, `createdAt` |
| POST `/blocks` | `blockedId` | `{ "blocked": true }` |
| GET `/notifications` | Optional `before` or `after`, and `limit` | `items`, `nextCursor`, `newestCursor`, `unreadCount` |
| PATCH `/notifications/:id/read` | Notification ID | Updated notification |
| PATCH `/notifications/read-all` | No body | `updatedCount` |

`GET /health` checks the MongoDB connection and requires no token.

History and notifications are newest first by default. Forward catch-up using `after` is oldest first. Each cursor contains the row timestamp and ID, so pagination remains stable when timestamps match. A null `nextCursor` ends the requested direction. Pass the `newestCursor` from a chat or notification page to recover newer records.

A message includes `id`, `matchId`, `from`, `text`, `clientId`, `readBy`, and `createdAt`. A notification includes `id`, `recipientId`, `type`, `payload`, `readAt`, and `createdAt`. The conversation peer includes `id`, `displayName`, filtered `headline`, `roles`, and `online`.

Report reasons are `HARASSMENT`, `SPAM`, `INAPPROPRIATE_CONTENT`, `IMPERSONATION`, and `OTHER`. Accounts can submit up to five reports per hourly window. Reusing a report's `clientId` returns the original receipt for that account. Member 3's admin API can use the `reports` collection to transition `OPEN` reports to `REVIEWING`, `RESOLVED`, or `DISMISSED` after applying ADMIN authorization. Report text and reporter IDs are restricted to the authorized admin workflow.

Non-participants, blocked users, and unavailable matches receive the same `MATCH_UNAVAILABLE` response. Access to another user's notification returns 404. Invalid requests return 400, missing or expired tokens return 401, banned accounts return 403, and rate limits return 429.
