import { test, expect } from '@playwright/test';
for (const width of [1440, 390])
  test(
    'Earth and Sun interiors, layer controls, and Home reset at ' + width,
    async ({ page }) => {
      const errors: string[] = [],
        bad: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('response', (r) => {
        if (r.status() >= 400 && new URL(r.url()).pathname != '/favicon.ico')
          bad.push(r.status() + ' ' + r.url());
      });
      await page.setViewportSize({ width, height: width === 390 ? 844 : 980 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      expect((await page.goto('/'))?.status()).toBe(200);
      const s = page.locator('.solar-scene'),
        canvas = s.locator('canvas');
      await expect(s).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
      const handle = await canvas.elementHandle();
      expect(handle).toBeTruthy();
      for (const [body, model] of [
        ['Earth', 'VOLUMETRIC_QUARTER_CUT'],
        ['Sun', 'STELLAR_PLASMA'],
      ]) {
        const travel = page.getByRole('button', {
          name: 'Travel',
          exact: true,
        });
        if (
          (await travel.isVisible()) &&
          (await travel.getAttribute('aria-expanded')) !== 'true'
        )
          await travel.click();
        await page
          .getByRole('group', { name: 'Travel by scale' })
          .getByRole('button', { name: new RegExp('^' + body + '$', 'i') })
          .click();
        await expect(s).toHaveAttribute('data-solar-focus', body.toLowerCase());
        await expect(s).toHaveAttribute('data-local-travel', 'false');
        const disclosure = page.locator('details.scene-science-controls');
        if (!(await disclosure.evaluate((el: HTMLDetailsElement) => el.open))) {
          const info = page.locator('.explore-hud .phone-info-toggle');
          if (await info.isVisible()) {
            await info.click();
            await expect(info).toHaveAttribute('aria-expanded', 'true');
          } else await disclosure.locator('summary').click();
        }
        const dock = page.getByRole('region', {
          name: body + ' exploration controls',
        });
        await expect(dock).toBeVisible();
        await dock.getByRole('button', { name: /^INTERIOR/ }).click();
        await expect(s).toHaveAttribute('data-interior-model', model);
        const inspector = page.locator('.interior-inspector');
        await expect(inspector).toBeVisible();
        const layers = inspector.locator('.interior-layer-buttons button');
        expect(await layers.count()).toBeGreaterThan(1);
        await layers.first().click();
        await expect(layers.first()).toHaveAttribute('aria-pressed', 'true');
        await inspector
          .getByRole('button', { name: 'RESTORE EXTERIOR', exact: true })
          .click();
        await expect(inspector).toHaveCount(0);
        await expect(s).toHaveAttribute('data-interior-model', 'NONE');
        const hub = page.locator('.explore-hud .phone-hub-toggle');
        if (
          (await hub.isVisible()) &&
          (await hub.getAttribute('aria-expanded')) !== 'true'
        ) {
          await hub.click();
          await expect(hub).toHaveAttribute('aria-expanded', 'true');
        }
        await page.locator('.brand:visible').click();
        await expect(s).toHaveAttribute('data-solar-focus', '');
        await expect(s).toHaveAttribute('data-local-travel', 'false');
        await expect(s).toHaveAttribute('data-scale', 'SYSTEM');
        await expect(page.locator('.explore-location strong')).toHaveText(
          'Home [Our Sun]',
        );
        expect(
          await handle!.evaluate(
            (el) =>
              el === document.querySelector('.solar-scene canvas') &&
              el.isConnected,
          ),
        ).toBe(true);
        await expect(canvas).toHaveCount(1);
      }
      expect(errors).toEqual([]);
      expect(bad).toEqual([]);
    },
  );
