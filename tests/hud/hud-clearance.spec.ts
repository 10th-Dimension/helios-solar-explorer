import { expect, test, type Page } from '@playwright/test';
import { revealHomeTools } from '../browser/universe-science';

async function exactClearance(page: Page) {
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const shell = document.querySelector<HTMLElement>('main.app-shell')!;
        const hud = document.querySelector<HTMLElement>('header#local-hub')!;
        const bottom = Math.ceil(hud.getBoundingClientRect().bottom);
        return {
          hudDelta:
            parseFloat(shell.style.getPropertyValue('--hud-clearance')) -
            bottom,
          contextDelta:
            parseFloat(
              shell.style.getPropertyValue('--scene-context-clearance'),
            ) - bottom,
          noOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
        };
      }),
    )
    .toEqual({ hudDelta: 10, contextDelta: 8, noOverflow: true });
}
test('actual HUD clearance coalesces after first paint, responsive resize, and education focus', async ({
  page,
}) => {
  test.setTimeout(210000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-draw-calls',
    /[1-9]\d*/,
  );
  await exactClearance(page);
  for (const width of [1440, 600, 441, 390, 844, 550, 551, 1440]) {
    await page.setViewportSize({ width, height: 750 });
    const hub = page.locator('.explore-hud .phone-hub-toggle');
    if (width <= 550) {
      await expect(hub).toBeVisible();
      await expect(hub).toHaveAttribute('aria-expanded', 'false');
      await exactClearance(page);
      await hub.click();
      await expect(page.locator('#local-tools')).toBeVisible();
      await exactClearance(page);
      await page.keyboard.press('Escape');
      await expect(hub).toHaveAttribute('aria-expanded', 'false');
      await expect(hub).toBeFocused();
    } else {
      await expect(hub).toHaveCount(0);
    }
    await exactClearance(page);
  }
  await revealHomeTools(page);
  await exactClearance(page);
  const education = page.getByRole('button', {
    name: 'EDUCATION',
    exact: true,
  });
  await education.click();
  const panel = page.getByRole('complementary', { name: 'Education Mode' });
  await expect(panel).toHaveAttribute('data-view', 'library');
  await expect(panel.locator('[data-reading-id]')).toHaveCount(9);
  await exactClearance(page);
  const mars = panel.locator('[data-reading-id="mars-pressure"]');
  await mars.click();
  await expect(panel.getByRole('article')).toBeVisible();
  await panel.getByRole('button', { name: 'All lessons', exact: true }).click();
  await expect(mars).toBeFocused();
  await mars.press('Escape');
  await expect(panel).toHaveCount(0);
  await exactClearance(page);
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-draw-calls',
    /[1-9]\d*/,
  );
  expect(errors).toEqual([]);
});
