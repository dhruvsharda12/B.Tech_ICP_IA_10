# TeamUp Matching Engine & Swipes (`MATCHING.md`)

**Module Owner:** Member 2 (`feature/matching` / `Tanmay-Member-2`)  
**Implementation:** [score.js](server/src/modules/matching/score.js), [deck.service.js](server/src/modules/matching/deck.service.js), [cache.service.js](server/src/modules/matching/cache.service.js), [quota.service.js](server/src/modules/matching/quota.service.js), [swipe.service.js](server/src/modules/matching/swipe.service.js), [match.service.js](server/src/modules/matching/match.service.js)

---

## 1. Deterministic Compatibility Scoring Formula

$$\text{Score} = 40 \times C + 20 \times I + 20 \times A + 10 \times E + 10 \times P$$

The total score is rounded to the nearest integer (`0–100`), while each component in `parts` is rounded to 1 decimal place. No external AI/LLM is used; every score is deterministic and explainable.

### Explanation of the Five Weights

| Symbol | Weight | Component | Definition & Rationale |
| --- | --- | --- | --- |
| **C** | **40%** | **Role Complementarity** | $\frac{1}{2}\left(\frac{\|A_{\text{needs}} \cap B_{\text{roles}}\|}{\|A_{\text{needs}}\|} + \frac{\|B_{\text{needs}} \cap A_{\text{roles}}\|}{\|B_{\text{needs}}\|}\right)$. Highest weight because balanced hackathon squads (e.g., Frontend + Backend + Design) ship faster than redundant roles. |
| **I** | **20%** | **Interest Similarity** | Jaccard index $\frac{\|A_{\text{interests}} \cap B_{\text{interests}}\|}{\|A_{\text{interests}} \cup B_{\text{interests}}\|}$. Aligns builders on shared hackathon tracks (e.g., AI, FinTech, Climate). |
| **A** | **20%** | **Availability Overlap** | $\frac{\|A_{\text{slots}} \cap B_{\text{slots}}\|}{\|A_{\text{slots}} \cup B_{\text{slots}}\|}$. Ensures teammates can actually code and demo during the same hackathon hours. |
| **E** | **10%** | **Experience Proximity** | $1 - \frac{\min(4, \|A_{\text{exp}} - B_{\text{exp}}\|)}{4}$ (for 1–5 levels). Moderates skill-gap friction while allowing mixed-level mentoring. |
| **P** | **10%** | **Location Proximity** | `1.0` for same college, `0.6` for same city, `0.3` otherwise. Rewards in-person coordination without excluding remote teammates. |

### Edge-Case & Zero-Denominator Policy

- **Empty needs (`|needs| === 0`)**: Coverage for that side is `0` so incomplete/blank profiles never earn free complementarity points.
- **Empty interests or availability (`|union| === 0`)**: `calculateJaccard` and `calculateAvailability` return `0` safely without `NaN`.
- **Missing or non-numeric `experienceLevel`**: Returns `0` so incomplete profiles do not receive unearned experience points.
- **Missing `college` or `city`**: Gracefully falls down the ladder (`same college -> same city -> 0.3 baseline`).

---

## 2. Three Worked Examples (Verified Against `score.js`)

### Example 1 — Aman & Sara (PS Reference Example = `64`)

- **Aman:** `roles: ["FRONTEND"]`, `needs: ["BACKEND", "DESIGN"]`, `interests: ["AI", "WEB"]`, `availability: ["SAT_MORNING", "SAT_EVENING", "SUN_MORNING"]`, `experienceLevel: 3`, `college: "NIT Trichy"`, `city: "Trichy"`
- **Sara:** `roles: ["BACKEND"]`, `needs: ["FRONTEND"]`, `interests: ["AI", "FINTECH"]`, `availability: ["FRI_NIGHT", "SAT_EVENING", "SUN_MORNING"]`, `experienceLevel: 4`, `college: "NIT Trichy"`, `city: "Trichy"`

Calculation:
- $C = \frac{1/2 + 1/1}{2} = 0.75 \implies 40 \times 0.75 = \mathbf{30}$
- $I = \frac{|\{\text{AI}\}|}{|\{\text{AI, WEB, FINTECH}\}|} = \frac{1}{3} \implies 20 \times \frac{1}{3} = \mathbf{6.7}$ (`6.666...`)
- $A = \frac{|\{\text{SAT\_EVENING, SUN\_MORNING}\}|}{|\{\text{FRI\_NIGHT, SAT\_MORNING, SAT\_EVENING, SUN\_MORNING}\}|} = \frac{2}{4} = 0.5 \implies 20 \times 0.5 = \mathbf{10}$
- $E = 1 - \frac{|3 - 4|}{4} = 0.75 \implies 10 \times 0.75 = \mathbf{7.5}$
- $P = 1.0 \text{ (same college)} \implies 10 \times 1.0 = \mathbf{10}$
- **Total:** $\text{round}(30 + 6.6667 + 10 + 7.5 + 10) = \mathbf{64}$

