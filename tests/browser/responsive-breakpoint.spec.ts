import { expect, test, type Page } from '@playwright/test';
import { openUniverseTravel } from './universe-science';

const sizes = [600, 441, 844, 550, 551, 390, 844] as const;

async function assertCrossings(page: Page, inUniverse: boolean) {
  const shell = page.locator('main.app-shell');
  const scope = page.locator(inUniverse ? '.galaxy-interface' : '.explore-hud');
  const hub = scope.locator('.phone-hub-toggle');
  const tools = page.locator(inUniverse ? '#atlas-tools' : '#local-tools');

  for (const width of sizes) {
    const compact = width <= 550;
    await page.setViewportSize({ width, height: 750 });
    // Do not resize, reload or otherwise nudge the app to repair a stale first crossing.
    await expect
      .poll(() =>
        page.evaluate(() => ({
          width: innerWidth,
          narrow: matchMedia('(max-width: 550px)').matches,
        })),
      )
      .toEqual({ width, narrow: compact });
    if (compact) {
      await expect(shell).toHaveAttribute('data-phone-hub', 'closed');
      await expect(hub).toBeVisible();
      await expect(hub).toHaveAttribute('aria-expanded', 'false');
      await hub.click();
      await expect(shell).toHaveAttribute('data-phone-hub', 'open');
      await expect(tools).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(shell).toHaveAttribute('data-phone-hub', 'closed');
      await expect(hub).toBeFocused();
    } else {
      await expect(shell).not.toHaveAttribute('data-phone-hub', /.+/);
      await expect(hub).toHaveCount(0);
    }
    await expect(page.locator('.galaxy-interface')).toHaveCount(
      inUniverse ? 1 : 0,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
  }
}

test('one width crossing updates local and Universe compact controls without a second resize', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof get>
    ) {
      if (String(args[0]).startsWith('webgl')) return null;
      return get.apply(this, args);
    } as typeof get;
  });
  await page.setViewportSize({ width: 800, height: 750 });
  await page.goto('/');
  await expect(
    page.getByText('3D rendering is unavailable.', { exact: true }),
  ).toBeVisible();
  await assertCrossings(page, false);
  // The last local width is 844: Travel is a disclosure until 1100px.
  await openUniverseTravel(page);
  await page
    .getByRole('group', { name: 'Travel by scale' })
    .getByRole('button', { name: 'UNIVERSE', exact: true })
    .click();
  await expect(page.locator('.galaxy-interface')).toBeVisible();
  await assertCrossings(page, true);
});
