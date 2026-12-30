import {
  openScience,
  openUniverseControls,
  openUniverseTravel,
} from './universe-science';
import { test, expect, type Page } from '@playwright/test';
import {
  solarOverviewFrame,
  solarNavigationEnvelope,
} from '../../app/solarDisplayScale';
import { readFileSync } from 'node:fs';
import { worlds } from '../../app/worlds';

const destinations = [
  ['Milky Way', 'milky-way'],
  ['Andromeda', 'm31'],
  ['Triangulum', 'm33'],
  ['Large Magellanic Cloud', 'lmc'],
  ['Messier 87', 'm87'],
  ['Sombrero', 'm104'],
  ['Sagittarius A*', 'sgr-a'],
  ['M87*', 'm87-bh'],
] as const;
const host = (page: Page) => page.locator('.solar-scene');
const startupHome = new WeakMap<Page, { aspect: number; camera: string }>();
async function assertCurrentHomeFrame(page: Page) {
  const root = host(page);
  const canvas = root.locator('canvas');
  await expect(canvas).toBeVisible();
  const bounds = (await canvas.boundingBox())!;
  expect(bounds.width).toBeGreaterThan(0);
  expect(bounds.height).toBeGreaterThan(0);
  const aspect = bounds.width / bounds.height;
  const distance = solarOverviewFrame(aspect).distance;
  const directionLength = Math.hypot(57, 122);
  const expectedY = (57 / directionLength) * distance;
  const expectedZ = (122 / directionLength) * distance;
  await expect(root).toHaveAttribute('data-scale', 'SYSTEM');
  await expect(root).toHaveAttribute(
    'data-local-target',
    '0.0000,0.0000,0.0000',
  );
  await expect(root).toHaveAttribute('data-solar-focus', '');
  await expect(root).toHaveAttribute('data-destination-anchor', '');
  await expect(root).toHaveAttribute('data-destination-focus', '');
  await expect(root).toHaveAttribute('data-local-travel', 'false');
  await expect
    .poll(async () => {
      const p = (await root.getAttribute('data-local-camera'))!
        .split(',')
        .map(Number);
      return Math.hypot(p[0], p[1] - expectedY, p[2] - expectedZ);
    })
    .toBeLessThan(0.1);
  return { aspect, camera: (await root.getAttribute('data-local-camera'))! };
}
async function assertReturnedHomeFrame(page: Page) {
  const frame = await assertCurrentHomeFrame(page);
  const initial = startupHome.get(page);
  if (!initial) throw new Error('No verified actual initial Home frame');
  // A deliberate responsive resize changes the correct framing distance.
  // At the original aspect, the actual initial and returned pose must match.
  if (Math.abs(initial.aspect - frame.aspect) < 1e-6)
    await expect(host(page)).toHaveAttribute(
      'data-local-camera',
      initial.camera,
    );
}

