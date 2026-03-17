import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './BasePage';

export interface ArticleData {
  title: string;
  description: string;
  body: string;
  tags?: string[];
}

export class EditorPage extends BasePage {
  readonly titleInput: Locator;
  readonly descriptionInput: Locator;
  readonly bodyInput: Locator;
  readonly tagsInput: Locator;
  readonly submitButton: Locator;
  readonly errorMessages: Locator;

  constructor(page: Page) {
    super(page);
    this.titleInput = page.locator('input[placeholder="Article Title"]');
    this.descriptionInput = page.locator('input[placeholder="What\'s this article about?"]');
    this.bodyInput = page.locator('textarea[placeholder="Write your article (in markdown)"]');
    this.tagsInput = page.locator('input[placeholder="Enter tags"]');
    // The deployed build does not use type="submit" on this button — use text instead.
    this.submitButton = page.getByRole('button', { name: 'Publish Article' });
    this.errorMessages = page.locator('ul.error-messages li');
  }

  async goto(): Promise<void> {
    await this.page.goto('/editor');
    await expect(this.page).toHaveURL(/\/editor/);
  }

  async gotoEdit(slug: string): Promise<void> {
    await this.page.goto(`/editor/${slug}`);
    await expect(this.page).toHaveURL(new RegExp(`/editor/${slug}`));
  }

  /**
   * Fill in the article form and submit.
   *
   * Tags note: the Angular editor's tag input uses (keydown.enter) to add tags
   * but does NOT always call event.preventDefault(). To avoid accidentally
   * triggering form submission via Enter, we blur the tags input after each
   * tag rather than relying on Enter to both add the tag AND stay on the form.
   * In practice, if the app's keydown handler doesn't prevent default, the form
   * will submit on Enter — so tests that care about tags should assert them via
   * the API fixture rather than through UI interaction.
   */
  async fillAndSubmit(article: ArticleData): Promise<void> {
    await this.titleInput.fill(article.title);
    await this.descriptionInput.fill(article.description);
    await this.bodyInput.fill(article.body);

    if (article.tags) {
      for (const tag of article.tags) {
        await this.tagsInput.fill(tag);
        // Blur after each tag to trigger Angular's (blur) or (change) handler
        // without risking accidental form submission via Enter
        await this.tagsInput.press('Tab');
      }
    }

    await this.submitButton.click();
  }

  async getTagPills(): Promise<string[]> {
    const pills = this.page.locator('.tag-list .tag-pill.tag-default');
    const count = await pills.count();
    const tags: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = (await pills.nth(i).textContent()) ?? '';
      // Strip the "×" button text
      tags.push(text.replace('×', '').trim());
    }
    return tags;
  }
}
