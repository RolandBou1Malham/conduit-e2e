import { test, expect } from '@playwright/test';
import { RegisterPage } from '../pages/RegisterPage';
import { LoginPage } from '../pages/LoginPage';
import { HomePage } from '../pages/HomePage';
import {
  mockTags,
  mockArticlesFeed,
  mockLoginSuccess,
  mockLoginFailure,
  mockRegisterSuccess,
  mockRegisterDuplicateUser,
  mockCurrentUser,
  injectAuthToken,
  FAKE_JWT,
} from '../utils/api-mocks';
import { uniqueUsername, uniqueEmail, TEST_PASSWORD } from '../utils/test-data';

/**
 * Journey 1: User Authentication
 *
 * Tests cover:
 *  - Successful registration with unique credentials
 *  - Registration error on duplicate username/email
 *  - Successful login redirects to home with authenticated navbar
 *  - Failed login shows inline error
 *  - Session persistence via injected JWT (simulates page refresh)
 *  - Logout clears session and restores unauthenticated navbar
 *
 * All API calls are intercepted so tests run offline and without conflicts.
 */

test.describe('User Authentication @smoke', () => {
  test('registers a new user and lands on the home page as authenticated', async ({ page }) => {
    const username = uniqueUsername('newuser');
    const email = uniqueEmail('newuser');

    // Intercept all API calls that will fire during/after registration
    await mockRegisterSuccess(page, { username, email });
    await mockCurrentUser(page, {
      username,
      email,
      token: FAKE_JWT,
    });
    await mockArticlesFeed(page);
    await mockTags(page);

    const registerPage = new RegisterPage(page);
    await registerPage.goto();

    await registerPage.register(username, email, TEST_PASSWORD);

    // After successful registration, the Angular app redirects to '/'
    await expect(page).toHaveURL('/');

    // The navbar should now show the authenticated links
    const homePage = new HomePage(page);
    await expect(homePage.navNewArticle).toBeVisible();
    await expect(homePage.navSignIn).not.toBeVisible();
    await expect(homePage.navSignUp).not.toBeVisible();
  });

  test('shows error messages when registering with duplicate credentials', async ({ page }) => {
    await mockRegisterDuplicateUser(page);

    const registerPage = new RegisterPage(page);
    await registerPage.goto();

    await registerPage.register('existinguser', 'existing@example.com', TEST_PASSWORD);

    // The form should display server-returned validation errors
    const errors = await registerPage.getErrorMessages();
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.toLowerCase().includes('taken'))).toBe(true);

    // Must stay on the register page — no redirect on error
    await expect(page).toHaveURL(/\/register/);
  });

  test('logs in with valid credentials and shows authenticated navbar @smoke', async ({ page }) => {
    await mockLoginSuccess(page);
    await mockCurrentUser(page);
    await mockArticlesFeed(page);
    await mockTags(page);

    const loginPage = new LoginPage(page);
    await loginPage.goto();

    await loginPage.login('testuser@example.com', TEST_PASSWORD);

    // Successful login redirects to home
    await expect(page).toHaveURL('/');

    const homePage = new HomePage(page);
    await expect(homePage.navNewArticle).toBeVisible();
    await expect(homePage.navSettings).toBeVisible();
    await expect(homePage.navSignIn).not.toBeVisible();
  });

  test('shows error when logging in with invalid credentials', async ({ page }) => {
    await mockLoginFailure(page);

    const loginPage = new LoginPage(page);
    await loginPage.goto();

    await loginPage.login('wrong@example.com', 'wrongpassword');

    // Error message should appear inline
    const errors = await loginPage.getErrorMessages();
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.toLowerCase().includes('invalid'))).toBe(true);

    // Must stay on login page
    await expect(page).toHaveURL(/\/login/);
  });

  test('session persists across navigation when JWT is in localStorage', async ({ page }) => {
    // Inject auth token BEFORE navigating — simulates a returning user / page refresh
    await injectAuthToken(page, FAKE_JWT);

    // Mock the /api/user call the Angular app makes on startup to restore session
    await mockCurrentUser(page);
    await mockArticlesFeed(page);
    await mockTags(page);

    await page.goto('/');

    // The app should restore the session from localStorage and show authenticated nav
    const homePage = new HomePage(page);
    await expect(homePage.navNewArticle).toBeVisible({ timeout: 8000 });
    await expect(homePage.navSignIn).not.toBeVisible();
  });

  test('logout clears session and returns to unauthenticated state', async ({ page }) => {
    // Start in an authenticated state
    await injectAuthToken(page, FAKE_JWT);
    await mockCurrentUser(page);
    await mockArticlesFeed(page);
    await mockTags(page);

    await page.goto('/');

    const homePage = new HomePage(page);
    await expect(homePage.navSettings).toBeVisible();

    // Navigate to settings to trigger the logout (settings page has a logout button)
    await page.goto('/settings');

    // Mock GET /api/user for the settings page load
    await mockCurrentUser(page);

    const logoutButton = page.locator('button.btn-outline-danger', { hasText: 'Or click here to logout' });
    await expect(logoutButton).toBeVisible();
    await logoutButton.click();

    // After logout, should be on home page with unauthenticated nav
    await expect(page).toHaveURL('/');
    await expect(homePage.navSignIn).toBeVisible();
    await expect(homePage.navSignUp).toBeVisible();
    await expect(homePage.navNewArticle).not.toBeVisible();

    // Confirm localStorage token was cleared
    const token = await page.evaluate(() => localStorage.getItem('jwtToken'));
    expect(token).toBeNull();
  });
});
