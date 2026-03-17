# Test Strategy: Conduit (RealWorld Angular App)

## 1. Top 4 Critical User Journeys / Quality Risks

---

### Journey 1: User Registration & Authentication

**Description**: A new visitor registers an account, logs in with those credentials, and their authenticated session persists across page navigations. This encompasses the full identity lifecycle — sign-up, sign-in, session persistence, and sign-out.

**Why it's critical**: Authentication is the gateway to all personalized features. If registration or login is broken, users cannot create articles, follow others, or favorite content. It directly impacts user acquisition (registration) and retention (login). A broken auth flow means 100% of authenticated features are inaccessible.

**Key considerations**:
- Duplicate username/email must return clear errors — the API returns `{"errors": {"username": ["has already been taken"]}}` which the UI must display
- Passwords are not validated client-side beyond presence; minimum length enforcement happens server-side
- JWT token is stored in `localStorage` as `jwtToken`; session persists across tabs and refreshes
- The Angular app uses route guards — unauthenticated access to `/editor`, `/settings` redirects to `/`
- Logout clears the token and must redirect correctly; stale token after server restart should prompt re-login

---

### Journey 2: Article Creation & Management (CRUD)

**Description**: An authenticated user creates a new article with a title, description, body, and tags; views it on the article detail page; edits it; and then deletes it. This is the core content loop of the platform.

**Why it's critical**: Articles are the primary content unit — the platform has no value without them. If create/edit/delete is broken, the entire content ecosystem fails. Business impact includes loss of author trust and platform content stagnation. The editor is also the most complex form in the app.

**Key considerations**:
- Tags are comma-separated and rendered as chips — the tag input is non-standard and can be fragile
- Article slugs are auto-generated from the title with a unique suffix; edit operations must use the correct slug
- Only the article's author can see Edit/Delete buttons on the detail page — authorization is enforced both client and server-side
- Body field uses plain textarea (not a rich editor) but is rendered as Markdown — newline handling matters
- An article with an empty title, body, or description fails silently on some implementations

---

### Journey 3: Social Engagement (Follow, Favorite, Comment)

**Description**: An authenticated user follows another user's profile, favorites an article from the global feed or detail page, adds a comment on an article, and verifies these actions are reflected in their personal feed and profile page.

**Why it's critical**: Social features are what differentiate Conduit from a static blog. Favoriting drives engagement metrics, following controls the personalized feed (the "Your Feed" tab), and comments create community. If any of these are broken, the platform feels dead and users churn.

**Key considerations**:
- Favorite/unfavorite is a toggle — the heart button count must update optimistically in the UI
- The "Your Feed" tab only appears when logged in and will be empty until the user follows someone
- Following a user is idempotent — double-following must not error
- Comments use a separate endpoint `/api/articles/:slug/comments` and only the comment author sees a delete button
- Favoriting from the article list card vs. the article detail page both call the same API but use different component states

---

### Journey 4: Content Discovery (Global Feed, Tag Filtering, Pagination)

**Description**: An unauthenticated or authenticated visitor browses the global feed, filters articles by clicking a tag in the sidebar, and paginates through results. This is often the first experience for a new visitor.

**Why it's critical**: Discovery is the top-of-funnel for the platform. If the global feed fails to load or tags don't filter correctly, visitors see a broken or empty app and immediately leave. This is the only flow available to unauthenticated users, so it must be rock-solid.

**Key considerations**:
- The API paginates at 10 articles per page using `?limit=10&offset=N`; the UI must calculate page numbers correctly
- Tag filtering switches the feed tab to the selected tag and calls `/api/articles?tag=X`; switching back to "Global Feed" must clear the tag filter
- The popular tags sidebar calls `/api/tags` — if this fails, the sidebar is empty but the page should still function
- Angular's OnPush change detection can sometimes fail to re-render the article list on tab switch — a known gotcha in the reference implementation

---

## 2. Prioritization (Ranked 1–4)

**Rank 1 — User Registration & Authentication**
Authentication underpins every other feature. Without a working auth system, no other test or user flow can proceed, and acquiring/retaining users is impossible. It must be the first thing that works and the last thing that breaks.

**Rank 2 — Article Creation & Management (CRUD)**
Articles are the core value proposition of the platform. Broken CRUD means no content, and without content the platform is an empty shell. After auth, this is the highest-risk surface area due to form complexity (tags, slug generation, Markdown rendering).

**Rank 3 — Social Engagement (Follow, Favorite, Comment)**
Social features drive retention and differentiation, but they depend on both auth (Rank 1) and articles (Rank 2) working correctly. They are high-impact but represent a secondary layer of functionality — a user can still use the platform if follows/favorites are briefly degraded.

**Rank 4 — Content Discovery (Feed, Tags, Pagination)**
Discovery is critical for first impressions but is largely read-only and less stateful than the other journeys. It is also more resilient — partial failures (empty tags sidebar, wrong page count) degrade gracefully rather than causing total breakage.

