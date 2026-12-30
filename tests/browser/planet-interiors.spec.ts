import {
  expect,
  test,
  type Page,
  type Locator,
  type TestInfo,
} from '@playwright/test';
import { rememberActualHome, actualHomeCamera } from './home-oracle';
import { worlds, type World } from '../../app/worlds';
import { solarSystem } from '../../app/spatial';
import { solarInspectionNavigation } from '../../app/solarInspection';
import { revealHomeTools } from './universe-science';

// Run this real-WebGL suite alone: the repository configuration intentionally
// uses one worker. Captures are evidence for visual review, not golden-image
// matches or a claim of hardware performance on software-rendered Chromium.
const planets = worlds.filter(({ id }) => id !== 'sun');
const scene = (page: Page) => page.locator('.solar-scene');
const inspector = (page: Page) => page.locator('.interior-inspector');
const layerButtons = (page: Page) =>
  inspector(page).locator('.interior-layer-buttons button');
const interiorToggle = (page: Page) =>
  page
    .locator('.object-dock')
    .getByRole('button', { name: /^INTERIOR/, includeHidden: true });
const expectedBodies = solarSystem.entities.map(({ id }) => id).sort();

type Pose = { camera: number[]; target: number[] };
const distance = (a: number[], b: number[]) =>
  Math.hypot(...a.map((v, i) => v - b[i]));
async function pose(page: Page): Promise<Pose> {
  return scene(page).evaluate((element) => {
    const data = (element as HTMLElement).dataset;
    return {
      camera: data.localCamera!.split(',').map(Number),
      target: data.localTarget!.split(',').map(Number),
    };
  });
}

