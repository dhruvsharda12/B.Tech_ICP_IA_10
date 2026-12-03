# TeamUp — Member 3: Team Management & Dashboards Module

Independently runnable, integration-ready MERN + Socket.io module for **TeamUp** covering Team Management, 48-hour Invitations, Join Requests, Recruitment, Deadline-based Locking, Organiser Analytics & CSV Export, and Admin Moderation.

## 1. MongoDB Replica Set Setup (Windows)

Multi-document ACID transactions (used for team creation, seat allocation, captain transfer, leaving, and moderation) **require MongoDB to run as a replica set**. This module never silently falls back to non-atomic operations.

1. Create a data directory (if not already present):
   ```powershell
   mkdir C:\data\db
   ```
2. Start `mongod` with replica set `rs0`:
   ```powershell
   mongod --replSet rs0 --dbpath C:\data\db --bind_ip 127.0.0.1 --port 27017
   ```
3. In a new terminal, initialize the single-node replica set once:
   ```powershell
   mongosh --eval "rs.initiate()"
   ```
4. Verify `rs.status()` shows `PRIMARY`.

## 2. Running Standalone (Development)

### Backend
```powershell
cd teamup-member3-module/backend
npm install
node src/seeds/seed.js
npm run dev
```

### Frontend
```powershell
cd teamup-member3-module/frontend
npm install
npm run dev
```

## 3. Running Tests
```powershell
cd teamup-member3-module/backend
npm test
```
To run the live MongoDB replica-set integration suite:
```powershell
$env:RUN_LIVE_DB_TESTS="true"
npm test
```

## 4. Integrating into the Main TeamUp Application

1. **Models**: Ensure the host app registers Mongoose models named `User` and `Event` (or set `USER_MODEL_NAME` / `EVENT_MODEL_NAME`). Member 3 stubs (`src/models/external/`) automatically reuse `mongoose.models[name]` if already registered.
2. **Auth & Routes**:
   ```js
   import { createMember3Router } from './teamup-member3-module/backend/src/routes/index.js';
   import { setAuthMiddleware } from './teamup-member3-module/backend/src/middleware/auth.middleware.js';
   import { registerMember3SocketHandlers } from './teamup-member3-module/backend/src/socket/socketManager.js';

   setAuthMiddleware(mainAppJwtAuth);
   registerMember3SocketHandlers(mainIo);
   app.use('/api/v1', createMember3Router());
   ```
   Set `ENABLE_DEV_AUTH=false` and `ENABLE_STANDALONE_SOCKET=false` in production.
3. **Frontend**: Mount `<Member3Routes />` inside the host router and pass `externalUser` to `<AuthProvider>` and `externalSocket` to `<SocketProvider>`.
