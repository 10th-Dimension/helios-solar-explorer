import {
  openScience,
  openUniverseTravel,
  openUniverseControls,
  revealHomeTools,
} from './universe-science';
import { expect, test, type Page } from '@playwright/test';

const scales = [
  'Earth',
  'Sun',
  'Solar System',
  'Local Neighborhood',
  'Milky Way',
  'Universe',
] as const;
type Scale = (typeof scales)[number];
const scaleNames =
  /^(Earth|Sun|Solar System|Local Neighborhood|Milky Way|Universe)$/i;
const scene = (page: Page) => page.locator('.solar-scene');
const exactName = (name: string) => new RegExp('^' + name + '$', 'i');
async function activeBar(page: Page) {
  return (await page.locator('.galaxy-interface').isVisible())
    ? page.locator('.galaxy-header')
    : page.locator('.explore-hud nav');
}
async function button(page: Page, name: Scale) {
  await openUniverseTravel(page);
  return (await activeBar(page))
    .getByRole('group', { name: 'Travel by scale', exact: true })
    .getByRole('button', { name: exactName(name) });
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
  if (
    await page.evaluate(
      () =>
        matchMedia('(max-width: 550px)').matches ||
        (matchMedia('(pointer: coarse)').matches &&
          Math.min(screen.width, screen.height) <= 550),
    )
  ) {
    const hub = page.locator('.explore-hud .phone-hub-toggle');
    await expect(hub).toBeVisible();
    if ((await hub.getAttribute('aria-expanded')) !== 'true') await hub.click();
    await expect(hub).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#local-tools')).toBeVisible();
  }
  await expect(quality).toBeVisible();
  await quality.selectOption('BALANCED');
  await expect(quality).toHaveValue('BALANCED');
  return errors;
}
async function orderedBar(page: Page) {
  await openUniverseTravel(page);
  const bar = await activeBar(page);
  const group = bar.getByRole('group', {
    name: 'Travel by scale',
    exact: true,
  });
  await expect(group).toHaveCount(1);
  const buttons = group.getByRole('button', { name: scaleNames });
  await expect(buttons).toHaveCount(6);
  const names = (await buttons.allTextContents()).map((name) =>
    name.trim().replace(/\s+/g, ' ').toLowerCase(),
  );
  expect(names).toEqual(scales.map((name) => name.toLowerCase()));
  // All six actions stay in an existing main/galaxy header, not a new floating panel.
  // Atlas destination labels may legitimately share a route name.
  await expect(
    page.getByRole('group', { name: 'Travel by scale', exact: true }),
  ).toHaveCount(1);
  for (const name of scales)
    await expect(await button(page, name)).toBeEnabled();
}
async function arrived(page: Page, name: Scale) {
  if (name === 'Milky Way' || name === 'Universe') {
    await expect(scene(page)).toHaveAttribute('data-galaxy-active', 'true');
    await expect(scene(page)).toHaveAttribute(
      'data-galaxy-view',
      name === 'Universe' ? 'atlas' : 'milky-way',
    );
    await expect(scene(page)).toHaveAttribute('data-galaxy-target', '');
  } else {
    await expect(page.locator('.galaxy-interface')).toHaveCount(0);
    await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
    await expect(scene(page)).toHaveAttribute('data-destination-focus', '');
    await expect(scene(page)).toHaveAttribute('data-destination-anchor', '');
    await expect(scene(page)).toHaveAttribute(
      'data-solar-focus',
      name === 'Earth' ? 'earth' : name === 'Sun' ? 'sun' : '',
    );
    if (name === 'Solar System') {
      await expect(scene(page)).toHaveAttribute('data-scale', 'SYSTEM');
      await expect(scene(page)).toHaveAttribute(
        'data-local-target',
        '0.0000,0.0000,0.0000',
      );
    }
    if (name === 'Local Neighborhood')
      await expect(scene(page)).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  }
  await expect(page.locator('canvas')).toHaveCount(1);
}
async function select(page: Page, name: Scale) {
  await (await button(page, name)).click();
  await arrived(page, name);
}
async function scenePoint(page: Page) {
  const p = await scene(page).evaluate((element) => {
    const r = element.getBoundingClientRect();
    for (const [x, y] of [
      [0.7, 0.4],
      [0.5, 0.4],
      [0.3, 0.4],
      [0.7, 0.55],
    ]) {
      const p = { x: r.x + r.width * x, y: r.y + r.height * y };
      const hit = document.elementFromPoint(p.x, p.y);
      if (
        hit?.matches('canvas') ||
        hit?.closest('.stellar-label-layer,.galaxy-labels')
      )
        return p;
    }
    throw new Error('No unobstructed scene point for real navigation input');
  });
  await page.mouse.move(p.x, p.y);
}