async function ready(page: Page, reduced = true) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // Shader compilation errors can be console-only rather than page errors.
    if (
      message.type() === 'error' &&
      !message.location().url.endsWith('/favicon.ico')
    )
      errors.push(message.text());
  });
  await page.emulateMedia({
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await page.goto('/');
  // A real draw establishes the hydrated scene. Do not race the initially
  // visible desktop quality selector against the compact toolbar disclosure.
  await expect(scene(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  const phoneHub = page.locator('.explore-hud .phone-hub-toggle');
  if (page.viewportSize()!.width <= 550) await expect(phoneHub).toBeVisible();
  const quality = page.getByRole('combobox', { name: 'Graphics quality' });
  if (!(await quality.isVisible())) await revealHomeTools(page);
  await expect(quality).toBeVisible();
  await quality.selectOption(process.env.HELIOS_INTERIOR_QUALITY ?? 'BALANCED');
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await rememberActualHome(page);
  const originalCanvas = await scene(page).locator('canvas').elementHandle();
  expect(originalCanvas).not.toBeNull();
  return {
    errors,
    async intact() {
      await expect(page.locator('canvas')).toHaveCount(1);
      expect(
        await originalCanvas!.evaluate(
          (canvas) =>
            canvas === document.querySelector('.solar-scene canvas') &&
            canvas.isConnected,
        ),
      ).toBe(true);
      await expect
        .poll(async () =>
          ((await scene(page).getAttribute('data-solar-visible')) ?? '')
            .split(',')
            .sort(),
        )
        .toEqual(expectedBodies);
      expect(errors).toEqual([]);
    },
  };
}

async function approach(page: Page, world: World) {
  const travel = page.getByRole('button', {
    name: `Travel to ${world.name}`,
    exact: true,
  });
  if (
    !(await page.locator('.world-rail').getAttribute('class'))
      ?.split(' ')
      .includes('open')
  ) {
    await revealHomeTools(page);
    await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
  }
  await travel.click();
  // A compact arrival closes the separate All Controls tool menu and keeps
  // destination actions behind the real Show Info disclosure.
  const phoneInfo = page.locator('.explore-hud .phone-info-toggle');
  if (await phoneInfo.isVisible()) {
    await expect(scene(page)).toHaveAttribute('data-solar-focus', world.id);
    await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
    if ((await phoneInfo.getAttribute('aria-expanded')) !== 'true')
      await phoneInfo.click();
    await expect(phoneInfo).toHaveAttribute('aria-expanded', 'true');
  }
  await expect(
    page.getByRole('region', { name: `${world.name} exploration controls` }),
  ).toBeVisible();
  await expect(scene(page)).toHaveAttribute('data-solar-focus', world.id);
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
}

async function selected(page: Page, world: World, index: number) {
  await expect(scene(page)).toHaveAttribute(
    'data-interior-model',
    world.id === 'sun' ? 'STELLAR_PLASMA' : 'VOLUMETRIC_QUARTER_CUT',
  );
  if (world.id !== 'sun') {
    await expect
      .poll(async () => {
        const weights = (
          (await scene(page).getAttribute('data-interior-weights')) ?? ''
        )
          .split(',')
          .map(Number);
        return (
          weights.length === world.layers.length &&
          weights.every(
            (weight, i) =>
              Number.isFinite(weight) &&
              Math.abs(weight - (i === index ? 1 : 0)) < 0.02,
          )
        );
      })
      .toBe(true);
  }
  await expect(layerButtons(page)).toHaveCount(world.layers.length);
  await expect(layerButtons(page).nth(index)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    inspector(page).locator('.interior-layer-buttons [aria-pressed="true"]'),
  ).toHaveCount(1);
  await expect(inspector(page).locator('.active-layer-note strong')).toHaveText(
    world.layers[index].name,
  );
  await expect(inspector(page).locator('.active-layer-note p')).toHaveText(
    world.layers[index].note,
  );
  await expect(inspector(page).locator('.active-layer-note > span')).toHaveText(
    world.layers[index].confidence.toUpperCase(),
  );
}

async function openInterior(page: Page, world: World) {
  await interiorToggle(page).click();
  await expect(
    page.getByRole('complementary', {
      name: `${world.name} 3D interior layers`,
    }),
  ).toBeVisible();
  await expect(interiorToggle(page)).toHaveAttribute('aria-pressed', 'true');
  await selected(page, world, world.layers.length - 1);
}

async function closed(page: Page) {
  await expect(inspector(page)).toHaveCount(0);
  await expect(scene(page)).toHaveAttribute('data-interior-model', 'NONE');
  await expect(page.locator('main')).not.toHaveClass(/interior-active/);
  await expect(page.locator('.planetary-layer-leader')).toHaveAttribute(
    'data-visible',
    'false',
  );
}

async function capture(page: Page, info: TestInfo, name: string) {
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await info.attach(name, { path, contentType: 'image/png' });
  await info.attach(`${name}-render-state`, {
    body: JSON.stringify(
      await scene(page).evaluate((element) => ({
        ...(element as HTMLElement).dataset,
      })),
      null,
      2,
    ),
    contentType: 'application/json',
  });
}

async function fits(page: Page, control: Locator) {
  await control.scrollIntoViewIfNeeded();
  const box = (await control.boundingBox())!;
  expect(box).not.toBeNull();
  const viewport = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.y).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
  expect(
    await control.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const hit = document.elementFromPoint(
        box.x + box.width / 2,
        box.y + box.height / 2,
      );
      return hit === element || (hit !== null && element.contains(hit));
    }),
  ).toBe(true);
}

async function mobileOrbitPane(page: Page) {
  const canvas = scene(page).locator('canvas');
  const pane = (await canvas.boundingBox())!;
  const panel = (await inspector(page).boundingBox())!;
  expect(pane.width).toBeGreaterThanOrEqual(200);
  expect(pane.height).toBeGreaterThanOrEqual(160);
  expect(
    pane.x + pane.width <= panel.x + 1 ||
      panel.x + panel.width <= pane.x + 1 ||
      pane.y + pane.height <= panel.y + 1 ||
      panel.y + panel.height <= pane.y + 1,
  ).toBe(true);
  expect(
    await canvas.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return [0.15, 0.5, 0.85].every((x) =>
        [0.15, 0.5, 0.85].every(
          (y) =>
            document.elementFromPoint(
              box.x + box.width * x,
              box.y + box.height * y,
            ) === element,
        ),
      );
    }),
  ).toBe(true);
  const before = await pose(page);
  await page.mouse.move(
    pane.x + pane.width * 0.35,
    pane.y + pane.height * 0.45,
  );
  await page.mouse.down();
  await page.mouse.move(
    pane.x + pane.width * 0.65,
    pane.y + pane.height * 0.52,
    { steps: 10 },
  );
  await page.mouse.up();
  await expect
    .poll(async () => distance((await pose(page)).camera, before.camera))
    .toBeGreaterThan(0.05);
}

