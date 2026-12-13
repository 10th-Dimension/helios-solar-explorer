import { openUniverseTravel } from './universe-science';
import { test, expect, type Page } from '@playwright/test';
import { catalogObjects } from '../../app/catalog';

async function inspect(page: Page, name: string, id: string) {
  if (
    !(await page.locator('.world-rail').getAttribute('class'))
      ?.split(' ')
      .includes('open')
  )
    await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
  await page
    .getByRole('button', { name: 'Travel to ' + name, exact: true })
    .click();
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-local-travel', 'false');
  await expect(scene).toHaveAttribute('data-solar-focus', id);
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
    await page
      .getByRole('combobox', { name: 'Graphics quality' })
      .selectOption('ULTRA');
    const canvas = await scene.locator('canvas').elementHandle();
    await inspect(page, 'Earth', 'earth');
    const object = catalogObjects.find((x) => x.id === 'proxima-centauri-b')!;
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
    await expect(dock).toBeVisible();
    await expect(scene).toHaveAttribute('data-destination-focus', object.id);
    await expect
      .poll(async () =>
        Number(await scene.getAttribute('data-destination-focus-offset')),
      )
      .toBeLessThan(0.05);
    await page.screenshot({
      path: info.outputPath('integrated-neighborhood.png'),
    });
    await page.locator('.brand').click();
    await expect(scene).toHaveAttribute('data-local-travel', 'false');
    await inspect(page, 'Saturn', 'saturn');
    await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
    await expect(scene).toHaveAttribute('data-galaxy-target', '');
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
    await openUniverseTravel(page);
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
