# TeamUp Foundation Test Plan

## Automated tests

Run from the repository root:

```bash
npm test --prefix server
npm run build --prefix client
```

The API integration suite uses `TEST_MONGO_URI`, defaulting to `mongodb://127.0.0.1:27017/teamup_test`. It clears the test collections at the start of the run. Never point `TEST_MONGO_URI` at a development or production database.

The CI workflow starts a temporary MongoDB 7 service, runs the backend unit/integration tests, and builds the frontend.

Covered automated scenarios:
- Duplicate registration and incorrect password
- Expired JWT and post-logout token revocation
- Builder blocked from admin-only organiser approval
- Unapproved organiser login denial and admin approval
- Invalid profile level rejected by Zod
- Contact links omitted from public profile responses
- Unsupported photo MIME type rejected before Cloudinary upload
- Duplicate active event registration rejected
- Profile completeness calculation and 60% swipe threshold helper

## Manual browser checks

1. Open `/events` in a fresh browser session. It must redirect to `/login`.
2. Register a new account. It must be assigned the BUILDER role regardless of extra fields sent by the client.
3. Finish `/onboarding`, refresh the page, and confirm the token-backed session is restored.
4. Open `/profile/edit`, update skills and availability, and save. Confirm the profile summary shows the calculated completeness.
5. Open `/u/:username` in a signed-out browser. Confirm contact links are absent.
6. Upload a valid JPG/PNG/WebP after configuring Cloudinary. Confirm the uploaded image displays and its source EXIF metadata has been removed by re-encoding.
7. Join an event and attempt to join again. The second request must return HTTP 409.
8. Log out and refresh a protected page. The browser must return to login.
9. Log in as an unapproved organiser. Login must be rejected. Approve the account using the admin endpoint, then login again.
10. Attempt to update an event owned by another organiser. The API must return HTTP 403.

## Not yet covered
- Full frontend component tests for route guarding and form interactions
- GitHub OAuth and email verification
- Full database-backed tests for profile photo Cloudinary success/failure
- Matching, swiping, chat, teams, reports and blocks, which are owned by other team modules
