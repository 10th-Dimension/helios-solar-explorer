import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function chooseTelemetryScale(
  page: Page,
  owner: 'LOCAL' | 'GALACTIC',
  name: 'Sun' | 'Milky Way' | 'Solar System' | 'Universe' | 'Local Neighborhood' | 'Earth',
) {
  const scene = page.locator('.solar-scene');
  const galaxy = page.locator('.galaxy-interface');
  await expect(scene).toHaveAttribute('data-frame-telemetry-domain', owner);
  if (owner === 'LOCAL') {
    await expect(galaxy).toBeHidden();
  } else {
    await expect(galaxy).toBeVisible();
  }
  const bar = page.locator(
    owner === 'LOCAL' ? '.explore-hud nav' : '.galaxy-header',
  );
  await expect(bar).toBeVisible();
  const routes = bar.getByRole('group', { name: 'Travel by scale', exact: true });
  const travel = bar.getByRole('button', { name: 'Travel', exact: true });
  await expect.poll(async () =>
    (await routes.isVisible()) || (await travel.isVisible()),
  ).toBe(true);
  if (!(await routes.isVisible())) {
    await expect(travel).toBeVisible();
    await expect(travel).toBeEnabled();
    if ((await travel.getAttribute('aria-expanded')) !== 'true')
      await travel.click();
    await expect(travel).toHaveAttribute('aria-expanded', 'true');
  }
  await expect(routes).toBeVisible();
  const destination = routes.getByRole('button', { name: new RegExp('^' + name + '$', 'i') });
  await expect(destination).toHaveCount(1);
  await expect(destination).toBeVisible();
  await expect(destination).toBeEnabled();
  await destination.click();
}

test('@webgl telemetry refreshes across Solar to galaxy and back without stale GPU samples', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await expect(scene).toHaveAttribute('data-frame-telemetry-domain', 'LOCAL');
  const read = () =>
    scene.evaluate((el) => ({ ...(el as HTMLElement).dataset }));
  await expect
    .poll(async () => Number((await read()).frameTelemetryAt))
    .toBeGreaterThan(0);
  await page
    .getByRole('combobox', { name: 'Graphics quality' })
    .selectOption('ULTRA');
  await expect(scene).toHaveAttribute('data-pixel-ratio', '2.00');
  const before = await read();
  const supported = before.gpuTiming !== 'unavailable';
  await chooseTelemetryScale(page, 'LOCAL', 'Milky Way');
  await expect(scene).toHaveAttribute(
    'data-frame-telemetry-domain',
    'GALACTIC',
  );
  await expect(scene).toHaveAttribute('data-gpu-timing-domain', 'GALACTIC');
  await expect
    .poll(async () => Number((await read()).frameTelemetryAt))
    .toBeGreaterThan(Number(before.frameTelemetryAt));
  const galaxy = await read();
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  expect(Number(galaxy.pixelRatio)).toBe(Math.min(Math.max(dpr, 1.75), 2));
  expect(Number(galaxy.sampleFrames)).toBeGreaterThan(0);
  expect(Number(galaxy.frameMeanCpuMs)).toBeGreaterThanOrEqual(0);
  await expect
    .poll(async () => Number((await read()).frameTelemetryAt))
    .toBeGreaterThan(Number(galaxy.frameTelemetryAt));
  if (supported)
    await expect
      .poll(async () => Number((await read()).gpuSampleSequence))
      .toBeGreaterThan(Number(before.gpuSampleSequence));
  const beforeReturn = await read();
  await chooseTelemetryScale(page, 'GALACTIC', 'Solar System');
  await expect(scene).toHaveAttribute('data-frame-telemetry-domain', 'LOCAL');
  await expect(scene).toHaveAttribute('data-gpu-timing-domain', 'LOCAL');
  await expect
    .poll(async () => Number((await read()).frameTelemetryAt))
    .toBeGreaterThan(Number(beforeReturn.frameTelemetryAt));
  if (supported)
    await expect
      .poll(async () => Number((await read()).gpuSampleSequence))
      .toBeGreaterThan(Number(beforeReturn.gpuSampleSequence));
  await expect(scene).toHaveAttribute('data-pixel-ratio', '2.00');
  expect(errors).toEqual([]);
});