### Example 2 — Aman & Kabir (`80`)

- **Kabir:** `roles: ["BACKEND", "DESIGN"]`, `needs: ["FRONTEND"]`, `interests: ["AI", "WEB", "CLIMATE"]`, `availability: ["SAT_MORNING", "SAT_EVENING"]`, `experienceLevel: 4`, `college: "IIIT Trichy"`, `city: "Trichy"`

Calculation:
- $C = \frac{2/2 + 1/1}{2} = 1.0 \implies \mathbf{40}$
- $I = \frac{2}{3} \implies \mathbf{13.3}$ (`13.333...`)
- $A = \frac{2}{3} \implies \mathbf{13.3}$ (`13.333...`)
- $E = 1 - \frac{|3 - 4|}{4} = 0.75 \implies \mathbf{7.5}$
- $P = 0.6 \text{ (same city, different college)} \implies \mathbf{6}$
- **Total:** $\text{round}(40 + 13.3333 + 13.3333 + 7.5 + 6) = \mathbf{80}$

### Example 3 — Team Card (`scoreTeam(Neural Ninjas, Captain Meera, Aman) = 71`)

- **Team `Neural Ninjas`:** `filledRoles: ["BACKEND", "ML"]`, `openRoles: ["FRONTEND", "DESIGN"]`, `interests: ["AI", "WEB", "HEALTH"]`, `availability: ["SAT_MORNING", "SAT_EVENING", "SUN_MORNING"]`, `avgExperienceLevel: 4`, `college: "NIT Trichy"`, `city: "Trichy"`
- **Builder (`Aman`):** Same profile as Example 1.

Calculation:
- Aman's needs (`BACKEND`, `DESIGN`) covered by team filled roles (`BACKEND`, `ML`) = `1/2 = 0.5`; team's open roles (`FRONTEND`, `DESIGN`) covered by Aman (`FRONTEND`) = `1/2 = 0.5` $\implies C = \frac{0.5 + 0.5}{2} = 0.5 \implies \mathbf{20}$
- $I = \frac{|\{\text{AI, WEB}\}|}{|\{\text{AI, WEB, HEALTH}\}|} = \frac{2}{3} \implies \mathbf{13.3}$
- $A = \frac{3}{3} = 1.0 \implies \mathbf{20}$
- $E = 0.75 \implies \mathbf{7.5}$
- $P = 1.0 \text{ (same college)} \implies \mathbf{10}$
- **Total:** $\text{round}(20 + 13.3333 + 20 + 7.5 + 10) = \mathbf{71}$

---

## 3. Candidate Generation & Deterministic Re-ranking

1. **Pre-filtering in MongoDB (`deck.service.js`)**:
   - Runs parallel indexed `.lean()` queries with field projection (`.select(...)`) — zero N+1 queries:
     - Same event (`eventParticipants`)
     - Excludes current user (`_id !== viewerId`)
     - Excludes active `LIKE`/`SUPER_LIKE` and active 7-day `PASS` cooldowns (`cooldownUntil > now`), while allowing expired `PASS` cooldowns (`cooldownUntil <= now`)
     - Excludes blocked users in **both** directions (`blocks`)
     - Excludes banned users (`isBanned`, `status === 'BANNED'`)
     - Excludes users in full teams (`teams` + `memberships`)
     - Enforces `teamFormationDeadline` / `deadline` (`403 EVENT_DEADLINE_PASSED`)
     - Enforces `requireCompleteProfile` when enabled
     - Applies optional `targetType`, `roles`, `availability`, and `skills` filters
   - Caps raw MongoDB candidate fetch at **`500`** (`MAX_CANDIDATE_POOL`).
2. **In-Memory Scoring & Separate Re-ranking**:
   - `compatibilityScore` and `scoreBreakdown` remain 100% consistent with the PS formula.
   - A separate `rankScore` adjusts ordering:
     - `-8` when `parts.availability === 0` (no overlapping availability)
     - `-3 * (shownCount - 3)` (capped at `-12`) when shown `> 3` times without action
     - `+3` if active within 24h (`+1.5` within 72h)
     - Optional feedback-based role affinity boost (`0..3`) from recent `LIKE`s
   - Deterministic tie-breaking: `rankScore desc` → `compatibilityScore desc` → `lastActiveAt desc` → `targetId asc`.
   - Capped at top **`50`** ranked cards, served with cursor pagination (**20 per page** by default).

