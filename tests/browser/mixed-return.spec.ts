import { test, expect, type Page } from '@playwright/test';

const scene = (p: Page) => p.locator('.solar-scene');
async function atCanvas(p: Page) {
  return p.evaluate(() => {
    const c = document.querySelector('.solar-scene canvas');
    for (let y = 300; y < innerHeight - 80; y += 30) {
      for (let x = 200; x < innerWidth - 100; x += 40) {
        if (
          [-64, -40, 0, 40, 64].every(
            (dx) => document.elementFromPoint(x + dx, y) === c,
          )
        )
          return { x, y };
      }
    }
    throw Error('No unobstructed canvas patch');
  });
}
async function route(p: Page, name: string) {
  const h = (await p.locator('.galaxy-interface').isVisible())
    ? p.locator('.galaxy-interface')
    : p.locator('.explore-hud');
  const toggle = h.getByRole('button', { name: 'Travel', exact: true });
  if (
    (await toggle.isVisible()) &&
    (await toggle.getAttribute('aria-expanded')) !== 'true'
  )
    await toggle.click();
  await h
    .getByRole('group', { name: 'Travel by scale', exact: true })
    .getByRole('button', { name: new RegExp('^' + name + '$', 'i') })
    .click();
}
for (const modality of ['ctrl-wheel', 'touch-end', 'touch-cancel'] as const) {
  test(
    '@webgl mid-handoff ' +
      modality +
      ' can return to catalog with later plain wheel',
    async ({ page, browserName }, info) => {
      test.skip(
        browserName !== 'chromium',
        'Native DevTools touch and unheld-Ctrl wheel are Chromium-specific',
      );
      test.setTimeout(110000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto('/');
      const h = scene(page);
      await expect(h).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
      await page
        .getByRole('combobox', { name: 'Graphics quality' })
        .selectOption('BALANCED');
      await route(page, 'Local Neighborhood');
      await expect(h).toHaveAttribute('data-local-travel', 'false');
      await expect(h).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
      let pt = await atCanvas(page);
      await page.mouse.move(pt.x, pt.y);
      for (
        let i = 0;
        i < 30 && (await h.getAttribute('data-galaxy-active')) !== 'true';
        i++
      ) {
        await page.mouse.wheel(0, 280);
        await page.waitForTimeout(160);
      }
      await expect(h.locator('canvas')).toHaveAttribute(
        'aria-label',
        /3D Universe navigation/,
      );
      const bridge = Number(await h.getAttribute('data-galaxy-bridge'));
      expect(bridge).toBeLessThan(0.85);
      pt = await atCanvas(page);
      const cdp = await page.context().newCDPSession(page);
      if (modality === 'ctrl-wheel') {
        await cdp.send('Input.dispatchMouseEvent', {
          type: 'mouseWheel',
          ...pt,
          deltaX: 0,
          deltaY: -100,
          modifiers: 2,
        });
      } else {
        const touch = (
          type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
          ds: number[],
        ) =>
          cdp.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: ds.map((dx, index) => ({
              x: pt.x + dx,
              y: pt.y,
              id: index + 1,
              radiusX: 3,
              radiusY: 3,
              force: 1,
            })),
          });
        await touch('touchStart', [-40, 40]);
        await touch('touchMove', [-51, 51]);
        await touch('touchMove', [-64, 64]);
        await touch(modality === 'touch-end' ? 'touchEnd' : 'touchCancel', []);
      }
      await cdp.detach();
      await page.mouse.move(pt.x, pt.y);
      for (
        let i = 0;
        i < 24 && (await h.getAttribute('data-galaxy-active')) === 'true';
        i++
      ) {
        await page.mouse.wheel(0, -290);
        await page.waitForTimeout(140);
      }
      await expect(h).toHaveAttribute('data-galaxy-active', 'false', {
        timeout: 3000,
      });
      await expect(h).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
      await expect(h.locator('canvas')).toHaveAttribute(
        'aria-label',
        'Solar System 3D navigation',
      );
      const usable = await h.evaluate((e) => {
        return Array.from(
          e.querySelectorAll<HTMLButtonElement>(
            '.stellar-label-layer button[data-stellar-id]',
          ),
        ).filter((b) => {
          const r = b.getBoundingClientRect();
          return (
            r.width &&
            r.height &&
            document
              .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
              ?.closest('button') === b
          );
        }).length;
      });
      expect(
        usable,
        'real selectable foreground stars, not just a Local HUD',
      ).toBeGreaterThan(0);
      expect(await page.evaluate(() => visualViewport?.scale ?? 1)).toBe(1);
      await info.attach('mixed-return', {
        body: JSON.stringify({ modality, bridge, usable }),
        contentType: 'application/json',
      });
    },
  );
}
