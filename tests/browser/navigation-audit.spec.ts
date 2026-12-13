import {
  openScience,
  openUniverseControls,
  openUniverseTravel,
} from './universe-science';
import { test, expect, type Page } from '@playwright/test';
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
async function ready(page: Page, reduced = true) {
  await page.emulateMedia({
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await page.goto('/');
  await expect(host(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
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
  await expect
    .poll(async () => {
      const p = ((await host(page).getAttribute('data-local-camera')) ?? '')
        .split(',')
        .map(Number);
      return Math.hypot(p[0], p[1] - 57, p[2] - 122);
    })
    .toBeLessThan(0.1);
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
  await ready(page);
  await page.mouse.move(1000, 400);
  for (let i = 0; i < 14; i++) {
    await page.mouse.wheel(0, 1800);
    await page.waitForTimeout(180);
    if ((await host(page).getAttribute('data-scale')) === 'LOCAL_STELLAR')
      break;
  }
  const labels = page.locator('.stellar-label-layer button');
  await expect(labels.first()).toBeVisible();
  const index = await labels.evaluateAll((items) =>
    items.findIndex((el) => {
      const r = el.getBoundingClientRect();
      return (
        r.top > 140 &&
        r.bottom < 700 &&
        r.left > 50 &&
        r.right < innerWidth - 50 &&
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el
      );
    }),
  );
  expect(index).toBeGreaterThanOrEqual(0);
  await expect(host(page)).toHaveAttribute('data-local-travel', 'false');
  const before = await host(page).getAttribute('data-local-camera');
  await labels.nth(index).hover();
  await page.mouse.wheel(0, 300);
  await expect(host(page)).not.toHaveAttribute('data-local-camera', before!);
  await enter(page);
  const label = page.locator('.galaxy-labels button').first();
  await expect(label).toBeVisible();
  const gal = await host(page).getAttribute('data-galaxy-camera');
  await label.hover();
  await page.mouse.wheel(0, 300);
  await expect(host(page)).not.toHaveAttribute('data-galaxy-camera', gal!);
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  await solarHome(page);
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
      await dock
        .getByRole('button', { name: 'Strong aurora preview', exact: true })
        .click();
      await expect(host(page)).toHaveAttribute(
        'data-aurora-mode',
        'STRONG_PREVIEW',
      );
      await dock
        .getByRole('button', { name: 'Strong aurora preview', exact: true })
        .click();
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
