# TeamUp — Product and Engineering Specification

## Purpose
TeamUp helps hackathon participants find complementary teammates through profiles, event-based discovery, mutual likes, teams, and real-time collaboration.

## Stack
- Frontend: React + Vite, React Router, TanStack Query, Zustand, Tailwind CSS
- Backend: Node.js, Express, Mongoose, Zod, Socket.io
- Database: MongoDB
- Authentication: bcrypt password hashing and short-lived JWT access tokens

## Shared API conventions
Base path: `/api/v1`

Success:
```json
{ "success": true, "data": {}, "message": "Optional message" }
```

Error:
```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Readable message", "details": [] } }
```

## Roles
- BUILDER: create a profile, join events, discover teammates and form teams.
- ORGANISER: manage owned hackathon events after admin approval.
- ADMIN: seeded account for moderation and organiser approval.

Public registration always creates a BUILDER. Clients cannot assign ADMIN or ORGANISER roles.

## Foundation ownership
This module owns `users`, `skills`, `events`, and `eventParticipants`. Other members must import these models and must not create duplicate definitions.

## Profile contract
A user has identity and auth fields, a username, headline, photo URL, skills with levels 1–5, builder roles, interests, availability slots, experience level 1–4, college, city, links, build goals, completeness, moderation status, and organiser approval status.

## Events contract
An event has an organiser, name, start/end times, team minimum/maximum, themes, registration/team deadline, and status. Membership and per-event teammate needs live in the separate EventParticipant collection, unique by event and user.

## Events and eligibility
Only approved organisers can create and edit events they own. Builders join an event explicitly. Shared eligibility helpers must reject non-members and closed/deadline-passed events when a feature requires active participation.

## Security
Passwords are never returned. Contact links are only exposed to users with a valid mutual match (implemented by the matching module through an injected authorization check). Banned users cannot authenticate or use protected routes. Secrets only live in environment variables.

## Profile completeness and swipe eligibility
Profile completeness is calculated across ten equally weighted sections: photo, headline, skills, builder roles, interests, availability, experience level, college, city and build goal. The shared `assertProfileCanSwipe(user)` helper enforces the PS10 60% threshold. The matching/deck module must call this helper before serving swipe candidates.

## Organiser approval
Public registration always creates a BUILDER. Organiser accounts are created/seeded as pending and cannot authenticate to protected routes until approved. An ADMIN may approve or revoke an organiser through `PATCH /api/v1/admin/organisers/:id/approval`.

## Event participation
`eventParticipants` owns event membership and event-specific teammate needs. A unique compound index on `eventId + userId` prevents duplicate participant records. Shared event helpers enforce active membership and team-formation deadlines.
