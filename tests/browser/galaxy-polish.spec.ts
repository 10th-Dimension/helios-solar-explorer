import { openUniverseControls, openUniverseTravel } from './universe-science';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { galaxyCatalog } from '../../app/galaxies';

const output = '.sites-runtime/galaxy-polish';
const tag = process.env.GALAXY_POLISH_TAG ?? 'current';
const scene = (p: Page) => p.locator('.solar-scene');
async function arrived(p: Page, id: string) {
  await expect(scene(p)).toHaveAttribute('data-galaxy-view', id);
  await expect(scene(p)).toHaveAttribute('data-galaxy-target', '');
}
async function visit(p: Page, id: string) {
  const g = galaxyCatalog.find((g) => g.id === id)!;
  await p.getByRole('button', { name: /^Destinations \d+$/ }).click();
  await p.getByLabel('Search Universe destinations').fill(g.name);
  await p.getByRole('button', { name: 'Visit ' + g.name, exact: true }).click();
  await arrived(p, id);
}
const legacyQuality = { BALANCED: 'ECONOMY', ULTRA: 'DETAIL' } as const;
async function detail(p: Page, setting: keyof typeof legacyQuality) {
  await p
    .getByRole('combobox', { name: 'Graphics quality' })
    .selectOption(setting);
  await expect(scene(p)).toHaveAttribute(
    'data-galaxy-quality',
    legacyQuality[setting],
  );
}
async function radius(p: Page, value: number) {
  const current = Number(await scene(p).getAttribute('data-galaxy-radius'));
  await p.locator('canvas').evaluate(
    (el, delta) =>
      el.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: delta,
          clientX: 640,
          clientY: 400,
          bubbles: true,
          cancelable: true,
        }),
      ),
    Math.log(value / current) / 0.0018,
  );
  await expect
    .poll(async () =>
      Math.abs(
        Number(await scene(p).getAttribute('data-galaxy-radius')) - value,
      ),
    )
    .toBeLessThan(0.035);
  await p.waitForTimeout(180);
}
for (const dpr of [1, 2])
  for (const graphics of ['BALANCED', 'ULTRA'] as const) {
    test(`@webgl galaxy polish full app DPR${dpr} ${graphics} retains morphologies and continuous zoom`, async ({
      browser,
      baseURL,
    }) => {
      test.setTimeout(180000);
      mkdirSync(output, { recursive: true });
      const context = await browser.newContext({
        baseURL,
        viewport: { width: 1280, height: 900 },
        deviceScaleFactor: dpr,
        reducedMotion: 'reduce',
      });
      const p = await context.newPage(),
        errors: string[] = [],
        records: object[] = [];
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('console', (m) => {
        if (
          m.type() === 'error' &&
          !(
            m.location().url.endsWith('/favicon.ico') &&
            m.text().includes('404')
          )
        )
          errors.push(m.text());
      });
      try {
        await p.goto('/');
        await expect(scene(p)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
        await p
          .getByRole('combobox', { name: 'Graphics quality' })
          .selectOption(graphics);
        await openUniverseTravel(p);
        await p
          .locator('.scale-route-controls')
          .getByRole('button', { name: /^Milky Way$/i })
          .click();
        await arrived(p, 'milky-way');
        let currentGraphics: keyof typeof legacyQuality = graphics;
        await expect(scene(p)).toHaveAttribute(
          'data-galaxy-quality',
          legacyQuality[graphics],
        );
        const capture = async (id: string, label: string) => {
          const data = await scene(p).evaluate((el) => {
            const canvas = el.querySelector('canvas')!,
              gl = canvas.getContext('webgl2')!;
            return {
              camera: (el as HTMLElement).dataset.galaxyCamera,
              radius: (el as HTMLElement).dataset.galaxyRadius,
              quality: (el as HTMLElement).dataset.galaxyQuality,
              models: (el as HTMLElement).dataset.galaxyDetailedModels,
              ratio: canvas.width / canvas.getBoundingClientRect().width,
              error: gl.getError(),
            };
          });
          expect(data.error).toBe(0);
          expect(Number(data.models)).toBeLessThanOrEqual(4);
          expect(data.ratio).toBeCloseTo(
            currentGraphics === 'BALANCED'
              ? 1
              : Math.min(Math.max(dpr, 1.75), 2),
            2,
          );
          await expect(p.locator('canvas')).toHaveCount(1);
          records.push({ id, label, dpr, graphics: currentGraphics, ...data });
          await p.screenshot({
            path: `${output}/${tag}-app-${id}-dpr${dpr}-${graphics.toLowerCase()}-${label}.png`,
            scale: 'css',
            style: '.galaxy-interface{visibility:hidden !important}',
          });
        };
        await visit(p, 'm31');
        for (const quality of ['BALANCED', 'ULTRA'] as const) {
          currentGraphics = quality;
          await detail(p, quality);
          await p
            .getByRole('button', { name: 'Recenter', exact: true })
            .click();
          await p.waitForTimeout(250);
          await capture('m31', quality.toLowerCase() + '-normal');
          for (const r of [48, 54, 59.9, 60.1, 65]) {
            await radius(p, r);
            await capture('m31', quality.toLowerCase() + '-r' + r);
          }
        }
        currentGraphics = graphics;
        await detail(p, graphics);
        for (const id of ['m87', 'm104', 'm82', 'cartwheel', 'antennae']) {
          await visit(p, id);
          await capture(id, 'normal');
          await p.mouse.move(900, 400);
          await p.mouse.down();
          await p.mouse.move(1000, 445, { steps: 12 });
          await p.mouse.up();
          await p.waitForTimeout(200);
          await capture(id, 'orbit');
        }
        await openUniverseControls(p);
        await p
          .getByRole('button', { name: /Wider view/, exact: true })
          .click();
        await arrived(p, 'atlas');
        await openUniverseTravel(p);
        await p
          .locator('.scale-route-controls')
          .getByRole('button', { name: /^Solar System$/i })
          .click();
        await expect(p.locator('.galaxy-interface')).toHaveCount(0);
        await expect(
          p.getByRole('combobox', { name: 'Graphics quality' }),
        ).toHaveValue(graphics);
        await expect(p.locator('canvas')).toHaveCount(1);
        expect(errors).toEqual([]);
        writeFileSync(
          `${output}/${tag}-app-dpr${dpr}-${graphics.toLowerCase()}-report.json`,
          JSON.stringify(records, null, 2),
        );
        console.log(
          'GALAXY_POLISH_APP',
          JSON.stringify({
            tag,
            dpr,
            graphics,
            captures: records.length,
            errors,
          }),
        );
      } finally {
        await context.close();
      }
    });
  }

test('@webgl galaxy polish Atlas remains readable on desktop and compact DPR1/2 screens', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(180000);
  mkdirSync(output, { recursive: true });
  for (const view of [
    { name: 'desktop', width: 1280, height: 900, dpr: 1, graphics: 'ULTRA' },
    {
      name: 'compact-dpr1',
      width: 390,
      height: 844,
      dpr: 1,
      graphics: 'BALANCED',
    },
    {
      name: 'compact-dpr2',
      width: 390,
      height: 844,
      dpr: 2,
      graphics: 'BALANCED',
    },
  ]) {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: view.width, height: view.height },
      deviceScaleFactor: view.dpr,
      reducedMotion: 'reduce',
    });
    const p = await context.newPage(),
      errors: string[] = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (
        m.type() === 'error' &&
        !(m.location().url.endsWith('/favicon.ico') && m.text().includes('404'))
      )
        errors.push(m.text());
    });
    try {
      await p.goto('/');
      await expect(scene(p)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
      const phoneHub = p.locator('.explore-hud .phone-hub-toggle');
      if (view.width <= 550) await expect(phoneHub).toBeVisible();
      if (await phoneHub.isVisible()) {
        if ((await phoneHub.getAttribute('aria-expanded')) !== 'true')
          await phoneHub.click();
        await expect(phoneHub).toHaveAttribute('aria-expanded', 'true');
        await expect(p.locator('#local-tools')).toBeVisible();
      }
      const quality = p.getByRole('combobox', { name: 'Graphics quality' });
      await expect(quality).toBeVisible();
      await quality.selectOption(view.graphics);
      await expect(quality).toHaveValue(view.graphics);
      await openUniverseTravel(p);
      await p
        .locator('.scale-route-controls')
        .getByRole('button', { name: /^Milky Way$/i })
        .click();
      await arrived(p, 'milky-way');
      await expect(scene(p)).toHaveAttribute(
        'data-galaxy-quality',
        view.graphics === 'ULTRA' ? 'DETAIL' : 'ECONOMY',
      );
      await openUniverseControls(p);
      await p.getByRole('button', { name: /Wider view/, exact: true }).click();
      await arrived(p, 'atlas');
      // The real compact Wider View action may leave the tools open. Capture
      // the Atlas itself with those temporary tools closed (desktop untouched).
      const atlasHub = p.locator('.galaxy-header .phone-hub-toggle');
      if (view.width <= 550) await expect(atlasHub).toBeVisible();
      if (await atlasHub.isVisible()) {
        if ((await atlasHub.getAttribute('aria-expanded')) === 'true')
          await atlasHub.click();
        await expect(atlasHub).toHaveAttribute('aria-expanded', 'false');
        await expect(p.locator('#atlas-tools')).toBeHidden();
      }
      await arrived(p, 'atlas');
      await expect(p.locator('canvas')).toHaveCount(1);
      await p.waitForTimeout(250);
      await p.screenshot({
        path: `${output}/${tag}-atlas-${view.name}.png`,
        scale: 'css',
      });
      await p.screenshot({
        path: `${output}/${tag}-atlas-${view.name}-canvas.png`,
        scale: 'css',
        style: '.galaxy-interface{visibility:hidden !important}',
      });
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect(
        await p
          .locator('canvas')
          .evaluate((c) =>
            (c as HTMLCanvasElement).getContext('webgl2')!.getError(),
          ),
      ).toBe(0);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  }
});
