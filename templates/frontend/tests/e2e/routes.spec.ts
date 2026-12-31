import { test, expect } from './fixtures/auth';

/**
 * Smoke test template — duplicate per route from docs/pages-spec.md
 */
test.describe('Routes smoke', () => {
  test('home page loads with 0 page/console errors', async ({ page }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.locator('body')).toBeVisible();
    await page.waitForLoadState('networkidle');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
