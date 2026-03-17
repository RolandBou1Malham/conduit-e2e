import { Page, Locator } from '@playwright/test';

/**
 * Base page — shared navigation helpers and common selectors.
 * All page objects extend this class.
 */
export class BasePage {
  protected readonly page: Page;

  // Navbar elements shared across all pages
  readonly navHome: Locator;
  readonly navSignIn: Locator;
  readonly navSignUp: Locator;
  readonly navNewArticle: Locator;
  readonly navSettings: Locator;
  readonly navUserProfile: Locator;

  constructor(page: Page) {
    this.page = page;
    this.navHome = page.locator('nav a[href="/"]').first();
    this.navSignIn = page.locator('nav a[href="/login"]');
    this.navSignUp = page.locator('nav a[href="/register"]');
    this.navNewArticle = page.locator('nav a[href="/editor"]');
    this.navSettings = page.locator('nav a[href="/settings"]');
    this.navUserProfile = page.locator('nav li').last().locator('a');
  }

  /** True when the authenticated navbar links are visible */
  async isLoggedIn(): Promise<boolean> {
    return this.navNewArticle.isVisible();
  }

  /** Navigate to the home page */
  async goHome(): Promise<void> {
    await this.page.goto('/');
  }
}
