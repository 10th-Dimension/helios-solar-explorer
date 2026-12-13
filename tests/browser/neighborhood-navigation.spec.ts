import { expect, test, type Page } from '@playwright/test';
import { catalogObjects } from '../../app/catalog';
import {
  getDestinationBody,
  getDestinationSystemByAnchor,
} from '../../app/destinationSystems';
import {
  destinationInspectionNavigation,
  destinationSystemNavigation,
} from '../../app/destinationNavigation';

type Vector = [number, number, number];
const scene = (page: Page) => page.locator('.solar-scene');
const neighborhood = (page: Page) =>
  page
    .getByRole('button', { name: /^Local Neighborhood$/i })
    .filter({ visible: true })
    .first();
const separation = (a: Vector, b: Vector) =>
  Math.hypot(...a.map((value, index) => value - b[index]));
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
  await page
    .getByRole('combobox', { name: 'Graphics quality' })
    .selectOption('BALANCED');
  return errors;
}
async function selectDestination(page: Page, id: string) {
  const object = catalogObjects.find((item) => item.id === id)!;
  expect(object, id + ' exists in the real catalog').toBeTruthy();
  await page.getByRole('button', { name: 'CATALOG', exact: true }).click();
  const catalog = page.getByRole('complementary', {
    name: 'Helios object catalog',
  });
  await catalog
    .getByRole('textbox', { name: 'SEARCH OBJECTS' })
    .fill(object.name);
  await catalog
    .locator('.catalog-results .catalog-select')
    .filter({
      has: page.getByText(object.name, { exact: true }),
    })
    .click();
  await catalog
    .getByRole('button', { name: `TAKE ME THERE: ${object.name}`, exact: true })
    .click();
  await expect(scene(page)).toHaveAttribute(
    'data-destination-anchor',
    object.travelAnchorId!,
  );
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  return object;
}
async function approach(page: Page, id: string) {
  const object = await selectDestination(page, id);
  if (object.arrivalSelection.kind === 'STELLAR') {
    // This is intentionally a single action: no hidden second APPROACH step.
    await page
      .getByRole('button', { name: 'INSPECT STAR', exact: true })
      .click();
  }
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
async function zoomToDistance(page: Page, distance: number, ctrl = false) {
  const initial = await pose(page);
  const delta =
    Math.log(distance / initial.distance) /
    (-Math.log(0.95) * 0.75 * 0.01 * (ctrl ? 10 : 1));
  const point = await pointAtScene(page);
  if (ctrl) {
    // Trackpad pinch is a Ctrl-wheel event WITHOUT a held Control key.
    // Holding that key takes a different OrbitControls multiplier path.
    const session = await page.context().newCDPSession(page);
    try {
      await session.send('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x: point.x,
        y: point.y,
        deltaX: 0,
        deltaY: delta,
        modifiers: 2,
      });
    } finally {
      await session.detach();
    }
  } else await page.mouse.wheel(0, delta);
  await expect
    .poll(
      async () => Math.abs((await pose(page)).distance - distance) / distance,
    )
    .toBeLessThan(0.03);
  await expect
    .poll(async () =>
      Math.abs(Number(await scene(page).getAttribute('data-wheel-pending'))),
    )
    .toBeLessThan(0.1);
  return pose(page);
}
async function expectNeighborhood(page: Page) {
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
  await expect(scene(page)).toHaveAttribute('data-destination-anchor', '');
  await expect(scene(page)).toHaveAttribute('data-solar-focus', '');
  await expect(scene(page)).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await expect(page.locator('canvas')).toHaveCount(1);
  const current = await pose(page);
  expect(current.camera.every(Number.isFinite)).toBe(true);
  expect(current.target.every(Number.isFinite)).toBe(true);
  expect(separation(current.camera, [0, 57, 122])).toBeGreaterThan(20);
}

