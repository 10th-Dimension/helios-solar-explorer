import { expect, type Page } from '@playwright/test';

/** Open the real disclosure before exercising its preserved science/actions. */
export async function openScience(page: Page) {
  // The compact context is display:none while closed; its trigger is in the header.
  const context = page.locator('.galaxy-context');
  const phoneToggle = page.locator('.galaxy-interface .phone-info-toggle');
  const toggle = (await phoneToggle.isVisible())
    ? phoneToggle
    : context.locator('button[aria-controls="galaxy-context-details"]');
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
  const panel = universe.locator('#universe-controls-panel');
  if (!(await panel.isVisible())) {
    const hub = universe.locator('.phone-hub-toggle');
    if (await hub.isVisible()) {
      if ((await hub.getAttribute('aria-expanded')) !== 'true')
        await hub.click();
    } else await openScience(page);
  }
  await expect(panel).toBeVisible();
}

/** Wait for the scene or its written fallback before toggling native details. */
export async function revealHomeTools(page: Page) {
  await expect(
    page.locator('.solar-scene[data-draw-calls], .webgl-fallback').first(),
  ).toBeVisible();
  const hub = page.locator('.explore-hud .phone-hub-toggle');
  if (await hub.isVisible()) {
    if ((await hub.getAttribute('aria-expanded')) !== 'true') await hub.click();
    await expect(page.locator('#local-tools')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'EDUCATION', exact: true }),
    ).toBeVisible();
    return;
  }
  const summary = page.locator(
    'summary[aria-controls="solar-overview-information"]',
  );
  await expect(summary).toBeVisible();
  const content = page.locator('#solar-overview-information');
  if (!(await content.isVisible())) await summary.click();
  await expect(content).toBeVisible();
}
