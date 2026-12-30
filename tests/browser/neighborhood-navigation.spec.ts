import { expect, test, type Page } from '@playwright/test';
import { rememberActualHome, actualHomeCamera } from './home-oracle';
import { openUniverseTravel, revealHomeTools } from './universe-science';
import { getStellarObject } from '../../app/stellar';
import { solarNavigationEnvelope } from '../../app/solarDisplayScale';
import { nearbyCatalog } from '../../app/nearbyCatalog';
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
  const quality = page.getByRole('combobox', { name: 'Graphics quality' });
  if (!(await quality.isVisible())) await revealHomeTools(page);
  await expect(quality).toBeVisible();
  await quality.selectOption('BALANCED');
  await rememberActualHome(page);
  return errors;
}
async function selectDestination(page: Page, id: string) {
  const object = catalogObjects.find((item) => item.id === id)!;
  expect(object, id + ' exists in the real catalog').toBeTruthy();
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
// Phone destination information is intentionally separate from All Controls.
async function revealDestinationInfo(page: Page, label: string) {
  const toggle = page.locator('.explore-hud .phone-info-toggle');
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true')
    await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const region = page.getByRole('region', { name: label, exact: true });
  await expect(region).toBeVisible();
  return region;
}
async function approach(page: Page, id: string) {
  const object = await selectDestination(page, id);
  if (object.arrivalSelection.kind === 'STELLAR') {
    // Open the measured information disclosure; this still uses the single
    // inspect action and never issues a hidden second APPROACH step.
    const phone = await page
      .locator('.explore-hud .phone-info-toggle')
      .isVisible();
    if (!phone) await revealHomeTools(page);
    const star = getStellarObject(id);
    expect(star, id + ' resolves the inspected object').toBeTruthy();
    const label = nearbyCatalog.some(
      (row) =>
        row.id === id && row.componentPolicy === 'UNRESOLVED_SOURCE_ANCHOR',
    )
      ? 'INSPECT CATALOG ANCHOR'
      : star!.objectClass === 'BROWN_DWARF'
        ? 'INSPECT BROWN DWARF'
        : star!.objectClass === 'WHITE_DWARF'
          ? 'INSPECT WHITE DWARF'
          : 'INSPECT STAR';
    if (phone) {
      const region = await revealDestinationInfo(
        page,
        star!.name + ' stellar selection',
      );
      await region.getByRole('button', { name: label, exact: true }).click();
    } else await page.getByRole('button', { name: label, exact: true }).click();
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
async function zoomToDistance(
  page: Page,
  distance: number,
  ctrl = false,
  fixedTarget?: Vector,
) {
  const initial = await pose(page);
  // While orbiting the selected object's pivot is fixed. After wheel release
  // Free Roam intentionally translates the sightline with the camera.
  // Measure the physical path against the saved scene point, not that moving
  // sightline, and retain the same independent 3% distance acceptance.
  const reference = fixedTarget ?? initial.target;
  const initialDistance = separation(initial.camera, reference);
  // The product's normalized wheel contract is 1.45x distance per 100
  // pixel-mode units; Ctrl-wheel is normalized by 3. Keep each real event
  // below the 320-pixel input cap and wait for its visible application and
  // drain before sending another. Do not recompute the goal from feedback.
  const normalizedPixels =
    Math.log(distance / initialDistance) / (Math.log(1.45) / 100);
  const chunks = Math.ceil(Math.abs(normalizedPixels) / 250);
  for (let index = 0; index < chunks; index++) {
    const delta = normalizedPixels / chunks / (ctrl ? 3 : 1);
    const beforeSteps = Number(
      await scene(page).getAttribute('data-wheel-steps'),
    );
    const point = await pointAtScene(page);
    if (ctrl) {
      // Actual CDP Ctrl-wheel, without a held Control key.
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
      .poll(async () =>
        Number(await scene(page).getAttribute('data-wheel-steps')),
      )
      .toBeGreaterThan(beforeSteps);
    await expect
      .poll(async () =>
        Math.abs(Number(await scene(page).getAttribute('data-wheel-pending'))),
      )
      .toBeLessThan(0.1);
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
  expect(separation(current.camera, actualHomeCamera(page))).toBeGreaterThan(
    20,
  );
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
      const initialAspect = await scene(page).evaluate(
        (el) => el.clientWidth / el.clientHeight,
      );
      const solarThreshold =
        solarNavigationEnvelope(initialAspect).stellarClassification;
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
      // Immediately below the release surface the selected body must still own a fixed pivot.
      const belowExit = await zoomToDistance(
        page,
        bodyExit * 0.96,
        false,
        initial.target,
      );
      expect(belowExit.focus).toBe(id);
      expect(separation(belowExit.target, initial.target)).toBeLessThan(0.03);
      const systemPose = await zoomToDistance(
        page,
        bodyExit * 1.08,
        false,
        initial.target,
      );
      await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
      await expect(scene(page)).toHaveAttribute(
        'data-destination-anchor',
        system.anchorObjectId,
      );
      await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
      // Following release, any remaining wheel distance translates both the sightline
      // and camera along the same ray. A sideways jump or instant recenter is still a failure.
      const axis = initial.camera.map(
        (v, i) => (v - initial.target[i]) / initial.distance,
      ) as Vector;
      const currentAxis = systemPose.camera.map(
        (v, i) => (v - systemPose.target[i]) / systemPose.distance,
      ) as Vector;
      const shift = systemPose.target.map(
        (v, i) => v - initial.target[i],
      ) as Vector;
      const axial = shift.reduce((sum, v, i) => sum + v * axis[i], 0);
      const transverse = shift.map((v, i) => v - axial * axis[i]);
      const bodyDistance = separation(systemPose.camera, initial.target);
      expect(separation(axis, currentAxis)).toBeLessThan(0.03);
      expect(Math.hypot(...transverse)).toBeLessThan(0.03);
      expect(axial).toBeGreaterThanOrEqual(-0.03);
      expect(axial).toBeLessThanOrEqual(
        Math.max(0, bodyDistance - bodyExit) + 0.03,
      );
      expect(systemPose.distance).toBeGreaterThanOrEqual(bodyExit - 0.03);
      expect(systemPose.distance).toBeLessThanOrEqual(bodyDistance + 0.03);
      const hostExit = destinationSystemNavigation(system, 0).exitDistance;
      const releasedPose = await zoomToDistance(
        page,
        hostExit + Math.hypot(...body.render.position) + 50,
        false,
        initial.target,
      );
      // Host exit is physical displacement in Free Roam. The sightline pivot
      // itself translates with the camera and its radius must not snap.
      expect(
        Math.abs(releasedPose.distance - systemPose.distance),
      ).toBeLessThan(0.03);
      // Losing a remote host and passing the Solar display boundary are independent.
      // A ray pointing toward the Sun may correctly read SYSTEM after host release.
      await expect(scene(page)).toHaveAttribute('data-destination-anchor', '');
      await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
      await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
      expect(
        separation(releasedPose.camera, initial.target) -
          Math.hypot(...body.render.position),
      ).toBeGreaterThan(hostExit);
      const solarDistance = Math.hypot(...releasedPose.camera);
      const expectedScale =
        solarDistance > solarThreshold
          ? 'LOCAL_STELLAR'
          : solarDistance < 30
            ? 'PLANETARY'
            : 'SYSTEM';
      await expect(scene(page)).toHaveAttribute('data-scale', expectedScale);
      if (solarDistance <= solarThreshold) {
        // Intersect this same wheel ray with the far side of the solar sphere.
        // Even a 3% endpoint undershoot must land beyond the boundary.
        // No jumps, retargets or new clicks are used to cross it.
        const projection = initial.target.reduce(
          (sum, v, i) => sum + v * axis[i],
          0,
        );
        const c =
          initial.target.reduce((sum, v) => sum + v * v, 0) -
          solarThreshold ** 2;
        const discriminant = projection ** 2 - c;
        expect(discriminant).toBeGreaterThanOrEqual(0);
        const beyondSolar = (-projection + Math.sqrt(discriminant)) / 0.97 + 10;
        expect(beyondSolar).toBeGreaterThan(
          separation(releasedPose.camera, initial.target),
        );
        const neighborhoodPose = await zoomToDistance(
          page,
          beyondSolar,
          false,
          initial.target,
        );
        expect(Math.hypot(...neighborhoodPose.camera)).toBeGreaterThan(
          solarThreshold,
        );
        expect(
          Math.abs(neighborhoodPose.distance - systemPose.distance),
        ).toBeLessThan(0.03);
      }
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
    const initial = await approach(page, '2mass-0939');
    const system = getDestinationSystemByAnchor('2mass-0939')!;
    const limits = destinationSystemNavigation(system, 0);
    await zoomToDistance(page, limits.fadeStart * 0.9, false, initial.target);
    await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
    await zoomToDistance(
      page,
      (limits.fadeStart + limits.exitDistance) / 2,
      false,
      initial.target,
    );
    await expect
      .poll(async () => (await pose(page)).reveal)
      .toBeGreaterThan(0.1);
    await expect.poll(async () => (await pose(page)).reveal).toBeLessThan(0.9);
    await zoomToDistance(page, limits.fadeStart * 0.75, false, initial.target);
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
    await revealHomeTools(page);
    await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
    await page
      .getByRole('button', { name: 'Travel to Earth', exact: true })
      .click();
    await expect(scene(page)).toHaveAttribute('data-solar-focus', 'earth');
    const dock =
      width === 390
        ? await revealDestinationInfo(page, 'Earth exploration controls')
        : page.locator('.object-dock');
    await dock.getByRole('button', { name: /^INTERIOR/ }).click();
    await page.screenshot({
      path: info.outputPath(`ui-${width}-interior.png`),
    });
    await openUniverseTravel(page);
    await expect(neighborhood(page)).toBeVisible();
    await neighborhood(page).focus();
    await page.keyboard.press('Enter');
    await expectNeighborhood(page);
    await expect(page.locator('.interior-inspector')).toHaveCount(0);
    await approach(page, 'sirius-b');
    await page.screenshot({ path: info.outputPath(`ui-${width}-stellar.png`) });
    await openUniverseTravel(page);
    await expect(neighborhood(page)).toBeVisible();
    await neighborhood(page).click();
    await expectNeighborhood(page);
    await openUniverseTravel(page);
    await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
    await expect(scene(page)).toHaveAttribute('data-galaxy-target', '');
    await expect(page.locator('.galaxy-interface')).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`ui-${width}-universe.png`),
    });
    await openUniverseTravel(page);
    await expect(neighborhood(page)).toBeVisible();
    await neighborhood(page).click();
    await expectNeighborhood(page);
    await page.screenshot({
      path: info.outputPath(`ui-${width}-neighborhood.png`),
    });
    if (width === 390) {
      await expect(page.locator('.scene-instructions')).toBeHidden();
      await expect(page.locator('.scene-scale')).toBeHidden();
    }
    await openUniverseTravel(page);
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
  // Interrupt the same true inspect flight, not the completed approach helper.
  await revealHomeTools(page);
  await page
    .getByRole('button', { name: 'INSPECT BROWN DWARF', exact: true })
    .click();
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
  // The catalog can focus a system member while the real Info disclosure is
  // closed. Open its exact current region before using its overview action.
  await revealHomeTools(page);
  const selection = page.getByRole('region', {
    name: 'Sirius B system-member selection',
    exact: true,
  });
  await expect(selection).toBeVisible();
  await selection
    .getByRole('button', { name: 'BACK TO SYSTEM', exact: true })
    .click();
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
  const overview = await pose(page);
  expect(overview.distance).toBeGreaterThan(36);
  const canvas = await scene(page).locator('canvas').elementHandle();
  const aspect = await scene(page).evaluate(
    (el) => el.clientWidth / el.clientHeight,
  );
  const solarThreshold = solarNavigationEnvelope(aspect).stellarClassification;
  const system = getDestinationSystemByAnchor('sirius-a')!;
  const exit = destinationSystemNavigation(system, 0).exitDistance;
  expect(exit).toBeCloseTo(417.6, 6);
  expect(
    Math.abs(
      overview.distance -
        Number(await scene(page).getAttribute('data-destination-distance')),
    ),
  ).toBeLessThan(0.03);
  const initialAxis = overview.camera.map(
    (v, i) => (v - overview.target[i]) / overview.distance,
  ) as Vector;
  const released = await zoomToDistance(
    page,
    exit * 1.1,
    false,
    overview.target,
  );
  // The original physical Sirius-host exit still has to succeed. That ray
  // happens to point toward Sol, so clearing the host is not the same event
  // as escaping the expanded Solar display sphere.
  const hostDistance = separation(released.camera, overview.target);
  expect(hostDistance).toBeGreaterThan(exit);
  await expect(scene(page)).toHaveAttribute('data-destination-anchor', '');
  await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  const releasedAxis = released.camera.map(
    (v, i) => (v - overview.target[i]) / hostDistance,
  ) as Vector;
  expect(separation(releasedAxis, initialAxis)).toBeLessThan(0.03);
  const actualSolarDistance = Math.hypot(...released.camera);
  expect(actualSolarDistance).toBeGreaterThan(30);
  expect(actualSolarDistance).toBeLessThan(solarThreshold);
  await expect(scene(page)).toHaveAttribute('data-scale', 'SYSTEM');
  // Continue on that very same physical ray to the far sphere intersection,
  // with room for the unchanged 3% geometric endpoint tolerance.
  const projection = overview.target.reduce(
    (sum, v, i) => sum + v * initialAxis[i],
    0,
  );
  const constant =
    overview.target.reduce((sum, v) => sum + v * v, 0) - solarThreshold ** 2;
  const discriminant = projection ** 2 - constant;
  expect(discriminant).toBeGreaterThanOrEqual(0);
  const beyondSolar = (-projection + Math.sqrt(discriminant)) / 0.97 + 10;
  expect(beyondSolar).toBeGreaterThan(hostDistance);
  const outer = await zoomToDistance(page, beyondSolar, false, overview.target);
  expect(Math.hypot(...outer.camera)).toBeGreaterThan(solarThreshold);
  const outerRange = separation(outer.camera, overview.target);
  const outerAxis = outer.camera.map(
    (v, i) => (v - overview.target[i]) / outerRange,
  ) as Vector;
  expect(separation(outerAxis, initialAxis)).toBeLessThan(0.03);
  expect(Math.abs(outer.distance - released.distance)).toBeLessThan(0.03);
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expectNeighborhood(page);
  expect(
    await canvas!.evaluate(
      (el) =>
        el === document.querySelector('.solar-scene canvas') && el.isConnected,
    ),
  ).toBe(true);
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
  await revealHomeTools(page);
  await page.getByRole('button', { name: 'PAUSE MOTION', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'RESUME MOTION', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(scene(page)).toHaveAttribute('data-motion', 'PAUSED');
  const initial = await approach(page, '2mass-0939');
  const after = await zoomToDistance(page, initial.distance * 1.4, true);
  expect(separation(after.target, initial.target)).toBeLessThan(0.03);
  const system = getDestinationSystemByAnchor('2mass-0939')!;
  await zoomToDistance(
    page,
    destinationSystemNavigation(system, 0).exitDistance * 1.1,
    true,
    initial.target,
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
}, testInfo) => {
  test.skip(browserName !== 'chromium', 'Real touch input uses Chromium CDP.');
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await ready(page);
  const framed = await approach(page, '2mass-0939');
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
    .poll(async () => separation((await pose(page)).target, framed.target))
    .toBeLessThan(0.003);
  await expect
    .poll(async () => separation((await pose(page)).camera, framed.camera))
    .toBeLessThan(0.03);
  const canvas = scene(page).locator('canvas');
  const originalCanvas = await canvas.elementHandle();
  expect(originalCanvas).toBeTruthy();
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  });
  const pinch = async (start: number, end: number) => {
    const trajectory = Array.from({ length: 9 }, (_, step) => {
      const span = start + ((end - start) * step) / 8;
      return [195 - span / 2, 195 + span / 2, 195].map((x) => ({ x, y: 300 }));
    }).flat();
    await expect
      .poll(() =>
        canvas.evaluate(
          (element, points) =>
            points.every(
              ({ x, y }) => document.elementFromPoint(x, y) === element,
            ),
          trajectory,
        ),
      )
      .toBe(true);
    // Trusted observations only: none of these listeners changes scene or input.
    const observed = await canvas.evaluateHandle((surface) => {
      const ids = new Set<number>();
      const moves = new Map<number, { x: number; y: number }>();
      const ended = new Set<number>();
      const record = (event: Event) => {
        const p = event as PointerEvent;
        if (!p.isTrusted || p.pointerType !== 'touch') return;
        if (p.type === 'pointerdown') ids.add(p.pointerId);
        else if (ids.has(p.pointerId) && p.type === 'pointermove')
          moves.set(p.pointerId, { x: p.clientX, y: p.clientY });
        else if (ids.has(p.pointerId) && p.type === 'pointerup')
          ended.add(p.pointerId);
      };
      for (const name of ['pointerdown', 'pointermove', 'pointerup'])
        surface.addEventListener(name, record, {
          capture: true,
          passive: true,
        });
      return {
        ids,
        moves,
        ended,
        stop: () => {
          for (const name of ['pointerdown', 'pointermove', 'pointerup'])
            surface.removeEventListener(name, record, true);
        },
      };
    });
    try {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          { x: 195 - start / 2, y: 300, id: 0 },
          { x: 195 + start / 2, y: 300, id: 1 },
        ],
      });
      expect(await observed.evaluate(({ ids }) => ids.size)).toBe(2);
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
      // The last touch move may await a compositor frame. See the actual end
      // coordinates for both delivered contacts before lifting either finger.
      await expect
        .poll(() =>
          observed.evaluate(({ moves }, span) => {
            const p = [...moves.values()].sort((a, b) => a.x - b.x);
            return (
              p.length === 2 &&
              Math.abs(p[0].x - (195 - span / 2)) < 1 &&
              Math.abs(p[1].x - (195 + span / 2)) < 1 &&
              p.every((v) => Math.abs(v.y - 300) < 1)
            );
          }, end),
        )
        .toBe(true);
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
      await expect
        .poll(() => observed.evaluate(({ ended }) => ended.size))
        .toBe(2);
      const endedAt = await page.evaluate(() => performance.now());
      // Local pose and frame pacing use independent one-second publication
      // windows. A later pacing sample beyond one full wall second proves
      // the observed pose is after touchEnd, not the penultimate finger span.
      await expect
        .poll(async () =>
          Number(await scene(page).getAttribute('data-frame-telemetry-at')),
        )
        .toBeGreaterThan(endedAt + 1000);
    } finally {
      await observed.evaluate(({ stop }) => stop());
      await observed.dispose();
    }
  };
  try {
    // Mobile framing can start at 90% of the inspection boundary. Establish
    // reversible headroom with real fingers, never by changing the camera.
    const factor = (190 / 120) ** 0.75;
    const { body } = getDestinationBody('2mass-0939')!;
    const bodyExit = destinationInspectionNavigation(
      body.render.radius,
      0,
    ).exitDistance;
    await pinch(120, 190);
    await expect
      .poll(async () => (await pose(page)).distance)
      .toBeLessThan(framed.distance / 1.2);
    const initial = await pose(page);
    expect(initial.distance).toBeGreaterThan(0);
    expect(
      Math.abs(initial.distance - framed.distance / factor) /
        (framed.distance / factor),
    ).toBeLessThan(0.03);
    expect(separation(framed.target, initial.target)).toBeLessThan(0.03);
    expect(initial.distance * factor).toBeLessThan(bodyExit - 0.5);
    expect(initial.focus).toBe('2mass-0939');
    expect(initial.anchor).toBe('2mass-0939');
    await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
    await pinch(190, 120);
    await expect
      .poll(async () => (await pose(page)).distance)
      .toBeGreaterThan(initial.distance * 1.2);
    expect(separation((await pose(page)).target, initial.target)).toBeLessThan(
      0.03,
    );
    expect((await pose(page)).focus).toBe('2mass-0939');
    expect((await pose(page)).anchor).toBe('2mass-0939');
    await pinch(120, 190);
    await expect
      .poll(async () =>
        Math.abs((await pose(page)).distance - initial.distance),
      )
      .toBeLessThan(0.2);
    expect((await pose(page)).focus).toBe('2mass-0939');
    expect((await pose(page)).anchor).toBe('2mass-0939');
    expect(separation((await pose(page)).target, initial.target)).toBeLessThan(
      0.03,
    );
    for (let attempt = 0; attempt < 5 && (await pose(page)).anchor; attempt++) {
      await pinch(190, 30);
      await page.waitForTimeout(1200);
    }
    const released = await pose(page);
    const solarThreshold = solarNavigationEnvelope(
      await scene(page).evaluate((el) => el.clientWidth / el.clientHeight),
    ).stellarClassification;
    const { system } = getDestinationBody('2mass-0939')!;
    const hostExit = destinationSystemNavigation(system, 0).exitDistance;
    const fixed = framed.target;
    const fixedDistance = separation(released.camera, fixed);
    expect(released.focus).toBe('');
    expect(released.anchor).toBe('');
    expect(released.reveal).toBeLessThan(0.001);
    expect(fixedDistance).toBeGreaterThan(hostExit);
    await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
    const expectLocalRenderer = async () => {
      // The Galaxy session flag is unset until a first visit or exit.
      // Check positive ownership of the local renderer, not a historical visit.
      await expect(scene(page)).toHaveAttribute(
        'data-frame-telemetry-domain',
        'LOCAL',
      );
      await expect(page.locator('.galaxy-interface')).toHaveCount(0);
      await expect(scene(page)).not.toHaveAttribute(
        'data-galaxy-active',
        'true',
      );
    };
    await expectLocalRenderer();
    const axis = released.camera.map(
      (v, i) => (v - released.target[i]) / released.distance,
    ) as Vector;
    const oldAxis = framed.camera.map(
      (v, i) => (v - framed.target[i]) / framed.distance,
    ) as Vector;
    expect(separation(axis, oldAxis)).toBeLessThan(0.003);
    const predictedCamera = (radius: number) =>
      fixed.map((v, i) => v + axis[i] * radius) as Vector;
    expect(
      separation(released.camera, predictedCamera(fixedDistance)),
    ).toBeLessThan(0.03);
    const progression = [
      {
        phase: 'host released',
        pose: released,
        physical: fixedDistance,
        heliocentric: Math.hypot(...released.camera),
      },
    ];
    // This compact ray exits the nearby brown dwarf toward the Sun.
    // A released host and the displayed Solar System are distinct boundaries.
    // Keep the original mobile pinch amplitudes and derive the number of
    // further real gestures from the far intersection, not from UI feedback.
    if (Math.hypot(...released.camera) < solarThreshold) {
      await expect(scene(page)).toHaveAttribute('data-scale', 'SYSTEM');
      const dot = fixed.reduce((sum, v, i) => sum + v * axis[i], 0);
      const discriminant =
        dot * dot +
        solarThreshold * solarThreshold -
        fixed.reduce((sum, v) => sum + v * v, 0);
      expect(discriminant).toBeGreaterThan(0);
      const farRadius = -dot + Math.sqrt(discriminant);
      const fullFactor = (190 / 30) ** 0.75;
      const pulses = Math.ceil(
        Math.log(farRadius / fixedDistance) / Math.log(fullFactor),
      );
      expect(pulses).toBe(2);
      for (let n = 1; n <= pulses; n++) {
        const goal = fixedDistance * fullFactor ** n;
        const predicted = predictedCamera(goal);
        if (n < pulses)
          expect(Math.hypot(...predicted)).toBeLessThan(solarThreshold);
        else
          expect(Math.hypot(...predicted)).toBeGreaterThan(
            solarThreshold * 1.03,
          );
        await pinch(190, 30);
        const actual = await pose(page);
        const physical = separation(actual.camera, fixed);
        expect(Math.abs(physical - goal) / goal).toBeLessThan(0.03);
        expect(separation(actual.camera, predicted) / goal).toBeLessThan(0.03);
        const actualAxis = actual.camera.map(
          (v, i) => (v - actual.target[i]) / actual.distance,
        ) as Vector;
        expect(separation(actualAxis, axis)).toBeLessThan(0.003);
        expect(Math.abs(actual.distance - released.distance)).toBeLessThan(
          0.03,
        );
        expect(
          separation(actual.camera, predictedCamera(physical)),
        ).toBeLessThan(0.03);
        expect(actual.focus).toBe('');
        expect(actual.anchor).toBe('');
        await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
        await expectLocalRenderer();
        progression.push({
          phase: 'pinch ' + n,
          pose: actual,
          physical,
          heliocentric: Math.hypot(...actual.camera),
        });
        if (n < pulses) {
          expect(Math.hypot(...actual.camera)).toBeLessThan(solarThreshold);
          await expect(scene(page)).toHaveAttribute('data-scale', 'SYSTEM');
        } else
          expect(Math.hypot(...actual.camera)).toBeGreaterThan(solarThreshold);
      }
    }
    await testInfo.attach('trusted-pinch-physical-release', {
      body: JSON.stringify(
        { framed, initial, hostExit, solarThreshold, progression },
        null,
        2,
      ),
      contentType: 'application/json',
    });
    await expectNeighborhood(page);
    expect(
      await canvas.evaluate(
        (element, start) => element === start,
        originalCanvas,
      ),
    ).toBe(true);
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
    false,
    initial.target,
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
  const id = '2mass-0939';
  const { body, system } = getDestinationBody(id)!;
  expect(body.render.position).toEqual([0, 0, 0]);
  const bodyExit = destinationInspectionNavigation(
    body.render.radius,
    0,
  ).exitDistance;
  const hostExit = destinationSystemNavigation(system, 0).exitDistance;
  expect(initial.focus).toBe(id);
  expect(initial.anchor).toBe(id);
  await expect(scene(page)).toHaveAttribute('data-navigation-mode', 'ORBIT');
  expect(initial.distance).toBeLessThan(bodyExit);
  const axis = initial.camera.map(
    (v, i) => (v - initial.target[i]) / initial.distance,
  ) as Vector;
  const canvas = await scene(page).locator('canvas').elementHandle();
  const size = await scene(page).boundingBox();
  expect(size).toBeTruthy();
  const solarThreshold = solarNavigationEnvelope(
    size!.width / size!.height,
  ).stellarClassification;
  // Keyboard drift may deliberately continue through the solar envelope without
  // a zoom-driven scale change. The actual host-exit point on this ray begins
  // outside that envelope; continued Shift+S must keep Neighborhood usable.
  expect(
    Math.hypot(...initial.target.map((v, i) => v + hostExit * axis[i])),
  ).toBeGreaterThan(solarThreshold);
  const vector = (p: Awaited<ReturnType<typeof pose>>) =>
    p.camera.map((v, i) => v - p.target[i]) as Vector;
  const outwardProjection = (p: Vector) =>
    p.reduce((sum, v, i) => sum + (v - initial.target[i]) * axis[i], 0);
  const miss = (p: Vector) =>
    Math.hypot(
      ...p.map(
        (v, i) => v - initial.target[i] - outwardProjection(p) * axis[i],
      ),
    );
  await scene(page).locator('canvas').focus();
  await page.keyboard.down('Shift');
  await page.keyboard.down('s');
  let released!: Awaited<ReturnType<typeof pose>>;
  try {
    await expect
      .poll(
        async () => {
          const observed = await pose(page);
          if (observed.focus === id) {
            // A genuinely locked inspection keeps the body pivot until release.
            expect(separation(observed.target, initial.target)).toBeLessThan(
              0.03,
            );
            expect(miss(observed.camera)).toBeLessThan(0.03);
          }
          if (!observed.focus) released = observed;
          return observed.focus;
        },
        { timeout: 30000 },
      )
      .toBe('');
    expect(released.focus).toBe('');
    await expect(scene(page)).toHaveAttribute(
      'data-navigation-mode',
      'FREE_ROAM',
    );
    await expect(scene(page)).toHaveAttribute(
      'data-local-zoom-mode',
      'FREE_DRIFT',
    );
    // Locked outward translation initially increases body-relative radius.
    // At physical release only the mode changes. The 360-unit/s capped
    // speed, 50ms step cap and 2.4x Shift multiplier allow at most one
    // 43.2-unit overshoot of the real body threshold.
    expect(released.distance).toBeGreaterThanOrEqual(bodyExit - 0.03);
    expect(released.distance).toBeLessThanOrEqual(
      bodyExit + 360 * 0.05 * 2.4 + 0.03,
    );
    expect(outwardProjection(released.camera)).toBeGreaterThanOrEqual(
      bodyExit - 0.03,
    );
    expect(miss(released.camera)).toBeLessThan(0.03);
    expect(miss(released.target)).toBeLessThan(0.03);
    await expect(scene(page)).toHaveAttribute('data-destination-anchor', '', {
      timeout: 30000,
    });
    // One-second scene telemetry can publish both ownership releases in one
    // sample. With the same keys still held, require actual subsequent motion
    // so the free-drift radius comparison never compares a sample to itself.
    await expect
      .poll(async () => separation((await pose(page)).camera, released.camera))
      .toBeGreaterThan(1);
  } finally {
    await page.keyboard.up('s');
    await page.keyboard.up('Shift');
  }
  await expectNeighborhood(page);
  const final = await pose(page);
  await expect(scene(page)).toHaveAttribute(
    'data-navigation-mode',
    'FREE_ROAM',
  );
  console.log(
    'keyboard drift physical evidence',
    JSON.stringify({
      bodyExit,
      hostExit,
      solarThreshold,
      initial,
      released,
      final,
    }),
  );
  expect(separation(final.camera, initial.target)).toBeGreaterThan(hostExit);
  expect(Math.abs(final.distance - released.distance)).toBeLessThan(0.03);
  expect(separation(vector(final), vector(released))).toBeLessThan(0.03);
  expect(miss(final.camera)).toBeLessThan(0.03);
  expect(miss(final.target)).toBeLessThan(0.03);
  expect(outwardProjection(final.camera)).toBeGreaterThan(
    outwardProjection(released.camera) + 1,
  );
  expect(
    await canvas!.evaluate(
      (el) => el === document.querySelector('.solar-scene canvas'),
    ),
  ).toBe(true);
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
      const initial = await approach(page, id);
      // The Sirius scenario receives the same-renderer check through both the
      // original host exit and, if needed, its farther Solar-envelope crossing.
      const reverseCanvas =
        id === 'sirius-b'
          ? await scene(page).locator('canvas').elementHandle()
          : null;
      const { body, system } = getDestinationBody(id)!;
      const limits = destinationSystemNavigation(system, 0);
      await zoomToDistance(
        page,
        destinationInspectionNavigation(body.render.radius, 0).exitDistance *
          1.1,
        false,
        initial.target,
      );
      const samples: Array<Record<string, unknown>> = [];
      for (const fraction of [0, 0.25, 0.5, 0.75]) {
        await zoomToDistance(
          page,
          limits.fadeStart +
            fraction * (limits.exitDistance - limits.fadeStart),
          false,
          initial.target,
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
        false,
        initial.target,
      );
      if (id === 'sirius-b') {
        // Preserve the original physical Sirius host-exit position. A ray
        // directed toward Sol can be fully outside the host while still in
        // SYSTEM, so only in that physical situation continue along that ray.
        const released = await pose(page);
        const physicalRange = separation(released.camera, initial.target);
        expect(
          physicalRange - Math.hypot(...body.render.position),
        ).toBeGreaterThan(limits.exitDistance);
        expect(
          Number(await scene(page).getAttribute('data-destination-distance')),
        ).toBeGreaterThan(limits.exitDistance);
        await expect(scene(page)).toHaveAttribute(
          'data-destination-anchor',
          '',
        );
        await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
        await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
        const aspect = await scene(page).evaluate(
          (el) => el.clientWidth / el.clientHeight,
        );
        const solarThreshold =
          solarNavigationEnvelope(aspect).stellarClassification;
        const solarDistance = Math.hypot(...released.camera);
        const ray = initial.camera.map(
          (v, i) => (v - initial.target[i]) / initial.distance,
        ) as Vector;
        const releasedAxis = released.camera.map(
          (v, i) => (v - initial.target[i]) / physicalRange,
        ) as Vector;
        expect(separation(releasedAxis, ray)).toBeLessThan(0.03);
        const expectedScale =
          solarDistance > solarThreshold
            ? 'LOCAL_STELLAR'
            : solarDistance < 30
              ? 'PLANETARY'
              : 'SYSTEM';
        await expect(scene(page)).toHaveAttribute('data-scale', expectedScale);
        samples.push({
          phase: 'original-physical-release',
          physicalRange,
          solarDistance,
          solarThreshold,
          ...released,
        });
        if (solarDistance <= solarThreshold) {
          const projection = initial.target.reduce(
            (sum, v, i) => sum + v * ray[i],
            0,
          );
          const c =
            initial.target.reduce((sum, v) => sum + v * v, 0) -
            solarThreshold ** 2;
          const discriminant = projection ** 2 - c;
          expect(discriminant).toBeGreaterThanOrEqual(0);
          const beyondSolar =
            (-projection + Math.sqrt(discriminant)) / 0.97 + 10;
          expect(beyondSolar).toBeGreaterThan(physicalRange);
          const outer = await zoomToDistance(
            page,
            beyondSolar,
            false,
            initial.target,
          );
          const outerRange = separation(outer.camera, initial.target);
          const outerAxis = outer.camera.map(
            (v, i) => (v - initial.target[i]) / outerRange,
          ) as Vector;
          expect(Math.hypot(...outer.camera)).toBeGreaterThan(solarThreshold);
          expect(separation(outerAxis, ray)).toBeLessThan(0.03);
          expect(Math.abs(outer.distance - released.distance)).toBeLessThan(
            0.03,
          );
          await expect(scene(page)).toHaveAttribute(
            'data-local-travel',
            'false',
          );
        }
      }
      await expectNeighborhood(page);
      await page.screenshot({
        path: info.outputPath(`${id}-fully-released.png`),
      });
      samples.push({ phase: 'released', ...(await pose(page)) });
      await zoomToDistance(
        page,
        (limits.fadeStart + limits.exitDistance) / 2,
        false,
        initial.target,
      );
      await expect
        .poll(async () => (await pose(page)).reveal)
        .toBeGreaterThan(0.05);
      await page.screenshot({
        path: info.outputPath(`${id}-inward-midpoint.png`),
      });
      samples.push({ phase: 'inward-midpoint', ...(await pose(page)) });
      await zoomToDistance(
        page,
        limits.fadeStart * 0.65,
        false,
        initial.target,
      );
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
      if (id === 'sirius-b') {
        expect(reverseCanvas).not.toBeNull();
        expect(
          await reverseCanvas!.evaluate(
            (el) =>
              el === document.querySelector('.solar-scene canvas') &&
              el.isConnected,
          ),
        ).toBe(true);
      }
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
      const previouslySelected = await pose(page);
      const canvas = await scene(page).locator('canvas').elementHandle();
      expect(canvas).toBeTruthy();
      const entry = catalogObjects.find((item) => item.id === id)!;
      const label =
        entry.name +
        (entry.arrivalSelection.kind === 'EXOPLANET'
          ? ' exoplanet selection'
          : ' system-member selection');
      const region = page.getByRole('region', { name: label, exact: true });
      // Partial mesh fading releases inspection without discarding the selected
      // member. Read its actual information panel; do not reselect or travel.
      if (await page.locator('.explore-hud .phone-info-toggle').isVisible()) {
        await revealDestinationInfo(page, label);
      } else {
        const summary = page.locator(
          'summary[aria-controls="solar-overview-information"]',
        );
        await expect(summary).toBeVisible();
        const currentLabel = await summary.getAttribute('aria-label');
        expect([
          'Show Info: ' + entry.name,
          'Hide Info: ' + entry.name,
        ]).toContain(currentLabel);
        await revealHomeTools(page);
      }
      await expect(region).toBeVisible();
      const reapproach = region.getByRole('button', {
        name: 'APPROACH',
        exact: true,
      });
      await expect(reapproach).toBeVisible();
      await expect(reapproach).toBeEnabled();
      const inspected = await pose(page);
      expect(inspected.focus).toBe('');
      expect(inspected.anchor).toBe(system.anchorObjectId);
      expect(inspected.reveal).toBeGreaterThan(0.05);
      expect(inspected.reveal).toBeLessThan(0.95);
      expect(
        separation(inspected.camera, previouslySelected.camera),
      ).toBeLessThan(0.03);
      expect(
        separation(inspected.target, previouslySelected.target),
      ).toBeLessThan(0.03);
      await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
      await reapproach.click();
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
      expect(
        await scene(page)
          .locator('canvas')
          .evaluate((surface, original) => surface === original, canvas),
      ).toBe(true);
      expect(errors).toEqual([]);
    },
  );
}
