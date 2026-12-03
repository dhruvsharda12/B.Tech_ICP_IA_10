# TeamUp | PS 10 — Hackathon Teammate Matching

TeamUp helps hackathon participants find teammates with complementary skills, shared interests and compatible availability.

## Team
| Name | Roll No. | GitHub | Primary responsibility |
|---|---|---|---|
| Dhiru | — | dhruvsharda12 | Foundation, authentication, profiles, skills and hackathon events |

## Live Links
- Frontend: Not deployed yet
- Backend: Not deployed yet
- Demo video: To be recorded

## Tech Stack
- Frontend: React, Vite, React Router, TanStack Query, Zustand, Tailwind CSS
- Backend: Node.js, Express, Mongoose, Zod, JWT, bcrypt
- Database: MongoDB Atlas
- Uploads: Cloudinary and Sharp
- Security: Helmet, CORS, express-rate-limit

## Features
- [x] React/Vite and Express/Mongoose foundation
- [x] Zod environment and request validation
- [x] JWT registration, login, logout and protected routes
- [x] Role authorization, seeded admin and organiser approval
- [x] Builder profile, skill taxonomy and three-step onboarding
- [x] Public profile pages with contact links hidden
- [x] Hackathon listing, details, join/leave and event-specific needs
- [x] Approved-organiser event creation and ownership-checked updates
- [x] Demo seed for 150 builders, two events and organiser accounts
- [ ] Matching, swiping, chat, teams and safety modules (owned by other team members)
- [ ] GitHub OAuth and email verification (P1)
- [ ] Match-authorized contact-link reveal integration
- [ ] Live deployment and demo recording

## Architecture
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [SPEC.md](SPEC.md) and [docs/API.md](docs/API.md).

## Local Setup
1. Install Node.js 20 or later.
2. Copy `server/.env.example` to `server/.env`; configure MongoDB Atlas, a random JWT secret and unique admin/demo passwords.
3. Copy `client/.env.example` to `client/.env`.
4. Install dependencies:
   ```bash
   npm install
   npm install --prefix server
   npm install --prefix client
   ```
5. Seed the admin and demo data:
   ```bash
   npm run seed:admin --prefix server
   npm run seed:foundation --prefix server
   ```
6. Start both applications from the repository root with `npm run dev`.
7. Frontend: http://localhost:5173
8. Backend health: http://localhost:5000/api/v1/health

Run checks:
```bash
npm test --prefix server
npm run build --prefix client
```

## Test Credentials
Seeded accounts use the passwords configured in local environment variables. Do not commit real passwords.

| Role | Email | Password source |
|---|---|---|
| Builder | builder001@teamup.demo | `SEED_DEMO_PASSWORD` |
| Approved organiser | approved.organiser@teamup.demo | `SEED_DEMO_PASSWORD` |
| Pending organiser | pending.organiser@teamup.demo | `SEED_DEMO_PASSWORD` (login denied until approved) |
| Admin | Value of `ADMIN_EMAIL` | `ADMIN_PASSWORD` |

## API Documentation
See [docs/API.md](docs/API.md) for request examples, response formats, status codes and foundation endpoints.

## Known Limitations
- The matching module must call `assertProfileCanSwipe()` before returning a swipe deck.
- Contact links remain hidden until the matching module provides a mutual-match authorization check.
- GitHub OAuth, email verification, deployment and demo recording are not implemented yet.
- CI runs backend unit tests and a frontend production build. Database-backed end-to-end tests remain to be added.

## Environment and secrets
Never commit `.env` files. Every variable read by the server/client is documented in its `.env.example`. Replace all placeholder values before running the application.
