import { expect, test, type Locator } from '@playwright/test';
import { openUniverseTravel, revealHomeTools } from './universe-science';
const scales = [
  'earth',
  'sun',
  'solar system',
  'local neighborhood',
  'milky way',
  'universe',
];
async function checkBar(bar: Locator, width: number) {
  const travel = bar.getByRole('button', { name: 'Travel', exact: true });
  if (
    (await travel.isVisible()) &&
    (await travel.getAttribute('aria-expanded')) !== 'true'
  )
    await travel.click();
  const group = bar.getByRole('group', {
    name: 'Travel by scale',
    exact: true,
  });
  await expect(group).toBeVisible();
  const phone = await bar.evaluate((e) =>
    Boolean(e.closest('[data-phone-hub]')),
  );
  // Compact travel is a real popover. Verify every route can be reached and hit
  // even when a short viewport must scroll the menu.
  for (const route of await group.getByRole('button').all()) {
    await route.scrollIntoViewIfNeeded();
    await route.click({ trial: true });
    const h = (await route.boundingBox())!.height;
    expect(h).toBeGreaterThanOrEqual(phone ? 44 : 36);
  }
  expect(
    (await group.getByRole('button').allTextContents()).map((s) =>
      s.trim().replace(/\s+/g, ' ').toLowerCase(),
    ),
  ).toEqual(scales);
  // The local row no longer has a decorative divider. Universe retains its
  // aria-hidden divider; it must not create a keyboard stop or accessible label.
  const divider = bar.locator('.toolbar-divider');
  if (await divider.count()) {
    await expect(divider).toHaveAttribute('aria-hidden', 'true');
    await expect(divider).toHaveText('|');
  } else await expect(bar).toHaveClass(/scene-first-toolbar/);
  const layout = await bar.evaluate((root) => {
    const boxes = Array.from(root.querySelectorAll('button,select'))
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          getComputedStyle(e).visibility !== 'hidden' &&
          r.bottom > 0 &&
          r.top < innerHeight
        );
      })
      .map((e) => {
        const r = e.getBoundingClientRect();
        return {
          text: e.textContent?.trim(),
          x: r.x,
          y: r.y,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
          scroll: e.scrollWidth,
          client: e.clientWidth,
        };
      });
    return {
      width: innerWidth,
      overflow: document.documentElement.scrollWidth > innerWidth,
      boxes,
    };
  });
  expect(layout.overflow).toBe(false);
  for (const a of layout.boxes) {
    expect(a.x, a.text).toBeGreaterThanOrEqual(0);
    expect(a.right, a.text).toBeLessThanOrEqual(width + 1);
    expect(a.height, a.text).toBeGreaterThanOrEqual(phone ? 44 : 36);
    expect(a.scroll, a.text).toBeLessThanOrEqual(a.client + 1);
    for (const b of layout.boxes) {
      if (a === b) continue;
      expect(
        a.right <= b.x + 0.5 ||
          b.right <= a.x + 0.5 ||
          a.bottom <= b.y + 0.5 ||
          b.bottom <= a.y + 0.5,
        `${a.text} overlaps ${b.text}`,
      ).toBe(true);
    }
  }
}
for (const viewport of [
  { width: 1902, height: 1000 },
  { width: 1440, height: 1000 },
  { width: 1100, height: 800 },
  { width: 900, height: 700 },
  { width: 680, height: 800 },
  { width: 390, height: 844 },
  { width: 320, height: 568 },
  { width: 844, height: 390 },
]) {
  test(`@webgl grouped toolbar is bounded and usable at ${viewport.width}x${viewport.height}`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('.solar-scene')).toHaveAttribute(
      'data-draw-calls',
      /[1-9]\d*/,
    );
    await checkBar(page.locator('.explore-hud nav'), viewport.width);
    // In the real second-row responsive toolbar the intentionally open
    // Travel disclosure can cover the separate Show Info target. Finish all
    // original route geometry and hit trials first, then dismiss the actual
    // panel through its native keyboard control before opening another.
    if (viewport.width <= 900) {
      const travel = page
        .locator('.explore-hud nav')
        .getByRole('button', { name: 'Travel', exact: true });
      if (await travel.isVisible()) {
        await expect(travel).toHaveAttribute('aria-expanded', 'true');
        const group = page
          .locator('.explore-hud nav')
          .getByRole('group', { name: 'Travel by scale', exact: true });
        await expect(group).toBeVisible();
        const scene = page.locator('.solar-scene');
        await expect(scene).toHaveAttribute('data-local-travel', 'false');
        const canvas = await scene.locator('canvas').elementHandle();
        const stable = [
          'data-local-camera',
          'data-local-target',
          'data-scale',
          'data-solar-focus',
          'data-destination-anchor',
        ] as const;
        const before = await Promise.all(
          stable.map((name) => scene.getAttribute(name)),
        );
        expect(before.every((value) => value !== null)).toBe(true);
        await travel.focus();
        await expect(travel).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(travel).toHaveAttribute('aria-expanded', 'false');
        await expect(group).toBeHidden();
        await expect(travel).toBeFocused();
        await expect(scene).toHaveAttribute('data-local-travel', 'false');
        expect(
          await Promise.all(stable.map((name) => scene.getAttribute(name))),
        ).toEqual(before);
        expect(
          await canvas!.evaluate(
            (el) => el === document.querySelector('.solar-scene canvas'),
          ),
        ).toBe(true);
      }
    }
    await revealHomeTools(page);
    await expect(
      page.getByRole('group', { name: 'Explorer tools' }),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath('explorer.png') });
    await openUniverseTravel(page);
    await page
      .getByRole('group', { name: 'Travel by scale' })
      .getByRole('button', { name: /^Milky Way$/i })
      .click();
    await expect(page.locator('.solar-scene')).toHaveAttribute(
      'data-galaxy-view',
      'milky-way',
    );
    await checkBar(page.locator('.galaxy-header'), viewport.width);
    const universeHub = page.locator('.galaxy-interface .phone-hub-toggle');
    if (
      (await universeHub.isVisible()) &&
      (await universeHub.getAttribute('aria-expanded')) !== 'true'
    )
      await universeHub.click();
    await expect(
      page.getByRole('group', { name: 'Universe tools' }),
    ).toBeVisible();
    await openUniverseTravel(page);
    await expect(
      page.getByRole('button', {
        name: /^(Earth|Sun|Solar System|Local Neighborhood|Milky Way|Universe)$/i,
      }),
    ).toHaveCount(6);
    await page.screenshot({ path: info.outputPath('universe.png') });
    expect(errors).toEqual([]);
  });
}
