import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './BasePage';

export class LoginPage extends BasePage {
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  readonly errorMessages: Locator;

  constructor(page: Page) {
    super(page);
    this.emailInput = page.locator('input[placeholder="Email"]');
    this.passwordInput = page.locator('input[placeholder="Password"]');
    this.submitButton = page.locator('button[type="submit"]');
    this.errorMessages = page.locator('ul.error-messages li');
  }

  async goto(): Promise<void> {
    await this.page.goto('/login');
    await expect(this.page).toHaveURL(/\/login/);
  }

  async login(email: string, password: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }

  async getErrorMessages(): Promise<string[]> {
    const count = await this.errorMessages.count();
    const messages: string[] = [];
    for (let i = 0; i < count; i++) {
      messages.push((await this.errorMessages.nth(i).textContent()) ?? '');
    }
    return messages;
  }
}
