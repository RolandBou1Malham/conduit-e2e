import { Page, Route } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const FIXTURES_DIR = path.join(__dirname, '..', 'fixtures', 'responses');

function loadFixture(name: string): object {
  const filePath = path.join(FIXTURES_DIR, `${name}.json`);
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

/**
 * Mock the tags endpoint — returns a static list of popular tags.
 * Use in any test that loads the home page sidebar.
 */
export async function mockTags(page: Page): Promise<void> {
  await page.route('**/api/tags', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(loadFixture('tags')),
    });
  });
}

/**
 * Mock the global articles feed endpoint.
 * Matches /api/articles with optional query params (limit, offset, tag, author, favorited).
 */
export async function mockArticlesFeed(
  page: Page,
  overrides?: Partial<{ articles: object[]; articlesCount: number }>
): Promise<void> {
  const base = loadFixture('articles') as { articles: object[]; articlesCount: number };
  const response = { ...base, ...overrides };

  await page.route('**/api/articles?**', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response),
    });
  });

  // Also match the base /api/articles without query params
  await page.route('**/api/articles', async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response),
    });
  });
}

/**
 * Mock a successful login response.
 * The fixture token is a structurally valid (but fake) JWT.
 */
export async function mockLoginSuccess(
  page: Page,
  overrides?: Partial<{ username: string; email: string }>
): Promise<void> {
  const base = loadFixture('login-success') as { user: Record<string, unknown> };
  if (overrides) {
    base.user = { ...base.user, ...overrides };
  }

  await page.route('**/api/users/login', async (route: Route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(base),
      });
    } else {
      await route.fallback();
    }
  });
}

/**
 * Mock a failed login response (wrong credentials).
 */
export async function mockLoginFailure(page: Page): Promise<void> {
  await page.route('**/api/users/login', async (route: Route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          errors: { 'email or password': ['is invalid'] },
        }),
      });
    } else {
      await route.fallback();
    }
  });
}

/**
 * Mock a successful registration response.
 */
export async function mockRegisterSuccess(
  page: Page,
  overrides?: Partial<{ username: string; email: string }>
): Promise<void> {
  const base = loadFixture('register-success') as { user: Record<string, unknown> };
  if (overrides) {
    base.user = { ...base.user, ...overrides };
  }

  await page.route('**/api/users', async (route: Route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(base),
      });
    } else {
      await route.fallback();
    }
  });
}

/**
 * Mock registration failure for a duplicate user.
 */
export async function mockRegisterDuplicateUser(page: Page): Promise<void> {
  await page.route('**/api/users', async (route: Route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          errors: {
            username: ['has already been taken'],
            email: ['has already been taken'],
          },
        }),
      });
    } else {
      await route.fallback();
    }
  });
}

/**
 * Mock GET /api/user — returns the currently authenticated user.
 * Called by the Angular app on every page load to restore session.
 */
export async function mockCurrentUser(
  page: Page,
  user?: { username: string; email: string; token: string }
): Promise<void> {
  const defaultUser = {
    email: 'testuser@example.com',
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MSwidXNlcm5hbWUiOiJ0ZXN0dXNlciIsImV4cCI6OTk5OTk5OTk5OX0.mock-signature',
    username: 'testuser',
    bio: null,
    image: 'https://api.realworld.io/images/smiley-cyrus.jpeg',
  };

  const responseUser = user ?? defaultUser;

  await page.route('**/api/user', async (route: Route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ user: responseUser }),
      });
    } else {
      await route.fallback();
    }
  });
}

/**
 * Mock a successful article creation.
 */
export async function mockArticleCreate(
  page: Page,
  overrides?: Partial<{ slug: string; title: string }>
): Promise<void> {
  const base = loadFixture('article-create-success') as { article: Record<string, unknown> };
  if (overrides) {
    base.article = { ...base.article, ...overrides };
  }

  // The deployed app calls POST /articles/ WITH a trailing slash (see ArticlesService.create).
  // Use a regex so we match both /articles and /articles/ defensively.
  await page.route(/\/api\/articles\/?$/, async (route: Route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(base),
      });
    } else {
      await route.fallback();
    }
  });
}

/**
 * Mock a single article GET (article detail page).
 */
export async function mockArticleDetail(
  page: Page,
  article: Record<string, unknown>
): Promise<void> {
  const slug = article['slug'] as string;
  await page.route(`**/api/articles/${slug}`, async (route: Route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ article }),
    });
  });
}

/**
 * Mock the favorite/unfavorite toggle.
 * Returns the article with favorited toggled and count adjusted.
 */
export async function mockFavoriteToggle(
  page: Page,
  slug: string,
  initiallyFavorited: boolean,
  initialCount: number
): Promise<void> {
  await page.route(`**/api/articles/${slug}/favorite`, async (route: Route) => {
    const isFavoriting = route.request().method() === 'POST';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        article: {
          slug,
          title: 'Test Article',
          favorited: isFavoriting ? !initiallyFavorited : initiallyFavorited,
          favoritesCount: isFavoriting ? initialCount + 1 : initialCount - 1,
          author: { username: 'johndoe', bio: null, image: '', following: false },
          tagList: [],
          body: '',
          description: '',
          createdAt: '2026-03-17T00:00:00Z',
          updatedAt: '2026-03-17T00:00:00Z',
        },
      }),
    });
  });
}

/**
 * Inject a JWT token into localStorage to simulate an already-logged-in session.
 * Call this before page.goto() or after navigation to seed auth state without
 * going through the login UI.
 */
export async function injectAuthToken(page: Page, token: string): Promise<void> {
  await page.addInitScript((t: string) => {
    localStorage.setItem('jwtToken', t);
  }, token);
}

/**
 * A fake but structurally valid JWT for use in tests.
 * Payload: { id: 1, username: "testuser", exp: 9999999999 }
 */
export const FAKE_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MSwidXNlcm5hbWUiOiJ0ZXN0dXNlciIsImV4cCI6OTk5OTk5OTk5OX0.mock-signature';