---

## 3. Test Coverage Strategy

| Priority | Primary Test Type | Reasoning | Ownership |
|----------|-------------------|-----------|-----------|
| **1. Authentication** | E2E + API | E2E validates the full UI flow (form, redirect, navbar state change). API tests validate token issuance, rejection of bad credentials, and duplicate handling — concerns invisible to the UI layer. | QA Automation (E2E), Developers (API unit tests) |
| **2. Article CRUD** | E2E + API | The editor form has complex interactions (tag chips, slug generation) that require browser-level E2E validation. API tests verify the contract (required fields, 422 errors, 403 on wrong author) separately from UI. | QA Automation (E2E), Developers (API) |
| **3. Social Engagement** | E2E + Integration | Favorite/follow are UI interactions with immediate visual feedback — E2E catches optimistic update bugs. Integration tests (calling API methods directly, asserting DB state via GET) validate the state machine without full browser overhead. | QA Automation |
| **4. Content Discovery** | E2E | Pagination and tab-switching are purely UI concerns — the logic lives in the Angular component. API tests for `/api/articles?limit&offset` are straightforward and better suited as developer-owned unit tests. | QA Automation (E2E for tab/pagination), Developers (API pagination logic) |

---

## 4. API Testing Approach (Conceptual)

### API vs UI Testing Decision

**Journey 1 — Authentication:**
- **API level**: `POST /api/users` (register), `POST /api/users/login` (login), `GET /api/user` (token validation)
  - *Why*: Token format, expiry, and error codes (401, 422) can only be verified at the API level. The UI just shows a toast — you can't assert the JWT payload in a browser test.
- **UI level**: The login form display, error message rendering, navbar change (showing username), redirect after login
  - *Why*: These are pure Angular component behaviors — the API has no awareness of navbar state.

**Journey 2 — Article CRUD:**
- **API level**: `POST /api/articles` (create), `PUT /api/articles/:slug` (update), `DELETE /api/articles/:slug` (delete), 403 when non-author attempts delete
  - *Why*: Authorization enforcement and slug generation are server-side concerns that should be tested without browser noise.
- **UI level**: The editor form tag-chip interaction, the "Edit"/"Delete" button visibility based on authorship, Markdown body rendering
  - *Why*: These are Angular-specific rendering concerns.

**Journey 3 — Social Engagement:**
- **API level**: `POST /api/articles/:slug/favorite` (idempotency, count increment), `POST /api/profiles/:username/follow`
  - *Why*: Server-side state (did the favorite count actually persist?) is only verifiable via a follow-up GET at the API level.

### Auth Handling in API Tests

Use a **setup fixture** that calls `POST /api/users/login` once before the test suite runs and stores the returned JWT. Inject the token as an `Authorization: Token <jwt>` header on all subsequent requests. For tests requiring a fresh user (registration tests), generate a unique email with a timestamp: `testuser_${Date.now()}@example.com`. Never share a single token across parallel test workers — each worker gets its own auth session.

```javascript
// Setup: obtain token once
const loginRes = await request.post('/api/users/login', {
  data: { user: { email: 'test@example.com', password: 'password' } }
});
const { token } = loginRes.json().user;

// Use in subsequent calls
const articlesRes = await request.get('/api/articles', {
  headers: { Authorization: `Token ${token}` }
});
```

### Example API Test Scenario

```
Scenario: POST /api/articles with valid payload should return 201 and article slug

Given: A valid JWT token obtained from POST /api/users/login
When:  POST /api/articles is called with:
       {
         "article": {
           "title": "My Test Article",
           "description": "Test description",
           "body": "Test body content",
           "tagList": ["test", "playwright"]
         }
       }
       Authorization: Token <jwt>
Then:  Response status is 201
And:   Response body contains article.slug matching /^my-test-article-[a-z0-9]+$/
And:   Response body contains article.author.username matching the logged-in user
And:   article.tagList contains ["test", "playwright"]

Cleanup: DELETE /api/articles/:slug with same token
```

---

## 5. Quick Wins (First Week)

**Quick Win 1: Smoke test suite for critical path (auth + article create)**
Implement a 3-test smoke suite that runs in under 60 seconds: register → login → create article. Wire it into the CI pipeline to run on every PR. This gives immediate regression detection for the most critical flows with minimal investment. The Page Object Model scaffold created for these 3 tests becomes the foundation for the full suite.

**Quick Win 2: API-level auth health check test**
Write a single API test that hits `POST /api/users/login` with valid credentials and asserts: HTTP 200, token present, token is a valid JWT format. Add a second assertion that `POST /api/users/login` with wrong password returns HTTP 422 with an `errors` body. This runs in milliseconds, requires no browser, and immediately alerts the team if the auth service is down — valuable as a pre-deploy gate.
