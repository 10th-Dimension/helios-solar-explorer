import { expect, test } from '@playwright/test';

test('Catalog opens the preserved Proxima source instead of a remote 404', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'CATALOG', exact: true }).click();
  const catalog = page.getByRole('complementary', { name: 'Helios object catalog' });
  await catalog.getByRole('textbox', { name: 'SEARCH OBJECTS' }).fill('Proxima Centauri');
  await catalog.locator('.catalog-results .catalog-select')
    .filter({ has: page.getByText('Proxima Centauri', { exact: true }) }).click();
  const link = catalog.getByRole('link', { name: /OPEN SOURCE RECORD/ });
  await expect(link).toHaveAttribute('href', '/source-record/proxima-centauri');
  const [record] = await Promise.all([page.waitForEvent('popup'), link.click()]);
  await expect(record).toHaveURL(/\/source-record\/proxima-centauri\/?$/);
  await expect(record.getByRole('heading', { name: 'Proxima Centauri', exact: true })).toBeVisible();
  await expect(record.getByText('Parallax', { exact: true })).toBeVisible();
  await expect(record.getByText(/historical source values used by Helios/)).toBeVisible();
});
