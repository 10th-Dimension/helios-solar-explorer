import { expect, test } from '@playwright/test';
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
  await page
    .locator('.explore-hud nav')
    .getByRole('group', { name: 'Travel by scale', exact: true })
    .getByRole('button', { name: 'Milky Way', exact: true })
    .click();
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
  await page
    .locator('.galaxy-header')
    .getByRole('group', { name: 'Travel by scale', exact: true })
    .getByRole('button', { name: 'Solar System', exact: true })
    .click();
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
      await page.goto('/');
      await page
        .locator('.explore-hud nav')
        .getByRole('group', { name: 'Travel by scale', exact: true })
        .getByRole('button', { name: 'Local Neighborhood', exact: true })
        .click();
      const legend = page.locator('.stellar-domain-key');
      await expect(legend).toBeVisible();
      await expect
        .poll(async () => {
          const key = await legend.boundingBox(),
            hud = await page.locator('.explore-hud').boundingBox();
          return key && hud ? key.y - (hud.y + hud.height) : -1;
        })
        .toBeGreaterThanOrEqual(0);
      await page.getByRole('button', { name: /^Hide HUD$/i }).click();
      await expect
        .poll(async () => legend.evaluate((el) => getComputedStyle(el).opacity))
        .toBe('0');
    },
  );
}

test('@webgl one Earth click centers it after neighborhood compression and galaxy round trip', async ({
  page,
}) => {
  await page.goto('/');
  const scene = page.locator('.solar-scene');
  const route = async (name: string) => {
    const bar = (await page.locator('.galaxy-interface').isVisible())
      ? page.locator('.galaxy-header')
      : page.locator('.explore-hud nav');
    await bar
      .getByRole('group', { name: 'Travel by scale', exact: true })
      .getByRole('button', { name, exact: true })
      .click();
  };
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await route('Sun');
  await expect(scene).toHaveAttribute('data-local-travel', 'false');
  await route('Milky Way');
  await expect(scene).toHaveAttribute('data-galaxy-active', 'true');
  await route('Universe');
  await expect(scene).toHaveAttribute('data-galaxy-view', 'atlas');
  for (let i = 0; i < 2; i++) {
    await route('Local Neighborhood');
    await expect(scene).toHaveAttribute('data-local-travel', 'false');
    await expect(scene).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
    await route('Earth');
    await expect(scene).toHaveAttribute('data-local-travel', 'false');
    await expect(scene).toHaveAttribute('data-solar-focus', 'earth');
    await expect
      .poll(async () =>
        Number(await scene.getAttribute('data-solar-focus-offset')),
      )
      .toBeLessThan(0.01);
  }
});