async function ready(page: Page, reduced = true) {
  await page.emulateMedia({
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await page.goto('/');
  await expect(host(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  startupHome.set(page, await assertCurrentHomeFrame(page));
}
async function arrived(page: Page, id: string) {
  await expect(host(page)).toHaveAttribute('data-galaxy-view', id);
  await expect(host(page)).toHaveAttribute('data-galaxy-target', '');
}
async function enter(page: Page) {
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Milky Way$/i })
    .click();
  await arrived(page, 'milky-way');
}
async function visit(page: Page, name: string, id: string) {
  await page
    .getByRole('button', { name: /^Destinations \d+$/, exact: true })
    .click();
  await page.getByLabel('Search Universe destinations').fill(name);
  await page
    .getByRole('button', { name: 'Visit ' + name, exact: true })
    .click();
  await arrived(page, id);
}
async function solarHome(page: Page) {
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await expect(host(page)).toHaveAttribute('data-local-travel', 'false');
  await assertReturnedHomeFrame(page);
  await expect(host(page)).toHaveAttribute(
    'data-local-target',
    '0.0000,0.0000,0.0000',
  );
  await expect(host(page)).toHaveAttribute('data-scale', 'SYSTEM');
  await expect(page.locator('.system-intro')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(1);
}

test('@webgl audit Home reaches the actual Solar camera from every destination and atlas', async ({
  page,
}) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await ready(page);
  for (const [name, id] of destinations) {
    await enter(page);
    if (id !== 'milky-way') await visit(page, name, id);
    await openUniverseTravel(page);
    await page
      .locator('.scale-route-controls')
      .getByRole('button', { name: /^Solar System$/i })
      .click();
    await solarHome(page);
    await host(page).locator('canvas').focus();
    await page.keyboard.press('ArrowLeft');
  }
  await enter(page);
  await openUniverseControls(page);
  await page.getByRole('button', { name: /Wider view/, exact: true }).click();
  await arrived(page, 'atlas');
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  await solarHome(page);
  expect(errors).toEqual([]);
});

test('@webgl audit wheel over stellar and galaxy labels still navigates the scene', async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await ready(page);
  const scene = host(page);
  const canvas = scene.locator('canvas');
  const originalCanvas = await canvas.elementHandle();
  const bounds = (await canvas.boundingBox())!;
  const radius = () =>
    scene.evaluate((el) => {
      const d = (el as HTMLElement).dataset;
      const c = d.localCamera!.split(',').map(Number);
      const t = d.localTarget!.split(',').map(Number);
      return Math.hypot(...c.map((x, i) => x - t[i]));
    });
  const drained = async () => {
    await expect
      .poll(async () =>
        Math.abs(Number(await scene.getAttribute('data-wheel-pending'))),
      )
      .toBeLessThan(0.01);
  };
  const initial = await radius();
  const { stellarClassification } = solarNavigationEnvelope(
    bounds.width / bounds.height,
  );
  // SolarSystemScene's outward auto-Galaxy threshold is 12000. Reserve
  // enough space for the ORIGINAL +300 label event, rather than sending
  // repeated capped setup pulses while the published scale is stale.
  const autoGalaxyThreshold = 12000;
  const labelPixels = 300;
  const wheelBase = 1.45;
  const maxBeforeLabel =
    (0.9 * autoGalaxyThreshold) / Math.pow(wheelBase, labelPixels / 100);
  const innerLocal = (stellarClassification + maxBeforeLabel) / 2;
  const setupPixels = Math.round(
    (100 * Math.log(innerLocal / initial)) / Math.log(wheelBase),
  );
  const expectedSetup = initial * Math.pow(wheelBase, setupPixels / 100);
  expect(initial).toBeLessThan(stellarClassification);
  expect(setupPixels).toBeGreaterThan(0);
  expect(setupPixels).toBeLessThan(320);
  expect(expectedSetup).toBeGreaterThan(stellarClassification);
  expect(expectedSetup * Math.pow(wheelBase, labelPixels / 100)).toBeLessThan(
    0.9 * autoGalaxyThreshold,
  );
  // The old setup point remains a real unobstructed canvas hit.
  expect(
    await canvas.evaluate((el) => document.elementFromPoint(1000, 400) === el),
  ).toBe(true);
  await page.mouse.move(1000, 400);
  await page.mouse.wheel(0, setupPixels);
  await expect
    .poll(async () => Math.abs((await radius()) / expectedSetup - 1))
    .toBeLessThan(0.03);
  await drained();
  await expect(scene).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  await expect(scene).toHaveAttribute('data-local-travel', 'false');
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  expect(
    await originalCanvas!.evaluate(
      (el) => el === document.querySelector('.solar-scene canvas'),
    ),
  ).toBe(true);
  const staged = await radius();
  console.log(
    'LABEL_WHEEL_LOCAL_STAGE',
    JSON.stringify({
      initial,
      stellarClassification,
      setupPixels,
      expectedSetup,
      staged,
      autoGalaxyThreshold,
    }),
  );
  const labels = page.locator('.stellar-label-layer button');
  const findHit = () =>
    labels.evaluateAll((items) => {
      const match = items.find((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.top > 140 &&
          r.bottom < 700 &&
          r.left > 50 &&
          r.right < innerWidth - 50 &&
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) ===
            el
        );
      });
      return match?.getAttribute('data-stellar-id') ?? null;
    });
  await expect.poll(findHit).not.toBeNull();
  const selectedId = await findHit();
  expect(selectedId).not.toBeNull();
  const stellarLabel = page.locator(
    '.stellar-label-layer button[data-stellar-id=' +
      JSON.stringify(selectedId) +
      ']',
  );
  await expect(stellarLabel).toBeVisible();
  await expect(stellarLabel).toHaveAttribute('data-stellar-id', selectedId!);
  await stellarLabel.hover();
  expect(
    await stellarLabel.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return (
        el.matches(':hover') &&
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el
      );
    }),
  ).toBe(true);
  const before = await scene.getAttribute('data-local-camera');
  const expectedOut = staged * Math.pow(wheelBase, labelPixels / 100);
  await page.mouse.wheel(0, labelPixels);
  await expect(scene).not.toHaveAttribute('data-local-camera', before!);
  await expect
    .poll(async () => Math.abs((await radius()) / expectedOut - 1))
    .toBeLessThan(0.03);
  await drained();
  await expect(scene).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  expect(
    await originalCanvas!.evaluate(
      (el) => el === document.querySelector('.solar-scene canvas'),
    ),
  ).toBe(true);
  const afterLabel = await radius();
  expect(afterLabel).toBeGreaterThan(staged);
  console.log(
    'LABEL_WHEEL_STELLAR',
    JSON.stringify({ selectedId, staged, expectedOut, actual: afterLabel }),
  );
  await enter(page);
  const label = page.locator('.galaxy-labels button').first();
  await expect(label).toBeVisible();
  const gal = await scene.getAttribute('data-galaxy-camera');
  await label.hover();
  const galHit = await label.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(
      r.x + r.width / 2,
      r.y + r.height / 2,
    );
    return {
      hit:
        el.matches(':hover') &&
        (hit === el || Boolean(hit && el.contains(hit))),
      name: el.textContent?.trim(),
    };
  });
  expect(galHit.hit).toBe(true);
  await page.mouse.wheel(0, labelPixels);
  await expect(scene).not.toHaveAttribute('data-galaxy-camera', gal!);
  console.log(
    'LABEL_WHEEL_GALACTIC',
    JSON.stringify({
      label: galHit.name,
      before: gal,
      after: await scene.getAttribute('data-galaxy-camera'),
    }),
  );
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  await solarHome(page);
  expect(
    await originalCanvas!.evaluate(
      (el) => el === document.querySelector('.solar-scene canvas'),
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test('@webgl audit animated black-hole zoom reverses into its host and Home completes', async ({
  page,
}) => {
  test.setTimeout(120000);
  await ready(page, false);
  await enter(page);
  for (const [name, id, parent] of [
    ['Sagittarius A*', 'sgr-a', 'milky-way'],
    ['M87*', 'm87-bh', 'm87'],
  ]) {
    await visit(page, name, id);
    await page.mouse.move(1000, 350);
    await page.mouse.wheel(0, 900);
    await arrived(page, parent);
    await page.waitForTimeout(600);
    const outer = Number(await host(page).getAttribute('data-galaxy-radius'));
    expect(outer).toBeGreaterThan(65 / 256);
    expect(outer).toBeLessThan(1);
    await page.mouse.wheel(0, -800);
    await arrived(page, id);
    expect(
      Number(await host(page).getAttribute('data-galaxy-radius')),
    ).toBeGreaterThanOrEqual(14);
    await page.mouse.wheel(0, 1200);
    await arrived(page, parent);
    await openUniverseTravel(page);
    await page
      .locator('.scale-route-controls')
      .getByRole('button', { name: /^Solar System$/i })
      .click();
    await solarHome(page);
    if (id === 'sgr-a') await enter(page);
  }
});

test('@webgl audit Home during module loading and travel cannot reopen the discarded route', async ({
  page,
}) => {
  test.setTimeout(90000);
  const chunk = JSON.parse(
    readFileSync('dist/client/.vite/manifest.json', 'utf8'),
  )['app/GalaxyDomain.ts'].file;
  let release = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route(
    (url) => url.pathname.endsWith(chunk),
    async (route) => {
      await gate;
      await route.continue();
    },
  );
  await ready(page, false);
  await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
  await expect(page.locator('.galaxy-status')).toContainText('Continuing');
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  release();
  await solarHome(page);
  await page.waitForTimeout(500);
  await solarHome(page);
  await page.unrouteAll({ behavior: 'wait' });
  await enter(page);
  await page
    .getByRole('button', { name: /^Destinations \d+$/, exact: true })
    .click();
  await page.getByRole('button', { name: 'Visit M87*', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Cancel travel', exact: true }),
  ).toBeVisible();
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  await solarHome(page);
  await page.locator('.brand').click();
  await solarHome(page);
});

test('@webgl audit Return preserves Earth, Back and Cancel restore camera, and queued wheel is discarded', async ({
  page,
}) => {
  test.setTimeout(90000);
  await ready(page);
  await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
  await page
    .getByRole('button', { name: 'Travel to Earth', exact: true })
    .click();
  await expect(
    page.getByRole('region', { name: 'Earth exploration controls' }),
  ).toBeVisible();
  await expect(host(page)).toHaveAttribute('data-scale', 'PLANETARY');
  await expect(host(page)).toHaveAttribute('data-local-travel', 'false');
  const earth = await host(page).getAttribute('data-local-camera');
  await enter(page);
  await visit(page, 'Andromeda', 'm31');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const before = await host(page).getAttribute('data-galaxy-camera');
  await page
    .getByRole('button', { name: /^Destinations \d+$/, exact: true })
    .click();
  await page.getByLabel('Search Universe destinations').fill('');
  await page
    .getByRole('button', { name: 'Visit Triangulum', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Cancel travel', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Cancel travel', exact: true })
    .click();
  await arrived(page, 'm31');
  await expect(host(page)).toHaveAttribute('data-galaxy-camera', before!);
  await page.keyboard.press('Escape');
  await arrived(page, 'milky-way');
  await openUniverseTravel(page);
  await page
    .getByRole('button', { name: 'Return to saved view', exact: true })
    .click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await expect
    .poll(async () => {
      const current = (
        (await host(page).getAttribute('data-local-camera')) ?? ''
      )
        .split(',')
        .map(Number);
      const saved = earth!.split(',').map(Number);
      return Math.hypot(...current.map((v, i) => v - saved[i]));
    })
    .toBeLessThan(2);
  await page.locator('.brand').click();
  await solarHome(page);
  await enter(page);
  await page.mouse.move(1000, 350);
  await page.mouse.wheel(0, 2000);
  await visit(page, 'Sombrero', 'm104');
  await page.waitForTimeout(600);
  await arrived(page, 'm104');
  expect(
    Number(await host(page).getAttribute('data-galaxy-radius')),
  ).toBeLessThan(50);
});

test('@webgl audit touch orbit pinch pan and keyboard/dialog isolation retain a working return', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);
  await enter(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = async (
    type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
    points: { x: number; y: number; id: number }[],
  ) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((p) => ({
        ...p,
        radiusX: 2,
        radiusY: 2,
        force: 1,
      })),
    });
  // Layout changes can put a route button under old fixed coordinates. Find an
  // unobstructed patch so these gestures exercise the canvas, not browser zoom.
  const clearPatch = async () => {
    const point = await page.evaluate(() => {
      const canvas = document.querySelector('.solar-scene canvas');
      for (let y = 200; y < innerHeight - 80; y += 20) {
        for (let x = 100; x < innerWidth - 90; x += 20) {
          if (
            [-80, -50, 0, 50, 80].every((dx) =>
              [0, 15, 30].every(
                (dy) => document.elementFromPoint(x + dx, y + dy) === canvas,
              ),
            )
          )
            return { x, y };
        }
      }
      return null;
    });
    expect(
      point,
      'A clear scene patch must remain available for touch navigation',
    ).not.toBeNull();
    return point!;
  };
  let point = await clearPatch();
  const before = await host(page).getAttribute('data-galaxy-camera');
  await touch('touchStart', [{ x: point.x, y: point.y, id: 0 }]);
  await touch('touchMove', [{ x: point.x + 50, y: point.y + 30, id: 0 }]);
  await touch('touchEnd', []);
  await expect(host(page)).not.toHaveAttribute('data-galaxy-camera', before!);
  const radius = Number(await host(page).getAttribute('data-galaxy-radius'));
  point = await clearPatch();
  await touch('touchStart', [
    { x: point.x - 50, y: point.y, id: 0 },
    { x: point.x + 50, y: point.y, id: 1 },
  ]);
  await touch('touchMove', [
    { x: point.x - 80, y: point.y, id: 0 },
    { x: point.x + 80, y: point.y, id: 1 },
  ]);
  await touch('touchEnd', []);
  await expect
    .poll(async () =>
      Number(await host(page).getAttribute('data-galaxy-radius')),
    )
    .toBeLessThan(radius);
  expect(await page.evaluate(() => visualViewport?.scale ?? 1)).toBe(1);
  point = await clearPatch();
  await touch('touchStart', [
    { x: point.x - 50, y: point.y, id: 0 },
    { x: point.x + 50, y: point.y, id: 1 },
  ]);
  await touch('touchMove', [
    { x: point.x - 30, y: point.y + 20, id: 0 },
    { x: point.x + 70, y: point.y + 20, id: 1 },
  ]);
  await touch('touchCancel', []);
  await openScience(page);
  await page
    .getByRole('button', { name: 'Science & sources', exact: true })
    .click();
  const frozen = await host(page).getAttribute('data-galaxy-camera');
  await page.keyboard.press('w');
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(250);
  await expect(host(page)).toHaveAttribute('data-galaxy-camera', frozen!);
  await page.keyboard.press('Escape');
  await host(page).locator('canvas').focus();
  await page.keyboard.down('d');
  await page.waitForTimeout(150);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.keyboard.up('d');
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  await solarHome(page);
});

