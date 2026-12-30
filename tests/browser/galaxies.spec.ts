import {
  openScience,
  openUniverseControls,
  openUniverseTravel,
  revealHomeTools,
} from './universe-science';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function ready(page: Page, reduced = false) {
  if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-draw-calls',
    /[1-9]\d*/,
  );
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Milky Way$/i })
    .click();
  await arrived(page, 'milky-way');
}
async function arrived(page: Page, id: string) {
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-galaxy-view',
    id,
  );
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-galaxy-target',
    '',
  );
}
async function visit(page: Page, name: string) {
  await page
    .getByRole('button', { name: /^Destinations \d+$/, exact: true })
    .click();
  await page.getByLabel('Search Universe destinations').fill('');
  await page
    .getByRole('button', { name: `Visit ${name}`, exact: true })
    .click();
}

test('@webgl dimensional journey visits every model, switches, cancels, restores camera and returns', async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await ready(page);
  const scene = page.locator('.solar-scene');
  await scene
    .locator('canvas')
    .evaluate((el) => el.setAttribute('data-original-canvas', 'yes'));
  await visit(page, 'Andromeda');
  await arrived(page, 'm31');
  const camera = await scene.getAttribute('data-galaxy-camera');
  // Freeze simulation time while retaining native RAF pacing/backpressure.
  // A global mocked RAF can overrun a software renderer's command queue.
  const clock = await page.evaluateHandle(() => {
    const original = performance.now.bind(performance);
    const clock = { now: original(), original };
    Object.defineProperty(performance, 'now', {
      configurable: true,
      value: () => clock.now,
    });
    return clock;
  });
  await visit(page, 'Triangulum');
  await clock.evaluate((clock) => {
    clock.now += 160;
  });
  await expect(scene).not.toHaveAttribute('data-galaxy-camera', camera!);
  await page
    .getByRole('button', { name: 'Cancel travel', exact: true })
    .click();
  await clock.evaluate((clock) => {
    clock.now += 32;
  });
  await arrived(page, 'm31');
  expect(await scene.getAttribute('data-galaxy-camera')).toBe(camera);
  await visit(page, 'Triangulum');
  await clock.evaluate((clock) => {
    clock.now += 160;
  });
  await visit(page, 'Sombrero');
  await clock.evaluate((clock) => {
    const elapsed = clock.original() - clock.now;
    Object.defineProperty(performance, 'now', {
      configurable: true,
      value: () => clock.original() - elapsed,
    });
  });
  await clock.dispose();
  await arrived(page, 'm104');
  await page.getByRole('button', { name: '← Back', exact: true }).click();
  await arrived(page, 'm31');
  for (const [name, id] of [
    ['Triangulum', 'm33'],
    ['Large Magellanic Cloud', 'lmc'],
    ['Messier 87', 'm87'],
    ['M87*', 'm87-bh'],
    ['Sagittarius A*', 'sgr-a'],
  ]) {
    await visit(page, name);
    await arrived(page, id);
  }
  await expect(page.locator('.galaxy-model-notes')).toContainText(
    'Bent light rays',
  );
  await openUniverseControls(page);
  await page.getByRole('button', { name: 'Wider view ↗', exact: true }).click();
  await arrived(page, 'milky-way');
  await openUniverseControls(page);
  await page.getByRole('button', { name: 'Wider view ↗', exact: true }).click();
  await arrived(page, 'atlas');
  await page
    .locator('.galaxy-labels')
    .getByRole('button', { name: '◦ Andromeda', exact: true })
    .click();
  await arrived(page, 'm31');
  await openScience(page);
  await page
    .getByRole('button', { name: 'Science & sources', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Universe science and sources',
  });
  await expect(dialog).toContainText('77.7°');
  await expect(dialog).toContainText('not a measured edge');
  expect(
    await dialog.locator('a[href^="https://"]').count(),
  ).toBeGreaterThanOrEqual(4);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await openScience(page);
  await expect(
    page.getByRole('button', { name: 'Hubble references', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('link', { name: /^ESA\/Hubble image/ }),
  ).toHaveAttribute('href', 'https://esahubble.org/images/heic2501a/');
  await arrived(page, 'm31');
  await openUniverseTravel(page);
  await page
    .getByRole('button', { name: 'Return to saved view', exact: true })
    .click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await expect(
    page
      .locator('.scale-route-controls')
      .getByRole('button', { name: /^Milky Way$/i }),
  ).toBeFocused();
  await expect(scene.locator('canvas[data-original-canvas="yes"]')).toHaveCount(
    1,
  );
  await expect(scene.locator('canvas')).not.toHaveAttribute(
    'role',
    'application',
  );
  await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
  await expect(
    page.getByRole('button', { name: /EARTH/i }).first(),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('@webgl keyboard orbit, dolly, drift, zoom-out boundary and repeat visits honor reduced motion', async ({
  page,
}) => {
  await ready(page, true);
  const scene = page.locator('.solar-scene');
  const rotation = await scene.getAttribute('data-galaxy-rotation');
  const before = await scene.getAttribute('data-galaxy-camera');
  // The approved scale controls precede Back in the existing galaxy header.
  // Keyboard users enter/leave the canvas through that first scale control.
  const firstScaleControl = page
    .locator('.galaxy-header')
    .getByRole('group', { name: 'Travel by scale', exact: true })
    .getByRole('button', { name: 'Earth', exact: true });
  await firstScaleControl.focus();
  await expect(firstScaleControl).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(scene.locator('canvas')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(firstScaleControl).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(scene.locator('canvas')).toBeFocused();
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowLeft');
  await expect(scene).not.toHaveAttribute('data-galaxy-camera', before!);
  await page.keyboard.down('w');
  await page.waitForTimeout(300);
  await page.keyboard.up('w');
  await expect(scene).toHaveAttribute('data-galaxy-rotation', rotation!);
  await page.getByRole('button', { name: 'Recenter', exact: true }).click();
  await arrived(page, 'milky-way');
  const radius = Number(await scene.getAttribute('data-galaxy-radius'));
  const canvas = scene.locator('canvas');
  await canvas.focus();
  await expect(canvas).toBeFocused();
  await page.keyboard.press('=');
  await expect
    .poll(async () => Number(await scene.getAttribute('data-galaxy-radius')))
    .toBeLessThan(radius);
  const approached = Number(await scene.getAttribute('data-galaxy-radius'));
  await expect(scene).toHaveAttribute('data-galaxy-view', 'milky-way');
  await page.keyboard.press('-');
  await expect
    .poll(async () => Number(await scene.getAttribute('data-galaxy-radius')))
    .toBeGreaterThan(approached);
  for (let i = 1; i < 5; i++) await page.keyboard.press('-');
  await arrived(page, 'atlas');
  await page
    .getByRole('button', { name: /^Destinations \d+$/, exact: true })
    .click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.galaxy-menu')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /^Destinations \d+$/, exact: true }),
  ).toBeFocused();
  await arrived(page, 'atlas');
  await page
    .getByRole('button', { name: /^Destinations \d+$/, exact: true })
    .click();
  const search = page.getByLabel('Search Universe destinations');
  await search.fill('zzzzz');
  await expect(page.getByText(/No destination matches/)).toBeVisible();
  await search.fill('M31');
  await page
    .getByRole('button', { name: 'Visit Andromeda', exact: true })
    .focus();
  await page.keyboard.press('Enter');
  await arrived(page, 'm31');
  for (let i = 0; i < 3; i++) {
    await visit(page, 'Triangulum');
    await arrived(page, 'm33');
    await visit(page, 'Andromeda');
    await arrived(page, 'm31');
  }
  await openScience(page);
  await page
    .getByRole('button', { name: 'Earth direction', exact: true })
    .click();
  await arrived(page, 'm31');
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await expect(scene).not.toHaveAttribute('data-scale', 'GALACTIC');
});

test('@webgl touch-sized layout, source panel focus and context-loss recovery', async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, true);
  await visit(page, 'Triangulum');
  await arrived(page, 'm33');
  if (browserName === 'chromium') {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setTouchEmulationEnabled', {
      enabled: true,
      maxTouchPoints: 2,
    });
    const scene = page.locator('.solar-scene');
    const before = await scene.getAttribute('data-galaxy-camera');
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 160, y: 300, id: 0 }],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 230, y: 340, id: 0 }],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(scene).not.toHaveAttribute('data-galaxy-camera', before!);
    const radius = Number(await scene.getAttribute('data-galaxy-radius'));
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: 150, y: 300, id: 0 },
        { x: 230, y: 300, id: 1 },
      ],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: 110, y: 300, id: 0 },
        { x: 270, y: 300, id: 1 },
      ],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect
      .poll(async () => Number(await scene.getAttribute('data-galaxy-radius')))
      .toBeLessThan(radius);
    await session.detach();
  }

  await page.setViewportSize({ width: 844, height: 390 });
  for (const name of [
    /^Destinations \d+$/,
    'Return to saved view',
    'Science',
    'Recenter',
  ]) {
    const rect = await page
      .getByRole('button', { name, exact: true })
      .boundingBox();
    expect(rect).not.toBeNull();
    expect(rect!.x).toBeGreaterThanOrEqual(0);
    expect(rect!.y).toBeGreaterThanOrEqual(0);
    expect(rect!.x + rect!.width).toBeLessThanOrEqual(844);
    expect(rect!.y + rect!.height).toBeLessThanOrEqual(390);
  }
  await openScience(page);
  const landscapeSources = page.getByRole('button', {
    name: 'Science & sources',
    exact: true,
  });
  await landscapeSources.scrollIntoViewIfNeeded();
  await expect(landscapeSources).toBeInViewport();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await openScience(page);
  await page
    .getByRole('button', { name: 'Science & sources', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Universe science and sources',
  });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('56°');
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(
      await page.evaluate(
        () =>
          document.activeElement === document.body ||
          Boolean(document.activeElement?.closest('dialog')),
      ),
    ).toBeTruthy();
  }
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Science & sources', exact: true }),
  ).toBeFocused();
  await page
    .locator('.solar-scene canvas')
    .evaluate((canvas) =>
      (canvas as HTMLCanvasElement)
        .getContext('webgl2')
        ?.getExtension('WEBGL_lose_context')
        ?.loseContext(),
    );
  await expect(page.locator('.galaxy-status')).toContainText(
    'graphics context was lost',
  );
  await page
    .getByRole('button', { name: 'Reload explorer', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'UNIVERSE', exact: true }),
  ).toBeVisible();
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-draw-calls',
    /[1-9]\d*/,
  );
});

