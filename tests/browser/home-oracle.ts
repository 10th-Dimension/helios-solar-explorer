import { expect, type Page } from '@playwright/test';

type Vector = [number, number, number];
const homeByPage = new WeakMap<Page, Vector>();

// Capture actual Home in the same viewport before travel. A stale direction
// vector is not a position: Home radius is aspect dependent.
export async function rememberActualHome(page: Page) {
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await expect(scene).toHaveAttribute('data-local-travel', 'false');
  await expect(scene).toHaveAttribute('data-solar-focus', '');
  await expect(scene).toHaveAttribute('data-destination-anchor', '');
  await expect(scene).toHaveAttribute('data-destination-focus', '');
  await expect(scene).toHaveAttribute('data-scale', 'SYSTEM');
  const { camera, target } = await scene.evaluate((el) => {
    const data = (el as HTMLElement).dataset;
    return {
      camera: data.localCamera!.split(',').map(Number) as Vector,
      target: data.localTarget!.split(',').map(Number) as Vector,
    };
  });
  expect(camera).toHaveLength(3);
  expect(camera.every(Number.isFinite)).toBe(true);
  expect(target).toHaveLength(3);
  expect(target.every(Number.isFinite)).toBe(true);
  expect(Math.hypot(...target)).toBeLessThan(0.03);
  const length = Math.hypot(...camera);
  expect(length).toBeGreaterThan(0);
  const direction = camera.map((v) => v / length);
  const knownDirection = [0, 57, 122].map((v) => v / Math.hypot(57, 122));
  expect(
    Math.hypot(...direction.map((v, i) => v - knownDirection[i])),
  ).toBeLessThan(0.03);
  homeByPage.set(page, camera);
}

export function actualHomeCamera(page: Page): Vector {
  const value = homeByPage.get(page);
  if (!value)
    throw new Error('Missing settled same-page Home baseline before travel');
  return value;
}
