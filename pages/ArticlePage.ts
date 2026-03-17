import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './BasePage';

export class ArticlePage extends BasePage {
  readonly articleTitle: Locator;
  readonly articleBody: Locator;
  readonly tagList: Locator;
  readonly editButton: Locator;
  readonly deleteButton: Locator;
  readonly favoriteButton: Locator;
  readonly followButton: Locator;
  readonly commentInput: Locator;
  readonly commentSubmitButton: Locator;
  readonly commentList: Locator;
  readonly authorLink: Locator;

  constructor(page: Page) {
    super(page);
    this.articleTitle = page.locator('.article-page h1');
    this.articleBody = page.locator('.article-content p, .article-content');
    this.tagList = page.locator('.article-page .tag-list .tag-pill');
    // Edit/Delete buttons appear in the article meta sections (there are two: top and bottom)
    this.editButton = page.locator('a[href*="/editor"]').first();
    this.deleteButton = page.locator('button.btn-outline-danger').first();
    this.favoriteButton = page.locator('button.btn-outline-primary, button.btn-primary').first();
    this.followButton = page.locator('button.btn-outline-secondary, button.btn-secondary').first();
    this.commentInput = page.locator('.comment-form textarea');
    this.commentSubmitButton = page.locator('.comment-form button[type="submit"]');
    this.commentList = page.locator('.comment-list app-comment');
    this.authorLink = page.locator('.article-meta a').first();
  }

  async goto(slug: string): Promise<void> {
    await this.page.goto(`/article/${slug}`);
    await expect(this.articleTitle).toBeVisible();
  }

  async deleteArticle(): Promise<void> {
    this.page.once('dialog', (dialog) => dialog.accept());
    await this.deleteButton.click();
  }

  async addComment(text: string): Promise<void> {
    await this.commentInput.fill(text);
    await this.commentSubmitButton.click();
  }

  async getComments(): Promise<string[]> {
    const count = await this.commentList.count();
    const comments: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await this.commentList.nth(i).locator('.card-block').textContent();
      comments.push((text ?? '').trim());
    }
    return comments;
  }

  async getFavoriteCount(): Promise<number> {
    const text = await this.favoriteButton.textContent();
    const match = text?.match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
  }

  async getTags(): Promise<string[]> {
    const count = await this.tagList.count();
    const tags: string[] = [];
    for (let i = 0; i < count; i++) {
      tags.push(((await this.tagList.nth(i).textContent()) ?? '').trim());
    }
    return tags;
  }
}
