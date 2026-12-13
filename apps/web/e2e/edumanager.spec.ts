import { expect, test } from '@playwright/test';

test.describe('EduManager Bilingual RTL/LTR & Auth Flow', () => {
  test('switches between French LTR and Arabic RTL on login page', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await page.getByRole('button', { name: /العربية/i }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  });
});