test('@webgl audit every Solar world exposes working information layers release refocus and System', async ({
  page,
}) => {
  test.setTimeout(150000);
  await ready(page);
  for (const world of worlds) {
    console.log('AUDIT_SOLAR_WORLD ' + world.id);
    await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
    await page
      .getByRole('button', { name: 'Travel to ' + world.name, exact: true })
      .click();
    const dock = page.getByRole('region', {
      name: world.name + ' exploration controls',
    });
    await expect(dock).toBeVisible();
    await dock.getByRole('button', { name: /^INFO/ }).click();
    await expect(page.locator('.knowledge-drawer.open')).toBeVisible();
    await page.locator('.drawer-back').click();
    await expect(page.locator('.knowledge-drawer.open')).toHaveCount(0);
    await dock.getByRole('button', { name: /^INTERIOR/ }).click();
    const layers = page.getByRole('complementary', {
      name: world.name + ' 3D interior layers',
    });
    await expect(layers).toBeVisible();
    for (let i = 0; i < world.layers.length; i++) {
      const button = layers.locator('.interior-layer-buttons button').nth(i);
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect(layers.locator('.active-layer-note strong')).toHaveText(
        world.layers[i].name,
      );
    }
    await page
      .getByRole('button', { name: 'RESTORE EXTERIOR', exact: true })
      .click();
    await expect(layers).toHaveCount(0);
    await dock.getByRole('button', { name: 'RELEASE', exact: true }).click();
    await dock.getByRole('button', { name: 'REFOCUS', exact: true }).click();
    await expect(
      dock.getByRole('button', { name: 'RELEASE', exact: true }),
    ).toBeVisible();
    if (world.id === 'earth') {
      await expect(
        dock.getByRole('button', {
          name: 'Strong aurora preview',
          exact: true,
        }),
      ).toHaveCount(0);
      await expect(host(page)).toHaveAttribute('data-aurora-mode', 'ALWAYS_ON');
    }
    await dock.getByRole('button', { name: 'SYSTEM', exact: true }).click();
    await solarHome(page);
  }
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
    await page
      .getByRole('button', { name: 'Travel to Earth', exact: true })
      .click();
    const dock = page.getByRole('region', {
      name: 'Earth exploration controls',
    });
    await expect(dock).toBeVisible();
    await dock.getByRole('button', { name: /^INFO/ }).click();
    await page.locator('.drawer-back').click();
    await dock.getByRole('button', { name: /^INTERIOR/ }).click();
    const buttons = page.locator('.interior-layer-buttons button');
    await buttons.first().click();
    await buttons.last().click();
    await page
      .getByRole('button', { name: 'RESTORE EXTERIOR', exact: true })
      .click();
    await dock.getByRole('button', { name: 'SYSTEM', exact: true }).click();
    await solarHome(page);
  }
  await page.getByRole('button', { name: 'HIDE HUD', exact: true }).click();
  await page.getByRole('button', { name: /RESTORE HUD/, exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Graphics quality' })
    .selectOption('HIGH');
  await expect(host(page)).toHaveAttribute('data-quality', 'HIGH');
  await page
    .getByRole('combobox', { name: 'Graphics quality' })
    .selectOption('AUTO');
  await solarHome(page);
});

test('@webgl audit Science workbench inputs playback recording and epoch Home remain usable', async ({
  page,
}) => {
  test.setTimeout(90000);
  await ready(page);
  await page.getByRole('button', { name: 'SCIENCE', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Scientific evidence and visualization limits',
  });
  const tools = dialog.getByRole('region', { name: 'Science workbench' });
  await tools.getByLabel('Julian epoch').fill('2200');
  await expect(
    tools.getByRole('button', { name: 'Apply and return home', exact: true }),
  ).toBeDisabled();
  await tools.getByLabel('Julian epoch').fill('2050');
  await tools
    .getByRole('button', { name: 'Apply and return home', exact: true })
    .click();
  await expect(tools.getByRole('status')).toContainText('2050');
  await tools.getByRole('button', { name: 'Reset epoch', exact: true }).click();
  await expect(tools.getByRole('status')).toContainText('2026.81');
  await tools.getByRole('button', { name: 'Major moons', exact: true }).click();
  await tools.getByRole('combobox', { name: /^Moon/ }).selectOption('europa');
  await tools.getByLabel('Compare radius with').selectOption('moon');
  await expect(tools.getByRole('status')).toContainText('Europa');
  await tools
    .getByRole('button', { name: 'Nearby systems', exact: true })
    .click();
  await expect(
    tools.getByRole('region', { name: 'Additional sourced nearby systems' }),
  ).toBeVisible();
  await tools
    .getByRole('button', { name: 'Sirius orbit', exact: true })
    .click();
  await expect(
    tools.getByRole('img', { name: /Projected Sirius/ }),
  ).toBeVisible();
  await tools
    .getByRole('button', { name: 'Observed weather', exact: true })
    .click();
  await expect(
    tools.getByRole('button', { name: 'Previous observation', exact: true }),
  ).toBeDisabled();
  await tools
    .getByRole('button', { name: 'Next observation', exact: true })
    .click();
  await expect(
    tools.getByRole('button', { name: 'Previous observation', exact: true }),
  ).toBeEnabled();
  await tools.getByLabel('Observation frame', { exact: true }).fill('3');
  await expect(
    tools.getByRole('button', { name: 'Next observation', exact: true }),
  ).toBeDisabled();
  await tools.getByLabel('Observation frame', { exact: true }).fill('0');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await tools
    .getByRole('button', { name: 'Play observations', exact: true })
    .click();
  await expect(
    tools.getByRole('button', { name: 'Pause playback', exact: true }),
  ).toBeVisible();
  await tools
    .getByRole('button', { name: 'Pause playback', exact: true })
    .click();
  await tools
    .getByRole('button', { name: 'Try a prediction', exact: true })
    .click();
  await expect(tools).toContainText('prediction');
  await tools.getByRole('button', { name: 'Performance', exact: true }).click();
  await tools
    .getByRole('button', { name: 'Record local resources', exact: true })
    .click();
  await expect(
    tools.getByRole('button', {
      name: 'Stop local resource recording',
      exact: true,
    }),
  ).toBeVisible();
  await expect(tools.getByText(/^[1-9]\d* retained samples/)).toBeVisible();
  await tools
    .getByRole('button', { name: 'Stop local resource recording', exact: true })
    .click();
  await tools
    .getByRole('button', { name: 'Clear local samples', exact: true })
    .click();
  await expect(tools.getByText(/^0 retained samples/)).toBeVisible();
  await page.keyboard.press('Escape');
  await solarHome(page);
});
