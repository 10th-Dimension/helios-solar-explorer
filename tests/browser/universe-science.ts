import { expect, type Page } from '@playwright/test';

/** Open the real disclosure before exercising its preserved science/actions. */
export async function openScience(page: Page) {
  const context = page.getByRole('complementary', {
    name: 'Current Universe destination',
  });
  const toggle = context.locator(
    'button[aria-controls="galaxy-context-details"]',
  );
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(context.locator('.galaxy-context-details')).toBeVisible();
}

export async function openUniverseTravel(page: Page) {
  const universe = page.locator('.galaxy-interface');
  const header = (await universe.isVisible())
    ? universe
    : page.locator('.explore-hud');
  const toggle = header.getByRole('button', { name: 'Travel', exact: true });
  if (await toggle.isVisible()) {
    if ((await toggle.getAttribute('aria-expanded')) !== 'true')
      await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  }
  await expect(
    header.getByRole('group', { name: 'Travel by scale', exact: true }),
  ).toBeVisible();
}

export async function openUniverseControls(page: Page) {
  const universe = page.locator('.galaxy-interface');
  if (!(await universe.isVisible())) return;
  const toggle = universe.getByRole('button', {
    name: 'Controls',
    exact: true,
  });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true')
    await toggle.click();
  await expect(universe.locator('#universe-controls-panel')).toBeVisible();
}

/** Wait for the scene or its written fallback before toggling native details. */
export async function revealHomeTools(page: Page) {
  await expect(
    page.locator('.solar-scene[data-draw-calls], .webgl-fallback').first(),
  ).toBeVisible();
  const summary = page.locator(
    'summary[aria-controls="solar-overview-information"]',
  );
  await expect(summary).toBeVisible();
  const content = page.locator('#solar-overview-information');
  if (!(await content.isVisible())) await summary.click();
  await expect(content).toBeVisible();
}
