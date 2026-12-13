import { expect, test, type Page } from '@playwright/test';
import { solarSystem } from '../../app/spatial';
import { solarInspectionNavigation } from '../../app/solarInspection';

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
  await page.getByRole('button', { name: 'RELEASE', exact: true }).click();
  const canvas = scene(page).locator('canvas');
  // RELEASE must hand keyboard navigation to the focusable canvas itself.
  await expect(canvas).toBeFocused();
  await expect(scene(page)).toHaveAttribute('data-solar-pan', 'true');
  const initial = await pose(page);
  const initialOffset = orbitOffset(initial);
  expect(Math.hypot(...initialOffset)).toBeLessThan(30);
  await page.keyboard.down('Shift');
  await page.keyboard.down('s');
  let released: Pose;
  let continued: Pose;
  try {
    await expect(scene(page)).toHaveAttribute('data-solar-focus', '', {
      timeout: 45_000,
    });
    released = await pose(page);
    const earth = solarSystem.entities.find(({ id }) => id === 'earth')!;
    const exit = solarInspectionNavigation(earth.renderRadius, 0).exitDistance;
    expect(separation(released.camera, center)).toBeGreaterThanOrEqual(
      exit - 0.02,
    );
    expect(separation(released.target, initial.target)).toBeGreaterThan(20);
    expect(separation(orbitOffset(released), initialOffset)).toBeLessThan(0.02);
    await expect(page.locator('.object-dock')).toHaveCount(0);
    await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
    // This is the regression boundary: focus is now absent but the close
    // camera-target orbit remains PLANETARY, not SYSTEM. Held drift must persist.
    await expect(scene(page)).toHaveAttribute('data-scale', 'PLANETARY');
    await expect
      .poll(async () => separation((await pose(page)).camera, released.camera))
      .toBeGreaterThan(2);
    continued = await pose(page);
    expect(separation(continued.target, released.target)).toBeGreaterThan(2);
    expect(separation(orbitOffset(continued), initialOffset)).toBeLessThan(
      0.02,
    );
    // Camera and pivot translate together; no min-distance clamp, Home flight,
    // or stale Aurora return pose may change their relative offset.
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
  expect(separation(continued!.camera, [0, 57, 122])).toBeGreaterThan(5);
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(page.locator('canvas')).toHaveCount(1);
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

test('@webgl close Aurora RELEASE drift exits without a five-unit clamp or saved-camera snap', async ({
  page,
}) => {
  const { errors, center } = await approachEarth(page);
  await page
    .getByRole('button', { name: 'Strong aurora preview', exact: true })
    .click();
  await expect(scene(page)).toHaveAttribute(
    'data-aurora-mode',
    'STRONG_PREVIEW',
  );
  await expect
    .poll(async () =>
      Number(await scene(page).getAttribute('data-solar-focus-offset')),
    )
    .toBeGreaterThan(1);
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');

  const initial = await pose(page);
  const initialDistance = Math.hypot(...orbitOffset(initial));
  // Still a close Aurora inspection, but a 3.8-unit orbit keeps this real-key
  // regression test short. The former minDistance=5 handoff would visibly snap.
  const desiredDistance = 3.8;
  const delta =
    Math.log(desiredDistance / initialDistance) /
    (-Math.log(0.95) * 0.75 * 0.01);
  const box = (await scene(page).locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.wheel(0, delta);
  await expect
    .poll(async () =>
      Math.abs(Math.hypot(...orbitOffset(await pose(page))) - desiredDistance),
    )
    .toBeLessThan(0.03);
  expect(Math.hypot(...orbitOffset(await pose(page)))).toBeLessThan(5);
  await expect(scene(page)).toHaveAttribute('data-solar-focus', 'earth');
  await expect(scene(page)).toHaveAttribute(
    'data-aurora-mode',
    'STRONG_PREVIEW',
  );

  await driftAcrossRelease(page, center);
  await expect(scene(page)).toHaveAttribute(
    'data-aurora-mode',
    'PROCEDURAL_CYCLE',
  );
  await expect(page.locator('main')).not.toHaveClass(/interior-active/);
  expect(errors).toEqual([]);
});