async function revealRestoredInteriorDock(page: Page, world: World) {
  // Entering a cutaway closes Info. Restore Exterior preserves that preference.
  const dock = page.getByRole('region', {
    name: world.name + ' exploration controls',
    exact: true,
  });
  await expect(scene(page)).toHaveAttribute('data-solar-focus', world.id);
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(scene(page)).toHaveAttribute('data-interior-model', 'NONE');
  await expect(dock).toBeHidden();
  const before = await pose(page);
  const info = page.locator('.explore-hud .phone-info-toggle');
  if (await info.isVisible()) {
    await expect(info).toHaveAttribute('aria-expanded', 'false');
    await info.click();
    await expect(info).toHaveAttribute('aria-expanded', 'true');
  } else {
    const summary = page.locator(
      'summary[aria-controls="solar-overview-information"]',
    );
    await expect(summary).toBeVisible();
    await expect(summary).toHaveAccessibleName('Show Info: ' + world.name);
    await summary.click();
    await expect(summary).toHaveAccessibleName('Hide Info: ' + world.name);
  }
  await expect(dock).toBeVisible();
  const toggle = dock.getByRole('button', { name: /^INTERIOR/ });
  await expect(toggle).toBeVisible();
  await expect(toggle).toBeEnabled();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await fits(page, toggle);
  const after = await pose(page);
  expect(distance(after.target, before.target)).toBeLessThan(0.02);
  expect(distance(after.camera, before.camera)).toBeLessThan(0.03);
}
async function closeInteriorByShortcut(page: Page, world: World) {
  // The exterior dock is deliberately inert under the active inspector.
  // Use the real X toggle from its focusable container, not a hidden button.
  await expect(inspector(page)).toBeVisible();
  await expect(interiorToggle(page)).toBeHidden();
  await expect(interiorToggle(page)).toHaveAttribute('aria-pressed', 'true');
  const before = await pose(page);
  await inspector(page).focus();
  await expect(inspector(page)).toBeFocused();
  await page.keyboard.press('x');
  await closed(page);
  await expect(interiorToggle(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(scene(page)).toHaveAttribute('data-solar-focus', world.id);
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  const after = await pose(page);
  expect(distance(after.target, before.target)).toBeLessThan(0.02);
  expect(distance(after.camera, before.camera)).toBeLessThan(0.03);
}

for (const world of planets) {
  test(`@webgl planet interiors: ${world.id} exposes every layer and restores its exterior`, async ({
    page,
  }, info) => {
    const run = await ready(page);
    await approach(page, world);
    const exteriorPose = await pose(page);
    const sceneInstructions = page.locator('.scene-instructions');
    const instructionsWereVisible = await sceneInstructions.isVisible();
    await capture(page, info, `${world.id}-exterior-before`);
    await openInterior(page, world);
    await expect(sceneInstructions).toBeHidden();
    const orientation = await scene(page).getAttribute(
      'data-interior-orientation',
    );
    expect(orientation).toMatch(/^-?[0-9.,-]+$/);
    for (let index = world.layers.length - 1; index >= 0; index--) {
      await layerButtons(page).nth(index).click();
      await selected(page, world, index);
      await expect(scene(page)).toHaveAttribute(
        'data-interior-orientation',
        orientation!,
      );
      await run.intact();
      await capture(page, info, `${world.id}-layer-${index}`);
    }
    const evidence = inspector(page)
      .locator('summary')
      .filter({ hasText: 'Evidence for selected interior region' });
    await evidence.click();
    await expect(
      inspector(page).locator('.scientific-claim').first(),
    ).toBeVisible();
    await expect(inspector(page)).not.toContainText(
      'No claim mapping is available',
    );
    await evidence.click();
    await inspector(page)
      .getByRole('button', { name: 'RESTORE EXTERIOR', exact: true })
      .click();
    await closed(page);
    await expect(interiorToggle(page)).toHaveAttribute('aria-pressed', 'false');
    expect(
      distance((await pose(page)).target, exteriorPose.target),
    ).toBeLessThan(0.02);
    await run.intact();
    if (instructionsWereVisible) await expect(sceneInstructions).toBeVisible();
    await capture(page, info, `${world.id}-exterior-restored`);
    await revealRestoredInteriorDock(page, world);
    await openInterior(page, world);
    await expect(sceneInstructions).toBeHidden();
    await selected(page, world, world.layers.length - 1);
    await closeInteriorByShortcut(page, world);
    await run.intact();
  });
}

test('@webgl planet interiors: rapid layers and repeated close/reenter cannot leave stale selection', async ({
  page,
}, info) => {
  const run = await ready(page, false);
  const world = planets.find(({ id }) => id === 'jupiter')!;
  await approach(page, world);
  for (let cycle = 0; cycle < 3; cycle++) {
    if (cycle) await revealRestoredInteriorDock(page, world);
    await openInterior(page, world);
    // Deliberate real clicks with no transition wait between selections.
    for (const index of [0, 2, 1, world.layers.length - 1, 0])
      await layerButtons(page).nth(index).click();
    await selected(page, world, 0);
    await closeInteriorByShortcut(page, world);
  }
  await revealRestoredInteriorDock(page, world);
  await openInterior(page, world);
  await layerButtons(page).nth(1).click();
  await selected(page, world, 1);
  await capture(page, info, 'jupiter-after-rapid-reentry');
  await run.intact();
});

test('@webgl planet interiors: pause freezes ambient motion but layer and orbit controls still work', async ({
  page,
}, info) => {
  const run = await ready(page, false);
  const world = planets.find(({ id }) => id === 'earth')!;
  await approach(page, world);
  await openInterior(page, world);
  const desktop = page.viewportSize()!;
  const compact = { width: 390, height: 844 };
  const hub = page.locator('.explore-hud .phone-hub-toggle');
  const motion = async (name: 'PAUSE MOTION' | 'RESUME MOTION') => {
    // The desktop Info dock is intentionally inert during a cutaway. Pause
    // and Resume remain available inside the compact All Controls menu.
    await page.setViewportSize(compact);
    await expect(hub).toBeVisible();
    await expect(
      page.locator('.explore-hud .phone-info-toggle'),
    ).toBeDisabled();
    await expect(inspector(page)).toBeVisible();
    await expect(scene(page)).toHaveAttribute('data-solar-focus', world.id);
    await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
    if ((await hub.getAttribute('aria-expanded')) !== 'true') await hub.click();
    const panel = page.locator('#local-tools');
    await expect(panel).toBeVisible();
    const control = panel.getByRole('button', { name, exact: true });
    await expect(control).toBeEnabled();
    await fits(page, control);
    await control.click();
    await expect(scene(page)).toHaveAttribute(
      'data-motion',
      name === 'PAUSE MOTION' ? 'PAUSED' : 'ANIMATED',
    );
    await hub.click();
    await expect(hub).toHaveAttribute('aria-expanded', 'false');
    await expect(panel).toBeHidden();
  };
  await motion('PAUSE MOTION');
  await mobileOrbitPane(page);
  await expect(scene(page)).toHaveAttribute('data-motion', 'PAUSED');
  await page.setViewportSize(desktop);
  await expect(hub).toHaveCount(0);
  await expect(inspector(page)).toBeVisible();
  await expect(scene(page)).toHaveAttribute('data-motion', 'PAUSED');
  await layerButtons(page).nth(1).click();
  await selected(page, world, 1);
  const before = await pose(page);
  const actualCanvas = scene(page).locator('canvas');
  expect(
    await actualCanvas.evaluate((el) =>
      [0, 0.5, 1].every(
        (t) => document.elementFromPoint(800 + 120 * t, 450 + 40 * t) === el,
      ),
    ),
  ).toBe(true);
  await page.mouse.move(800, 450);
  await page.mouse.down();
  await page.mouse.move(920, 490, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () => distance((await pose(page)).camera, before.camera))
    .toBeGreaterThan(0.05);
  await expect(scene(page)).toHaveAttribute('data-motion', 'PAUSED');
  await capture(page, info, 'earth-paused-orbited');
  await motion('RESUME MOTION');
  await selected(page, world, 1);
  await page.setViewportSize(desktop);
  await expect(hub).toHaveCount(0);
  await selected(page, world, 1);
  await expect(scene(page)).toHaveAttribute('data-motion', 'ANIMATED');
  await run.intact();
});

test('@webgl planet interiors: the separate Sun interior retains every energy region', async ({
  page,
}, info) => {
  const run = await ready(page);
  const sun = worlds.find(({ id }) => id === 'sun')!;
  await approach(page, sun);
  await openInterior(page, sun);
  await expect(inspector(page)).toContainText('not solid shells');
  for (let index = 0; index < sun.layers.length; index++) {
    await layerButtons(page).nth(index).click();
    await selected(page, sun, index);
    await capture(page, info, `sun-energy-region-${index}`);
  }
  await inspector(page)
    .getByRole('button', { name: 'RESTORE EXTERIOR', exact: true })
    .click();
  await closed(page);
  await approach(
    page,
    planets.find(({ id }) => id === 'mercury')!,
  );
  await run.intact();
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`@webgl planet interiors: ${viewport.width}x${viewport.height} selectors, evidence and exit remain reachable`, async ({
    page,
  }, info) => {
    await page.setViewportSize(viewport);
    const run = await ready(page);
    const world = planets.find(({ id }) => id === 'neptune')!;
    await approach(page, world);
    const exteriorBounds = (await scene(page).locator('canvas').boundingBox())!;
    await openInterior(page, world);
    await fits(page, inspector(page));
    await expect(page.locator('.object-dock')).toBeHidden();
    for (let index = 0; index < world.layers.length; index++) {
      await fits(page, layerButtons(page).nth(index));
      await layerButtons(page).nth(index).click();
      await selected(page, world, index);
    }
    await capture(page, info, `neptune-${viewport.width}x${viewport.height}`);
    await mobileOrbitPane(page);
    await capture(
      page,
      info,
      `neptune-${viewport.width}x${viewport.height}-orbited`,
    );
    const evidence = inspector(page)
      .locator('summary')
      .filter({ hasText: 'Evidence for selected interior region' });
    await fits(page, evidence);
    await evidence.click();
    await expect(
      inspector(page).locator('.scientific-claim').first(),
    ).toBeVisible();
    await evidence.click();
    const exit = inspector(page).getByRole('button', {
      name: 'RESTORE EXTERIOR',
      exact: true,
    });
    await fits(page, exit);
    await exit.click();
    await closed(page);
    // RESTORE EXTERIOR closes the inspector but leaves the mutually exclusive
    // Info disclosure closed. Prove its actual state and reopen the same
    // arrived-world controls before the original geometry/visibility checks.
    await expect(scene(page)).toHaveAttribute('data-solar-focus', world.id);
    await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
    const dock = page.locator('.object-dock');
    if (!(await dock.isVisible())) {
      const phoneInfo = page.locator('.explore-hud .phone-info-toggle');
      if (await phoneInfo.isVisible()) {
        await expect(phoneInfo).toHaveAttribute('aria-expanded', 'false');
        await expect(dock).toBeHidden();
        await phoneInfo.click();
        await expect(phoneInfo).toHaveAttribute('aria-expanded', 'true');
      } else await revealHomeTools(page);
    }
    await expect(
      page.getByRole('region', { name: world.name + ' exploration controls' }),
    ).toBeVisible();
    await expect(dock).toBeVisible();
    await expect
      .poll(async () => {
        const restored = (await scene(page).locator('canvas').boundingBox())!;
        return ['x', 'y', 'width', 'height'].every(
          (key) =>
            Math.abs(
              restored[key as keyof typeof restored] -
                exteriorBounds[key as keyof typeof exteriorBounds],
            ) < 1,
        );
      })
      .toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await run.intact();
  });
}

test('@webgl planet interiors: changing worlds and SYSTEM dismiss the cutaway without reviving it', async ({
  page,
}, info) => {
  const run = await ready(page);
  const desktop = page.viewportSize()!;
  const hub = page.locator('.explore-hud .phone-hub-toggle');
  let previous: World | undefined;
  for (const id of ['saturn', 'mars', 'uranus']) {
    const world = planets.find((item) => item.id === id)!;
    if (previous) {
      // Keep the previous cutaway genuinely active while selecting a new
      // named world. Its desktop Info dock is intentionally inert; the
      // compact All Controls menu exposes the real world rail separately.
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(hub).toBeVisible();
      await expect(
        page.locator('.explore-hud .phone-info-toggle'),
      ).toBeDisabled();
      await selected(page, previous, 0);
      await expect(scene(page)).toHaveAttribute(
        'data-solar-focus',
        previous.id,
      );
      await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
    }
    await approach(page, world);
    await closed(page);
    await openInterior(page, world);
    await layerButtons(page).nth(0).click();
    await selected(page, world, 0);
    previous = world;
  }
  // Exit directly from the still-active Uranus cutaway using the desktop
  // header's real Solar System action, not the hidden interior Info dock.
  await page.setViewportSize(desktop);
  await expect(hub).toHaveCount(0);
  await selected(page, previous!, 0);
  const header = page.getByRole('navigation', { name: 'Explorer controls' });
  const routes = header.getByRole('group', { name: 'Travel by scale' });
  if (!(await routes.isVisible()))
    await header.getByRole('button', { name: 'Travel', exact: true }).click();
  const home = routes.getByRole('button', {
    name: 'SOLAR SYSTEM',
    exact: true,
  });
  await expect(home).toBeEnabled();
  await fits(page, home);
  await expect(inspector(page)).toBeVisible();
  await home.click();
  await closed(page);
  await expect(scene(page)).toHaveAttribute('data-solar-focus', '');
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(page.locator('.object-dock')).toHaveCount(0);
  await expect(scene(page)).toHaveAttribute('data-scale', 'SYSTEM');
  await expect
    .poll(async () =>
      distance((await pose(page)).camera, actualHomeCamera(page)),
    )
    .toBeLessThan(0.1);
  await capture(page, info, 'system-after-interior-navigation');
  await approach(
    page,
    planets.find(({ id }) => id === 'uranus')!,
  );
  await expect(interiorToggle(page)).toHaveAttribute('aria-pressed', 'false');
  await run.intact();
});

test('@webgl planet interiors: wheel departure removes the cutaway without a stale Home flight', async ({
  page,
}, info) => {
  const run = await ready(page);
  const world = planets.find(({ id }) => id === 'earth')!;
  await approach(page, world);
  await openInterior(page, world);
  await layerButtons(page).nth(0).click();
  const before = await pose(page);
  const radius = solarSystem.entities.find(
    ({ id }) => id === world.id,
  )!.renderRadius;
  const exit = solarInspectionNavigation(radius, 0).exitDistance;
  for (
    let attempt = 0;
    attempt < 4 && (await scene(page).getAttribute('data-solar-focus'));
    attempt++
  ) {
    const current = await pose(page);
    const delta = Math.min(
      250,
      Math.max(
        1,
        Math.log((exit + 4) / distance(current.camera, current.target)) /
          (Math.log(1.45) / 100),
      ),
    );
    // Actual normalized pixel wheel. Keep the action below its 320px
    // cap, with no assumed desktop canvas offset.
    const box = (await scene(page).locator('canvas').boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.wheel(0, delta);
    await expect
      .poll(async () => distance((await pose(page)).camera, current.camera))
      .toBeGreaterThan(0.02);
    await expect
      .poll(async () =>
        Math.abs(Number(await scene(page).getAttribute('data-wheel-pending'))),
      )
      .toBeLessThan(0.01);
  }
  await closed(page);
  await expect(scene(page)).toHaveAttribute('data-solar-focus', '');
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  const after = await pose(page);
  // The selected center is fixed while inspected. After release Free Roam
  // translates the sightline; verify its direction and perpendicular drift
  // with the original tolerance, and the real saved-center distance.
  const ray = before.camera.map((v, i) => v - before.target[i]);
  const unit = ray.map((v) => v / Math.hypot(...ray));
  const pivotShift = after.target.map((v, i) => v - before.target[i]);
  const advance = pivotShift.reduce((sum, v, i) => sum + v * unit[i], 0);
  const transverse = pivotShift.map((v, i) => v - advance * unit[i]);
  const sightline = after.camera.map((v, i) => v - after.target[i]);
  const direction = sightline.map((v) => v / Math.hypot(...sightline));
  const physicalDistance = distance(after.camera, before.target);
  expect(Math.hypot(...transverse)).toBeLessThan(0.03);
  expect(distance(direction, unit)).toBeLessThan(0.03);
  expect(advance).toBeGreaterThanOrEqual(-0.03);
  expect(advance).toBeLessThanOrEqual(physicalDistance - exit + 0.03);
  expect(physicalDistance).toBeGreaterThan(exit);
  expect(physicalDistance).toBeLessThan((exit + 4) * 1.12);
  expect(distance(after.camera, after.target)).toBeGreaterThan(exit);
  expect(distance(after.camera, actualHomeCamera(page))).toBeGreaterThan(5);
  await capture(page, info, 'earth-interior-wheel-departure');
  await run.intact();
});

for (const id of ['earth', 'jupiter']) {
  test(`@webgl planet interiors: ${id} remains volumetric from side, rear and polar views`, async ({
    page,
  }, info) => {
    const run = await ready(page);
    const world = planets.find((item) => item.id === id)!;
    await approach(page, world);
    await openInterior(page, world);
    await layerButtons(page).nth(0).click();
    await selected(page, world, 0);
    const orientation = (await scene(page).getAttribute(
      'data-interior-orientation',
    ))!;
    const center = (await pose(page)).target;
    await expect(page.locator('.planetary-layer-leader')).toHaveAttribute(
      'data-visible',
      'true',
    );
    await capture(page, info, `${id}-angle-front`);
    const orbit = async (dx: number, dy: number, label: string) => {
      const before = await pose(page);
      // These points stay in exposed canvas, away from the left inspector and
      // bottom dock. OrbitControls maps one viewport height to a full turn.
      await page.mouse.move(800, 500);
      await page.mouse.down();
      await page.mouse.move(800 + dx, 500 + dy, { steps: 20 });
      await page.mouse.up();
      await expect
        .poll(async () => distance((await pose(page)).camera, before.camera))
        .toBeGreaterThan(0.05);
      // Wait across the sampled diagnostic interval, so captures show the
      // resulting orbit rather than only the first damped frame of movement.
      await page.waitForTimeout(1200);
      await expect(scene(page)).toHaveAttribute(
        'data-interior-orientation',
        orientation,
      );
      expect(distance((await pose(page)).target, center)).toBeLessThan(0.03);
      await run.intact();
      if (label === 'rear')
        await expect(page.locator('.planetary-layer-leader')).toHaveAttribute(
          'data-visible',
          'false',
        );
      await capture(page, info, `${id}-angle-${label}`);
    };
    await orbit(250, 0, 'side');
    await orbit(250, 0, 'rear');
    await orbit(0, 220, 'north-polar');
    await orbit(0, -440, 'south-polar');
  });
}