const representativeIds = [
  '2mass-0939',
  'proxima-centauri',
  'tau-ceti',
  'sirius-a',
  'van-maanens-star',
  'sirius-b',
  'luhman-16',
  'wise-0855',
  'epsilon-indi-b',
  'alpha-centauri-b',
  'proxima-centauri-b',
  'gj-876-e',
];
test('@webgl one catalog action centers a same-host binary member then a remote companion and exoplanet', async ({
  page,
}) => {
  await ready(page);
  await selectDestination(page, '70-ophiuchi-a');
  const before = await pose(page);
  for (const id of ['70-ophiuchi-b', 'sirius-b', 'proxima-centauri-b']) {
    await selectDestination(page, id);
    await expect(scene(page)).toHaveAttribute('data-destination-focus', id);
    await expect
      .poll(async () => {
        const value = await scene(page).getAttribute(
          'data-destination-focus-offset',
        );
        return value ? Number(value) : Infinity;
      })
      .toBeLessThan(0.05);
    const current = await pose(page);
    expect(separation(before.target, current.target)).toBeGreaterThan(0.1);
  }
});
const ids =
  process.env.HELIOS_ALL_DESTINATIONS === '1'
    ? catalogObjects
        .filter((object) => object.id !== 'sol')
        .map((object) => object.id)
    : representativeIds;
for (const id of ids) {
  test(
    '@webgl neighborhood wheel route ' +
      id +
      ' releases body then host without System or Release',
    async ({ page }) => {
      const errors = await ready(page);
      const canvas = await scene(page).locator('canvas').elementHandle();
      const initial = await approach(page, id);
      const { body, system } = getDestinationBody(id)!;
      const bodyExit = destinationInspectionNavigation(
        body.render.radius,
        0,
      ).exitDistance;
      // Off-center wheel is body-locked while inspecting, unlike the old cursor drift.
      const outward = await zoomToDistance(page, initial.distance * 1.2);
      expect(outward.focus).toBe(id);
      expect(separation(outward.target, initial.target)).toBeLessThan(0.03);
      await zoomToDistance(page, initial.distance);
      const systemPose = await zoomToDistance(page, bodyExit * 1.08);
      await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
      await expect(scene(page)).toHaveAttribute(
        'data-destination-anchor',
        system.anchorObjectId,
      );
      await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
      expect(separation(systemPose.target, initial.target)).toBeLessThan(0.03);
      const hostExit = destinationSystemNavigation(system, 0).exitDistance;
      await zoomToDistance(
        page,
        hostExit + Math.hypot(...body.render.position) + 50,
      );
      await expectNeighborhood(page);
      expect(
        await canvas!.evaluate(
          (el) => el === document.querySelector('.solar-scene canvas'),
        ),
      ).toBe(true);
      expect(errors).toEqual([]);
    },
  );
}

test('@webgl neighborhood reverse wheel restores a partly faded system and repeated routes stay usable', async ({
  page,
}) => {
  const errors = await ready(page);
  for (let cycle = 0; cycle < 3; cycle++) {
    await approach(page, '2mass-0939');
    const system = getDestinationSystemByAnchor('2mass-0939')!;
    const limits = destinationSystemNavigation(system, 0);
    await zoomToDistance(page, limits.fadeStart * 0.9);
    await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
    await zoomToDistance(page, (limits.fadeStart + limits.exitDistance) / 2);
    await expect
      .poll(async () => (await pose(page)).reveal)
      .toBeGreaterThan(0.1);
    await expect.poll(async () => (await pose(page)).reveal).toBeLessThan(0.9);
    await zoomToDistance(page, limits.fadeStart * 0.75);
    await expect
      .poll(async () => (await pose(page)).reveal)
      .toBeGreaterThan(0.99);
    await expect(scene(page)).toHaveAttribute(
      'data-destination-anchor',
      '2mass-0939',
    );
    await neighborhood(page).click();
    await expectNeighborhood(page);
  }
  expect(errors).toEqual([]);
});

