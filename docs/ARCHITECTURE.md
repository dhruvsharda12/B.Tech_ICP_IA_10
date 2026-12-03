# TeamUp Architecture

## System overview

```text
Browser (React + Vite)
  |-- React Router: page navigation and protected layouts
  |-- TanStack Query: server state and API cache
  |-- Zustand: small client-only session/UI state
  |-- Axios: /api/v1 HTTP client
  |
  v
Express API (/api/v1)
  |-- Helmet, CORS, JSON parsing, rate limiting
  |-- Zod request and environment validation
  |-- JWT authentication and role authorization
  |-- Controllers -> services -> Mongoose models
  |
  v
MongoDB (Mongoose)
  |-- users
  |-- skills
  |-- events
  |-- eventParticipants
  |
  +-- Socket.io (future real-time modules; authenticated socket sessions)
```

## Server module boundaries
- `config`: environment validation and database connection.
- `models`: shared Mongoose model contracts.
- `routes`: HTTP route registration.
- `controllers`: HTTP input/output translation.
- `services`: business rules and persistence orchestration.
- `middlewares`: authentication, authorization, validation, errors and rate limits.
- `validators`: Zod request schemas.
- `utils`: shared response, async-handler and eligibility utilities.

## Frontend boundaries
- `app`: router and providers.
- `pages`: route-level screens.
- `components`: reusable UI.
- `features`: auth, profile, skills and events modules.
- `lib`: Axios client and shared utilities.
- `store`: Zustand client state.

## API contract
All endpoints use `/api/v1`. Successful responses use `{ success: true, data, message? }`; errors use `{ success: false, error: { code, message, details? } }`.

## Cross-member integration
Import shared models and helpers from the foundation module instead of redefining them. Matching, chat and teams modules own their respective collections and services. Avoid changing shared response shapes or auth middleware without agreement.
