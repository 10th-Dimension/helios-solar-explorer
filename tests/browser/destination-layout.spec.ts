import { test, expect, type Page } from '@playwright/test';

async function assertContentDrivenRows(page: Page) {
  const issues = await page
    .locator('.galaxy-destination-list')
    .evaluate((list) => {
      const failures: string[] = [];
      const rows = Array.from(
        list.querySelectorAll<HTMLButtonElement>(':scope > button'),
      );
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const box = row.getBoundingClientRect();
        let previousBottom = box.top;
        for (const child of Array.from(row.children)) {
          const childBox = child.getBoundingClientRect();
          if (
            childBox.top < box.top - 1 ||
            childBox.bottom > box.bottom + 1 ||
            childBox.left < box.left - 1 ||
            childBox.right > box.right + 1
          ) {
            failures.push(
              `${row.getAttribute('aria-label')}: child escapes row`,
            );
          }
          if (childBox.top < previousBottom - 1) {
            failures.push(
              `${row.getAttribute('aria-label')}: text lines overlap`,
            );
          }
          previousBottom = childBox.bottom;
        }
        if (i > 0 && rows[i - 1].getBoundingClientRect().bottom > box.top - 4) {
          failures.push(
            `${row.getAttribute('aria-label')}: adjacent rows overlap`,
          );
        }
        if (row.scrollHeight > row.clientHeight + 2) {
          failures.push(
            `${row.getAttribute('aria-label')}: content exceeds row height`,
          );
        }
      }
      return failures;
    });
  expect(issues).toEqual([]);
}

test('Universe destination rows contain all text when the menu scrolls', async ({
  page,
}) => {
  // Layout regression deliberately runs without WebGL, independently of GPU QA.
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
  await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
  for (const size of [
    { width: 1440, height: 900 },
    { width: 768, height: 600 },
    { width: 600, height: 700 },
    { width: 441, height: 700 },
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    const hub = page.locator('.galaxy-interface .phone-hub-toggle');
    const compact = size.width <= 550;
    if (compact) {
      // Wait for the responsive layout to settle before asserting geometry.
      // The context and Destinations are no longer exposed in one shared panel.
      await expect(hub).toBeVisible();
      const info = page.locator('.galaxy-interface .phone-info-toggle');
      if ((await info.getAttribute('aria-expanded')) !== 'true')
        await info.click();
      await expect(info).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('.galaxy-context')).toBeVisible();
    } else {
      await expect(hub).toHaveCount(0);
    }
    const hud = await page.evaluate(() => {
      const header = document
        .querySelector('.galaxy-header')!
        .getBoundingClientRect();
      const context = document
        .querySelector('.galaxy-context')!
        .getBoundingClientRect();
      const status = document
        .querySelector('.galaxy-status')!
        .getBoundingClientRect();
      return {
        headerBottom: header.bottom,
        contextTop: context.top,
        statusTop: status.top,
      };
    });
    expect(hud.contextTop).toBeGreaterThanOrEqual(hud.headerBottom);
    expect(hud.statusTop).toBeGreaterThanOrEqual(hud.headerBottom);
    if (compact) {
      // All Controls and Show Info are peers; opening tools closes Info.
      if ((await hub.getAttribute('aria-expanded')) !== 'true')
        await hub.click();
      await expect(hub).toHaveAttribute('aria-expanded', 'true');
      await expect(
        page.locator('.galaxy-interface .phone-info-toggle'),
      ).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('.galaxy-context')).toBeHidden();
      await expect(page.locator('#atlas-tools')).toBeVisible();
    }
    await page.getByRole('button', { name: /^Destinations \d+$/ }).click();
    const list = page.locator('.galaxy-destination-list');
    await expect(list.locator('button').first()).toBeVisible();
    await assertContentDrivenRows(page);
    const last = list.locator('button').last();
    await last.focus();
    await expect(last).toBeFocused();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await assertContentDrivenRows(page);
    await page.getByLabel('Search Universe destinations').fill('Pillars');
    await expect(list.locator('button')).toHaveCount(1);
    await assertContentDrivenRows(page);
    await page.getByLabel('Search Universe destinations').fill('');
    await page
      .getByRole('button', { name: 'Nebulae (6)', exact: true })
      .click();
    await expect(list.locator('button')).toHaveCount(6);
    await assertContentDrivenRows(page);
    await page.getByRole('button', { name: /^All \(/ }).click();
    await assertContentDrivenRows(page);
    await page
      .getByRole('button', { name: 'Close destinations', exact: true })
      .click();
    await expect(
      page.getByRole('button', { name: /^Destinations \d+$/ }),
    ).toBeFocused();
  }
});
