import { expect, test, type Page } from '@playwright/test';

const scene = (page: Page) => page.locator('.solar-scene');
const scaleNames = [
  'Earth',
  'Sun',
  'Solar System',
  'Local Neighborhood',
  'Milky Way',
  'Universe',
];

async function selectScale(page: Page, name: string) {
  const scope = (await page.locator('.galaxy-interface').isVisible())
    ? page.locator('.galaxy-interface')
    : page.locator('.explore-hud');
  const travel = scope.getByRole('button', { name: 'Travel', exact: true });
  if (
    (await travel.isVisible()) &&
    (await travel.getAttribute('aria-expanded')) !== 'true'
  )
    await travel.click();
  await scope
    .getByRole('group', { name: 'Travel by scale', exact: true })
    .getByRole('button', { name: new RegExp('^' + name + '$', 'i') })
    .click();
}

async function pointAtCanvas(page: Page) {
  const point = await scene(page).evaluate((host) => {
    const r = host.getBoundingClientRect();
    for (const [u, v] of [
      [0.5, 0.49],
      [0.62, 0.46],
      [0.41, 0.43],
      [0.74, 0.44],
      [0.65, 0.7],
      [0.34, 0.65],
    ]) {
      const x = r.x + r.width * u,
        y = r.y + r.height * v;
      if (document.elementFromPoint(x, y)?.matches('canvas')) return { x, y };
    }
    throw Error('No unobstructed scene canvas');
  });
  await page.mouse.move(point.x, point.y);
}

async function wheelTo(
  page: Page,
  delta: number,
  expected: string,
  limit: number,
  pause: number,
) {
  // A different aim mid-gesture is a deliberate request for a different
  // galaxy or Galactic Center. Retain the same real canvas point per leg.
  await pointAtCanvas(page);
  for (let i = 0; i < limit; i++) {
    await page.mouse.wheel(0, delta);
    await page.waitForTimeout(pause);
    const s = await scene(page).evaluate((host) => ({
      active: host.getAttribute('data-galaxy-active') === 'true',
      view: host.getAttribute('data-galaxy-view'),
      target: host.getAttribute('data-galaxy-target'),
    }));
    if (
      expected === 'local'
        ? !s.active
        : s.active &&
          s.view === expected &&
          (!s.target || (expected === 'atlas' && s.target === 'atlas'))
    )
      return;
  }
  throw Error('Physical wheel never entered ' + expected);
}

for (const [width, height, wide] of [
  [1440, 900, true],
  [433, 875, false],
] as const) {
  test(
    '@webgl wheel handoff preserves scale navigation: ' + width + 'px',
    async ({ page }) => {
      test.setTimeout(100000);
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      expect((await page.goto('/'))?.status()).toBe(200);
      await expect(scene(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/, {
        timeout: 30000,
      });
      await page
        .getByRole('combobox', { name: 'Graphics quality' })
        .selectOption('BALANCED');
      const localHeader = page.locator('.explore-hud');
      const localTravel = localHeader.getByRole('button', {
        name: 'Travel',
        exact: true,
      });
      const localScaleGroup = localHeader.getByRole('group', {
        name: 'Travel by scale',
      });
      const localHide = localHeader.getByRole('button', {
        name: /^hide hud$/i,
      });
      await expect(localHide).toBeVisible();
      if (wide) {
        await expect(localTravel).toBeHidden();
        await expect(localScaleGroup.getByRole('button')).toHaveCount(6);
      } else {
        await expect(localTravel).toBeVisible();
        await expect(localScaleGroup).toBeHidden();
      }
      await selectScale(page, 'Local Neighborhood');
      await expect(scene(page)).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
      await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
      await wheelTo(page, 1000, 'milky-way', 28, 140);
      await wheelTo(page, 1250, 'atlas', 22, 135);
      await pointAtCanvas(page);
      for (let i = 0; i < 14; i++) {
        await page.mouse.wheel(0, 1200);
        await page.waitForTimeout(105);
      }
      await page.waitForTimeout(300);
      const groupActions = page.locator('.galaxy-header .galaxy-view-actions');
      await expect(groupActions.getByRole('button').nth(0)).toHaveText(
        'Return to saved view',
      );
      await expect(groupActions.getByRole('button').nth(1)).toHaveText(
        /^hide hud$/i,
      );
      await groupActions.getByRole('button').nth(1).click({ trial: true });
      await expect(
        page.getByRole('button', { name: /^hide hud$/i }),
      ).toHaveCount(1);
      await wheelTo(page, -1000, 'milky-way', 26, 155);
      await wheelTo(page, -950, 'local', 25, 140);
      await expect(scene(page)).toHaveAttribute('data-galaxy-active', 'false');
      await expect(scene(page)).toHaveAttribute('data-scale', 'LOCAL_STELLAR');

      const hud = page.locator('.explore-hud');
      await expect(hud).toBeVisible();
      await expect(hud).toHaveAttribute('aria-hidden', 'false');
      await expect(
        hud.getByRole('combobox', { name: 'Graphics quality' }),
      ).toBeVisible();
      await expect(
        hud.getByRole('button', { name: 'Controls', exact: true }),
      ).toBeVisible();
      const travel = hud.getByRole('button', { name: 'Travel', exact: true });
      if (wide) await expect(travel).toBeHidden();
      else {
        await expect(travel).toBeVisible();
        await expect(travel).toHaveAttribute('aria-expanded', 'false');
        await travel.click();
      }
      const group = hud.getByRole('group', { name: 'Travel by scale' });
      for (const name of scaleNames) {
        const route = group.getByRole('button', {
          name: new RegExp('^' + name + '$', 'i'),
        });
        await expect(route).toBeVisible();
        await route.click({ trial: true });
      }
      await group.getByRole('button', { name: /^sun$/i }).click();
      await expect(scene(page)).toHaveAttribute('data-solar-focus', 'sun');
      await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
      // Manual HUD hiding must continue to take precedence over wide-route continuity.
      await expect(
        page.getByRole('button', { name: /^hide hud$/i }),
      ).toHaveCount(1);
      await localHide.click();
      const restore = page.getByRole('button', { name: /Restore HUD/i });
      await expect(restore).toBeVisible();
      await expect(hud).toHaveAttribute('aria-hidden', 'true');
      await restore.click();
      await expect(restore).toBeHidden();
      await expect(hud).toHaveAttribute('aria-hidden', 'false');
    },
  );
}
