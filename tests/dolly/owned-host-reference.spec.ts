import { expect, test, type Page } from '@playwright/test';
import { revealHomeTools } from '../browser/universe-science';
import { catalogObjects } from '../../app/catalog';
import { getDestinationBody } from '../../app/destinationSystems';
import {
  destinationInspectionNavigation,
  destinationSystemNavigation,
} from '../../app/destinationNavigation';

type Vector = [number, number, number];
const scene = (page: Page) => page.locator('.solar-scene');
const separation = (a: Vector, b: Vector) =>
  Math.hypot(...a.map((value, index) => value - b[index]));
const axis = (value: { camera: Vector; target: Vector; distance: number }) =>
  value.camera.map((n, i) => (n - value.target[i]) / value.distance) as Vector;
async function pose(page: Page) {
  return scene(page).evaluate((element) => {
    const data = (element as HTMLElement).dataset;
    const camera = data.localCamera!.split(',').map(Number) as Vector;
    const target = data.localTarget!.split(',').map(Number) as Vector;
    return {
      camera,
      target,
      distance: Math.hypot(...camera.map((v, i) => v - target[i])),
      focus: data.destinationFocus,
      anchor: data.destinationAnchor,
      reveal: Number(data.destinationReveal),
    };
  });
}
async function ready(page: Page, reduced = true) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await page.goto('/');
  await expect(scene(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  const quality = page.getByRole('combobox', { name: 'Graphics quality' });
  if (!(await quality.isVisible())) await revealHomeTools(page);
  await expect(quality).toBeVisible();
  await quality.selectOption('BALANCED');
  return errors;
}
async function approach2Mass(page: Page) {
  const id = '2mass-0939';
  const object = catalogObjects.find((item) => item.id === id)!;
  expect(object, 'real catalog-backed brown dwarf').toBeTruthy();
  const openCatalog = page.getByRole('button', {
    name: 'CATALOG',
    exact: true,
  });
  if (!(await openCatalog.isVisible())) await revealHomeTools(page);
  await openCatalog.click();
  const catalog = page.getByRole('complementary', {
    name: 'Helios object catalog',
  });
  await catalog
    .getByRole('textbox', { name: 'SEARCH OBJECTS' })
    .fill(object.name);
  await catalog
    .locator('.catalog-results .catalog-select')
    .filter({ has: page.getByText(object.name, { exact: true }) })
    .click();
  await catalog
    .getByRole('button', { name: `TAKE ME THERE: ${object.name}`, exact: true })
    .click();
  await expect(scene(page)).toHaveAttribute('data-destination-anchor', id);
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await revealHomeTools(page);
  await page
    .getByRole('button', { name: 'INSPECT BROWN DWARF', exact: true })
    .click();
  await expect(scene(page)).toHaveAttribute('data-destination-focus', id);
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect
    .poll(async () =>
      Number(await scene(page).getAttribute('data-destination-focus-offset')),
    )
    .toBeLessThan(0.05);
  return pose(page);
}
async function pointAtScene(page: Page) {
  const point = await scene(page).evaluate((element) => {
    const box = element.getBoundingClientRect();
    for (const [x, y] of [
      [0.7, 0.35],
      [0.5, 0.35],
      [0.3, 0.35],
      [0.6, 0.45],
    ]) {
      const p = { x: box.x + box.width * x, y: box.y + box.height * y };
      const hit = document.elementFromPoint(p.x, p.y);
      if (hit?.matches('canvas') || hit?.closest('.stellar-label-layer'))
        return p;
    }
    throw new Error('No unobstructed scene point for actual mouse wheel');
  });
  await page.mouse.move(point.x, point.y);
  return point;
}
// Use the ordinary browser wheel path only. These limits are independent
// physical assertions, not inputs to the renderer or a test-only app flag.
const logPerPixel = Math.log(1.45) / 100;
async function pulse(page: Page, delta: number) {
  const before = Number(await scene(page).getAttribute('data-wheel-steps'));
  await pointAtScene(page);
  await page.mouse.wheel(0, delta);
  await expect
    .poll(async () =>
      Number(await scene(page).getAttribute('data-wheel-steps')),
    )
    .toBeGreaterThan(before);
  await expect
    .poll(async () =>
      Math.abs(Number(await scene(page).getAttribute('data-wheel-pending'))),
    )
    .toBeLessThan(0.1);
}
async function zoomToDistance(
  page: Page,
  distance: number,
  fixedTarget?: Vector,
  onHiddenHost?: (sample: Record<string, unknown>) => Promise<void>,
) {
  const initial = await pose(page);
  const reference = fixedTarget ?? initial.target;
  const initialDistance = separation(initial.camera, reference);
  const normalizedPixels = Math.log(distance / initialDistance) / logPerPixel;
  // Reserve the real aggregate 197-pixel host-boundary gesture. Establish
  // its physical precondition with ordinary integer wheel events, rather
  // than rely on how a browser quantizes several fractional earlier pulses.
  // The normal non-supplemental orbit gestures remain unchanged.
  const finalPixels = 197;
  const setupDesired = normalizedPixels - finalPixels;
  const setupPixels = onHiddenHost ? Math.round(setupDesired) : 0;
  const setupChunks = onHiddenHost ? Math.ceil(setupPixels / 250) : 0;
  const setupPieces = onHiddenHost
    ? Array.from(
        { length: setupChunks },
        (_, i) =>
          Math.floor(setupPixels / setupChunks) +
          Number(i < setupPixels % setupChunks),
      )
    : [];
  if (onHiddenHost) {
    expect(setupPixels).toBeGreaterThan(0);
    expect(Math.abs(setupPixels - setupDesired)).toBeLessThanOrEqual(
      0.50000001,
    );
    expect(
      setupPieces.every(
        (part) => Number.isInteger(part) && part > 0 && part <= 250,
      ),
    ).toBe(true);
    expect(setupPieces.reduce((sum, part) => sum + part, 0)).toBe(setupPixels);
  }
  const chunks = onHiddenHost
    ? setupChunks + 1
    : Math.ceil(Math.abs(normalizedPixels) / 250);
  for (let i = 0; i < chunks; i++) {
    const delta = onHiddenHost
      ? i < setupChunks
        ? setupPieces[i]
        : finalPixels
      : normalizedPixels / chunks;
    if (onHiddenHost && i === chunks - 1) {
      // Force real easing to visit the detail-hidden/host-owned interval even
      // on slow software-rendered frames, where one uninterrupted event might
      // skip the interval. Keep the sum of the final two pulses exactly the
      // original 197 normalized pixels observed in the failing scenario.
      const before = await pose(page);
      const beforeDistance = separation(before.camera, reference);
      expect(
        Math.abs(
          beforeDistance -
            Number(await scene(page).getAttribute('data-destination-distance')),
        ),
      ).toBeLessThan(0.03);
      const totalPixels = Math.round(delta);
      expect(totalPixels).toBe(197);
      const preconditionTarget =
        distance * Math.exp(-totalPixels * logPerPixel);
      const preconditionErrorPixels = Math.abs(
        Math.log(beforeDistance / preconditionTarget) / logPerPixel,
      );
      // Independently bound measured cumulative setup error: at most one
      // normalized pixel per actual preceding pulse plus drained queue slack.
      // We do not adjust the reserved final gesture based on that feedback.
      expect(preconditionErrorPixels).toBeLessThanOrEqual(setupChunks + 0.1);
      const predictedEndpoint =
        beforeDistance * Math.exp(totalPixels * logPerPixel);
      const predictedEndpointError =
        Math.abs(predictedEndpoint - distance) / distance;
      expect(predictedEndpointError).toBeLessThanOrEqual(0.005);
      const firstPixels = Math.round(
        Math.log(322.7 / beforeDistance) / logPerPixel,
      );
      const secondPixels = totalPixels - firstPixels;
      // A browser may quantize the earlier fractional wheel events differently.
      // Keep the actual aggregate 197-pixel event exactly, and require the
      // nearest integer to the same physical midpoint rather than pinning the
      // WebKit-observed 171/26 split to every browser's starting radius.
      expect(Number.isInteger(firstPixels)).toBe(true);
      expect(Number.isInteger(secondPixels)).toBe(true);
      expect(firstPixels).toBeGreaterThan(0);
      expect(secondPixels).toBeGreaterThan(0);
      expect(firstPixels + secondPixels).toBe(197);
      const predicted = beforeDistance * Math.exp(firstPixels * logPerPixel);
      expect(
        Math.abs(Math.log(predicted / 322.7) / logPerPixel),
      ).toBeLessThanOrEqual(0.50000001);
      expect(predicted).toBeGreaterThan(321.5);
      expect(predicted).toBeLessThan(324);
      await pulse(page, firstPixels);
      const midpoint = await pose(page);
      const physical = separation(midpoint.camera, reference);
      const reveal = Number(
        await scene(page).getAttribute('data-destination-reveal'),
      );
      const pending = Number(
        await scene(page).getAttribute('data-wheel-pending'),
      );
      await onHiddenHost({
        initialDistance,
        normalizedPixels,
        setupDesired,
        setupPieces,
        preconditionTarget,
        preconditionErrorPixels,
        predictedEndpoint,
        predictedEndpointError,
        totalPixels,
        firstPixels,
        secondPixels,
        beforeDistance,
        predicted,
        physical,
        reveal,
        pending,
        midpoint,
      });
      expect(Math.abs(physical - predicted)).toBeLessThanOrEqual(1.3);
      expect(physical).toBeGreaterThan(321.5);
      expect(physical).toBeLessThan(324);
      await expect(scene(page)).toHaveAttribute(
        'data-destination-anchor',
        '2mass-0939',
      );
      await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
      await expect(scene(page)).toHaveAttribute('data-scale', 'STELLAR_SYSTEM');
      expect(reveal).toBeLessThanOrEqual(0.001);
      expect(Math.abs(pending)).toBeLessThan(0.1);
      await pulse(page, secondPixels);
    } else await pulse(page, delta);
  }
  await expect
    .poll(
      async () =>
        Math.abs(separation((await pose(page)).camera, reference) - distance) /
        distance,
    )
    .toBeLessThan(0.03);
  await expect
    .poll(async () =>
      Math.abs(Number(await scene(page).getAttribute('data-wheel-pending'))),
    )
    .toBeLessThan(0.1);
  return pose(page);
}

test('@webgl physical host remains the dolly reference when detail is hidden before release', async ({
  page,
}, info) => {
  const errors = await ready(page, false);
  const home = await pose(page);
  const canvas = await scene(page).locator('canvas').elementHandle();
  expect(canvas).not.toBeNull();
  const initial = await approach2Mass(page);
  await zoomToDistance(page, initial.distance * 1.4);
  await zoomToDistance(page, initial.distance);
  const { body, system } = getDestinationBody('2mass-0939')!;
  const systemPose = await zoomToDistance(
    page,
    destinationInspectionNavigation(body.render.radius, 0).exitDistance * 1.1,
  );
  await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
  await expect(scene(page)).toHaveAttribute(
    'data-destination-anchor',
    '2mass-0939',
  );
  const desired = destinationSystemNavigation(system, 0).exitDistance * 1.1;
  const final = await zoomToDistance(
    page,
    desired,
    initial.target,
    async (sample) => {
      await info.attach('owned-hidden-midpoint', {
        body: JSON.stringify(sample),
        contentType: 'application/json',
      });
    },
  );
  await expect(scene(page)).toHaveAttribute('data-destination-anchor', '');
  await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
  await expect(scene(page)).toHaveAttribute('data-solar-focus', '');
  await expect(scene(page)).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(
    await canvas!.evaluate(
      (el) =>
        el === document.querySelector('.solar-scene canvas') && el.isConnected,
    ),
  ).toBe(true);
  const physical = separation(final.camera, initial.target);
  expect(Math.abs(physical - desired) / desired).toBeLessThan(0.03);
  const direction = axis(systemPose);
  expect(separation(axis(final), direction)).toBeLessThan(0.03);
  expect(Math.abs(final.distance - systemPose.distance)).toBeLessThan(0.03);
  const shift = final.target.map((v, i) => v - systemPose.target[i]) as Vector;
  const along = shift.reduce((sum, v, i) => sum + v * direction[i], 0);
  const across = shift.map((v, i) => v - along * direction[i]);
  expect(along).toBeGreaterThan(0);
  expect(Math.hypot(...across)).toBeLessThan(0.03);
  expect(separation(final.camera, home.camera)).toBeGreaterThan(20);
  expect(
    Number(await scene(page).getAttribute('data-wheel-steps')),
  ).toBeGreaterThan(5);
  expect(errors).toEqual([]);
  await info.attach('final-host-physical-ray', {
    body: JSON.stringify({
      desired,
      physical,
      error: Math.abs(physical - desired) / desired,
      initial,
      systemPose,
      final,
      along,
      across,
      home,
    }),
    contentType: 'application/json',
  });
});