for (const width of [1440, 390]) {
  test(`@webgl six scale buttons remain ordered in existing bars and reach their exact destinations at ${width}px`, async ({
    page,
  }, info) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    const errors = await ready(page);
    const canvas = await scene(page).locator('canvas').elementHandle();
    await orderedBar(page);
    for (const name of scales) {
      await select(page, name);
      await orderedBar(page);
      await page.screenshot({
        path: info.outputPath(
          `${width}-${name.toLowerCase().replaceAll(' ', '-')}.png`,
        ),
      });
      const bounds = await (await activeBar(page)).boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(-1);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    // Reverse the entire hierarchy with the same existing bars.
    for (const name of [...scales].reverse().slice(1)) await select(page, name);
    expect(
      await canvas!.evaluate(
        (element) => element === document.querySelector('.solar-scene canvas'),
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('@webgl scale buttons are keyboard actions and Sun is not confused with Solar System', async ({
  page,
}) => {
  const errors = await ready(page);
  for (const [name, key] of [
    ['Earth', 'Enter'],
    ['Sun', 'Space'],
    ['Solar System', 'Enter'],
  ] as const) {
    const action = await button(page, name);
    await action.focus();
    await expect(action).toBeFocused();
    await page.keyboard.press(key);
    await arrived(page, name);
  }
  await select(page, 'Universe');
  await orderedBar(page);
  const sun = await button(page, 'Sun');
  await sun.focus();
  await page.keyboard.press('Enter');
  await arrived(page, 'Sun');
  await select(page, 'Solar System');
  expect(errors).toEqual([]);
});

test('@webgl scale jumps interrupt in-flight local and galactic routes without stale focus or extra canvases', async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors = await ready(page, false);
  await (await button(page, 'Sun')).click();
  await page.waitForTimeout(150);
  await (await button(page, 'Local Neighborhood')).click();
  await page.waitForTimeout(150);
  await (await button(page, 'Milky Way')).click();
  await expect(page.locator('.galaxy-interface')).toBeVisible();
  await (await button(page, 'Universe')).click();
  await page.waitForTimeout(150);
  await (await button(page, 'Earth')).click();
  await arrived(page, 'Earth');
  await page.waitForTimeout(3500);
  await arrived(page, 'Earth');
  await orderedBar(page);
  await select(page, 'Universe');
  await select(page, 'Local Neighborhood');
  await select(page, 'Solar System');
  expect(errors).toEqual([]);
});

test('@webgl existing Pause Motion and Hide HUD controls survive the new scale bars and do not trap navigation', async ({
  page,
}, info) => {
  test.setTimeout(120000);
  const errors = await ready(page, false);
  await revealHomeTools(page);
  await expect(page.locator('#solar-overview-information')).toBeVisible();
  await page.getByRole('button', { name: /^Pause Motion$/i }).click();
  await select(page, 'Earth');
  await revealHomeTools(page);
  await expect(page.locator('#solar-overview-information')).toBeVisible();
  await expect(
    page.getByRole('button', { name: /^Resume Motion$/i }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(scene(page)).toHaveAttribute('data-motion', 'PAUSED');
  const pausedClock = await scene(page).getAttribute('data-visual-seconds');
  expect(pausedClock).not.toBeNull();
  await page.waitForTimeout(1100);
  expect(await scene(page).getAttribute('data-visual-seconds')).toBe(
    pausedClock,
  );
  await page.getByRole('button', { name: /^Hide HUD$/i }).click();
  await expect(page.getByRole('button', { name: scaleNames })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('earth-hidden-hud.png') });
  const before = await scene(page).getAttribute('data-local-camera');
  await scenePoint(page);
  await page.mouse.wheel(0, 700);
  await expect(scene(page)).not.toHaveAttribute('data-local-camera', before!);
  await page.getByRole('button', { name: /RESTORE HUD/i }).click();
  await orderedBar(page);
  await select(page, 'Milky Way');
  await openUniverseControls(page);
  await expect(
    page
      .locator('.galaxy-interface')
      .getByRole('button', { name: /^Resume motion$/i }),
  ).toHaveAttribute('aria-pressed', 'true');
  const galacticCamera = await scene(page).getAttribute('data-galaxy-camera');
  await scenePoint(page);
  await page.mouse.wheel(0, 300);
  await expect(scene(page)).not.toHaveAttribute(
    'data-galaxy-camera',
    galacticCamera!,
  );
  await page.screenshot({
    path: info.outputPath('milky-way-paused-navigation.png'),
  });
  await select(page, 'Universe');
  await select(page, 'Solar System');
  await revealHomeTools(page);
  await expect(page.locator('#solar-overview-information')).toBeVisible();
  await expect(
    page.getByRole('button', { name: /^Resume Motion$/i }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Resume Motion$/i }).click();
  await expect(
    page.getByRole('button', { name: /^Pause Motion$/i }),
  ).toHaveAttribute('aria-pressed', 'false');
  await expect(scene(page)).toHaveAttribute('data-motion', 'ANIMATED');
  expect(errors).toEqual([]);
});

test('@webgl free wheel exploration still crosses Sun system neighborhood Milky Way and atlas in both directions without scale-button workarounds', async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors = await ready(page);
  await select(page, 'Sun');
  await scenePoint(page);
  for (let attempt = 0; attempt < 28; attempt++) {
    await page.mouse.wheel(0, 1600);
    await page.waitForTimeout(200);
    if ((await scene(page).getAttribute('data-galaxy-active')) === 'true')
      break;
  }
  await expect(scene(page)).toHaveAttribute('data-solar-focus', '');
  await expect(scene(page)).toHaveAttribute('data-galaxy-active', 'true');
  await expect(scene(page)).toHaveAttribute('data-galaxy-camera', /\d/);
  await scenePoint(page);
  for (let attempt = 0; attempt < 36; attempt++) {
    if ((await scene(page).getAttribute('data-galaxy-view')) === 'atlas') break;
    await page.mouse.wheel(0, 1000);
    await page.waitForTimeout(250);
  }
  await expect(scene(page)).toHaveAttribute('data-galaxy-view', 'atlas');
  await page.screenshot({ path: info.outputPath('free-wheel-atlas.png') });
  const atlasCamera = await scene(page).getAttribute('data-galaxy-camera');
  await page.mouse.wheel(0, -300);
  await expect(scene(page)).not.toHaveAttribute(
    'data-galaxy-camera',
    atlasCamera!,
  );
  for (let attempt = 0; attempt < 45; attempt++) {
    if ((await scene(page).getAttribute('data-galaxy-active')) === 'false')
      break;
    await page.mouse.wheel(0, -1000);
    await page.waitForTimeout(250);
  }
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await expect(scene(page)).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  await page.screenshot({
    path: info.outputPath('free-wheel-neighborhood.png'),
  });
  await scenePoint(page);
  for (let attempt = 0; attempt < 12; attempt++) {
    if (
      ['SYSTEM', 'PLANETARY'].includes(
        (await scene(page).getAttribute('data-scale')) || '',
      )
    )
      break;
    await page.mouse.wheel(0, -1000);
    await page.waitForTimeout(200);
  }
  await expect(scene(page)).toHaveAttribute('data-scale', /SYSTEM|PLANETARY/);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('@webgl returning to the saved view restores the exact Milky Way or Universe entry button', async ({
  page,
}) => {
  const errors = await ready(page);
  for (const name of ['Milky Way', 'Universe'] as const) {
    await select(page, name);
    await openUniverseTravel(page);
    await page
      .locator('.galaxy-header')
      .getByRole('button', { name: 'Return to saved view', exact: true })
      .click();
    await arrived(page, 'Solar System');
    await expect(await button(page, name)).toBeFocused();
  }
  expect(errors).toEqual([]);
});

test('@webgl visible desktop scene instructions clear the measured existing HUD without clipping', async ({
  page,
}, info) => {
  const errors = await ready(page);
  const receipts: unknown[] = [];
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const name of [
      'Solar System',
      'Local Neighborhood',
      'Sun',
      'Earth',
    ] as const) {
      await select(page, name);
      await page.waitForTimeout(250);
      const layout = await page.evaluate(() => {
        const hint = document.querySelector(
          '.scene-instructions',
        ) as HTMLElement;
        const hud = document.querySelector('.explore-hud') as HTMLElement;
        const a = hint.getBoundingClientRect(),
          b = hud.getBoundingClientRect();
        const style = getComputedStyle(hint);
        const visible =
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity) > 0 &&
          a.width > 0 &&
          a.height > 0;
        return {
          visible,
          hint: a.toJSON(),
          hud: b.toJSON(),
          viewport: { width: innerWidth, height: innerHeight },
          overlaps:
            visible &&
            a.left < b.right &&
            a.right > b.left &&
            a.top < b.bottom &&
            a.bottom > b.top,
        };
      });
      receipts.push({ width, destination: name, ...layout });
      await page.screenshot({
        path: info.outputPath(
          `${width}-${name.toLowerCase().replaceAll(' ', '-')}-hint-layout.png`,
        ),
      });
      expect
        .soft(
          layout.overlaps,
          `${width}px ${name}: visible scene hints must not overlap the existing HUD`,
        )
        .toBe(false);
      if (layout.visible) {
        expect.soft(layout.hint.left).toBeGreaterThanOrEqual(0);
        expect.soft(layout.hint.right).toBeLessThanOrEqual(width);
        expect.soft(layout.hint.top).toBeGreaterThanOrEqual(0);
        expect.soft(layout.hint.bottom).toBeLessThanOrEqual(1000);
      }
    }
  }
  await info.attach('hint-layout-rectangles', {
    body: JSON.stringify(receipts, null, 2),
    contentType: 'application/json',
  });
  expect(errors).toEqual([]);
});

test('non-WebGL six-scale bars preserve information access, disable only local 3D actions and restore origin focus', async ({
  page,
}, info) => {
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
  const assertAvailableRoutes = async () => {
    const group = (await activeBar(page)).getByRole('group', {
      name: 'Travel by scale',
      exact: true,
    });
    expect(
      (await group.getByRole('button').allTextContents()).map((value) =>
        value.trim().replace(/\s+/g, ' ').toLowerCase(),
      ),
    ).toEqual(scales.map((value) => value.toLowerCase()));
    for (const name of scales.slice(0, 4))
      await expect
        .soft(
          await button(page, name),
          name + ' must not offer unavailable 3D navigation',
        )
        .toBeDisabled({ timeout: 1000 });
    for (const name of ['Milky Way', 'Universe'] as const)
      await expect(await button(page, name)).toBeEnabled();
  };
  await assertAvailableRoutes();
  await revealHomeTools(page);
  for (const name of ['EDUCATION', 'CATALOG', 'WORLDS', 'SCIENCE'])
    await expect(page.getByRole('button', { name, exact: true })).toBeEnabled();
  for (const name of ['Milky Way', 'Universe'] as const) {
    await (await button(page, name)).click();
    await expect(page.locator('.galaxy-status')).toContainText('unavailable');
    await assertAvailableRoutes();
    await page.screenshot({
      path: info.outputPath(
        `no-webgl-${name.toLowerCase().replaceAll(' ', '-')}.png`,
      ),
    });
    await openScience(page);
    await page
      .getByRole('button', { name: 'Science & sources', exact: true })
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(
      page.getByRole('dialog').getByRole('link').first(),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('button', { name: 'Science & sources', exact: true }),
    ).toBeFocused();
    await openUniverseTravel(page);
    await page
      .locator('.galaxy-header')
      .getByRole('button', { name: 'Return to saved view', exact: true })
      .click();
    await expect(page.locator('.galaxy-interface')).toHaveCount(0);
    await expect(await button(page, name)).toBeFocused();
    await assertAvailableRoutes();
  }
  await revealHomeTools(page);
  await page.getByRole('button', { name: 'EDUCATION', exact: true }).click();
  await expect(page.locator('.education-panel')).toBeVisible();
});
