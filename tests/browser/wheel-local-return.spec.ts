import { expect, test } from '@playwright/test';

test('@webgl centered mouse wheel comes back to Local Neighborhood, not Sagittarius A*', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1100, height: 710 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await page.mouse.move(550, 355);
  const outward = new Set<string | null>();
  for (let i = 0; i < 36; i++) {
    await page.mouse.wheel(0, 220);
    await page.waitForTimeout(270);
    outward.add(await scene.getAttribute('data-scale'));
    if ((await scene.getAttribute('data-galaxy-view')) === 'atlas') break;
  }
  expect(outward.has('LOCAL_STELLAR')).toBe(true);
  await expect(scene).toHaveAttribute('data-galaxy-view', 'atlas');
  await page.waitForTimeout(650);
  for (let i = 0; i < 36; i++) {
    await page.mouse.wheel(0, -220);
    await page.waitForTimeout(270);
    expect(await scene.getAttribute('data-galaxy-view')).not.toBe('sgr-a');
    if ((await scene.getAttribute('data-galaxy-active')) === 'false') break;
  }
  await expect(scene).toHaveAttribute('data-galaxy-active', 'false');
  await expect(scene).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
});

test('@webgl a large reversing notch reaches Local Neighborhood before a fresh zoom-in', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 980 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await page.mouse.move(720, 490);
  for (let i = 0; i < 24; i++) {
    if ((await scene.getAttribute('data-galaxy-active')) === 'true') break;
    await page.mouse.wheel(0, 680);
    await page.waitForTimeout(180);
  }
  await expect(scene).toHaveAttribute('data-galaxy-view', 'milky-way');
  for (let i = 0; i < 24; i++) {
    if ((await scene.getAttribute('data-galaxy-active')) === 'false') break;
    await page.mouse.wheel(0, -540);
    await page.waitForTimeout(220);
  }
  await expect(scene).toHaveAttribute('data-galaxy-active', 'false');
  await expect(scene).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  const radius = async () =>
    Math.hypot(
      ...(await scene.getAttribute('data-local-camera'))!
        .split(',')
        .map(Number),
    );
  const arrived = await radius();
  await page.waitForTimeout(450);
  expect(await radius()).toBeCloseTo(arrived, 1);
  await page.mouse.wheel(0, -540);
  await expect.poll(radius).toBeLessThan(arrived * 0.8);
});
