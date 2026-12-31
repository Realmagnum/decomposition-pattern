import { test as base, expect, type Page } from '@playwright/test';

/**
 * Log in before protected route tests. Adjust selectors or set E2E_USER_EMAIL / E2E_USER_PASSWORD.
 */
export async function loginAsTestUser(page: Page, baseURL: string): Promise<void> {
  const email = process.env.E2E_USER_EMAIL || 'test@example.com';
  const password = process.env.E2E_USER_PASSWORD || 'password';
  await page.goto(`${baseURL}/login`);
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole('button', { name: /sign in|login|войти/i }).click();
  await page.waitForURL((url) => !url.pathname.includes('/login'));
}

export const test = base.extend<{ authenticatedPage: Page }>({
  authenticatedPage: async ({ page, baseURL }, use) => {
    if (baseURL) {
      await loginAsTestUser(page, baseURL);
    }
    await use(page);
  },
});

export { expect };
