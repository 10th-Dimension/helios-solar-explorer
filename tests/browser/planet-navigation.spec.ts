import { expect, test, type Page } from '@playwright/test';
import { solarSystem } from '../../app/spatial';
import { solarInspectionNavigation } from '../../app/solarInspection';
import { worlds } from '../../app/worlds';

type Vector = [number, number, number];
type Pose = { camera: Vector; target: Vector; focus: string; pending: number };
const scene = (page: Page) => page.locator('.solar-scene');
const allBodies = solarSystem.entities.map(({ id }) => id).sort();
const subtract = (a: Vector, b: Vector): Vector => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const length = (v: Vector) => Math.hypot(...v);
const separation = (a: Vector, b: Vector) => length(subtract(a, b));
const direction = (pose: Pose): Vector => {
  const v = subtract(pose.camera, pose.target);
  const size = length(v);
  return v.map((n) => n / size) as Vector;
};
const orbitDistance = (pose: Pose) => separation(pose.camera, pose.target);

async function pose(page: Page): Promise<Pose> {
  return scene(page).evaluate((element) => {
    const data = (element as HTMLElement).dataset;
    return {
      camera: data.localCamera!.split(',').map(Number) as Vector,
      target: data.localTarget!.split(',').map(Number) as Vector,
      focus: data.solarFocus!,
      pending: Number(data.wheelPending),
    };
  });
}

async function ready(page: Page, reduced = false) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await page.goto('/');
  if (page.viewportSize()!.width >= 760) {
    await page
      .getByRole('combobox', { name: 'Graphics quality' })
      .selectOption('BALANCED');
  }
  await expect(scene(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(page.locator('canvas')).toHaveCount(1);
  return errors;
}

async function contextVisible(page: Page) {
  // Renderer-owned group visibility, not a claim that all nine bodies fit in
  // the viewport or are visible through an intervening opaque body.
  await expect
    .poll(async () =>
      ((await scene(page).getAttribute('data-solar-visible')) ?? '')
        .split(',')
        .sort(),
    )
    .toEqual(allBodies);
}

async function approach(page: Page, id: string) {
  const world = worlds.find((item) => item.id === id)!;
  await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
  await page
    .getByRole('button', { name: 'Travel to ' + world.name, exact: true })
    .click();
  await expect(
    page.getByRole('region', { name: world.name + ' exploration controls' }),
  ).toBeVisible();
  await expect(scene(page)).toHaveAttribute('data-solar-focus', id);
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(scene(page)).toHaveAttribute('data-solar-pan', 'false');
  await expect(scene(page)).toHaveAttribute('data-solar-cursor-zoom', 'false');
  await expect
    .poll(async () =>
      Number(await scene(page).getAttribute('data-solar-focus-offset')),
    )
    .toBeLessThan(0.001);
  await contextVisible(page);
  return pose(page);
}

async function wheel(page: Page, delta: number, offCenter = false) {
  const before = await pose(page);
  const canvas = scene(page).locator('canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(
    box.x + box.width * (offCenter ? 0.72 : 0.5),
    box.y + box.height * (offCenter ? 0.32 : 0.5),
  );
  await page.mouse.wheel(0, delta);
  // Diagnostics are sampled once per second. Wait for actual camera movement
  // and for the smoothed input queue, rather than sleeping a fixed travel time.
  await expect
    .poll(async () => separation((await pose(page)).camera, before.camera))
    .toBeGreaterThan(0.02);
  await expect
    .poll(async () => Math.abs((await pose(page)).pending))
    .toBeLessThan(0.01);
  return pose(page);
}

function expectSameOrbit(before: Pose, after: Pose) {
  expect(separation(after.target, before.target)).toBeLessThan(0.003);
  expect(separation(direction(after), direction(before))).toBeLessThan(0.003);
}

async function depart(page: Page, id: string) {
  const before = await pose(page);
  const entity = solarSystem.entities.find((item) => item.id === id)!;
  const exit = solarInspectionNavigation(entity.renderRadius, 0).exitDistance;
  // Accommodate Aurora's deliberate off-centre surface target. Centered wheel
  // input also avoids testing free cursor anchoring after the release boundary.
  const offset = Number(
    await scene(page).getAttribute('data-solar-focus-offset'),
  );
  const destinationDistance = exit + offset + 4;
  const logarithmicWheelRate = -Math.log(0.95) * 0.75 * 0.01;
  let current = before;
  for (let attempt = 0; attempt < 4 && current.focus; attempt++) {
    const delta = Math.min(
      6000,
      Math.max(
        200,
        Math.log(destinationDistance / orbitDistance(current)) /
          logarithmicWheelRate,
      ),
    );
    current = await wheel(page, delta);
  }
  await expect(scene(page)).toHaveAttribute('data-solar-focus', '');
  await expect(page.locator('.object-dock')).toHaveCount(0);
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(scene(page)).toHaveAttribute('data-solar-pan', 'true');
  await expect
    .poll(async () =>
      Number(await scene(page).getAttribute('data-solar-inspection-blend')),
    )
    .toBeLessThan(0.03);
  const after = await pose(page);
  expectSameOrbit(before, after);
  expect(orbitDistance(after)).toBeGreaterThan(exit);
  expect(orbitDistance(after)).toBeLessThan(destinationDistance * 1.12);
  expect(separation(after.camera, [0, 57, 122])).toBeGreaterThan(5);
  await contextVisible(page);
  await expect(page.locator('canvas')).toHaveCount(1);
  return after;
}

for (const entity of solarSystem.entities) {
  test(
    '@webgl ' +
      entity.id +
      ' keeps a body-relative orbit and releases into the Solar System',
    async ({ page }) => {
      const errors = await ready(page);
      const initial = await approach(page, entity.id);
      const outward = await wheel(page, 600, true);
      expect(outward.focus).toBe(entity.id);
      expect(orbitDistance(outward)).toBeGreaterThan(
        orbitDistance(initial) * 1.15,
      );
      expectSameOrbit(initial, outward);
      const inward = await wheel(page, -600, true);
      expect(inward.focus).toBe(entity.id);
      expect(orbitDistance(inward)).toBeLessThan(orbitDistance(outward) * 0.9);
      expect(
        Math.abs(orbitDistance(inward) - orbitDistance(initial)),
      ).toBeLessThan(0.03);
      expectSameOrbit(initial, inward);
      await contextVisible(page);
      await depart(page, entity.id);
      expect(errors).toEqual([]);
    },
  );
}

test('@webgl inspection right-drag stays locked; RELEASE restores deliberate drift', async ({
  page,
}) => {
  const errors = await ready(page, true);
  const initial = await approach(page, 'earth');
  const box = (await scene(page).locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.4);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(box.x + box.width * 0.66, box.y + box.height * 0.45, {
    steps: 8,
  });
  await page.mouse.up({ button: 'right' });
  // A second diagnostic sample proves the rejected pan has not moved the pivot.
  await page.waitForTimeout(1200);
  expectSameOrbit(initial, await pose(page));
  await page.getByRole('button', { name: 'RELEASE', exact: true }).click();
  await expect(scene(page)).toHaveAttribute('data-solar-pan', 'true');
  await scene(page).locator('canvas').focus();
  await page.keyboard.down('s');
  await page.waitForTimeout(700);
  await page.keyboard.up('s');
  await expect
    .poll(async () => separation((await pose(page)).target, initial.target))
    .toBeGreaterThan(0.5);
  await page.getByRole('button', { name: 'REFOCUS', exact: true }).click();
  await expect(scene(page)).toHaveAttribute('data-solar-pan', 'false');
  await expect
    .poll(async () =>
      Number(await scene(page).getAttribute('data-solar-focus-offset')),
    )
    .toBeLessThan(0.001);
  await depart(page, 'earth');
  expect(errors).toEqual([]);
});

for (const mode of ['aurora', 'interior'] as const) {
  test(
    '@webgl ' +
      mode +
      ' departure closes inspection without restoring an old camera',
    async ({ page }) => {
      const errors = await ready(page, true);
      const original = await approach(page, 'earth');
      if (mode === 'aurora') {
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
      } else {
        await page.getByRole('button', { name: /^INTERIOR/ }).click();
        await expect(
          page.getByRole('complementary', { name: 'Earth 3D interior layers' }),
        ).toBeVisible();
      }
      await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
      const after = await depart(page, 'earth');
      expect(separation(after.camera, original.camera)).toBeGreaterThan(20);
      await expect(page.locator('.interior-inspector')).toHaveCount(0);
      await expect(page.locator('main')).not.toHaveClass(/interior-active/);
      await expect(scene(page)).toHaveAttribute(
        'data-aurora-mode',
        'PROCEDURAL_CYCLE',
      );
      await approach(page, 'earth');
      await expect(scene(page)).toHaveAttribute(
        'data-aurora-mode',
        'PROCEDURAL_CYCLE',
      );
      await expect(
        page.getByRole('button', { name: /^INTERIOR/ }),
      ).toHaveAttribute('aria-pressed', 'false');
      expect(errors).toEqual([]);
    },
  );
}

test('@webgl narrow reduced-motion wheel keeps its target and releases', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await ready(page, true);
  const initial = await approach(page, 'neptune');
  const outward = await wheel(page, 600, true);
  expectSameOrbit(initial, outward);
  const inward = await wheel(page, -600, true);
  expectSameOrbit(initial, inward);
  await depart(page, 'neptune');
  expect(errors).toEqual([]);
});

