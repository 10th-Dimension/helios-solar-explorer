import { expect, test } from '@playwright/test';
import { revealHomeTools } from './universe-science';

// The owner preview adds a floating bottom-right control outside the app. Its
// visible bounds were about 141 x 40 at an 18px margin on XPS. Simulate only
// that footprint, not the external widget, to keep the regression portable.
for (const [width, height] of [
  [1536, 735],
  [683, 640],
  [390, 844],
  [320, 568],
]) {
  test(`@webgl all Solar rail targets clear the corner at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const scene = page.locator('.solar-scene');
    await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
    const worlds = page.getByRole('button', {
      name: 'WORLDS',
      exact: true,
      includeHidden: true,
    });
    const hub = page.locator('.explore-hud .phone-hub-toggle');
    if (!(await worlds.isVisible())) {
      if (await hub.isVisible()) await revealHomeTools(page);
      else await page.locator('.scene-science-controls > summary').click();
    }
    await expect(worlds).toBeVisible();
    await expect(worlds).toHaveAttribute('aria-expanded', 'false');
    await worlds.click();
    // On compact layouts the real rail action closes All Controls. The
    // same trigger retains its expanded state while its owning menu is hidden.
    await expect(worlds).toHaveAttribute('aria-expanded', 'true');
    if (await hub.isVisible()) {
      await expect(hub).toHaveAttribute('aria-expanded', 'false');
      await expect(worlds).toBeHidden();
    }
    const rail = page.locator('#solar-world-rail');
    await expect(rail).toBeVisible();
    await expect(rail.locator('.rail-worlds button')).toHaveCount(9);
    await page.evaluate(() => {
      const guard = document.createElement('div');
      guard.setAttribute('data-test-corner', '');
      guard.style.cssText =
        'position:fixed;right:16px;bottom:16px;width:144px;height:42px;z-index:2147483647';
      document.body.append(guard);
    });
    const missed = () =>
      rail.locator('button').evaluateAll((buttons) => {
        const corner = document
          .querySelector('[data-test-corner]')!
          .getBoundingClientRect();
        return buttons
          .filter((button) => {
            const r = button.getBoundingClientRect();
            const hit = document.elementFromPoint(
              r.left + r.width / 2,
              r.top + r.height / 2,
            );
            return (
              r.left < 0 ||
              r.right > window.innerWidth ||
              r.top < 0 ||
              r.bottom > window.innerHeight + 1 ||
              !button.contains(hit) ||
              (r.left < corner.right &&
                r.right > corner.left &&
                r.top < corner.bottom &&
                r.bottom > corner.top)
            );
          })
          .map((button) => button.getAttribute('aria-label'));
      });
    await expect.poll(missed).toEqual([]);
    const neptune = await rail
      .getByRole('button', { name: 'Travel to Neptune' })
      .boundingBox();
    expect(neptune).not.toBeNull();
    // Deliberately a single physical center click; no auto-retry or edge click.
    await page.mouse.click(
      neptune!.x + neptune!.width / 2,
      neptune!.y + neptune!.height / 2,
    );
    await expect(scene).toHaveAttribute('data-solar-focus', 'neptune');
    await expect(scene).toHaveAttribute('data-local-travel', 'false');
  });
}
