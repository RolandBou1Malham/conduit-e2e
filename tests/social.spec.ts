import { test, expect } from '@playwright/test';
import { HomePage } from '../pages/HomePage';
import { ArticlePage } from '../pages/ArticlePage';
import {
  mockArticlesFeed,
  mockTags,
  mockCurrentUser,
  mockArticleDetail,
  mockFavoriteToggle,
  injectAuthToken,
  FAKE_JWT,
} from '../utils/api-mocks';

/**
 * Journey 3: Social Engagement (Follow, Favorite, Comment)
 *
 * Tests cover:
 *  - Favoriting an article from the home feed updates the count
 *  - Favoriting from the article detail page updates the count
 *  - Following an author from an article detail page reflects in the button state
 *
 * All tests run with mocked API and injected auth — no live server required.
 */

const ARTICLE_SLUG = 'how-to-learn-javascript-efficiently-abc123';

const ARTICLE_FIXTURE = {
  slug: ARTICLE_SLUG,
  title: 'How to Learn JavaScript Efficiently',
  description: 'A comprehensive guide',
  body: 'Full article body content here.',
  tagList: ['javascript', 'beginners'],
  createdAt: '2026-03-17T10:00:00.000Z',
  updatedAt: '2026-03-17T10:00:00.000Z',
  favorited: false,
  favoritesCount: 2,
  author: {
    username: 'johndoe',
    bio: null,
    image: 'https://api.realworld.io/images/smiley-cyrus.jpeg',
    following: false,
  },
};

test.describe('Social Engagement', () => {
  test.beforeEach(async ({ page }) => {
    await injectAuthToken(page, FAKE_JWT);
    await mockCurrentUser(page);
  });

  test('favoriting an article from the home feed increases the favorite count', async ({ page }) => {
    await mockTags(page);

    // Initially the article has 2 favorites and is not favorited
    await mockArticlesFeed(page, {
      articles: [{ ...ARTICLE_FIXTURE, favorited: false, favoritesCount: 2 }],
      articlesCount: 1,
    });

    // Mock the favorite POST to return updated state
    await mockFavoriteToggle(page, ARTICLE_SLUG, false, 2);

    const homePage = new HomePage(page);
    await homePage.goto();

    // Wait for article cards to render
    await expect(homePage.getArticlePreviewCards().first()).toBeVisible();

    const initialCount = await homePage.getFavoriteCount(0);
    expect(initialCount).toBe(2);

    // Click the favorite button on the first article
    await homePage.getFavoriteButton(0).click();

    // Count should increment
    await expect(homePage.getFavoriteButton(0)).toContainText('3');
  });

  test('favoriting an article from the article detail page updates the count', async ({ page }) => {
    await mockArticleDetail(page, { ...ARTICLE_FIXTURE, favorited: false, favoritesCount: 5 });

    await page.route(`**/api/articles/${ARTICLE_SLUG}/comments`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ comments: [] }),
      });
    });

    await mockFavoriteToggle(page, ARTICLE_SLUG, false, 5);

    const articlePage = new ArticlePage(page);
    await articlePage.goto(ARTICLE_SLUG);

    const initialCount = await articlePage.getFavoriteCount();
    expect(initialCount).toBe(5);

    await articlePage.favoriteButton.click();

    // Count should update to 6
    await expect(articlePage.favoriteButton).toContainText('6');
  });

  test('following an author updates the follow button state', async ({ page }) => {
    await mockArticleDetail(page, {
      ...ARTICLE_FIXTURE,
      author: { ...ARTICLE_FIXTURE.author, following: false },
    });

    await page.route(`**/api/articles/${ARTICLE_SLUG}/comments`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ comments: [] }),
      });
    });

    // Mock follow POST
    await page.route(`**/api/profiles/${ARTICLE_FIXTURE.author.username}/follow`, async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            profile: {
              username: ARTICLE_FIXTURE.author.username,
              bio: null,
              image: '',
              following: true,
            },
          }),
        });
      } else {
        await route.continue();
      }
    });

    const articlePage = new ArticlePage(page);
    await articlePage.goto(ARTICLE_SLUG);

    // Follow button should say "Follow johndoe" initially
    await expect(articlePage.followButton).toContainText('Follow');
    await articlePage.followButton.click();

    // After clicking, it should show "Unfollow johndoe"
    await expect(articlePage.followButton).toContainText('Unfollow');
  });

  test('personal feed tab is visible to authenticated users', async ({ page }) => {
    await mockTags(page);
    await mockArticlesFeed(page);

    // Mock the personal feed endpoint
    await page.route('**/api/articles/feed**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ articles: [], articlesCount: 0 }),
      });
    });

    const homePage = new HomePage(page);
    await homePage.goto();

    // "Your Feed" tab should only appear for authenticated users
    await expect(homePage.yourFeedTab).toBeVisible();

    // Clicking it should switch the active tab
    await homePage.clickYourFeed();
    await expect(homePage.yourFeedTab).toHaveClass(/active/);
  });
});