test('@webgl narrow asymmetric touch pinch keeps its pivot and releases', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Real touch input uses Chromium CDP, not synthetic DOM events.',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await ready(page, true);
  const initial = await approach(page, 'earth');
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  });
  const pinch = async (endLeft: number, endRight: number) => {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: 90, y: 330, id: 0 },
        { x: 280, y: 330, id: 1 },
      ],
    });
    for (let step = 1; step <= 6; step++) {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: 90 + ((endLeft - 90) * step) / 6, y: 330, id: 0 },
          { x: 280 + ((endRight - 280) * step) / 6, y: 330, id: 1 },
        ],
      });
    }
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
  };
  await pinch(120, 230);
  await expect
    .poll(async () => orbitDistance(await pose(page)))
    .toBeGreaterThan(orbitDistance(initial) * 1.2);
  expectSameOrbit(initial, await pose(page));
  for (let attempt = 0; attempt < 4 && (await pose(page)).focus; attempt++) {
    const before = await pose(page);
    await pinch(170, 195);
    await expect
      .poll(async () => separation((await pose(page)).camera, before.camera))
      .toBeGreaterThan(0.05);
  }
  await expect(scene(page)).toHaveAttribute('data-solar-focus', '');
  await expect(page.locator('.object-dock')).toHaveCount(0);
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  expect(separation((await pose(page)).camera, [0, 57, 122])).toBeGreaterThan(
    5,
  );
  await expect(page.locator('canvas')).toHaveCount(1);
  await contextVisible(page);
  await session.detach();
  expect(errors).toEqual([]);
});
