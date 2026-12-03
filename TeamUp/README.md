# TeamUp

TeamUp matches hackathon participants. This branch implements Member 4's realtime messaging, notifications, and safety workflows. The code is on `Dhruv_member_4` in the shared repository.

## Local setup

1. Use Node.js 22.12 or newer and a MongoDB replica set. An Atlas cluster or a local replica set works. Chat and blocking require transactions.
2. In `TeamUp/server`, copy `.env.example` to `.env`. Set `MONGODB_URI`, the shared `JWT_ACCESS_SECRET`, and the exact client origin in `CLIENT_ORIGINS`. Run `npm ci` and `npm run dev`.
3. In `TeamUp/client`, run `npm ci` and `npm run dev`. Vite proxies HTTP and Socket.IO to port 4000 by default.
4. Open `/login` with an account supplied by the shared setup. The chat workspace uses the server's real login, conversation, and team invitation routes. The server mounts the available domain modules on the same HTTP listener as Socket.IO. See [the integration contracts](docs/ARCHITECTURE.md) for the shared interfaces.

Use `npm run lint` in both packages, `npm test` in the server, and `npm run build` in the client. The integration suite starts a temporary MongoDB replica set and may download a MongoDB binary on first run.

The [API reference](docs/API.md), [Postman collection](docs/TeamUp.postman_collection.json), and [Socket.IO contract](docs/SOCKET_EVENTS.md) cover the Member 4 interfaces.

## Demo data

Use the shared seed with a disposable local demo database. With `MEMBER4_SEED_MONGODB_URI` pointing at that database, `npm run seed:member4` from `TeamUp/server` can add Member 4 fixtures to 20 existing matches. It upserts three messages per match and three sample reports. Rerunning it preserves the fixture IDs and report status.

The shared seed owns credentials for the BUILDER, ORGANISER, and ADMIN demo users. Use two BUILDER accounts to exercise mutual matching and chat. Set the demo passwords through the shared seed rather than committing passwords to the repo.

## Deployment setup

- Import the repository into Render using the root `render.yaml`. Use the Free web instance for the classroom demo. Set `MONGODB_URI` to the Atlas demo replica set, `JWT_ACCESS_SECRET` to the shared signing secret, and `CLIENT_ORIGINS` to the exact Vercel origins. Render uses successful CI checks as the automatic deployment trigger and `/health` as the readiness check. [Render Blueprint reference](https://render.com/docs/blueprint-spec)
- Import the repository into Vercel as a Vite project with root directory `TeamUp/client`. Use the repository's protected release branch as the production branch after the team integrates all modules. Set `VITE_API_ORIGIN` and `VITE_SOCKET_ORIGIN` to the Render service's HTTPS origin. Socket.IO upgrades to WSS for that origin. The client configuration handles SPA deep links. Require the `Lint, test and build` CI check on the release branch and configure deployment checks where supported. [Vercel deployment checks](https://vercel.com/docs/deployment-checks)
- The shared matching and profile owners configure their free Upstash Redis and Cloudinary accounts. Keep their credentials on the server. The MongoDB deck revision must be part of matching's Redis cache key. The realtime module persists chat and notifications in Atlas.
- Verify `GET /health`, an authenticated `GET /api/v1/notifications` from the configured frontend origin, and an authenticated WebSocket round trip between two demo builders. Render Free can spin down after 15 idle minutes and take about a minute to wake. [Render Free instance behavior](https://render.com/docs/free#spinning-down-on-idle)

## Demo video checklist

1. Register and onboard both builders. Join the same hackathon and load the ranked recommendations.
2. Like each other. Verify a single match and a notification for each builder.
3. Open chat from both sessions. Show typing, send and read receipts, unread badges, and a message recovered after reconnecting.
4. Create a team, invite the peer, and accept. Confirm the organiser sees the team.
5. Report a user, block the peer, and confirm chat and recommendations are revoked. Resolve the report as an admin.

The integration suite exercises registration, profile updates, event joining, recommendation and mutual likes, chat, team invitations, organiser stats, blocking, and report resolution through the shared server. The browser workspace covers sign-in, chat, notifications, invite actions, and safety. This branch's realtime presence uses one Socket.IO instance. Email digests are outside the implemented scope.
