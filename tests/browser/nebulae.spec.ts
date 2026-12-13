import {
  openScience,
  openUniverseControls,
  openUniverseTravel,
} from './universe-science';
import { test, expect, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import {
  galaxyCatalog,
  galaxyById,
  destinationDistanceLabel,
  type GalaxyRecord,
} from '../../app/galaxies';
import { nebulaHostAnchor, nebulaRadius } from '../../app/nebulaScale';
const nebulae = galaxyCatalog.filter((g) => g.kind === 'nebula');
const scene = (page: Page) => page.locator('.solar-scene');
async function arrived(page: Page, id: string) {
  await expect(scene(page)).toHaveAttribute('data-galaxy-view', id);
  await expect(scene(page)).toHaveAttribute('data-galaxy-target', '');
  await expect(page.locator('.galaxy-status')).toContainText('Exploring');
}
async function ready(page: Page, reduced = true) {
  await page.emulateMedia({
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  await page.goto('/');
  await expect(scene(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Milky Way$/i })
    .click();
  await arrived(page, 'milky-way');
}
async function visit(page: Page, record: GalaxyRecord, wait = true) {
  await page
    .getByRole('button', { name: /^Destinations \d+$/, exact: true })
    .click();
  await page.getByLabel('Search Universe destinations').fill(record.name);
  await page
    .getByRole('button', { name: 'Visit ' + record.name, exact: true })
    .click();
  if (wait) await arrived(page, record.id);
}
async function bounded(page: Page) {
  const camera = (await scene(page).getAttribute('data-galaxy-camera'))!
    .split(',')
    .map(Number);
  expect(camera.every(Number.isFinite)).toBe(true);
  expect(
    Number(await scene(page).getAttribute('data-galaxy-detailed-models')),
  ).toBeLessThanOrEqual(4);
  const nebulaModels = await scene(page).getAttribute(
    'data-galaxy-nebula-models',
  );
  expect(nebulaModels).not.toBeNull();
  expect(Number(nebulaModels)).toBeLessThanOrEqual(2);
}

test('@webgl nebula Orion approach, cancel, repeat, camera controls and saved return', async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await ready(page, false);
  const canvas = scene(page).locator('canvas');
  await canvas.evaluate((el) => el.setAttribute('data-nebula-original', 'yes'));
  const orion = galaxyById('orion-nebula')!;
  const before = await scene(page).getAttribute('data-galaxy-camera');
  await visit(page, orion, false);
  await expect(
    page.getByRole('button', { name: 'Cancel travel', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Cancel travel', exact: true })
    .click();
  await arrived(page, 'milky-way');
  expect(await scene(page).getAttribute('data-galaxy-camera')).toBe(before);
  await visit(page, orion);
  await bounded(page);
  await expect(canvas).toHaveAttribute('data-nebula-original', 'yes');
  const initial = await scene(page).getAttribute('data-galaxy-camera');
  await page
    .getByRole('button', { name: 'Approach destination', exact: true })
    .click();
  await expect(scene(page)).not.toHaveAttribute('data-galaxy-camera', initial!);
  await page.getByRole('button', { name: 'Recenter', exact: true }).click();
  await arrived(page, orion.id);
  await canvas.focus();
  const front = await scene(page).getAttribute('data-galaxy-camera');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(1400);
  await page.keyboard.up('ArrowRight');
  await expect(scene(page)).not.toHaveAttribute('data-galaxy-camera', front!);
  await bounded(page);
  await openScience(page);
  await page
    .getByRole('button', { name: 'Earth direction', exact: true })
    .click();
  await arrived(page, orion.id);
  await openScience(page);
  await page.getByRole('button', { name: 'Host galaxy', exact: true }).click();
  await arrived(page, 'milky-way');
  await page
    .getByRole('button', { name: /Back$/, exact: true })
    .first()
    .click();
  await arrived(page, orion.id);
  await openUniverseTravel(page);
  await page
    .locator('.galaxy-header')
    .getByRole('button', { name: 'Return to saved view', exact: true })
    .click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await expect(canvas).toHaveAttribute('data-nebula-original', 'yes');
  expect(errors).toEqual([]);
});

test('@webgl nebula six sourced destinations, physical model, cache and reference photos', async ({
  page,
}) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await ready(page);
  expect(nebulae).toHaveLength(6);
  for (const record of nebulae) {
    await visit(page, record);
    await bounded(page);
    await expect(page.locator('.galaxy-context')).toContainText(
      destinationDistanceLabel(record),
    );
    await expect(scene(page)).toHaveAttribute(
      'data-galaxy-nucleus-visibility',
      '0.00000',
    );
    await page.screenshot({
      path: '.sites-runtime/nebula-' + record.id + '-front.png',
    });
    await openScience(page);
    await page
      .getByRole('button', { name: 'Science & sources', exact: true })
      .click();
    const dialog = page.getByRole('dialog', {
      name: 'Universe science and sources',
    });
    await expect(dialog).toContainText(record.name);
    await expect(dialog).toContainText(/inferred|interpretation/i);
    await expect(dialog).toContainText(/not an observed|not a measured/i);
    await expect(dialog).toContainText(/credit/i);
    await expect(
      dialog.getByRole('link', { name: 'Image-use policy', exact: true }),
    ).toHaveAttribute('href', /^https:\/\//);
    const referenceImage = dialog.locator('.nebula-reference-figure img');
    await referenceImage.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        referenceImage.evaluate(
          (e) =>
            (e as HTMLImageElement).complete &&
            (e as HTMLImageElement).naturalWidth > 100,
        ),
      )
      .toBe(true);
    await expect(dialog).not.toContainText('NaN');
    await expect(
      dialog.getByRole('link', {
        name: 'Distance / research source',
        exact: true,
      }),
    ).toHaveAttribute('href', record.distanceSource);
    await page.keyboard.press('Escape');
    const center = nebulaHostAnchor(
      record,
      galaxyById(record.parent!)!,
    ).toArray();
    const direction = async () => {
      const position = (await scene(page).getAttribute('data-galaxy-camera'))!
        .split(',')
        .map(Number);
      const vector = position.map((v, i) => v - center[i]);
      const length = Math.hypot(...vector);
      return vector.map((v) => v / length);
    };
    const reference = await direction();
    // OrbitControls uses the camera's local north. A half-height drag is pi radians.
    await page.mouse.move(1120, 300);
    await page.mouse.down();
    await page.mouse.move(620, 300, { steps: 30 });
    await page.mouse.up();
    await expect
      .poll(async () =>
        (await direction()).reduce((sum, v, i) => sum + v * reference[i], 0),
      )
      .toBeLessThan(-0.9);
    await page.screenshot({
      path: '.sites-runtime/nebula-' + record.id + '-rear.png',
    });
    await bounded(page);
    await openUniverseControls(page);
    await page.getByRole('button', { name: /Wider view/, exact: true }).click();
    await arrived(page, record.parent!);
  }
  expect(errors).toEqual([]);
});

test('@webgl nebula mobile category, source scrolling and host routes', async ({
  page,
}) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);
  await page
    .getByRole('button', { name: /^Destinations \d+$/, exact: true })
    .click();
  await page.getByRole('button', { name: 'Nebulae (6)', exact: true }).click();
  await expect(page.locator('.galaxy-destination-list button')).toHaveCount(6);
  await page
    .getByRole('button', { name: 'Close destinations', exact: true })
    .click();
  for (const record of nebulae) {
    await visit(page, record);
    await bounded(page);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    await openScience(page);
    await page
      .getByRole('button', { name: 'Science & sources', exact: true })
      .click();
    const dialog = page.getByRole('dialog', {
      name: 'Universe science and sources',
    });
    await expect(dialog).toContainText(record.name);
    await dialog
      .getByRole('link', { name: 'Distance / research source', exact: true })
      .scrollIntoViewIfNeeded();
    await page.keyboard.press('Escape');
    await openUniverseControls(page);
    await page.getByRole('button', { name: /Wider view/, exact: true }).click();
    await arrived(page, record.parent!);
  }
  await visit(page, nebulae[0]);
  for (const size of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(size);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    ).toBe(false);
    await page.screenshot({
      path:
        '.sites-runtime/nebula-responsive-' +
        size.width +
        'x' +
        size.height +
        '.png',
    });
  }
});

test('nebula evidence and references remain accessible without WebGL', async ({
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
  await openUniverseTravel(page);
  await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
  for (const record of nebulae) {
    await visit(page, record, false);
    const heading = page.locator('.galaxy-context h1');
    await expect(heading).toHaveAccessibleName(record.name);
    await expect(heading.locator('.destination-name')).toHaveText(record.name);
    await openScience(page);
    await page
      .getByRole('button', { name: 'Science & sources', exact: true })
      .click();
    await expect(page.getByRole('dialog')).toContainText(
      /inferred|interpretation/i,
    );
    await expect(page.getByRole('dialog')).toContainText(record.name);
    await page.keyboard.press('Escape');
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
});

for (const record of nebulae) {
  test(
    '@webgl nebula invariant-scale approach and exit ' + record.id,
    async ({ page }) => {
      test.setTimeout(120000);
      await ready(page, false);
      await visit(page, galaxyById(record.parent!)!);
      const clock = await page.evaluateHandle(() => {
        const original = performance.now.bind(performance);
        const raf = window.requestAnimationFrame.bind(window);
        const clock = { now: original(), original, raf };
        window.requestAnimationFrame = (callback) =>
          raf(() => callback(clock.now));
        Object.defineProperty(performance, 'now', {
          configurable: true,
          value: () => clock.now,
        });
        return clock;
      });
      await visit(page, record, false);
      await expect(scene(page)).toHaveAttribute(
        'data-galaxy-target',
        record.id,
      );
      // Capture the committed frame directly: Playwright's screenshot animation
      // settling can wait indefinitely against the deliberately frozen RAF clock.
      const capture = await page.context().newCDPSession(page);
      const frame = async (path: string) => {
        const shot = await capture.send('Page.captureScreenshot', {
          format: 'png',
          fromSurface: true,
        });
        writeFileSync(path, Buffer.from(shot.data, 'base64'));
      };
      let bounds = '';
      for (let step = 0; step <= 20; step++) {
        await clock.evaluate(async (c) => {
          c.now += 120;
          await new Promise<void>((resolve) =>
            c.raf(() => c.raf(() => resolve())),
          );
        });
        const physical = await scene(page).getAttribute(
          'data-galaxy-nebula-physical-bounds',
        );
        const item = (physical ?? '')
          .split(',')
          .find((v) => v.startsWith(record.id + ':'));
        expect(
          item,
          'Render geometry must expose real invariant physical bounds',
        ).toBeTruthy();
        if (!bounds) {
          bounds = item!;
          expect(
            Math.abs(
              Number(item!.split(':')[1]) -
                nebulaRadius(record, galaxyById(record.parent!)!),
            ),
          ).toBeLessThan(1e-11);
        } else expect(item).toBe(bounds);
        await bounded(page);
        if ([0, 5, 10, 15, 20].includes(step))
          await frame(
            '.sites-runtime/nebula-transition-' +
              record.id +
              '-in-' +
              step +
              '.png',
          );
      }
      await arrived(page, record.id);
      await openUniverseControls(page);
      await page
        .getByRole('button', { name: /Wider view/, exact: true })
        .click();
      await expect(scene(page)).toHaveAttribute(
        'data-galaxy-target',
        record.parent!,
      );
      for (let step = 0; step <= 20; step++) {
        await clock.evaluate(async (c) => {
          c.now += 120;
          await new Promise<void>((resolve) =>
            c.raf(() => c.raf(() => resolve())),
          );
        });
        const physical = await scene(page).getAttribute(
          'data-galaxy-nebula-physical-bounds',
        );
        expect(
          (physical ?? '')
            .split(',')
            .find((v) => v.startsWith(record.id + ':')),
        ).toBe(bounds);
        await bounded(page);
        if ([0, 5, 10, 15, 20].includes(step))
          await frame(
            '.sites-runtime/nebula-transition-' +
              record.id +
              '-out-' +
              step +
              '.png',
          );
      }
      await arrived(page, record.parent!);
      await capture.detach();
      await clock.evaluate((c) => {
        window.requestAnimationFrame = c.raf;
        Object.defineProperty(performance, 'now', {
          configurable: true,
          value: c.original,
        });
      });
    },
  );
}

test('@webgl nebula and host controls stay separate and hit-testable on small screens', async ({
  page,
}) => {
  test.setTimeout(180000);
  await ready(page);
  for (const size of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    for (const id of ['orion-nebula', 'milky-way', 'lmc'] as const) {
      await visit(page, galaxyById(id)!);
      for (const expanded of [false, true]) {
        const toggle = page.locator('.galaxy-context-toggle');
        if (
          (await toggle.isVisible()) &&
          (await toggle.getAttribute('aria-expanded')) !== String(expanded)
        )
          await toggle.click();
        console.log(
          'LAYOUT METRICS',
          id,
          size,
          expanded,
          await page.evaluate(() =>
            Object.fromEntries(
              ['context', 'navigation', 'header', 'status', 'disclosure'].map(
                (name) => {
                  const e = document.querySelector('.galaxy-' + name)!;
                  const r = e.getBoundingClientRect();
                  return [
                    name,
                    {
                      top: r.top,
                      bottom: r.bottom,
                      left: r.left,
                      right: r.right,
                      display: getComputedStyle(e).display,
                    },
                  ];
                },
              ),
            ),
          ),
        );
        await expect
          .poll(() =>
            page.evaluate(() => {
              const card = document
                .querySelector('.galaxy-context')!
                .getBoundingClientRect();
              const nav = document
                .querySelector('.galaxy-navigation')!
                .getBoundingClientRect();
              const header = document
                .querySelector('.galaxy-header')!
                .getBoundingClientRect();
              const status = document
                .querySelector('.galaxy-status')!
                .getBoundingClientRect();
              const footer = document
                .querySelector('.galaxy-disclosure')!
                .getBoundingClientRect();
              const overlap =
                Math.max(
                  0,
                  Math.min(card.right, nav.right) -
                    Math.max(card.left, nav.left),
                ) *
                Math.max(
                  0,
                  Math.min(card.bottom, nav.bottom) -
                    Math.max(card.top, nav.top),
                );
              return (
                overlap === 0 &&
                card.top >= header.bottom + 7 &&
                card.top >= status.bottom + 6 &&
                nav.bottom <= footer.top - 7
              );
            }),
          )
          .toBe(true);
        for (const button of await page
          .locator('.galaxy-navigation button')
          .all()) {
          await expect(button).toBeVisible();
          expect(
            await button.evaluate((e) => {
              const r = e.getBoundingClientRect();
              return (
                document
                  .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
                  ?.closest('button') === e
              );
            }),
          ).toBe(true);
        }
        for (const button of await page
          .locator('.galaxy-context-actions button')
          .all()) {
          if (!expanded) {
            await expect(button).toBeHidden();
            continue;
          }
          await expect(button).toBeVisible();
          await button.scrollIntoViewIfNeeded();
          expect(
            await button.evaluate((e) => {
              const r = e.getBoundingClientRect();
              return (
                document
                  .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
                  ?.closest('button') === e
              );
            }),
          ).toBe(true);
        }
        await page.screenshot({
          path:
            '.sites-runtime/nebula-layout-' +
            id +
            '-' +
            size.width +
            'x' +
            size.height +
            '-' +
            (expanded ? 'expanded' : 'collapsed') +
            '.png',
        });
      }
    }
  }
});

test('@webgl nebula manual wheel boundary reverses at physical scale for all six', async ({
  page,
}) => {
  test.setTimeout(180000);
  await ready(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const physical = async (id: string) =>
    (await scene(page).getAttribute('data-galaxy-nebula-physical-bounds'))!
      .split(',')
      .find((v) => v.startsWith(id + ':'));
  for (const record of nebulae) {
    await visit(page, record);
    await page.waitForTimeout(300);
    const frameSample = await page.evaluate(async () => {
      const times: number[] = [];
      let last = 0;
      await new Promise<void>((resolve) => {
        const sample = (now: number) => {
          if (last) times.push(now - last);
          last = now;
          if (times.length === 45) resolve();
          else requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      times.sort((a, b) => a - b);
      return { p50ms: times[22], p95ms: times[42], worstMs: times[44] };
    });
    console.log('NEBULA_FRAME_SAMPLE', record.id, JSON.stringify(frameSample));
    const before = await physical(record.id);
    await page.mouse.move(1100, 360);
    await page.mouse.wheel(0, 1100);
    await arrived(page, record.parent!);
    expect(await physical(record.id)).toBe(before);
    await page.mouse.wheel(0, -1100);
    await arrived(page, record.id);
    expect(await physical(record.id)).toBe(before);
    await bounded(page);
  }
  expect(errors).toEqual([]);
});