for (const width of [1440, 390]) {
  test(`@webgl neighborhood explicit return is visible and keyboard operable at ${width}px from solar interiors, destinations and Universe`, async ({
    page,
  }, info) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    const errors = await ready(page);
    if (width === 390)
      await expect(page.locator('.scene-instructions')).toBeHidden();
    await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
    await page
      .getByRole('button', { name: 'Travel to Earth', exact: true })
      .click();
    await expect(scene(page)).toHaveAttribute('data-solar-focus', 'earth');
    await page
      .locator('.object-dock')
      .getByRole('button', { name: /^INTERIOR/ })
      .click();
    await page.screenshot({
      path: info.outputPath(`ui-${width}-interior.png`),
    });
    await neighborhood(page).focus();
    await page.keyboard.press('Enter');
    await expectNeighborhood(page);
    await expect(page.locator('.interior-inspector')).toHaveCount(0);
    await approach(page, 'sirius-b');
    await page.screenshot({ path: info.outputPath(`ui-${width}-stellar.png`) });
    await neighborhood(page).click();
    await expectNeighborhood(page);
    await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
    await expect(scene(page)).toHaveAttribute('data-galaxy-target', '');
    await expect(page.locator('.galaxy-interface')).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`ui-${width}-universe.png`),
    });
    await neighborhood(page).click();
    await expectNeighborhood(page);
    await page.screenshot({
      path: info.outputPath(`ui-${width}-neighborhood.png`),
    });
    if (width === 390) {
      await expect(page.locator('.scene-instructions')).toBeHidden();
      await expect(page.locator('.scene-scale')).toBeHidden();
    }
    const box = await neighborhood(page).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('@webgl neighborhood button interrupts an approach and repeated clicks cannot resurrect stale focus', async ({
  page,
}) => {
  const errors = await ready(page, false);
  await selectDestination(page, '2mass-0939');
  await page.getByRole('button', { name: 'INSPECT STAR', exact: true }).click();
  await page.waitForTimeout(250);
  await neighborhood(page).click();
  await neighborhood(page).click();
  await expectNeighborhood(page);
  const returned = await pose(page);
  await page.waitForTimeout(3000);
  await expectNeighborhood(page);
  expect(separation((await pose(page)).camera, returned.camera)).toBeLessThan(
    0.1,
  );
  expect(errors).toEqual([]);
});

test('@webgl neighborhood Back to System is an overview and subsequent wheel is not capped', async ({
  page,
}) => {
  const errors = await ready(page);
  await approach(page, 'sirius-b');
  await page
    .getByRole('button', { name: 'BACK TO SYSTEM', exact: true })
    .click();
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
  expect((await pose(page)).distance).toBeGreaterThan(36);
  const system = getDestinationSystemByAnchor('sirius-a')!;
  await zoomToDistance(
    page,
    destinationSystemNavigation(system, 0).exitDistance * 1.1,
  );
  await expectNeighborhood(page);
  expect(errors).toEqual([]);
});

test('@webgl neighborhood paused ctrl-wheel and keyboard drift remain navigable', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Trackpad pinch input uses Chromium CDP.',
  );
  const errors = await ready(page, false);
  await page.getByRole('button', { name: 'PAUSE MOTION', exact: true }).click();
  const initial = await approach(page, '2mass-0939');
  const after = await zoomToDistance(page, initial.distance * 1.4, true);
  expect(separation(after.target, initial.target)).toBeLessThan(0.03);
  const system = getDestinationSystemByAnchor('2mass-0939')!;
  await zoomToDistance(
    page,
    destinationSystemNavigation(system, 0).exitDistance * 1.1,
    true,
  );
  await expectNeighborhood(page);
  const before = await pose(page);
  await scene(page).locator('canvas').focus();
  await page.keyboard.down('s');
  try {
    await expect
      .poll(async () => separation((await pose(page)).camera, before.camera))
      .toBeGreaterThan(2);
  } finally {
    await page.keyboard.up('s');
  }
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  expect(errors).toEqual([]);
});

