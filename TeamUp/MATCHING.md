# TeamUp Matching & Compatibility Engine

## 1. Philosophy
TeamUp deliberately avoids "most similar skills" matching (which puts four frontend developers on the same team). Instead, candidates are ranked by **complementarity**, **shared hackathon interests**, **overlapping availability**, **balanced experience**, and **proximity**, with every card explaining *"Why this person?"*.

## 2. Scoring Formula (`server/src/modules/matching/score.js`)

$$\text{Total} = \text{round}(40 \cdot \text{Complementarity} + 20 \cdot \text{Interests} + 20 \cdot \text{Availability} + 10 \cdot \text{Experience} + 10 \cdot \text{Proximity})$$

| Component | Weight | Formula |
| --- | --- | --- |
| **Complementarity** | 40 | $\text{avg}(\text{covered}(A.\text{needs}, B.\text{roles}), \text{covered}(B.\text{needs}, A.\text{roles}))$ (For open team cards: share of `team.openRoles` covered by `builder.roles`) |
| **Interests** | 20 | Jaccard similarity $\frac{|A.\text{interests} \cap B.\text{interests}|}{|A.\text{interests} \cup B.\text{interests}|}$ |
| **Availability** | 20 | $\frac{|A.\text{slots} \cap B.\text{slots}|}{|A.\text{slots} \cup B.\text{slots}|}$ (0 overlap applies a `-6` rerank penalty) |
| **Experience** | 10 | $1 - \frac{|A.\text{level} - B.\text{level}|}{4}$ (levels 1–4) |
| **Proximity** | 10 | `1.0` same college, `0.6` same city, `0.3` remote |

## 3. Pipeline (`server/src/modules/matching/deck.service.js`)
1. **MongoDB Pre-filter:** Same event participants, not self, not swiped (or passed > 7 days ago when deck is exhausted), not blocked in either direction, not banned, not already in a full team. Projected to scoring fields only, capped at 500 candidates.
2. **In-Memory Scoring:** Computes `scorePair` for builders and `scoreTeam` for open recruiting teams.
3. **Reranking & Feedback Learning (`rerank.js`):**
   - `-6` if availability slots do not overlap.
   - `-4` per impression beyond 3 views without swipe action (max `-18`).
   - `+3` if active within the last 24 hours.
   - **Simple Feedback Learning (P2):** Tracks roles from the viewer's prior `LIKE`/`SUPER` swipes in the event; roles liked at least twice receive a proportional boost up to `+6` points.
4. **Caching (`deck.cache.js`):** Cached for 10 minutes (`DECK_CACHE_SECONDS=600`) in Upstash Redis (with in-memory TTL fallback). Cache keys include both `safety.deckRevision(userId)` (incremented atomically on block) and `user.profileVersion` (incremented on profile/needs edit).
5. **Cursor Pagination:** Returns top 50 scored items paginated in slices of 20 via base64url offset cursors.

## 4. Worked Examples

### Example 1 — Aman → Sara (PS Reference)
- **Aman:** role `FRONTEND`, needs `[BACKEND, DESIGN]`, interests `[AI, EdTech]`, slots `[evenings, weekends]`, level `2`, college `GLA`
- **Sara:** role `BACKEND`, needs `[FRONTEND]`, interests `[AI, HealthTech]`, slots `[evenings]`, level `3`, college `GLA`
- Complementarity: `avg(1/2, 1/1) = 0.75` → **30.0**
- Interests: `|{AI}| / |{AI, EdTech, HealthTech}| = 1/3` → **6.7**
- Availability: `|{evenings}| / |{evenings, weekends}| = 1/2` → **10.0**
- Experience: `1 - |2 - 3| / 4 = 0.75` → **7.5**
- Proximity: same college `1.0` → **10.0**
- **Score:** `64.2` → **64**

### Example 2 — Priya (DESIGN) → Team ChaiOps (Recruiting `DESIGN`)
- **Team ChaiOps:** openRoles `[DESIGN]`; captain Aman (interests `[AI, EdTech]`, slots `[WEEKDAY_EVE, WEEKEND_DAY]`, level `2`, college `GLA`)
- **Priya:** roles `[DESIGN, PITCH/PM]`, interests `[AI, FinTech]`, slots `[WEEKDAY_EVE]`, level `2`, college `GLA`
- Complementarity: `1 / 1 = 1.0` → **40.0**
- Interests: `1 / 3` → **6.7**
- Availability: `1 / 2 = 0.5` → **10.0**
- Experience: `1 - 0 = 1.0` → **10.0**
- Proximity: same college `1.0` → **10.0**
- **Score:** `76.7` → **77**

### Example 3 — Rohan (FRONTEND) → Kabir (FRONTEND, Remote)
- **Rohan:** roles `[FRONTEND]`, needs `[BACKEND, ML]`, interests `[Web3]`, slots `[WEEKDAY_EVE]`, level `1`, college `IITD`, city `Delhi`
- **Kabir:** roles `[FRONTEND]`, needs `[DESIGN]`, interests `[Gaming]`, slots `[WEEKEND_DAY]`, level `4`, college `NITK`, city `Surathkal`
- Complementarity: `avg(0/2, 0/1) = 0` → **0.0**
- Interests: `0` → **0.0**
- Availability: `0` → **0.0** (plus `-6` rerank down-rank)
- Experience: `1 - |1 - 4| / 4 = 0.25` → **2.5**
- Proximity: remote `0.3` → **3.0**
- **Score:** `5.5` → **6** (pushed to bottom of deck)
