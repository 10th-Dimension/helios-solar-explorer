import { openUniverseTravel, revealHomeTools } from './universe-science';
import { test, expect, type Page } from '@playwright/test';
import { catalogObjects } from '../../app/catalog';

// These real compact disclosures are independent of Travel and each other.
async function compactTools(page: Page, domain: 'local' | 'atlas') {
  const header = page.locator(
    domain === 'local' ? '.explore-hud' : '.galaxy-header',
  );
  const hub = header.locator('.phone-hub-toggle');
  const compact = await page.evaluate(
    () =>
      matchMedia('(max-width: 550px)').matches ||
      (matchMedia('(pointer: coarse)').matches &&
        Math.min(screen.width, screen.height) <= 550),
  );
  if (compact) await expect(hub).toBeVisible();
  if (!(await hub.isVisible())) return false;
  if ((await hub.getAttribute('aria-expanded')) !== 'true') await hub.click();
  await expect(hub).toHaveAttribute('aria-expanded', 'true');
  await expect(
    page.locator(domain === 'local' ? '#local-tools' : '#atlas-tools'),
  ).toBeVisible();
  return true;
}

async function revealObjectInfo(page: Page) {
  const content = page.locator('#solar-overview-information');
  if (await content.isVisible()) return;
  const phoneInfo = page.locator('.explore-hud .phone-info-toggle');
  if (await phoneInfo.isVisible()) {
    if ((await phoneInfo.getAttribute('aria-expanded')) !== 'true')
      await phoneInfo.click();
    await expect(phoneInfo).toHaveAttribute('aria-expanded', 'true');
  } else {
    const summary = page.locator(
      'summary[aria-controls="solar-overview-information"]',
    );
    await expect(summary).toBeVisible();
    await summary.click();
  }
  await expect(content).toBeVisible();
}

async function inspect(page: Page, name: string, id: string) {
  if (
    !(await page.locator('.world-rail').getAttribute('class'))
      ?.split(' ')
      .includes('open')
  ) {
    const worlds = page.getByRole('button', { name: 'WORLDS', exact: true });
    await compactTools(page, 'local');
    if (!(await worlds.isVisible())) await revealHomeTools(page);
    await expect(worlds).toBeVisible();
    await worlds.click();
  }
  await page
    .getByRole('button', { name: 'Travel to ' + name, exact: true })
    .click();
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-local-travel', 'false');
  await expect(scene).toHaveAttribute('data-solar-focus', id);
  await revealObjectInfo(page);
  await expect(
    page.getByRole('region', {
      name: name + ' exploration controls',
      exact: true,
    }),
  ).toBeVisible();
  await page
    .locator('.object-dock')
    .getByRole('button', { name: /^INTERIOR/ })
    .click();
  await expect(scene).toHaveAttribute(
    'data-interior-model',
    'VOLUMETRIC_QUARTER_CUT',
  );
  const inspector = page.locator('.interior-inspector');
  await expect(inspector).toBeVisible();
  await inspector.locator('.interior-layer-buttons button').first().click();
  await expect(
    inspector.locator('.interior-layer-buttons button').first(),
  ).toHaveAttribute('aria-pressed', 'true');
  await inspector
    .getByRole('button', { name: 'RESTORE EXTERIOR', exact: true })
    .click();
  await expect(inspector).toHaveCount(0);
  await expect(scene).toHaveAttribute('data-interior-model', 'NONE');
}

for (const [width, height] of [
  [1440, 1000],
  [390, 844],
]) {
  test(`@webgl integrated ${width}px interiors, neighborhood, nebula and saved-view roundtrip`, async ({
    page,
  }, info) => {
    test.setTimeout(180000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico'))
        errors.push(m.text());
    });
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const scene = page.locator('.solar-scene');
    await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
    await compactTools(page, 'local');
    const quality = page.getByRole('combobox', { name: 'Graphics quality' });
    await expect(quality).toBeVisible();
    await quality.selectOption('ULTRA');
    await expect(quality).toHaveValue('ULTRA');
    const canvas = await scene.locator('canvas').elementHandle();
    await inspect(page, 'Earth', 'earth');
    const object = catalogObjects.find((x) => x.id === 'proxima-centauri-b')!;
    await compactTools(page, 'local');
    await page.getByRole('button', { name: 'CATALOG', exact: true }).click();
    const catalog = page.getByRole('complementary', {
      name: 'Helios object catalog',
    });
    await catalog
      .getByRole('textbox', { name: 'SEARCH OBJECTS' })
      .fill(object.name);
    await catalog
      .locator('.catalog-results .catalog-select')
      .filter({
        has: page.locator('strong').filter({ hasText: /^Proxima Centauri b$/ }),
      })
      .click();
    await catalog
      .getByRole('button', {
        name: `TAKE ME THERE: ${object.name}`,
        exact: true,
      })
      .click();
    const dock = page.getByRole('region', {
      name: object.name + ' exoplanet selection',
      exact: true,
    });
    await expect(scene).toHaveAttribute('data-destination-focus', object.id);
    await expect(scene).toHaveAttribute('data-local-travel', 'false');
    await revealObjectInfo(page);
    await expect(dock).toBeVisible();
    await expect
      .poll(async () =>
        Number(await scene.getAttribute('data-destination-focus-offset')),
      )
      .toBeLessThan(0.05);
    await page.screenshot({
      path: info.outputPath('integrated-neighborhood.png'),
    });
    await compactTools(page, 'local');
    await page.locator('.brand').click();
    await expect(scene).toHaveAttribute('data-local-travel', 'false');
    await inspect(page, 'Saturn', 'saturn');
    await openUniverseTravel(page);
    await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
    await expect(page.locator('.galaxy-interface')).toBeVisible();
    await expect(scene).toHaveAttribute('data-galaxy-target', '');
    await compactTools(page, 'atlas');
    await page
      .getByRole('button', { name: /^Destinations \d+$/, exact: true })
      .click();
    await page
      .getByLabel('Search Universe destinations')
      .fill('Pillars of Creation');
    await page
      .getByRole('button', { name: 'Visit Pillars of Creation', exact: true })
      .click();
    await expect(scene).toHaveAttribute(
      'data-galaxy-view',
      'pillars-of-creation',
    );
    await expect(scene).toHaveAttribute('data-galaxy-target', '');
    await page.screenshot({ path: info.outputPath('integrated-nebula.png') });
    // Return to saved view is a peer in #atlas-tools, not a Travel route.
    // Keep the original desktop Travel readiness check; on a phone open the
    // actual separate hub instead (Travel would immediately close that hub).
    if (!(await compactTools(page, 'atlas'))) await openUniverseTravel(page);
    await page
      .locator('.galaxy-header')
      .getByRole('button', { name: 'Return to saved view', exact: true })
      .click();
    await expect(page.locator('.galaxy-interface')).toHaveCount(0);
    await expect(scene).toHaveAttribute('data-solar-focus', 'saturn');
    await inspect(page, 'Venus', 'venus');
    expect(
      await canvas!.evaluate(
        (el) => el === document.querySelector('.solar-scene canvas'),
      ),
    ).toBe(true);
    await expect(page.locator('canvas')).toHaveCount(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}
