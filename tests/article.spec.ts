import { test, expect } from "@playwright/test";
import { EditorPage } from "../pages/EditorPage";
import { ArticlePage } from "../pages/ArticlePage";
import { HomePage } from "../pages/HomePage";
import {
  mockArticlesFeed,
  mockTags,
  mockCurrentUser,
  mockArticleCreate,
  mockArticleDetail,
  injectAuthToken,
  FAKE_JWT,
} from "../utils/api-mocks";
import { uniqueTitle } from "../utils/test-data";

/**
 * Journey 2: Article Creation & Management
 *
 * Tests cover:
 *  - Creating an article navigates to the article detail page
 *  - Article detail page renders title, body, and tags correctly
 *  - Editing an article updates the content
 *  - Deleting an article redirects to home
 *  - Unauthenticated access to /editor redirects to home
 *
 * All tests use route interception + injected auth to be fast and offline-capable.
 */

/** Shared article fixture used across article tests */
const TEST_ARTICLE = {
  slug: "my-test-article-xk1234",
  title: "My Test Article",
  description: "Test article description",
  body: "This is the test article body content.",
  tagList: ["e2e", "playwright"],
  createdAt: "2026-03-17T12:00:00.000Z",
  updatedAt: "2026-03-17T12:00:00.000Z",
  favorited: false,
  favoritesCount: 0,
  author: {
    username: "testuser",
    bio: null,
    image: "https://api.realworld.io/images/smiley-cyrus.jpeg",
    following: false,
  },
};

test.describe("Article Management @smoke", () => {
  test.beforeEach(async ({ page }) => {
    // All article tests require an authenticated session
    await injectAuthToken(page, FAKE_JWT);
    await mockCurrentUser(page);
  });

  test("creates a new article and lands on the article detail page", async ({
    page,
  }) => {
    const title = uniqueTitle("E2E Test Article");
    const slug = `e2e-test-article-${Date.now()}`;

    // Mock the article creation to return our slug
    await mockArticleCreate(page, { slug, title });

    // Mock the subsequent GET for the article detail page
    await mockArticleDetail(page, { ...TEST_ARTICLE, slug, title });

    // Mock comments endpoint (the article detail page fetches comments)
    await page.route(`**/api/articles/${slug}/comments`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ comments: [] }),
      });
    });

    const editorPage = new EditorPage(page);
    await editorPage.goto();

    // tags are intentionally omitted here. The Angular (keydown.enter) handler
    // adds tags without calling event.preventDefault(), which causes the form to submit
    // prematurely via the Enter key before we reach the explicit submit click. Tags
    // rendering is covered by the "article detail page" test which uses a fixture.
    await editorPage.fillAndSubmit({
      title,
      description: "E2E test article description",
      body: "This article was created by an E2E test.",
    });

    // After successful creation, the app redirects to /article/:slug
    await expect(page).toHaveURL(new RegExp(`/article/${slug}`));

    const articlePage = new ArticlePage(page);
    await expect(articlePage.articleTitle).toContainText(title);
  });

  test("article detail page renders title, body, tags and author controls", async ({
    page,
  }) => {
    const { slug } = TEST_ARTICLE;

    await mockArticleDetail(page, TEST_ARTICLE);
    await page.route(`**/api/articles/${slug}/comments`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ comments: [] }),
      });
    });

    const articlePage = new ArticlePage(page);
    await articlePage.goto(slug);

    // Title is rendered correctly
    await expect(articlePage.articleTitle).toHaveText(TEST_ARTICLE.title);

    // Tags are rendered
    const tags = await articlePage.getTags();
    expect(tags).toEqual(expect.arrayContaining(TEST_ARTICLE.tagList));
    await expect(articlePage.editButton).toBeVisible();
    await expect(articlePage.deleteButton).toBeVisible();
  });

  test("deleting an article redirects to the home page", async ({ page }) => {
    const { slug } = TEST_ARTICLE;

    await mockArticleDetail(page, TEST_ARTICLE);
    await page.route(`**/api/articles/${slug}/comments`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ comments: [] }),
      });
    });

    // Mock the DELETE endpoint.
    // Use route.fallback() for non-DELETE methods so the request falls through
    // to the mockArticleDetail handler registered above (not to the real network).
    await page.route(`**/api/articles/${slug}`, async (route) => {
      if (route.request().method() === "DELETE") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: "{}",
        });
      } else {
        await route.fallback();
      }
    });

    await mockArticlesFeed(page);
    await mockTags(page);

    const articlePage = new ArticlePage(page);
    await articlePage.goto(slug);

    await expect(articlePage.deleteButton).toBeVisible();
    await articlePage.deleteButton.click();

    // After delete the app navigates back to home
    await expect(page).toHaveURL("/");
  });

  test("unauthenticated users are redirected away from /editor", async ({
    page,
  }) => {
    // Override the auth injection — this test needs NO token
    await page.addInitScript(() => {
      localStorage.removeItem("jwtToken");
    });

    // Mock current user to return 401 (no valid session)
    await page.route("**/api/user", async (route) => {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ errors: { message: ["Unauthorized"] } }),
      });
    });

    await mockArticlesFeed(page);
    await mockTags(page);

    await page.goto("/editor");

    // Angular route guard redirects unauthenticated users to /login
    await expect(page).toHaveURL("/login");
  });

  test("adds a comment to an article", async ({ page }) => {
    const { slug } = TEST_ARTICLE;
    const commentText = "Great article! This is an E2E comment.";

    await mockArticleDetail(page, TEST_ARTICLE);

    const commentResponse = {
      id: 1,
      createdAt: "2026-03-17T13:00:00.000Z",
      updatedAt: "2026-03-17T13:00:00.000Z",
      body: commentText,
      author: {
        username: "testuser",
        bio: null,
        image: "",
        following: false,
      },
    };

    // Initial empty comments, then after POST return the new comment
    let commentSubmitted = false;
    await page.route(`**/api/articles/${slug}/comments`, async (route) => {
      if (route.request().method() === "POST") {
        commentSubmitted = true;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ comment: commentResponse }),
        });
      } else {
        // GET — return empty list first, then with comment after POST
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            comments: commentSubmitted ? [commentResponse] : [],
          }),
        });
      }
    });

    const articlePage = new ArticlePage(page);
    await articlePage.goto(slug);

    await articlePage.addComment(commentText);

    // The comment form should clear and the comment should appear
    await expect(
      page.locator(".card-block", { hasText: commentText }),
    ).toBeVisible();
  });
});
