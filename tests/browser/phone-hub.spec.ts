import { expect, test } from '@playwright/test';

test.describe('phone control hub', () => {
  test.use({
    hasTouch: true,
    screen: { width: 390, height: 844 },
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });

  test('@webgl pinch moves both cameras without scaling the page', async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName !== 'chromium',
      'Two-contact input uses Chromium touch emulation',
    );
    await page.goto('/');
    const hub = page.locator(
      '.explore-hud .phone-hub-toggle:visible, .galaxy-header .phone-hub-toggle:visible',
    );
    const scene = page.locator('.solar-scene');
    const session = await page.context().newCDPSession(page);
    async function pinch(key: string) {
      await expect(scene).toHaveAttribute(key, /.+/);
      const before = await scene.getAttribute(key);
      for (let i = 0; i < 8; i++) {
        await session.send('Input.dispatchTouchEvent', {
          type: i ? 'touchMove' : 'touchStart',
          touchPoints: [
            { x: 155 - i * 12, y: 108 - i * 9, id: 1 },
            { x: 235 + i * 12, y: 605 + i * 16, id: 2 },
          ],
        });
        await page.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            ),
        );
      }
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
      await expect.poll(() => scene.getAttribute(key)).not.toBe(before);
      expect(
        await page.evaluate(() => [visualViewport?.scale, scrollY]),
      ).toEqual([1, 0]);
    }
    await expect(hub).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.explore-hud')).toBeVisible();
    await expect(page.locator('#local-tools')).toBeHidden();
    await expect(
      page.getByRole('button', { name: 'Show Info', exact: true }),
    ).toBeVisible();
    await pinch('data-local-camera');
    // Travel is a peer of All Controls, not nested in it.
    await page.getByRole('button', { name: 'Travel', exact: true }).tap();
    await expect(hub).toHaveAttribute('aria-expanded', 'false');
    await page.locator('#universe-entry').tap();
    await expect(page.locator('.galaxy-status')).toContainText('Exploring');
    await expect(hub).toHaveAttribute('aria-expanded', 'false');
    await pinch('data-galaxy-camera');
    await hub.tap();
    await page.getByRole('button', { name: /Destinations 61/ }).tap();
    await expect(page.getByLabel('Search Universe destinations')).toBeVisible();
    await hub.tap();
    await expect(page.locator('.galaxy-menu')).toBeHidden();
  });

  test('@webgl opening Education makes room for the lesson', async ({
    page,
  }) => {
    await page.goto('/');
    await page.locator('.explore-hud .phone-hub-toggle').tap();
    await expect(page.locator('#local-tools')).toBeVisible();
    await page.getByRole('button', { name: 'EDUCATION', exact: true }).tap();
    await expect(page.locator('#local-tools')).toBeHidden();
    const panel = page.getByRole('complementary', { name: 'Education Mode' });
    await expect(panel.locator('[data-reading-id]')).toHaveCount(9);
    await panel.locator('[data-reading-id="solar-scales"]').tap();
    await expect(
      panel.getByRole('article', { name: 'Our Solar System', exact: true }),
    ).toBeVisible();
    await expect(
      panel.getByRole('heading', {
        name: 'A planet smaller than a pinhead',
        exact: true,
      }),
    ).toBeVisible();
  });
});

test('a narrow tablet window uses the same compact controls without opening hidden tools', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    screen: { width: 768, height: 1024 },
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    await page.goto('/');
    await expect(
      page.getByRole('button', { name: 'Travel', exact: true }),
    ).toBeVisible();
    const hub = page.locator('.explore-hud .phone-hub-toggle');
    await expect(hub).toBeVisible();
    await expect(hub).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#local-tools')).toBeHidden();
    await page.getByRole('button', { name: 'Travel', exact: true }).click();
    const routes = page.getByRole('group', { name: 'Travel by scale' });
    await expect(routes).toBeVisible();
    await expect(routes.getByRole('button')).toHaveCount(6);
    await expect(hub).toHaveAttribute('aria-expanded', 'false');
  } finally {
    await page.close();
  }
});
