# TeamUp API Reference

Base URL: `http://localhost:5000/api/v1`

All successful responses follow:

```json
{ "success": true, "data": {}, "message": "Optional message" }
```

All errors follow:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": []
  }
}
```

Pass the access token as `Authorization: Bearer <accessToken>` for protected endpoints.

## Health

### GET /health
No authentication. Returns service status and an ISO timestamp.

## Authentication

### POST /auth/register
Creates a BUILDER account. A public request cannot set a system role.

```json
{
  "name": "Alex Builder",
  "username": "alex_builder",
  "email": "alex@example.com",
  "password": "at-least-8-characters"
}
```

Returns `data.user` and `data.accessToken` with HTTP 201. Duplicate email or username returns HTTP 409.

### POST /auth/login
```json
{ "email": "alex@example.com", "password": "your-password" }
```

Returns `data.user` and a time-limited `data.accessToken`. Banned accounts and unapproved organiser accounts cannot log in.

### POST /auth/logout
Protected. Increments the user's token version, revoking previously issued access tokens. The client should also clear its stored token.

### GET /auth/me
Protected. Returns the current user.

## Profiles

### GET /profile/me
Protected. Returns the current user's profile, including their own contact links.

### PUT /profile/me
Protected. All fields are optional; unknown fields are rejected. Example:

```json
{
  "headline": "Backend developer building useful products",
  "skills": [
    { "skillId": "675000000000000000000001", "level": 4 }
  ],
  "roles": ["BACKEND", "FULLSTACK"],
  "interests": ["AI", "EdTech"],
  "availability": ["WEEKEND_DAY", "WEEKDAY_EVE"],
  "experienceLevel": 2,
  "college": "GLA University",
  "city": "Mathura",
  "links": {
    "github": "https://github.com/alex",
    "linkedin": "",
    "portfolio": ""
  },
  "whatToBuild": "An AI-powered campus assistant"
}
```

Skill levels are 1–5. Experience level is 1–4. Profile completeness is recalculated on save. The scoring model uses ten equally weighted profile sections (photo, headline, skills, builder roles, interests, availability, experience level, college, city and build goal).

### GET /profile/:username
Public profile. Contact links are intentionally omitted until the matching module adds the mutual-match authorization check.

### POST /profile/photo
Protected multipart form-data upload with field name `photo`. Accepted formats: JPG, PNG and WebP. Maximum file size: 5 MB. Image bytes are re-encoded with Sharp before Cloudinary upload to remove source EXIF metadata. Requires Cloudinary environment variables.

## Skills

### GET /skills
Public. Optional query parameters:
- `category`: exact skill category
- `search`: case-insensitive search in skill name and aliases

Returns `data.items`.

## Hackathon events

### GET /events
Public. Optional `page`, `limit`, `search` and `sort` query parameters. Supported sort fields are `startAt`, `endAt`, `createdAt` and `name`; prefix with `-` for descending order. Returns `data.items`, pagination metadata and total count.

### GET /events/:id
Public. Returns event details and organiser display name/username.

### POST /events/:id/join
Protected BUILDER. Adds the current user to the event. Duplicate active registration returns HTTP 409.

### POST /events/:id/leave
Protected BUILDER. Marks the participant as LEFT.

### PUT /events/:id/needs
Protected BUILDER and active event participant. Updates the participant's event-specific teammate needs:

```json
{ "needs": ["BACKEND", "DESIGN"] }
```

Joining and changing needs are blocked after the event's team-formation deadline.

### POST /org/events
Protected approved ORGANISER. Creates an event:

```json
{
  "name": "Campus Buildathon",
  "description": "Build a practical campus solution.",
  "startAt": "2027-02-15T09:00:00.000Z",
  "endAt": "2027-02-17T18:00:00.000Z",
  "teamDeadline": "2027-02-10T18:00:00.000Z",
  "teamMin": 2,
  "teamMax": 4,
  "themes": ["AI", "EdTech"]
}
```

The server sets `organiserId` from the authenticated user. Clients cannot assign event ownership.

### PATCH /org/events/:id
Protected approved ORGANISER and event owner. Accepts any subset of the editable event fields in the create example. The server validates the merged event values.

## Shared eligibility helpers

- `assertEventOpen(event)`: rejects unpublished/missing events and events past the team deadline.
- `assertEventParticipant(eventId, userId)`: requires active membership.
- `assertProfileCanSwipe(user)`: rejects users below the 60% profile-completeness threshold. The matching module should call this before returning swipe recommendations.

## Admin

### PATCH /admin/organisers/:id/approval
Protected ADMIN. Approve or revoke an organiser account:

```json
{ "approved": true }
```

The account must have the ORGANISER role. A pending organiser cannot log in or use protected routes until approved.
