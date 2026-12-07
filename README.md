<div align="center">

<img src="docs/assets/teamup-banner.svg" width="100%" alt="TeamUp — Find your people. Build something great." />

**Hackathon discovery · Smart teammate matching · Real-time collaboration**

[![CI](https://github.com/dhruvsharda12/B.Tech_ICP_IA_10/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/dhruvsharda12/B.Tech_ICP_IA_10/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Database-00684a?logo=mongodb&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-Realtime-111827?logo=socketdotio)

[Open TeamUp](https://teamup-dhruv-shardas-projects.vercel.app/) · [Features](#features) · [Architecture](#architecture) · [Getting started](#getting-started) · [Contributors](#contributors)

</div>

---

## About

TeamUp helps hackathon participants discover events, find compatible teammates, form teams and communicate in one workspace. Built as a four-member B.Tech ICP project (Problem Statement 10).

## Features

| Module | Capabilities |
| --- | --- |
| 🧭 Event discovery | Browse hackathons and submit participation requests |
| 🎯 Matching | Ranked recommendations, like/pass and mutual matches |
| 🤝 Teams | Create teams, invite builders and manage invitations |
| 💬 Messaging | Real-time chat, typing indicators and read receipts |
| 🔔 Notifications | Match, message and invitation updates |
| 📋 Organiser | Manage events, review join requests and view statistics |
| 🛡️ Admin | Review reports, role-based access and blocking |

## User journey

```mermaid
flowchart LR
 A[Create profile] --> B[Discover hackathon]
 B --> C[Request to join]
 C --> D{Organiser approval}
 D -->|Approved| E[Find teammates]
 D -->|Rejected| B
 E --> F[Mutual match]
 F --> G[Chat and invite]
 G --> H[Form team]
```

## Architecture

<img src="docs/assets/teamup-architecture.svg" width="100%" alt="System architecture: React client, Express API and Socket.IO gateway, MongoDB and optional Redis" />

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite, Tailwind CSS, Framer Motion |
| State | TanStack Query, Zustand |
| Backend | Node.js, Express 5, Zod |
| Persistence | MongoDB, Mongoose |
| Real-time | Socket.IO |
| Authentication | JWT, role-based authorization |
| Quality | Vitest, Supertest, ESLint, GitHub Actions |
| Hosting | Vercel and Render |

## Repository structure

```text
B.Tech_ICP_IA_10/
├── TeamUp/
│   ├── client/         # Integrated React application
│   ├── server/         # Express API and Socket.IO
│   └── docs/           # API, architecture and socket contracts
├── client/             # Original foundation frontend
├── server/             # Original foundation backend
├── Tanmay-Member-2/    # Original matching implementation
├── mem3/               # Original teams implementation
├── docs/assets/        # README illustrations
├── .github/workflows/  # CI
└── render.yaml         # Deployment blueprint
```

Use `TeamUp/` for the combined application. Original member implementations are retained for reference; their presence does not imply full runtime compatibility.

## Getting started

**Prerequisites:** Node.js 22.12+, npm, Git and a MongoDB replica set (Atlas or local).

```bash
git clone https://github.com/dhruvsharda12/B.Tech_ICP_IA_10.git
cd B.Tech_ICP_IA_10
```

### Backend — terminal 1

```powershell
cd TeamUp/server
Copy-Item .env.example .env
npm ci
```

Configure `.env` with your own values:

```dotenv
PORT=4000
MONGODB_URI=mongodb+srv://<your-connection-string>
JWT_ACCESS_SECRET=<random-secret-at-least-32-characters>
CLIENT_ORIGINS=http://localhost:5173
```

Run `npm run dev`. Health check: http://localhost:4000/health.

### Frontend — terminal 2 (repository root)

```bash
cd TeamUp/client
npm ci
npm run dev
```

Open http://localhost:5173. Vite proxies the API and Socket.IO to port 4000 by default. Bash users can use `cp .env.example .env`. Optional Redis requires both `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Never commit secrets.

## Testing and deployment

| Backend | Frontend |
| --- | --- |
| `npm run lint` | `npm run lint` |
| `npm test` | `npm run build` |

Run in the respective directories after installing dependencies. Backend tests may download a temporary MongoDB binary.

| Host | Configuration |
| --- | --- |
| Vercel | Root: `TeamUp/client`; build: `npm run build`; output: `dist` |
| Render | Root: `TeamUp/server`; build: `npm ci --omit=dev`; start: `npm start`; health: `/health` |

Set `VITE_API_ORIGIN` and `VITE_SOCKET_ORIGIN` to the backend HTTPS origin, and `CLIENT_ORIGINS` to the exact frontend origin. See [render.yaml](render.yaml). Live availability is not verified by this documentation.

## Developer documentation

- [Local setup and demo data](TeamUp/README.md)
- [API reference](TeamUp/docs/API.md)
- [Socket.IO contract](TeamUp/docs/SOCKET_EVENTS.md)
- [Architecture notes](TeamUp/docs/ARCHITECTURE.md)
- [Postman collection](TeamUp/docs/TeamUp.postman_collection.json)
- [Matching documentation](TeamUp/MATCHING.md)
- [Project specification](SPEC.md)

## Contributors

| Workstream | Scope |
| --- | --- |
| Member 1 | Foundation, authentication and profiles |
| Member 2 | Recommendation and matching |
| Member 3 | Teams, invitations and organiser workflows |
| Member 4 | Real-time messaging, notifications, safety and integration |

[View all GitHub contributors](https://github.com/dhruvsharda12/B.Tech_ICP_IA_10/graphs/contributors)

---
<div align="center">

**Great ideas start with great teams.**

</div>