for (const viewport of [
  { width: 1920, height: 855 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(
    '@webgl neighborhood legend clears measured toolbar ' + viewport.width,
    async ({ page }) => {
      await page.setViewportSize(viewport);
      const compact = viewport.width !== 1920;
      const errors: string[] = [];
      if (compact) page.on('pageerror', (error) => errors.push(error.message));
      await page.goto('/');
      const scene = page.locator('.solar-scene');
      const nav = page.locator('.explore-hud nav');
      const routes = nav.getByRole('group', {
        name: 'Travel by scale',
        exact: true,
      });
      if (compact) {
        // Both actual narrow viewports expose Travel as a disclosure, not an
        // inline group. Wait for a real render and measured native trigger.
        await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
        const travel = nav.getByRole('button', { name: 'Travel', exact: true });
        await expect(travel).toBeVisible();
        if ((await travel.getAttribute('aria-expanded')) !== 'true')
          await travel.click();
        await expect(travel).toHaveAttribute('aria-expanded', 'true');
        await expect(routes).toBeVisible();
      }
      await routes
        .getByRole('button', { name: /^Local Neighborhood$/i })
        .click();
      if (compact) {
        await expect(scene).toHaveAttribute('data-local-travel', 'false');
        await expect(scene).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
      }
      const legend = page.locator('.stellar-domain-key');
      await expect(legend).toBeVisible();
      await expect
        .poll(async () => {
          const key = await legend.boundingBox(),
            hud = await page.locator('.explore-hud').boundingBox();
          return key && hud ? key.y - (hud.y + hud.height) : -1;
        })
        .toBeGreaterThanOrEqual(0);
      const hideHud = page.getByRole('button', { name: /^Hide HUD$/i });
      if (compact && !(await hideHud.isVisible())) {
        // The actual compact control topology is measured rather than inferred
        // from width/height: phone All Controls or a desktop native disclosure.
        const hub = page.locator('.explore-hud .phone-hub-toggle');
        if (await hub.isVisible()) {
          await expect(hub).toHaveAttribute('aria-expanded', 'false');
          await hub.click();
          await expect(hub).toHaveAttribute('aria-expanded', 'true');
          await expect(page.locator('#local-tools')).toBeVisible();
        } else {
          const summary = page.locator(
            'summary[aria-controls="solar-overview-information"]',
          );
          await expect(summary).toBeVisible();
          const content = page.locator('#solar-overview-information');
          if (!(await content.isVisible())) await summary.click();
          await expect(content).toBeVisible();
        }
      }
      if (compact) {
        await expect(hideHud).toBeVisible();
        await expect(hideHud).toBeEnabled();
      }
      await hideHud.click();
      await expect
        .poll(async () => legend.evaluate((el) => getComputedStyle(el).opacity))
        .toBe('0');
      if (compact) expect(errors).toEqual([]);
    },
  );
}

test('@webgl one Earth click centers it after neighborhood compression and galaxy round trip', async ({
  page,
}) => {
  await page.goto('/');
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await chooseTelemetryScale(page, 'LOCAL', 'Sun');
  await expect(scene).toHaveAttribute('data-local-travel', 'false');
  await chooseTelemetryScale(page, 'LOCAL', 'Milky Way');
  await expect(scene).toHaveAttribute('data-galaxy-active', 'true');
  await chooseTelemetryScale(page, 'GALACTIC', 'Universe');
  await expect(scene).toHaveAttribute('data-galaxy-view', 'atlas');
  for (let i = 0; i < 2; i++) {
    await chooseTelemetryScale(page, i === 0 ? 'GALACTIC' : 'LOCAL', 'Local Neighborhood');
    await expect(scene).toHaveAttribute('data-local-travel', 'false');
    await expect(scene).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
    await chooseTelemetryScale(page, 'LOCAL', 'Earth');
    await expect(scene).toHaveAttribute('data-local-travel', 'false');
    await expect(scene).toHaveAttribute('data-solar-focus', 'earth');
    await expect
      .poll(async () =>
        Number(await scene.getAttribute('data-solar-focus-offset')),
      )
      .toBeLessThan(0.01);
  }
});
