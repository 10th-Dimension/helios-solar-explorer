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
}, info) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 980 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  const canvas = await scene.locator('canvas').elementHandle();
  expect(canvas).not.toBeNull();
  const read = () =>
    scene.evaluate((el) => ({
      active: el.getAttribute('data-galaxy-active'),
      view: el.getAttribute('data-galaxy-view'),
      bridge: el.getAttribute('data-galaxy-bridge'),
      galaxySunDistance: el.getAttribute('data-galaxy-sun-distance'),
      localCamera: (el.getAttribute('data-local-camera') ?? '')
        .split(',')
        .map(Number),
      localTarget: (el.getAttribute('data-local-target') ?? '')
        .split(',')
        .map(Number),
      localWheelPending: Number(el.getAttribute('data-wheel-pending')),
      localWheelSteps: Number(el.getAttribute('data-wheel-steps')),
      scale: el.getAttribute('data-scale'),
      time: performance.now(),
    }));
  const samples: Array<Record<string, unknown>> = [];
  async function actualNotch(delta: number, pause: number, phase: string) {
    const prior = await read();
    await page.mouse.wheel(0, delta);
    // The shipped reduced-motion wheel caps a real event at 320px and
    // applies at most 200px per renderer frame. Observe three actual RAFs
    // before another separate dispatch, even if a software frame takes
    // longer than the original wall-clock pause. No additional wheel input.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          let frames = 0;
          const next = () => {
            frames++;
            if (frames >= 3) resolve();
            else requestAnimationFrame(next);
          };
          requestAnimationFrame(next);
        }),
    );
    await page.waitForTimeout(pause);
    const after = await read();
    samples.push({ phase, delta, prior, after });
    return after;
  }
  await page.mouse.move(720, 490);
  for (let i = 0; i < 24; i++) {
    if ((await scene.getAttribute('data-galaxy-active')) === 'true') break;
    if ((await actualNotch(680, 180, 'outward')).active === 'true') break;
  }
  await expect(scene).toHaveAttribute('data-galaxy-view', 'milky-way');
  for (let i = 0; i < 24; i++) {
    if ((await scene.getAttribute('data-galaxy-active')) === 'false') break;
    const state = await actualNotch(-540, 220, 'return');
    expect(state.view).not.toBe('sgr-a');
    if (state.active === 'false') break;
  }
  await expect(scene).toHaveAttribute('data-galaxy-active', 'false');
  await expect(scene).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  await expect
    .poll(async () =>
      Math.abs(Number(await scene.getAttribute('data-wheel-pending'))),
    )
    .toBeLessThan(0.1);
  const radius = async () =>
    Math.hypot(
      ...(await scene.getAttribute('data-local-camera'))!
        .split(',')
        .map(Number),
    );
  const arrived = await radius();
  expect(Math.abs(arrived - 5000) / 5000).toBeLessThan(0.03);
  const arrivalPose = await read();
  expect(arrivalPose.localCamera).toHaveLength(3);
  expect(arrivalPose.localCamera.every(Number.isFinite)).toBe(true);
  expect(arrivalPose.localTarget).toHaveLength(3);
  expect(arrivalPose.localTarget.every(Number.isFinite)).toBe(true);
  // Retain the original stability check and wait across the one-second
  // diagnostics sample boundary, without any fresh input.
  await page.waitForTimeout(1400);
  expect(await radius()).toBeCloseTo(arrived, 1);
  const settledPose = await read();
  expect(settledPose.active).toBe('false');
  expect(settledPose.scale).toBe('LOCAL_STELLAR');
  expect(Math.abs(settledPose.localWheelPending)).toBeLessThan(0.1);
  const separation = (a: number[], b: number[]) =>
    Math.hypot(...a.map((v, i) => v - b[i]));
  expect(
    separation(settledPose.localCamera, arrivalPose.localCamera),
  ).toBeLessThan(0.05);
  expect(
    separation(settledPose.localTarget, arrivalPose.localTarget),
  ).toBeLessThan(0.05);
  await actualNotch(-540, 220, 'separate-fresh-local');
  await expect.poll(radius).toBeLessThan(arrived * 0.8);
  await expect
    .poll(async () =>
      Math.abs(Number(await scene.getAttribute('data-wheel-pending'))),
    )
    .toBeLessThan(0.1);
  const finalPose = await read();
  const finalRadius = Math.hypot(...finalPose.localCamera);
  const expectedFreshRadius = arrived * Math.exp((-320 * Math.log(1.45)) / 100);
  expect(
    Math.abs(finalRadius - expectedFreshRadius) / expectedFreshRadius,
  ).toBeLessThan(0.03);
  expect(finalPose.active).toBe('false');
  const initialRay = arrivalPose.localCamera.map((v) => v / arrived);
  const finalRay = finalPose.localCamera.map((v) => v / finalRadius);
  expect(separation(initialRay, finalRay)).toBeLessThan(0.03);
  expect(
    separation(finalPose.localTarget, settledPose.localTarget),
  ).toBeLessThan(0.03);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(
    await canvas!.evaluate(
      (el) =>
        el === document.querySelector('.solar-scene canvas') && el.isConnected,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
  await info.attach('separate-real-notch-physical-boundary', {
    body: JSON.stringify({
      samples,
      arrivalPose,
      settledPose,
      finalPose,
      arrived,
      expectedFreshRadius,
      finalRadius,
    }),
    contentType: 'application/json',
  });
});
