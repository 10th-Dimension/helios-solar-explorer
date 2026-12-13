import { expect, test, type Page } from '@playwright/test';

const scene = '.solar-scene';
async function localMap(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const host = page.locator(scene);
  await expect(host).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  const travel = page.getByRole('button', { name: 'Travel', exact: true });
  if (
    (await travel.isVisible()) &&
    (await travel.getAttribute('aria-expanded')) !== 'true'
  )
    await travel.click();
  await page.getByRole('button', { name: /^Local Neighborhood$/i }).click();
  await expect(host).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  await expect(host).toHaveAttribute('data-local-travel', 'false');
  return host;
}

async function visibleTargets(page: Page) {
  const map = page.locator('.stellar-label-layer');
  await expect(
    map.locator('button[data-stellar-id]:visible').first(),
  ).toBeVisible();
  return map.evaluate((el) => {
    const bounds = el.getBoundingClientRect();
    return Array.from(
      el.querySelectorAll<HTMLButtonElement>('button[data-stellar-id]'),
    ).flatMap((b) => {
      const id = b.dataset.stellarId!,
        label = b.getBoundingClientRect();
      if (!label.width || id === 'sol') return [];
      const line = el.querySelector<SVGLineElement>(
        'line[data-stellar-id="' + id + '"]',
      )!;
      const x = bounds.left + line.x1.baseVal.value,
        y = bounds.top + line.y1.baseVal.value;
      const lx = label.left + label.width / 2,
        ly = label.top + label.height / 2;
      if (
        !document.elementFromPoint(x, y)?.matches('canvas') ||
        document.elementFromPoint(lx, ly) !== b
      )
        return [];
      return [{ id, x, y, lx, ly }];
    });
  });
}

for (const gesture of ['mesh', 'label', 'keyboard'] as const) {
  test(
    '@webgl neighborhood star travels immediately using ' + gesture,
    async ({ page }) => {
      const host = await localMap(page);
      await expect
        .poll(async () => (await visibleTargets(page)).length)
        .toBeGreaterThan(0);
      const targets = await visibleTargets(page);
      // Avoid projected binary-star overlap when independently checking mesh identity.
      const t = targets.find((a) =>
        targets.every(
          (b) => a.id === b.id || Math.hypot(a.x - b.x, a.y - b.y) > 25,
        ),
      );
      expect(t, 'visible and distinguishable destination').toBeDefined();
      const star = t!;
      const button = page.locator(
        '.stellar-label-layer button[data-stellar-id="' + star.id + '"]',
      );
      if (gesture === 'mesh') await page.mouse.click(star.x, star.y);
      else if (gesture === 'label') {
        // A drag on a label that comes all the way back to its starting position
        // still isn't a click, even when the browser dispatches a native click.
        await page.mouse.move(star.lx, star.ly);
        await page.mouse.down();
        await page.mouse.move(star.lx + 35, star.ly, { steps: 4 });
        await page.mouse.move(star.lx, star.ly, { steps: 4 });
        await page.mouse.up();
        await expect(host).toHaveAttribute('data-destination-anchor', '');
        await expect(host).toHaveAttribute('data-local-travel', 'false');
        await button.click();
      } else {
        await button.focus();
        await page.keyboard.press('Enter');
      }
      await expect(host).toHaveAttribute('data-destination-anchor', star.id);
      await expect(host).toHaveAttribute('data-scale', 'STELLAR_SYSTEM');
      await expect(host).toHaveAttribute('data-local-travel', 'false');
    },
  );
}
