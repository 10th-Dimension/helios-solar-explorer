import { openUniverseTravel, revealHomeTools } from './universe-science';
import { expect, test } from '@playwright/test';

test('3D Universe and Science still open without the retired standalone photo journey', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof original>
    ) {
      if (String(args[0]).startsWith('webgl')) return null;
      return original.apply(this, args);
    } as typeof original;
  });
  await page.goto('/');
  await expect(
    page.getByText('3D rendering is unavailable.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'OBSERVATIONS',
      exact: true,
      includeHidden: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.locator('.universe-dialog, .observations-resume'),
  ).toHaveCount(0);
  await revealHomeTools(page);
  await page.getByRole('button', { name: 'SCIENCE', exact: true }).click();
  await expect(
    page.getByRole('dialog', {
      name: 'Scientific evidence and visualization limits',
    }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await openUniverseTravel(page);
  await expect(
    page.getByRole('button', { name: 'UNIVERSE', exact: true }),
  ).toBeEnabled();
  await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
  await expect(page.locator('.galaxy-status')).toContainText(/unavailable/i);
  await expect(
    page.locator('.universe-dialog, .observations-resume'),
  ).toHaveCount(0);
});
