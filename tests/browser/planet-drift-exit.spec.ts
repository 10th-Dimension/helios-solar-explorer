import { expect, test, type Page } from '@playwright/test';
import { rememberActualHome, actualHomeCamera } from './home-oracle';
import { solarSystem } from '../../app/spatial';
import { solarInspectionNavigation } from '../../app/solarInspection';
import { solarNavigationEnvelope } from '../../app/solarDisplayScale';
import { revealHomeTools } from './universe-science';

type Vector = [number, number, number];
type Pose = { camera: Vector; target: Vector; focus: string };
const scene = (page: Page) => page.locator('.solar-scene');
const subtract = (a: Vector, b: Vector): Vector => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const separation = (a: Vector, b: Vector) => Math.hypot(...subtract(a, b));
const orbitOffset = (value: Pose) => subtract(value.camera, value.target);

async function pose(page: Page): Promise<Pose> {
  return scene(page).evaluate((element) => {
    const data = (element as HTMLElement).dataset;
    return {
      camera: data.localCamera!.split(',').map(Number) as Vector,
      target: data.localTarget!.split(',').map(Number) as Vector,
      focus: data.solarFocus!,
    };
  });
}

async function approachEarth(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page
    .getByRole('combobox', { name: 'Graphics quality' })
    .selectOption('BALANCED');
  await expect(scene(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await rememberActualHome(page);
  await revealHomeTools(page);
  await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
  await page
    .getByRole('button', { name: 'Travel to Earth', exact: true })
    .click();
  await expect(
    page.getByRole('region', { name: 'Earth exploration controls' }),
  ).toBeVisible();
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(scene(page)).toHaveAttribute('data-solar-focus', 'earth');
  await expect(scene(page)).toHaveAttribute('data-solar-pan', 'false');
  await expect
    .poll(async () =>
      Number(await scene(page).getAttribute('data-solar-focus-offset')),
    )
    .toBeLessThan(0.001);
  return { errors, center: (await pose(page)).target };
}

async function driftAcrossRelease(page: Page, center: Vector) {
  await expect(scene(page)).toHaveAttribute('data-scale', 'PLANETARY');
  const beforeRelease = await pose(page);
  const canvas = scene(page).locator('canvas');
  const sameCanvas = await canvas.elementHandle();
  expect(sameCanvas).not.toBeNull();
  const extent = await canvas.boundingBox();
  expect(extent).not.toBeNull();
  const stellarBoundary = solarNavigationEnvelope(
    extent!.width / extent!.height,
  ).stellarClassification;
  await page.getByRole('button', { name: 'RELEASE', exact: true }).click();
  // RELEASE must hand keyboard navigation to the focusable canvas itself.
  await expect(canvas).toBeFocused();
  await expect(scene(page)).toHaveAttribute('data-solar-pan', 'true');
  // Explicit RELEASE immediately relinquishes inspection ownership, but must
  // leave the physical close orbit continuous. Crossing is a separate event.
  await expect(scene(page)).toHaveAttribute('data-solar-focus', '');
  await expect(page.locator('.object-dock')).toHaveCount(0);
  const initial = await pose(page);
  expect(separation(initial.camera, beforeRelease.camera)).toBeLessThan(0.02);
  expect(separation(initial.target, beforeRelease.target)).toBeLessThan(0.02);
  const initialOffset = orbitOffset(initial);
  expect(Math.hypot(...initialOffset)).toBeLessThan(30);
  await page.keyboard.down('Shift');
  await page.keyboard.down('s');
  let released: Pose;
  let continued: Pose;
  try {
    const earth = solarSystem.entities.find(({ id }) => id === 'earth')!;
    const exit = solarInspectionNavigation(earth.renderRadius, 0).exitDistance;
    await expect
      .poll(async () => separation((await pose(page)).camera, center), {
        timeout: 45_000,
      })
      .toBeGreaterThanOrEqual(exit - 0.02);
    released = await pose(page);
    expect(released.focus).toBe('');
    expect(separation(released.camera, center)).toBeGreaterThanOrEqual(
      exit - 0.02,
    );
    expect(separation(released.target, initial.target)).toBeGreaterThan(20);
    expect(separation(orbitOffset(released), initialOffset)).toBeLessThan(0.02);
    await expect(page.locator('.object-dock')).toHaveCount(0);
    await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
    // A released moving sightline can remain <30 units while the camera's
    // physical heliocentric range belongs to SYSTEM. Neither reclassification
    // nor clearing focus may stop the already held deliberate drift.
    const worldRange = Math.hypot(...released.camera);
    expect(worldRange).toBeGreaterThan(30);
    expect(worldRange).toBeLessThan(stellarBoundary);
    await expect(scene(page)).toHaveAttribute('data-scale', 'SYSTEM');
    await expect
      .poll(async () => separation((await pose(page)).camera, released.camera))
      .toBeGreaterThan(2);
    continued = await pose(page);
    expect(separation(continued.target, released.target)).toBeGreaterThan(2);
    expect(separation(orbitOffset(continued), initialOffset)).toBeLessThan(
      0.02,
    );
    // Camera and pivot translate together; no min-distance clamp, Home flight,
    // or stale inspection pose may change their relative offset.
    expect(
      separation(
        subtract(continued.camera, initial.camera),
        subtract(continued.target, initial.target),
      ),
    ).toBeLessThan(0.02);
  } finally {
    await page.keyboard.up('s');
    await page.keyboard.up('Shift');
  }
  expect(continued!.focus).toBe('');
  expect(separation(continued!.camera, actualHomeCamera(page))).toBeGreaterThan(
    5,
  );
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(
    await sameCanvas!.evaluate(
      (node) =>
        node === document.querySelector('.solar-scene canvas') &&
        node.isConnected,
    ),
  ).toBe(true);
  await expect(scene(page)).toHaveAttribute(
    'data-solar-visible',
    'sun,mercury,venus,earth,mars,jupiter,saturn,uranus,neptune',
  );
}

test('@webgl RELEASE sprint drift continues beyond inspection without changing its close orbit', async ({
  page,
}) => {
  const { errors, center } = await approachEarth(page);
  await driftAcrossRelease(page, center);
  expect(errors).toEqual([]);
});

test('@webgl close Earth RELEASE drift exits without a five-unit clamp or saved-camera snap', async ({
  page,
}) => {
  const { errors, center } = await approachEarth(page);
  await expect(scene(page)).toHaveAttribute('data-aurora-mode', 'ALWAYS_ON');
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');

  const initial = await pose(page);
  const initialDistance = Math.hypot(...orbitOffset(initial));
  // A close 3.8-unit orbit keeps this real-key
  // regression test short. The former minDistance=5 handoff would visibly snap.
  const desiredDistance = 3.8;
  const normalizedPixels =
    Math.log(desiredDistance / initialDistance) / (Math.log(1.45) / 100);
  const chunks = Math.ceil(Math.abs(normalizedPixels) / 250);
  const box = (await scene(page).locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  // Real bounded normalized wheel inputs, each observed moving and drained.
  for (let index = 0; index < chunks; index++) {
    const beforeSteps = Number(
      await scene(page).getAttribute('data-wheel-steps'),
    );
    await page.mouse.wheel(0, normalizedPixels / chunks);
    await expect
      .poll(async () =>
        Number(await scene(page).getAttribute('data-wheel-steps')),
      )
      .toBeGreaterThan(beforeSteps);
    await expect
      .poll(async () =>
        Math.abs(Number(await scene(page).getAttribute('data-wheel-pending'))),
      )
      .toBeLessThan(0.01);
  }
  await expect
    .poll(async () =>
      Math.abs(Math.hypot(...orbitOffset(await pose(page))) - desiredDistance),
    )
    .toBeLessThan(0.03);
  expect(Math.hypot(...orbitOffset(await pose(page)))).toBeLessThan(5);
  await expect(scene(page)).toHaveAttribute('data-solar-focus', 'earth');
  await expect(scene(page)).toHaveAttribute('data-aurora-mode', 'ALWAYS_ON');

  await driftAcrossRelease(page, center);
  await expect(scene(page)).toHaveAttribute('data-aurora-mode', 'ALWAYS_ON');
  await expect(page.locator('main')).not.toHaveClass(/interior-active/);
  expect(errors).toEqual([]);
});