test('@webgl neighborhood narrow real touch pinch reverses inspection then leaves the host', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Real touch input uses Chromium CDP.');
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await ready(page);
  const initial = await approach(page, '2mass-0939');
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  });
  const pinch = async (start: number, end: number) => {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: 195 - start / 2, y: 300, id: 0 },
        { x: 195 + start / 2, y: 300, id: 1 },
      ],
    });
    for (let i = 1; i <= 8; i++) {
      const span = start + ((end - start) * i) / 8;
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { x: 195 - span / 2, y: 300, id: 0 },
          { x: 195 + span / 2, y: 300, id: 1 },
        ],
      });
    }
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
  };
  try {
    await pinch(190, 120);
    await expect
      .poll(async () => (await pose(page)).distance)
      .toBeGreaterThan(initial.distance * 1.2);
    expect(separation((await pose(page)).target, initial.target)).toBeLessThan(
      0.03,
    );
    await pinch(120, 190);
    await expect
      .poll(async () =>
        Math.abs((await pose(page)).distance - initial.distance),
      )
      .toBeLessThan(0.2);
    for (let attempt = 0; attempt < 5 && (await pose(page)).anchor; attempt++) {
      await pinch(190, 30);
      await page.waitForTimeout(1200);
    }
    await expectNeighborhood(page);
  } finally {
    await session.detach();
  }
  expect(errors).toEqual([]);
});

test('@webgl neighborhood eased wheel reverses body orbit and carries momentum across both outward boundaries', async ({
  page,
}) => {
  const errors = await ready(page, false);
  const initial = await approach(page, '2mass-0939');
  await zoomToDistance(page, initial.distance * 1.4);
  await zoomToDistance(page, initial.distance);
  const { body, system } = getDestinationBody('2mass-0939')!;
  await zoomToDistance(
    page,
    destinationInspectionNavigation(body.render.radius, 0).exitDistance * 1.1,
  );
  await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
  await zoomToDistance(
    page,
    destinationSystemNavigation(system, 0).exitDistance * 1.1,
  );
  await expectNeighborhood(page);
  expect(
    Number(await scene(page).getAttribute('data-wheel-steps')),
  ).toBeGreaterThan(5);
  expect(errors).toEqual([]);
});

test('@webgl neighborhood keyboard drift releases destination body and host without changing orbit radius', async ({
  page,
}) => {
  const errors = await ready(page);
  const initial = await approach(page, '2mass-0939');
  await scene(page).locator('canvas').focus();
  await page.keyboard.down('Shift');
  await page.keyboard.down('s');
  try {
    await expect(scene(page)).toHaveAttribute('data-destination-focus', '', {
      timeout: 30000,
    });
    await expect(scene(page)).toHaveAttribute('data-destination-anchor', '', {
      timeout: 30000,
    });
  } finally {
    await page.keyboard.up('s');
    await page.keyboard.up('Shift');
  }
  await expectNeighborhood(page);
  expect(Math.abs((await pose(page)).distance - initial.distance)).toBeLessThan(
    0.03,
  );
  expect(errors).toEqual([]);
});