test('non-WebGL Universe keeps source reading, selection and escape available', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof original>
    ) {
      if (String(args[0]).startsWith('webgl')) return null;
      return original.apply(this, args);
    } as typeof original;
  });
  await page.goto('/');
  await expect(
    page.getByText('3D rendering is unavailable.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
  await expect(page.locator('.galaxy-status')).toContainText('unavailable');
  await visit(page, 'M87*');
  const heading = page.locator('.galaxy-context h1');
  await expect(heading).toHaveAccessibleName('M87*');
  await expect(heading.locator('.destination-name')).toHaveText('M87*');
  await openScience(page);
  await page
    .getByRole('button', { name: 'Science & sources', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toContainText('6.5 ± 0.2');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.galaxy-context')).toHaveAttribute(
    'data-expanded',
    'false',
  );
  await expect(heading).toHaveAccessibleName('M87*');
  await expect(
    heading.getByRole('button', { name: 'M87*: Show info & controls' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await revealHomeTools(page);
  await page.getByRole('button', { name: 'EDUCATION', exact: true }).click();
  await expect(page.locator('.education-panel')).toBeVisible();
});

test('@webgl canceled module loading cannot reopen Universe and failed loading can return', async ({
  page,
}) => {
  const manifest = JSON.parse(
    readFileSync('dist/client/.vite/manifest.json', 'utf8'),
  );
  const chunk = manifest['app/GalaxyDomain.ts']?.file;
  expect(chunk).toBeTruthy();
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) =>
      url.pathname.endsWith(chunk) ||
      url.pathname.endsWith('/app/GalaxyDomain.ts'),
    async (route) => {
      await gate;
      await route.abort();
    },
  );
  await page.goto('/');
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-draw-calls',
    /[1-9]\d*/,
  );
  await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
  await expect(page.locator('.galaxy-status')).toContainText(
    'Continuing your journey',
  );
  await page
    .getByRole('button', { name: 'Cancel travel', exact: true })
    .click();
  release();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
  await expect(page.locator('.galaxy-status')).toContainText('could not load');
  await openUniverseTravel(page);
  await page
    .locator('.galaxy-header')
    .getByRole('button', { name: 'Return to saved view', exact: true })
    .click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
});

test('@webgl zooming beyond the stellar neighborhood enters the Milky Way and cancels back safely', async ({
  page,
}) => {
  await page.goto('/');
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await page.mouse.move(1000, 400);
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, 2500);
    await page.waitForTimeout(200);
    if ((await scene.getAttribute('data-galaxy-active')) === 'true') break;
  }
  await expect(page.locator('.galaxy-interface')).toBeVisible();
  await page
    .getByRole('button', { name: 'Cancel travel', exact: true })
    .click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await page.waitForTimeout(300);
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
  await page.getByRole('button', { name: '← Back', exact: true }).click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
});