### Complexity Analysis

- Let $N \le 500$ be the pre-filtered candidate pool and $K$ be the average number of attributes per profile (`roles`, `needs`, `interests`, `availability`, typically $K < 20$).
- **Scoring time:** $O(N \cdot K)$ using `Map`/`Set` lookups.
- **Sorting time:** $O(N \log N)$ with deterministic comparator.
- **Memory:** $O(N)$ projected lightweight documents, capped at $50$ cached items per deck key.

---

## 4. Upstash Redis Caching & Daily Quotas

- **Cache-Aside Strategy (`cache.service.js`)**:
  - TTL: **`600` seconds** (`DECK_CACHE_TTL_SECONDS = 600`).
  - Versioned Cache Key:
    `teamup:deck:<eventId>:<userId>:v<eventVer>:<userVer>:<filtersHash>`
  - **Invalidation Hooks**: Version bump (`INCR`) on profile updates, event need/setting updates, swipes, undo, blocks/bans, and team membership changes.
  - **Live Revalidation**: Every cache `HIT` runs `revalidateDeckItems()` against live MongoDB `blocks`, `isBanned`, `swipes`, `teams`, and `event.deadline` so stale cache entries can never bypass safety or eligibility rules.
  - **Controlled DB Fallback**: If `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` are absent or Redis throws, `getCachedDeck` falls back cleanly to MongoDB (`cacheStatus: 'FALLBACK'`).
- **Daily Quotas (`quota.service.js`)**:
  - **100 swipes / UTC day** (`DAILY_SWIPE_LIMIT = 100`) and **1 PASS undo / UTC day** (`DAILY_UNDO_LIMIT = 1`).
  - Uses atomic Redis `INCR` + `EXPIRE` with rollback on limit breach, backed by an atomic MongoDB `SwipeQuota` fallback (`findOneAndUpdate` + unique `{ userId, dateKey }` index handling concurrent `E11000`).

---

## 5. Unique Indexes & Concurrency-Safe Mutual Matching

- **`swipes` unique index:** `{ eventId: 1, fromUser: 1, targetType: 1, targetId: 1 }`
  - Prevents duplicate directional swipes. Simultaneous identical retries hit `E11000`, refund any extra quota unit, and return the existing swipe/match idempotently.
- **`matches` unique index:** `{ eventId: 1, pairKey: 1 }`
  - `pairKey` is built deterministically from sorted user IDs (`min(a,b):max(a,b)`, or `TEAM:<teamId>:<sortedUsers>`).
  - Under simultaneous mutual `LIKE` requests, both persist their directional `Swipe`, then race on `Match.findOneAndUpdate({ eventId, pairKey }, { $setOnInsert: ... }, { upsert: true, new: true, includeResultMetadata: true })`.
  - MongoDB guarantees **only one** request sees `lastErrorObject.updatedExisting === false` (`isNewMatch = true`); any `E11000` race falls back to `Match.findOne` with `isNewMatch = false`.
  - **Only** the single `isNewMatch === true` winner calls `dispatchNewMatchEvents()` to create the logical chat conversation and emit `match:new` to Member 4.
  - **Reconciliation (`reconcileMatches`)**: Recovers any mutual `LIKE` pairs missing a `Match` doc or `Match` docs with `notificationDispatched: false` using atomic claim-before-emit (`findOneAndUpdate({ _id, notificationDispatched: false }, { $set: { notificationDispatched: true } })`).

---

## 6. Known Limitations & Optional Learning Strategy

- **Known Limitations:**
  - Team-card mutual matching assumes the team captain's `LIKE` on the builder represents team intent; multi-member team voting is deferred to Member 3's join-request workflow.
  - When Redis is completely offline, `DeckImpression` bulk writes and `SwipeQuota` rely on MongoDB latency rather than edge caching.
- **Optional Learning Strategy (Implemented & Extensible):**
  - `deck.service.js` includes a bounded (`+0..3`) **feedback-based role affinity boost** derived from the user's last 20 `LIKE` / `SUPER_LIKE` targets. Because it only influences `rankScore` and never alters `compatibilityScore`, displayed percentages remain strictly faithful to the PS formula.
  - `SUPER_LIKE` is supported in `Swipe` schema, `swipe.service.js`, and the UI action bar without breaking mutual match symmetry.
