import { expect, test, type Locator } from '@playwright/test';
const scales = [
  'earth',
  'sun',
  'solar system',
  'local neighborhood',
  'milky way',
  'universe',
];
async function checkBar(bar: Locator, width: number) {
  const group = bar.getByRole('group', {
    name: 'Travel by scale',
    exact: true,
  });
  expect(
    (await group.getByRole('button').allTextContents()).map((s) =>
      s.trim().replace(/\s+/g, ' ').toLowerCase(),
    ),
  ).toEqual(scales);
  await expect(bar.locator('.toolbar-divider')).toHaveAttribute(
    'aria-hidden',
    'true',
  );
  await expect(bar.locator('.toolbar-divider')).toHaveText('|');
  const layout = await bar.evaluate((root) => {
    const boxes = Array.from(root.querySelectorAll('button,select')).map(
      (e) => {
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
      },
    );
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
    expect(a.height, a.text).toBeGreaterThanOrEqual(width <= 680 ? 44 : 36);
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
    await expect(
      page.getByRole('group', { name: 'Explorer tools' }),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath('explorer.png') });
    await page
      .getByRole('group', { name: 'Travel by scale' })
      .getByRole('button', { name: /^Milky Way$/i })
      .click();
    await expect(page.locator('.solar-scene')).toHaveAttribute(
      'data-galaxy-view',
      'milky-way',
    );
    await checkBar(page.locator('.galaxy-header'), viewport.width);
    await expect(
      page.getByRole('group', { name: 'Universe tools' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', {
        name: /^(Earth|Sun|Solar System|Local Neighborhood|Milky Way|Universe)$/i,
      }),
    ).toHaveCount(6);
    await page.screenshot({ path: info.outputPath('universe.png') });
    expect(errors).toEqual([]);
  });
}
