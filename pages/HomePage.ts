import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './BasePage';

export class HomePage extends BasePage {
  readonly globalFeedTab: Locator;
  readonly yourFeedTab: Locator;
  readonly articleList: Locator;
  readonly tagLinks: Locator;
  readonly activeTagTab: Locator;
  readonly pagination: Locator;

  constructor(page: Page) {
    super(page);
    this.globalFeedTab = page.locator('.feed-toggle a', { hasText: 'Global Feed' });
    this.yourFeedTab = page.locator('.feed-toggle a', { hasText: 'Your Feed' });
    this.articleList = page.locator('app-article-list');
    this.tagLinks = page.locator('.sidebar .tag-list a.tag-pill');
    this.activeTagTab = page.locator('.feed-toggle .nav-link.active');
    this.pagination = page.locator('.pagination');
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
    await expect(this.page).toHaveURL(/\//);
  }

  async clickTag(tagName: string): Promise<void> {
    await this.tagLinks.filter({ hasText: tagName }).first().click();
  }

  async clickGlobalFeed(): Promise<void> {
    await this.globalFeedTab.click();
  }

  async clickYourFeed(): Promise<void> {
    await this.yourFeedTab.click();
  }

  /** Returns article preview cards currently rendered */
  getArticlePreviewCards(): Locator {
    return this.page.locator('app-article-preview');
  }

  /** Returns the favorite button for the Nth article card (0-indexed) */
  getFavoriteButton(index: number): Locator {
    return this.getArticlePreviewCards().nth(index).locator('button.btn-outline-primary, button.btn-primary');
  }

  async getFavoriteCount(index: number): Promise<number> {
    const text = await this.getFavoriteButton(index).textContent();
    const match = text?.match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
  }

  /** Click a specific article's "Read more..." link */
  async openArticle(index: number): Promise<void> {
    await this.getArticlePreviewCards().nth(index).locator('a', { hasText: 'Read more...' }).click();
  }
}
