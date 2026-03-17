import { test, expect } from '@playwright/test';
import { HomePage } from '../pages/HomePage';
import { mockArticlesFeed, mockTags } from '../utils/api-mocks';

/**
 * Journey 4: Content Discovery (Global Feed, Tag Filtering, Pagination)
 *
 * These tests run without any authentication — they validate the unauthenticated
 * first-visit experience which is critical for top-of-funnel conversion.
 *
 * Tests cover:
 *  - Global feed loads articles on the home page
 *  - Clicking a tag in the sidebar filters articles and activates the tag tab
 *  - Clicking "Global Feed" after a tag filter clears the tag filter
 *  - Unauthenticated users see Sign In / Sign Up in the navbar (not "New Article")
 */

const JAVASCRIPT_ARTICLES = [
  {
    slug: 'react-hooks-best-practices-def456',
    title: 'React Hooks: Best Practices',
    description: 'Patterns for React Hooks',
    body: 'Body...',
    tagList: ['javascript', 'react'],
    createdAt: '2026-03-17T09:00:00.000Z',
    updatedAt: '2026-03-17T09:00:00.000Z',
    favorited: false,
    favoritesCount: 2,
    author: {
      username: 'janesmith',
      bio: null,
      image: '',
      following: false,
    },
  },
];

test.describe('Content Discovery', () => {
  test('global feed shows articles on the home page for unauthenticated users', async ({ page }) => {
    await mockArticlesFeed(page);
    await mockTags(page);

    const homePage = new HomePage(page);
    await homePage.goto();

    // The global feed tab should be active by default
    await expect(homePage.globalFeedTab).toBeVisible();

    // At least one article card should be rendered
    await expect(homePage.getArticlePreviewCards().first()).toBeVisible();
    const count = await homePage.getArticlePreviewCards().count();
    expect(count).toBeGreaterThan(0);
  });

  test('unauthenticated users see sign in/up links and no authenticated nav items', async ({ page }) => {
    await mockArticlesFeed(page);
    await mockTags(page);

    // Explicitly ensure no token in storage
    await page.addInitScript(() => localStorage.removeItem('jwtToken'));
    await page.route('**/api/user', async (route) => {
      await route.fulfill({ status: 401, body: '{}' });
    });

    const homePage = new HomePage(page);
    await homePage.goto();

    await expect(homePage.navSignIn).toBeVisible();
    await expect(homePage.navSignUp).toBeVisible();
    await expect(homePage.navNewArticle).not.toBeVisible();
  });

  test('clicking a tag in the sidebar filters the feed and shows a tag tab', async ({ page }) => {
    await mockTags(page);

    // Initial global feed
    await mockArticlesFeed(page);

    // Tag-filtered feed — only javascript articles
    await page.route('**/api/articles?**tag=javascript**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          articles: JAVASCRIPT_ARTICLES,
          articlesCount: JAVASCRIPT_ARTICLES.length,
        }),
      });
    });

    const homePage = new HomePage(page);
    await homePage.goto();

    // Sidebar should show tag pills
    await expect(homePage.tagLinks.first()).toBeVisible();

    // Click the "javascript" tag
    await homePage.clickTag('javascript');

    // A new "#javascript" tab should appear in the feed toggle and be active
    const tagTab = page.locator('.feed-toggle .nav-link', { hasText: 'javascript' });
    await expect(tagTab).toBeVisible();
    await expect(tagTab).toHaveClass(/active/);

    // The filtered articles should be shown
    const cards = homePage.getArticlePreviewCards();
    await expect(cards.first()).toBeVisible();
    const cardCount = await cards.count();
    expect(cardCount).toBe(JAVASCRIPT_ARTICLES.length);
  });

  test('switching back to global feed after tag filter clears the tag tab', async ({ page }) => {
    await mockTags(page);
    await mockArticlesFeed(page);

    // Tag feed mock
    await page.route('**/api/articles?**tag=javascript**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ articles: JAVASCRIPT_ARTICLES, articlesCount: 1 }),
      });
    });

    const homePage = new HomePage(page);
    await homePage.goto();

    // Filter by tag
    await homePage.clickTag('javascript');

    const tagTab = page.locator('.feed-toggle .nav-link', { hasText: 'javascript' });
    await expect(tagTab).toBeVisible();

    // Switch back to global feed
    await homePage.clickGlobalFeed();

    // Tag tab should be gone, global feed tab should be active
    await expect(tagTab).not.toBeVisible();
    await expect(homePage.globalFeedTab).toHaveClass(/active/);

    // All articles should be back
    const cards = homePage.getArticlePreviewCards();
    await expect(cards.first()).toBeVisible();
    const count = await cards.count();
    expect(count).toBeGreaterThan(1);
  });

  test('popular tags are displayed in the sidebar', async ({ page }) => {
    await mockArticlesFeed(page);
    await mockTags(page);

    const homePage = new HomePage(page);
    await homePage.goto();

    // At least a few tags should be visible
    const tagCount = await homePage.tagLinks.count();
    expect(tagCount).toBeGreaterThan(0);

    // Specific known tags from our fixture should be present
    await expect(homePage.tagLinks.filter({ hasText: 'javascript' })).toBeVisible();
    await expect(homePage.tagLinks.filter({ hasText: 'react' })).toBeVisible();
  });
});
