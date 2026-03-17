# Conduit E2E Test Suite

Production-ready Playwright E2E tests for [Conduit](https://demo.realworld.show/) — the RealWorld Angular blogging app.

---

## Prerequisites

| Requirement | Version |
|-------------|---------|
| Node.js | ≥ 18.0.0 (tested on 20 LTS) |
| npm | ≥ 9.0.0 |

No other global dependencies are required. Playwright downloads its own browser binaries.

---

## Installation

```bash
# 1. Clone the repository
git clone <your-repo-url>
cd <repo-name>

# 2. Install npm dependencies
npm install

# 3. Install Playwright browser binaries (Chromium only, ~170 MB)
npx playwright install chromium --with-deps

# 4. Cache the Angular app (run ONCE, requires internet — skippable if cache is already committed)
npm run setup
```

> **Why step 4?** Tests run against a local caching proxy (`localhost:3000`) instead of
> `demo.realworld.show` directly. This avoids DNS/network flakiness in the test runner.
> After `npm run setup` the app files are saved to `fixtures/app-cache/` and tests
> run fully offline from that point on. If the cache folder is already in the repo
> (committed by the author), you can skip this step.

---

## Running Tests

### Run all tests (headless)
```bash
npm test
```

### Run in headed mode (watch the browser)
```bash
npm run test:headed
```

### Run with the interactive Playwright UI (recommended for debugging)
```bash
npm run test:ui
```

### Run a specific test file
```bash
npm run test:auth        # Authentication tests
npm run test:articles    # Article CRUD tests
npm run test:social      # Social engagement tests (favorites, follow, comments)
```

### Run only smoke tests
```bash
npm run test:smoke
```

### Debug a specific test interactively
```bash
npm run test:debug
```

### View the HTML test report
```bash
# After running tests, open the report
npm run test:report
```

The report opens at `playwright-report/index.html` and shows:
- Pass/fail status per test
- Screenshots, videos, and traces for failed tests
- Timeline of network requests per test

---

## Project Structure

```
├── tests/
│   ├── auth.spec.ts         # Journey 1: User registration & login (@smoke)
│   ├── article.spec.ts      # Journey 2: Article CRUD (@smoke)
│   ├── social.spec.ts       # Journey 3: Favorites, follows, comments
│   └── discovery.spec.ts    # Journey 4: Global feed, tags, pagination
│
├── pages/                   # Page Object Model
│   ├── BasePage.ts          # Shared nav + base helpers
│   ├── RegisterPage.ts
│   ├── LoginPage.ts
│   ├── HomePage.ts
│   ├── EditorPage.ts
│   └── ArticlePage.ts
│
├── utils/
│   ├── api-mocks.ts         # Route interception helpers for all API endpoints
│   └── test-data.ts         # Unique data generators (no test conflicts)
│
├── fixtures/
│   └── responses/           # Static JSON fixtures served by route intercepts
│       ├── articles.json
│       ├── tags.json
│       ├── login-success.json
│       ├── register-success.json
│       └── article-create-success.json
│
├── playwright.config.ts     # Playwright configuration
├── .github/workflows/
│   └── tests.yml            # CI/CD pipeline (GitHub Actions)
├── STRATEGY.md              # Test strategy document
└── README.md
```

---

## Key Architectural Decisions

### 1. Playwright over Cypress
Playwright was chosen for:
- **Native TypeScript support** without additional configuration
- **Superior route interception API** (`page.route()`) that works with Angular's HTTP client
- **Better parallelism** — workers run in separate OS processes, not browser tabs
- **Offline capability** — all API calls are intercepted using static fixtures

### 2. Route Interception as the Offline Layer
All tests use `page.route()` to intercept API calls and serve responses from local fixture files in `fixtures/responses/`. This means:
- Tests run **without a live backend** after setup
- Multiple developers can run tests simultaneously **without data conflicts**
- Tests are **fast** — no network latency, no server-side race conditions
- No test cleanup is needed — fixtures don't modify real state

### 3. Auth via localStorage Injection
Rather than going through the login UI on every test, authenticated tests use `injectAuthToken()` — an `addInitScript` that sets `localStorage.jwtToken` before the page loads. This:
- Eliminates 1-2 seconds of login UI per test
- Tests auth behavior in isolation (login UI is tested in its own spec)
- Pairs with a mocked `GET /api/user` response to restore Angular's auth state

### 4. Page Object Model
Each page has a corresponding class in `pages/` that encapsulates:
- Locators (defined once, not repeated in tests)
- Action helpers (`login()`, `fillAndSubmit()`, etc.)
- State queries (`isLoggedIn()`, `getErrorMessages()`, etc.)

This means selector changes only need to be updated in one place.

### 5. Unique Test Data
`utils/test-data.ts` provides timestamp-based generators (`uniqueUsername()`, `uniqueEmail()`, `uniqueTitle()`) so parallel test runs never collide on usernames or article titles.

### 6. CI Sharding
The GitHub Actions workflow shards the test suite across 2 runners using `--shard=1/2` and `--shard=2/2`, halving wall-clock time. A merge step combines shard reports into a single HTML artifact.

---

## Trade-offs

| Decision | Trade-off |
|----------|-----------|
| Full route interception | Tests don't validate real backend behavior. Complement with dedicated API tests (see STRATEGY.md §4) |
| Chromium only | Faster CI; add Firefox/WebKit matrix when suite matures |
| No global setup for real auth | The seeded `SEEDED_USER` in `test-data.ts` is available for live-server smoke runs but not used in the main suite |
| Static fixtures | If the real API contract changes, fixtures must be updated manually — consider generating them from a contract test |

---

## Time Spent

| Phase | Time |
|-------|------|
| App exploration & STRATEGY.md | ~1.5 hours |
| Test architecture & page objects | ~1.5 hours |
| Writing test specs | ~2 hours |
| CI/CD pipeline | ~30 minutes |
| README & polish | ~30 minutes |
| **Total** | **~6 hours** |
