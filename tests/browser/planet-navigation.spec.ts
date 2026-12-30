import { expect, test, type Page } from '@playwright/test';
import { rememberActualHome, actualHomeCamera } from './home-oracle';
import { solarSystem } from '../../app/spatial';
import { solarInspectionNavigation } from '../../app/solarInspection';
import { revealHomeTools } from './universe-science';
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
// Preserve the previous approximately 1.26x out-and-back gesture effect,
// rather than replaying obsolete direct-Three deltas above the new cap.
const orbitNudgePixels = (100 * Math.log(1.26)) / Math.log(1.45);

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
  await rememberActualHome(page);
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
  await revealHomeTools(page);
  await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
  await page
    .getByRole('button', { name: 'Travel to ' + world.name, exact: true })
    .click();
  // A compact arrival closes the separate All Controls tool menu and keeps
  // destination actions behind the real Show Info disclosure.
  const phoneInfo = page.locator('.explore-hud .phone-info-toggle');
  if (await phoneInfo.isVisible()) {
    await expect(scene(page)).toHaveAttribute('data-solar-focus', id);
    await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
    if ((await phoneInfo.getAttribute('aria-expanded')) !== 'true')
      await phoneInfo.click();
    await expect(phoneInfo).toHaveAttribute('aria-expanded', 'true');
  }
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
  const phoneInfo = page.locator('.explore-hud .phone-info-toggle');
  const compact = await phoneInfo.isVisible();
  if (compact && (await phoneInfo.getAttribute('aria-expanded')) === 'true') {
    // Inspect is already verified. Close its real disclosure so the intended
    // physical off-center wheel reaches the scene, not a scrollable Info card.
    await phoneInfo.click();
    await expect(phoneInfo).toHaveAttribute('aria-expanded', 'false');
    await expect
      .poll(async () => separation((await pose(page)).target, before.target))
      .toBeLessThan(0.003);
    await expect
      .poll(async () => separation((await pose(page)).camera, before.camera))
      .toBeLessThan(0.03);
  }
  const canvas = scene(page).locator('canvas');
  const box = (await canvas.boundingBox())!;
  const point = {
    x: box.x + box.width * (offCenter ? 0.72 : 0.5),
    y: box.y + box.height * (offCenter ? 0.32 : 0.5),
  };
  if (compact) {
    await expect
      .poll(() =>
        canvas.evaluate(
          (element, point) =>
            document.elementFromPoint(point.x, point.y) === element,
          point,
        ),
      )
      .toBe(true);
  }
  await page.mouse.move(point.x, point.y);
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
  // Allow an off-center target before using centered wheel motion.
  // input also avoids testing free cursor anchoring after the release boundary.
  const offset = Number(
    await scene(page).getAttribute('data-solar-focus-offset'),
  );
  const destinationDistance = exit + offset + 4;
  // Independent normalized pixel calibration: 1.45x orbit distance
  // per 100px. Every real event remains below the 320px intake cap.
  const logarithmicWheelRate = Math.log(1.45) / 100;
  let current = before;
  for (let attempt = 0; attempt < 4 && current.focus; attempt++) {
    const delta = Math.min(
      250,
      Math.max(
        1,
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
  // Once the physical body boundary is crossed, Free Roam can translate
  // its sightline along the original ray without panning or rotating it.
  // Preserve the original strict target and direction tolerances on the
  // components that must stay fixed, and independently bound real distance.
  const ray = direction(before);
  const pivotShift = subtract(after.target, before.target);
  const advance = pivotShift.reduce((sum, v, i) => sum + v * ray[i], 0);
  const transverse = pivotShift.map((v, i) => v - advance * ray[i]);
  const physicalDistance = separation(after.camera, before.target);
  expect(Math.hypot(...transverse)).toBeLessThan(0.003);
  expect(separation(direction(after), ray)).toBeLessThan(0.003);
  expect(advance).toBeGreaterThanOrEqual(-0.003);
  expect(advance).toBeLessThanOrEqual(physicalDistance - exit + offset + 0.003);
  expect(physicalDistance).toBeGreaterThan(exit);
  expect(physicalDistance).toBeLessThan(destinationDistance * 1.12);
  expect(orbitDistance(after)).toBeGreaterThan(exit);
  expect(orbitDistance(after)).toBeLessThan(destinationDistance * 1.12);
  expect(separation(after.camera, actualHomeCamera(page))).toBeGreaterThan(5);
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
      const outward = await wheel(page, orbitNudgePixels, true);
      expect(outward.focus).toBe(entity.id);
      expect(orbitDistance(outward)).toBeGreaterThan(
        orbitDistance(initial) * 1.15,
      );
      expectSameOrbit(initial, outward);
      const inward = await wheel(page, -orbitNudgePixels, true);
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
  const canvas = scene(page).locator('canvas');
  const originalCanvas = await canvas.elementHandle();
  expect(originalCanvas).not.toBeNull();
  const earth = solarSystem.entities.find((entity) => entity.id === 'earth')!;
  const exit = solarInspectionNavigation(earth.renderRadius, 0).exitDistance;
  const box = (await canvas.boundingBox())!;
  await expect
    .poll(() =>
      canvas.evaluate(
        (surface, box) =>
          [0, 0.5, 1].every(
            (t) =>
              document.elementFromPoint(
                box.x + box.width * (0.55 + 0.11 * t),
                box.y + box.height * (0.4 + 0.05 * t),
              ) === surface,
          ),
        box,
      ),
    )
    .toBe(true);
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
  await expect(scene(page)).toHaveAttribute('data-solar-focus', '');
  await expect(scene(page)).toHaveAttribute(
    'data-inspection-return-candidate',
    'earth',
  );
  await expect(scene(page)).toHaveAttribute(
    'data-local-zoom-mode',
    'FREE_DRIFT',
  );
  await expect(scene(page)).toHaveAttribute('data-solar-pan', 'true');
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  const released = await pose(page);
  expect(separation(released.camera, initial.camera)).toBeLessThan(0.03);
  expect(separation(released.target, initial.target)).toBeLessThan(0.003);
  await canvas.focus();
  await page.keyboard.down('s');
  try {
    await page.waitForTimeout(700);
  } finally {
    await page.keyboard.up('s');
  }
  await expect
    .poll(async () => separation((await pose(page)).target, initial.target))
    .toBeGreaterThan(0.5);
  const drifting = await pose(page);
  expect(drifting.focus).toBe('');
  expect(
    separation(
      subtract(drifting.camera, released.camera),
      subtract(drifting.target, released.target),
    ),
  ).toBeLessThan(0.03);
  expect(separation(direction(drifting), direction(initial))).toBeLessThan(
    0.003,
  );
  const physical = separation(drifting.camera, initial.target);
  expect(physical).toBeGreaterThan(orbitDistance(initial) + 0.5);
  expect(physical).toBeLessThan(exit);
  await expect(scene(page)).toHaveAttribute(
    'data-inspection-return-candidate',
    'earth',
  );
  // RELEASE clears focus immediately and remembers the physical Earth. A
  // separate, aimed inward gesture should reacquire it without a named trip.
  await expect(canvas).toBeFocused();
  await page.keyboard.down('w');
  try {
    await expect(scene(page)).toHaveAttribute('data-solar-focus', 'earth');
  } finally {
    await page.keyboard.up('w');
  }
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(scene(page)).toHaveAttribute(
    'data-local-zoom-mode',
    'ORBIT_DOLLY',
  );
  await expect(scene(page)).toHaveAttribute(
    'data-inspection-return-candidate',
    '',
  );
  await expect(scene(page)).toHaveAttribute('data-scale', 'PLANETARY');
  await expect(scene(page)).toHaveAttribute('data-solar-pan', 'false');
  await expect
    .poll(async () =>
      Number(await scene(page).getAttribute('data-solar-focus-offset')),
    )
    .toBeLessThan(0.001);
  await depart(page, 'earth');
  expect(
    await originalCanvas!.evaluate(
      (el) =>
        el.isConnected && el === document.querySelector('.solar-scene canvas'),
    ),
  ).toBe(true);
  console.log(
    'RIGHT_DRAG_RELEASE_REENTRY',
    JSON.stringify({ initial, released, drifting, physical, exit }),
  );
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
      await expect(scene(page)).toHaveAttribute(
        'data-aurora-mode',
        'ALWAYS_ON',
      );
      if (mode === 'interior') {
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
        'ALWAYS_ON',
      );
      await approach(page, 'earth');
      await expect(scene(page)).toHaveAttribute(
        'data-aurora-mode',
        'ALWAYS_ON',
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
  const outward = await wheel(page, orbitNudgePixels, true);
  expectSameOrbit(initial, outward);
  const inward = await wheel(page, -orbitNudgePixels, true);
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
  // An outside pointer first dismisses Info. Close it deliberately before
  // sending two contacts so the camera receives a real pinch, not a rotation
  // from the remaining finger.
  const phoneInfo = page.locator('.explore-hud .phone-info-toggle');
  await expect(phoneInfo).toHaveAttribute('aria-expanded', 'true');
  await phoneInfo.click();
  await expect(phoneInfo).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.explore-hud .phone-hub-toggle')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(page.locator('#solar-overview-information')).toBeHidden();
  await expect(page.locator('#local-tools')).toBeHidden();
  await expect
    .poll(async () => separation((await pose(page)).target, initial.target))
    .toBeLessThan(0.003);
  await expect
    .poll(async () => separation((await pose(page)).camera, initial.camera))
    .toBeLessThan(0.03);
  const canvas = scene(page).locator('canvas');
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  });
  const pinch = async (endLeft: number, endRight: number) => {
    const trajectory = Array.from({ length: 7 }, (_, step) => {
      const left = 90 + ((endLeft - 90) * step) / 6;
      const right = 280 + ((endRight - 280) * step) / 6;
      return [left, right, (left + right) / 2].map((x) => ({ x, y: 330 }));
    }).flat();
    await expect
      .poll(() =>
        canvas.evaluate(
          (surface, points) =>
            points.every(
              ({ x, y }) => document.elementFromPoint(x, y) === surface,
            ),
          trajectory,
        ),
      )
      .toBe(true);
    // Count only trusted contacts that reached the actual canvas, after
    // any document-level dismissal handler. Observation never consumes input.
    const observation = await canvas.evaluateHandle((surface) => {
      const ids = new Set<number>();
      const record = (event: Event) => {
        const pointer = event as PointerEvent;
        if (pointer.isTrusted && pointer.pointerType === 'touch')
          ids.add(pointer.pointerId);
      };
      surface.addEventListener('pointerdown', record, {
        capture: true,
        passive: true,
      });
      return {
        ids,
        stop: () => surface.removeEventListener('pointerdown', record, true),
      };
    });
    try {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          { x: 90, y: 330, id: 0 },
          { x: 280, y: 330, id: 1 },
        ],
      });
      expect(await observation.evaluate(({ ids }) => ids.size)).toBe(2);
    } finally {
      await observation.evaluate(({ stop }) => stop());
      await observation.dispose();
    }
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
  expect(
    separation((await pose(page)).camera, actualHomeCamera(page)),
  ).toBeGreaterThan(5);
  await expect(page.locator('canvas')).toHaveCount(1);
  await contextVisible(page);
  await session.detach();
  expect(errors).toEqual([]);
});