for (const id of ['2mass-0939', 'sirius-b']) {
  test(
    '@webgl neighborhood full host exit then reverse wheel re-enters ' +
      id +
      ' without a new travel request',
    async ({ page }, info) => {
      test.setTimeout(120000);
      const errors = await ready(page);
      await approach(page, id);
      const { body, system } = getDestinationBody(id)!;
      const limits = destinationSystemNavigation(system, 0);
      await zoomToDistance(
        page,
        destinationInspectionNavigation(body.render.radius, 0).exitDistance *
          1.1,
      );
      const samples: Array<Record<string, unknown>> = [];
      for (const fraction of [0, 0.25, 0.5, 0.75]) {
        await zoomToDistance(
          page,
          limits.fadeStart +
            fraction * (limits.exitDistance - limits.fadeStart),
        );
        samples.push({
          phase: 'outward',
          fraction,
          ...(await pose(page)),
          diagnostics: await scene(page).evaluate((el) => ({
            ...(el as HTMLElement).dataset,
          })),
        });
        await page.screenshot({
          path: info.outputPath(`${id}-outward-${fraction}.png`),
        });
      }
      await zoomToDistance(
        page,
        limits.exitDistance + Math.hypot(...body.render.position) + 50,
      );
      await expectNeighborhood(page);
      await page.screenshot({
        path: info.outputPath(`${id}-fully-released.png`),
      });
      samples.push({ phase: 'released', ...(await pose(page)) });
      await zoomToDistance(page, (limits.fadeStart + limits.exitDistance) / 2);
      await expect
        .poll(async () => (await pose(page)).reveal)
        .toBeGreaterThan(0.05);
      await page.screenshot({
        path: info.outputPath(`${id}-inward-midpoint.png`),
      });
      samples.push({ phase: 'inward-midpoint', ...(await pose(page)) });
      await zoomToDistance(page, limits.fadeStart * 0.65);
      await expect(scene(page)).toHaveAttribute(
        'data-destination-anchor',
        system.anchorObjectId,
      );
      await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
      await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
      await expect(scene(page)).toHaveAttribute('data-scale', 'STELLAR_SYSTEM');
      await expect
        .poll(async () => (await pose(page)).reveal)
        .toBeGreaterThan(0.99);
      await page.screenshot({
        path: info.outputPath(`${id}-restored-system.png`),
      });
      samples.push({ phase: 'restored', ...(await pose(page)) });
      await info.attach('transition-samples', {
        body: JSON.stringify(samples, null, 2),
        contentType: 'application/json',
      });
      await expect(page.locator('canvas')).toHaveCount(1);
      expect(errors).toEqual([]);
    },
  );
}

for (const id of ['alpha-centauri-b', 'proxima-centauri-b']) {
  test(
    '@webgl neighborhood partial-fade re-approach centers ' +
      id +
      ' after the host resolves again',
    async ({ page }, info) => {
      const errors = await ready(page);
      await approach(page, id);
      const { system } = getDestinationBody(id)!;
      const limits = destinationSystemNavigation(system, 0);
      await zoomToDistance(page, (limits.fadeStart + limits.exitDistance) / 2);
      await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
      await expect(scene(page)).toHaveAttribute(
        'data-destination-anchor',
        system.anchorObjectId,
      );
      await expect
        .poll(async () => (await pose(page)).reveal)
        .toBeGreaterThan(0.05);
      await expect
        .poll(async () => (await pose(page)).reveal)
        .toBeLessThan(0.95);
      const before = await scene(page).evaluate((element) => ({
        ...(element as HTMLElement).dataset,
      }));
      await page.screenshot({
        path: info.outputPath(id + '-partial-fade.png'),
      });
      await page.getByRole('button', { name: 'APPROACH', exact: true }).click();
      await expect(scene(page)).toHaveAttribute('data-destination-focus', id);
      await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
      await page.waitForTimeout(2500);
      const after = await scene(page).evaluate((element) => ({
        ...(element as HTMLElement).dataset,
      }));
      await page.screenshot({
        path: info.outputPath(id + '-reapproached.png'),
      });
      await info.attach('partial-reapproach-poses', {
        body: JSON.stringify({ id, before, after }, null, 2),
        contentType: 'application/json',
      });
      await expect
        .poll(async () =>
          Number(
            await scene(page).getAttribute('data-destination-focus-offset'),
          ),
        )
        .toBeLessThan(0.05);
      expect(errors).toEqual([]);
    },
  );
}
