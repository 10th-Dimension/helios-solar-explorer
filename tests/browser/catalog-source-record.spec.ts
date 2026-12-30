import { expect, test } from '@playwright/test';

test('Catalog opens the preserved Proxima source over the same page and retains its standalone link', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'CATALOG', exact: true }).click();
  const catalog = page.getByRole('complementary', {
    name: 'Helios object catalog',
  });
  await catalog
    .getByRole('textbox', { name: 'SEARCH OBJECTS' })
    .fill('Proxima Centauri');
  await catalog
    .locator('.catalog-results .catalog-select')
    .filter({ has: page.getByText('Proxima Centauri', { exact: true }) })
    .click();
  const link = catalog.getByRole('link', { name: /OPEN SOURCE RECORD/ });
  await expect(link).toHaveAttribute('href', '/source-record/proxima-centauri');
  const originalURL = page.url();
  const canvasScene = page.locator('.solar-scene');
  const camera = (await canvasScene.count())
    ? await canvasScene.getAttribute('data-local-camera')
    : null;
  await link.click();
  const record = page.getByRole('dialog', {
    name: 'Proxima Centauri source record',
  });
  await expect(record).toBeVisible();
  await expect(page).toHaveURL(originalURL);
  await expect(
    record.getByRole('heading', { name: 'Proxima Centauri', exact: true }),
  ).toBeVisible();
  await expect(record.getByText('Parallax', { exact: true })).toBeVisible();
  await expect(
    record.getByText(/historical source values used by Helios/),
  ).toBeVisible();
  await record.getByRole('button', { name: /Close/ }).click();
  await expect(record).toHaveCount(0);
  await expect(link).toBeFocused();
  await expect(catalog).toBeVisible();
  if (camera !== null)
    await expect(page.locator('.solar-scene')).toHaveAttribute(
      'data-local-camera',
      camera,
    );
  await link.click();
  await expect(record).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(record).toHaveCount(0);
  await expect(link).toBeFocused();
  // Preserve the real, independently shareable route as well as the dialog.
  const href = (await link.getAttribute('href'))!;
  expect((await page.goto(href))?.status()).toBe(200);
  await expect(page).toHaveURL(/\/source-record\/proxima-centauri\/?$/);
  await expect(
    page.getByRole('heading', { name: 'Proxima Centauri', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Parallax', { exact: true })).toBeVisible();
  await expect(
    page.getByText(/historical source values used by Helios/),
  ).toBeVisible();
});
