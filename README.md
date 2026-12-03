# TeamUp — Hackathon Teammate Matching

TeamUp helps hackathon participants find teammates with complementary skills, shared interests and compatible availability.

## Team
| Name | Role | Responsibility |
|---|---|---|
| Dhiru | Member 1 | Foundation, authentication, profiles, skills and hackathon events |

## Tech Stack
- Frontend: React, Vite, React Router, TanStack Query, Zustand, Tailwind CSS
- Backend: Node.js, Express, Mongoose, Zod, JWT, bcrypt
- Database: MongoDB Atlas
- Uploads: Cloudinary + Sharp (metadata-stripped profile images)
- Security: Helmet, CORS, express-rate-limit

## Architecture
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [SPEC.md](SPEC.md) for shared contracts and module ownership.

## Local Setup
1. Install Node.js 20 or later and configure MongoDB Atlas.
2. Copy `server/.env.example` to `server/.env` and set MongoDB URI and JWT secret.
3. Copy `client/.env.example` to `client/.env`.
4. Install dependencies:
   ```bash
   npm install
   npm install --prefix server
   npm install --prefix client
   ```
5. Start both applications from repository root with `npm run dev`.
6. Frontend: http://localhost:5173
7. Backend health: http://localhost:5000/api/v1/health

## Environment and secrets
Never commit `.env` files. Example files contain placeholders only. Use a random JWT secret with at least 32 characters. Configure Cloudinary only when testing profile photo uploads.

## Foundation API
- POST /api/v1/auth/register
- POST /api/v1/auth/login
- POST /api/v1/auth/logout
- GET /api/v1/auth/me
- GET /api/v1/profile/me
- PUT /api/v1/profile/me
- GET /api/v1/profile/:username
- POST /api/v1/profile/photo
- GET /api/v1/skills
- GET /api/v1/events
- GET /api/v1/events/:id
- POST /api/v1/events/:id/join
- POST /api/v1/events/:id/leave
- PUT /api/v1/events/:id/needs
- POST /api/v1/org/events
- PATCH /api/v1/org/events/:id

All API success and error response shapes are documented in SPEC.md.

## Seed Data
- `npm run seed:admin --prefix server` creates the configured admin account.
- Foundation demo seed will create the skill taxonomy, builder profiles, hackathon events and organiser demo accounts. Set the demo seed password in server/.env before running it.

## Demo Accounts
Demo credentials are controlled by local environment variables and must never be committed. Builder account naming and credentials are documented in the seed script.

## Current Status
The foundation branch contains initial application wiring, authentication, profile and skill APIs, event participation APIs, and shared documentation. Onboarding/edit profile UI, organiser event forms, automated tests, the full seed script and local end-to-end verification remain to be completed before submission.
