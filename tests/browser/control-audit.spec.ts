import { openUniverseTravel } from './universe-science';
import {
  getStellarObject,
  localStellarObjects,
  stellarObjects,
} from '../../app/stellar';
import { majorMoons } from '../../app/majorMoons';
import { worlds } from '../../app/worlds';
import { test, expect, type Page } from '@playwright/test';
import { catalogObjects } from '../../app/catalog';
import { solarOverviewFrame } from '../../app/solarDisplayScale';
const h = (page: Page) => page.locator('.solar-scene');
async function revealCatalogDestinationInfo(page: Page) {
  const info = page.locator('details.scene-science-controls');
  const summary = info.locator(':scope > summary');
  const content = info.locator('#solar-overview-information');
  await expect(summary).toBeVisible();
  if (!(await content.isVisible())) await summary.click();
  await expect(content).toBeVisible();
  return { summary, content };
}
function expectedAnchorInspectionLabel(id: string) {
  const star = getStellarObject(id);
  if (!star) throw new Error('Unknown stellar catalog anchor: ' + id);
  // The three unresolved source anchors are not asserted to be individual stars.
  if (['luhman-16', 'procyon', 'ross-614'].includes(id))
    return 'INSPECT CATALOG ANCHOR';
  switch (star.objectClass) {
    case 'STAR':
      return 'INSPECT STAR';
    case 'BROWN_DWARF':
      return 'INSPECT BROWN DWARF';
    case 'WHITE_DWARF':
      return 'INSPECT WHITE DWARF';
    default:
      throw new Error('Unknown stellar object class: ' + star.objectClass);
  }
}
const startupHome = new WeakMap<Page, string>();
async function assertCurrentHomeFrame(page: Page) {
  const scene = h(page);
  const canvas = scene.locator('canvas');
  await expect(canvas).toBeVisible();
  const bounds = (await canvas.boundingBox())!;
  expect(bounds.width).toBeGreaterThan(0);
  expect(bounds.height).toBeGreaterThan(0);
  const distance = solarOverviewFrame(bounds.width / bounds.height).distance;
  const directionLength = Math.hypot(57, 122);
  const expectedY = (57 / directionLength) * distance;
  const expectedZ = (122 / directionLength) * distance;
  await expect(scene).toHaveAttribute('data-scale', 'SYSTEM');
  await expect(scene).toHaveAttribute(
    'data-local-target',
    '0.0000,0.0000,0.0000',
  );
  await expect(scene).toHaveAttribute('data-solar-focus', '');
  await expect(scene).toHaveAttribute('data-destination-anchor', '');
  await expect(scene).toHaveAttribute('data-destination-focus', '');
  await expect(scene).toHaveAttribute('data-local-travel', 'false');
  await expect
    .poll(async () => {
      const p = (await scene.getAttribute('data-local-camera'))!
        .split(',')
        .map(Number);
      return Math.hypot(p[0], p[1] - expectedY, p[2] - expectedZ);
    })
    .toBeLessThan(0.1);
}
async function ready(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(h(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await assertCurrentHomeFrame(page);
  startupHome.set(page, (await h(page).getAttribute('data-local-camera'))!);
  await page
    .getByRole('combobox', { name: 'Graphics quality' })
    .selectOption('BALANCED');
}
async function home(page: Page) {
  await page.locator('.brand').click();
  await expect(page.locator('.system-intro')).toBeVisible();
  await assertCurrentHomeFrame(page);
  const initial = startupHome.get(page);
  if (!initial) throw new Error('No actual startup Home camera for this page');
  await expect(h(page)).toHaveAttribute('data-local-camera', initial);
}
for (let batch = 0; batch < 3; batch++)
  test(
    '@webgl catalog audit batch ' +
      (batch + 1) +
      ' travels each record to its named object and back',
    async ({ page }) => {
      test.setTimeout(360000);
      await ready(page);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const records = catalogObjects.slice(batch * 36, (batch + 1) * 36),
        done: string[] = [];
      for (const object of records) {
        const recordStart = performance.now();
        console.log(
          'CATALOG_AUDIT_START',
          object.id,
          object.name,
          object.arrivalSelection.kind,
          new Date().toISOString(),
        );
        await page
          .getByRole('button', { name: 'CATALOG', exact: true })
          .click();
        const catalog = page.locator('.catalog-panel');
        await catalog.getByRole('button', { name: 'ALL', exact: true }).click();
        await catalog
          .getByRole('combobox', { name: 'Catalog distance' })
          .selectOption('100');
        await catalog
          .getByRole('combobox', { name: 'Star or host spectral group' })
          .selectOption('ALL');
        await catalog
          .getByRole('textbox', { name: 'SEARCH OBJECTS' })
          .fill(object.name);
        await catalog
          .locator('.catalog-results .catalog-select')
          .filter({ has: page.getByText(object.name, { exact: true }) })
          .click();
        const detail = catalog.getByRole('region', {
          name: object.name + ' catalog detail',
          exact: true,
        });
        await expect(detail).toBeVisible();
        await expect(detail.locator('a.catalog-source')).toHaveAttribute(
          'href',
          getStellarObject(object.id)?.astrometry
            ? '/source-record/' + encodeURIComponent(object.id)
            : /^https:\/\//,
        );
        const evidence = detail.locator('details').first();
        await evidence.locator(':scope > summary').click();
        await expect(evidence).toHaveAttribute('open', '');
        await evidence.locator(':scope > summary').click();
        await expect(evidence).not.toHaveAttribute('open', '');
        await catalog
          .getByRole('button', {
            name: `${object.id === 'sol' ? 'RETURN HOME' : 'TAKE ME THERE'}: ${object.name}`,
            exact: true,
          })
          .click();
        await expect(catalog).toHaveAttribute('aria-hidden', 'true');
        if (object.id === 'sol') {
          await expect(page.locator('.system-intro')).toBeVisible();
          done.push(object.id);
          console.log(
            'CATALOG_AUDIT_PASS',
            object.id,
            Math.round(performance.now() - recordStart),
            'ms',
          );
          continue;
        }
        await expect(h(page)).toHaveAttribute(
          'data-destination-anchor',
          object.travelAnchorId,
        );
        await expect(h(page)).toHaveAttribute('data-local-travel', 'false');
        await expect(page.locator('.explore-location strong')).toHaveText(
          object.name,
        );
        const { summary, content } = await revealCatalogDestinationInfo(page);
        let dock;
        if (object.arrivalSelection.kind === 'STELLAR') {
          dock = page.getByRole('region', {
            name: object.name + ' stellar selection',
            exact: true,
          });
          await expect(dock).toBeVisible();
          await expect(dock).toContainText('ARRIVED');
          await dock
            .getByRole('button', {
              name: expectedAnchorInspectionLabel(object.id),
              exact: true,
            })
            .click();
          dock = page.getByRole('region', {
            name: object.name + ' system-member selection',
            exact: true,
          });
        } else
          dock = page.getByRole('region', {
            name:
              object.name +
              (object.arrivalSelection.kind === 'EXOPLANET'
                ? ' exoplanet selection'
                : ' system-member selection'),
            exact: true,
          });
        await expect(dock).toBeVisible();
        await expect(h(page)).toHaveAttribute(
          'data-destination-focus',
          object.id,
        );
        await expect
          .poll(async () => {
            const offset = await h(page).getAttribute(
              'data-destination-focus-offset',
            );
            return offset ? Number(offset) : Infinity;
          })
          .toBeLessThan(0.05);
        await expect(
          dock.getByRole('button', { name: 'APPROACH', exact: true }),
        ).toHaveCount(0);
        await expect(h(page)).toHaveAttribute('data-local-travel', 'false');
        await expect(page.locator('.explore-location strong')).toHaveText(
          object.name,
        );
        const selectionLabel =
          object.name +
          (object.arrivalSelection.kind === 'EXOPLANET'
            ? ' exoplanet selection'
            : ' system-member selection');
        const mountedDock = page.locator(
          'section.destination-object-dock[aria-label=' +
            JSON.stringify(selectionLabel) +
            ']',
        );
        const readCamera = async () =>
          (await h(page).getAttribute('data-local-camera'))!
            .split(',')
            .map(Number);
        const beforeHide = await readCamera();
        const verifyHeldSelection = async () => {
          await expect(h(page)).toHaveAttribute(
            'data-destination-focus',
            object.id,
          );
          await expect(h(page)).toHaveAttribute('data-local-travel', 'false');
          await expect(h(page)).toHaveAttribute(
            'data-destination-anchor',
            object.travelAnchorId,
          );
          await expect
            .poll(async () => {
              const p = await readCamera();
              return Math.hypot(...p.map((v, i) => v - beforeHide[i]));
            })
            .toBeLessThan(0.03);
        };
        await expect(summary).toHaveAccessibleName('Hide Info: ' + object.name);
        await summary.click();
        await expect(summary).toHaveAccessibleName('Show Info: ' + object.name);
        await expect(
          page.locator('details.scene-science-controls'),
        ).not.toHaveAttribute('open', '');
        await expect(content).toBeHidden();
        await expect(mountedDock).toHaveCount(1);
        await expect(mountedDock).toBeHidden();
        await expect(
          page.locator('#destination-object-information'),
        ).toHaveCount(0);
        await verifyHeldSelection();
        await summary.click();
        await expect(summary).toHaveAccessibleName('Hide Info: ' + object.name);
        await expect(content).toBeVisible();
        await expect(dock.locator('.destination-information')).toBeVisible();
        await verifyHeldSelection();
        await dock
          .getByRole('button', { name: 'BACK TO SYSTEM', exact: true })
          .click();
        await expect(page.locator('.destination-system-intro')).toBeVisible();
        await page
          .getByRole('button', { name: 'LEAVE SYSTEM', exact: true })
          .click();
        await expect(page.locator('.destination-system-intro')).toHaveCount(0);
        await home(page);
        done.push(object.id);
        console.log(
          'CATALOG_AUDIT_PASS',
          object.id,
          Math.round(performance.now() - recordStart),
          'ms',
        );
      }
      expect(done).toEqual(records.map((o) => o.id));
      expect(errors).toEqual([]);
      console.log(
        'CATALOG_AUDIT_COMPLETED',
        batch + 1,
        done.length,
        JSON.stringify(done),
      );
    },
  );

for (let batch = 0; batch < 2; batch++)
  test(
    '@webgl Science system audit batch ' +
      (batch + 1) +
      ' reaches each named local system',
    async ({ page }) => {
      test.setTimeout(240000);
      await ready(page);
      const records = localStellarObjects.filter((o) => o.id !== 'sol');
      const first = batch * 32,
        last = Math.min(first + 32, records.length);
      for (let index = first; index < last; index++) {
        const star = records[index];
        const science = page.getByRole('button', {
          name: 'SCIENCE',
          exact: true,
        });
        if (!(await science.isVisible())) {
          await revealCatalogDestinationInfo(page);
        }
        await science.click();
        const dialog = page.getByRole('dialog', {
          name: 'Scientific evidence and visualization limits',
        });
        const tools = dialog.getByRole('region', { name: 'Science workbench' });
        await tools
          .getByRole('button', { name: 'Nearby systems', exact: true })
          .click();
        const row = tools.locator('.science-system-list > details').nth(index);
        await expect(row.locator(':scope > summary')).toContainText(star.name);
        await row.locator(':scope > summary').click();
        await row
          .getByRole('button', { name: 'Travel to system', exact: true })
          .click();
        await expect(dialog).toHaveCount(0);
        await expect(h(page)).toHaveAttribute(
          'data-destination-anchor',
          star.id,
        );
        await expect(h(page)).toHaveAttribute('data-local-travel', 'false');
        const dock = page.getByRole('region', {
          name: star.name + ' stellar selection',
          exact: true,
        });
        if (!(await dock.isVisible())) {
          await revealCatalogDestinationInfo(page);
        }
        await expect(dock).toBeVisible();
        await expect(dock).toContainText('ARRIVED');
        await dock
          .getByRole('button', { name: 'LEAVE SYSTEM', exact: true })
          .click();
        await expect(h(page)).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
        await home(page);
        console.log('SCIENCE_SYSTEM_AUDIT_PASS', star.id);
      }
    },
  );
test('@webgl Science motion moon archive orbit and prediction controls retain truthful outcomes', async ({
  page,
}) => {
  test.setTimeout(120000);
  await ready(page);
  const open = async () => {
    const science = page.getByRole('button', { name: 'SCIENCE', exact: true });
    if (!(await science.isVisible())) {
      await revealCatalogDestinationInfo(page);
    }
    await science.click();
    return page
      .getByRole('dialog', {
        name: 'Scientific evidence and visualization limits',
      })
      .getByRole('region', { name: 'Science workbench' });
  };
  let tools = await open();
  const before = await h(page).getAttribute('data-local-camera');
  const sources = stellarObjects.filter((o) => o.astrometry);
  let representativeOpened = false;
  const field = (value: number | null | undefined, unit: string) =>
    value == null ? 'Not supplied in the snapshot' : String(value) + ' ' + unit;
  for (const star of sources) {
    const motion = tools.getByRole('combobox', {
      name: 'Inspect motion',
      exact: true,
    });
    await motion.selectOption(star.id);
    await expect(motion).toHaveValue(star.id);
    const sourceLink = tools.getByRole('link', {
      name: 'Open catalog source',
      exact: true,
    });
    // HELIOS preserves the individual historical snapshot in the local
    // shareable route rather than depending on a live external catalog.
    const sourcePath = '/source-record/' + encodeURIComponent(star.id);
    await expect(sourceLink).toHaveAttribute('href', sourcePath);
    const response = await page.request.get(sourcePath, { maxRedirects: 0 });
    expect(response.status(), star.id + ' source snapshot response').toBe(200);
    const responseUrl = new URL(response.url());
    expect(responseUrl.origin).toBe(new URL(page.url()).origin);
    expect(responseUrl.pathname.replace(/\/$/, '')).toBe(sourcePath);
    const markup = await response.text();
    await response.dispose();
    // Read the actual same-origin rendered record, never contact SIMBAD.
    // Parse in an inert document so this does not move the live scene.
    const snapshot = await page.evaluate((html) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const record = doc.querySelector('main.helios-source-record');
      if (!record) return null;
      return {
        heading: record.querySelector('h1')?.textContent?.trim(),
        paragraphs: Array.from(record.querySelectorAll('p')).map((p) =>
          p.textContent?.trim(),
        ),
        fields: Array.from(record.querySelectorAll('dl dt')).map((dt) => [
          dt.textContent?.trim(),
          dt.nextElementSibling?.textContent?.trim(),
        ]),
      };
    }, markup);
    const astrometry = star.astrometry!;
    expect(snapshot, star.id + ' has its actual source record').not.toBeNull();
    expect(snapshot!.heading).toBe(star.name);
    expect(snapshot!.paragraphs).toContain(
      star.designation + ' · ' + star.stellarType,
    );
    expect(snapshot!.paragraphs).toContain(
      'These are the historical source values used by Helios, not a live database response.',
    );
    expect(snapshot!.fields).toEqual([
      ['Source', astrometry.sourceLabel],
      ['Retrieved', astrometry.queriedOn],
      [
        'Reference frame and epoch',
        astrometry.frame + ' · ' + astrometry.coordinateEpoch,
      ],
      ['Right ascension', field(astrometry.rightAscensionDeg, '°')],
      ['Declination', field(astrometry.declinationDeg, '°')],
      ['Parallax', field(astrometry.parallaxMas, 'mas')],
      [
        'Proper motion, RA × cos(Dec)',
        field(astrometry.properMotionRaCosDecMasYr, 'mas/year'),
      ],
      [
        'Proper motion, declination',
        field(astrometry.properMotionDecMasYr, 'mas/year'),
      ],
      ['Radial velocity', field(astrometry.radialVelocityKmS, 'km/s')],
    ]);
    await expect(tools).not.toContainText('NaN');
    if (star.id === 'proxima-centauri') {
      // Prove the native UI ref opens the same record above the live Science
      // workbench and returns focus/selection, without changing the camera.
      const location = page.url();
      const originalCanvas = await h(page).locator('canvas').elementHandle();
      expect(originalCanvas).not.toBeNull();
      await sourceLink.click();
      const record = page.getByRole('dialog', {
        name: star.name + ' source record',
        exact: true,
      });
      await expect(record).toBeVisible();
      await expect(page).toHaveURL(location);
      await expect(
        record.getByRole('heading', { name: star.name, exact: true }),
      ).toBeVisible();
      await expect(record.locator('dl')).toContainText(astrometry.sourceLabel);
      await expect(record.locator('dl')).toContainText(astrometry.queriedOn);
      await expect(record.locator('dl')).toContainText(
        field(astrometry.parallaxMas, 'mas'),
      );
      await record.getByRole('button', { name: /^Close/ }).click();
      await expect(record).toHaveCount(0);
      await expect(tools).toBeVisible();
      await expect(sourceLink).toBeFocused();
      await expect(motion).toHaveValue(star.id);
      await expect(h(page)).toHaveAttribute('data-local-camera', before!);
      expect(
        await originalCanvas!.evaluate(
          (canvas) => canvas === document.querySelector('.solar-scene canvas'),
        ),
      ).toBe(true);
      representativeOpened = true;
    }
  }
  expect(representativeOpened).toBe(true);
  expect(await h(page).getAttribute('data-local-camera')).toBe(before);
  console.log('SCIENCE_MOTION_OPTIONS', sources.length);
  await tools
    .getByRole('button', { name: 'Nearby systems', exact: true })
    .click();
  const archive = tools.getByRole('region', {
    name: 'Additional sourced nearby systems',
  });
  await expect(archive).toContainText('reference-only');
  for (const detail of await archive.locator(':scope > details').all()) {
    await detail.locator(':scope > summary').click();
    await expect(detail.locator('table')).toBeVisible();
    await expect(detail.getByRole('button')).toHaveCount(0);
    await detail.locator(':scope > summary').click();
  }
  await tools
    .getByRole('button', { name: 'Try a prediction', exact: true })
    .click();
  await tools
    .getByLabel('Your prediction')
    .fill('Motion and radial distance are distinct measurements.');
  const explanation = tools
    .locator('details')
    .filter({ hasText: 'Compare with the explanation' });
  await explanation.locator('summary').click();
  await expect(explanation).toContainText(
    'Unknown motion is not measured zero',
  );
  await explanation.locator('summary').click();
  await page.keyboard.press('Escape');
  for (const moon of majorMoons) {
    tools = await open();
    await tools
      .getByRole('button', { name: 'Major moons', exact: true })
      .click();
    await tools.getByRole('combobox', { name: /^Moon/ }).selectOption(moon.id);
    for (const other of majorMoons) {
      await tools.getByLabel('Compare radius with').selectOption(other.id);
      await expect(tools.getByRole('status')).toContainText(moon.name);
    }
    await tools
      .getByRole('button', { name: 'Visit parent planet', exact: true })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(h(page)).toHaveAttribute('data-solar-focus', moon.parent);
    await expect(h(page)).toHaveAttribute('data-local-travel', 'false');
    const dock = page.getByRole('region', {
      name:
        worlds.find((w) => w.id === moon.parent)!.name +
        ' exploration controls',
      exact: true,
    });
    if (!(await dock.isVisible())) {
      await revealCatalogDestinationInfo(page);
    }
    await expect(dock).toBeVisible();
    await home(page);
    console.log('MOON_PARENT_AUDIT_PASS', moon.id);
  }
  tools = await open();
  await tools
    .getByRole('button', { name: 'Sirius orbit', exact: true })
    .click();
  await tools
    .getByRole('button', { name: 'Visit fitted Sirius system', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(h(page)).toHaveAttribute('data-destination-anchor', 'sirius-a');
  await expect(h(page)).toHaveAttribute('data-local-travel', 'false');
  const siriusDock = page.getByRole('region', {
    name: 'Sirius A stellar selection',
    exact: true,
  });
  if (!(await siriusDock.isVisible())) {
    await revealCatalogDestinationInfo(page);
  }
  await expect(siriusDock).toBeVisible();
  await expect(siriusDock).toContainText('ARRIVED');
  await home(page);
});
test('@webgl Catalog filters pagination and close only browse without moving the camera', async ({
  page,
}) => {
  test.setTimeout(90000);
  await ready(page);
  const before = await h(page).getAttribute('data-local-camera');
  await page.getByRole('button', { name: 'CATALOG', exact: true }).click();
  const catalog = page.locator('.catalog-panel');
  await catalog.getByRole('textbox', { name: 'SEARCH OBJECTS' }).fill('');
  await catalog
    .getByRole('combobox', { name: 'Catalog distance' })
    .selectOption('100');
  await catalog
    .getByRole('combobox', { name: 'Star or host spectral group' })
    .selectOption('ALL');
  await catalog.getByRole('button', { name: 'ALL', exact: true }).click();
  const names: string[] = [];
  while (true) {
    names.push(
      ...(await catalog.locator('.catalog-results strong').allTextContents()),
    );
    const next = catalog.getByRole('button', { name: 'Next', exact: true });
    if ((await next.count()) === 0 || (await next.isDisabled())) break;
    await next.click();
  }
  expect(names).toEqual(catalogObjects.map((o) => o.name));
  while (
    await catalog
      .getByRole('button', { name: 'Previous', exact: true })
      .isEnabled()
  )
    await catalog
      .getByRole('button', { name: 'Previous', exact: true })
      .click();
  for (const category of [
    'STAR',
    'PLANET',
    'PLANETARY SYSTEM',
    'MULTIPLES',
    'STELLAR REMNANT',
    'BROWN DWARF',
    'ALL',
  ]) {
    const button = catalog.getByRole('button', { name: category, exact: true });
    await button.click();
    await expect(button).toHaveClass('active');
  }
  for (const distance of ['10', '20', '100']) {
    await catalog
      .getByRole('combobox', { name: 'Catalog distance' })
      .selectOption(distance);
    await expect(
      catalog.getByRole('combobox', { name: 'Catalog distance' }),
    ).toHaveValue(distance);
  }
  for (const group of ['A', 'F', 'G', 'K', 'M', 'D', 'L', 'T', 'Y', 'ALL']) {
    await catalog
      .getByRole('combobox', { name: 'Star or host spectral group' })
      .selectOption(group);
    await expect(
      catalog.getByRole('combobox', { name: 'Star or host spectral group' }),
    ).toHaveValue(group);
  }
  await catalog
    .getByRole('textbox', { name: 'SEARCH OBJECTS' })
    .fill('not-a-real-catalog-name');
  await expect(catalog).toContainText('No objects match');
  expect(await h(page).getAttribute('data-local-camera')).toBe(before);
  await catalog.getByRole('button', { name: /CLOSE CATALOG/ }).click();
  await expect(catalog).toHaveAttribute('aria-hidden', 'true');
  expect(await h(page).getAttribute('data-local-camera')).toBe(before);
});
for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
])
  test(
    '@webgl main controls and saved-view exit remain usable at ' +
      viewport.width +
      'x' +
      viewport.height,
    async ({ page }) => {
      test.setTimeout(90000);
      await page.setViewportSize(viewport);
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await expect(h(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
      await assertCurrentHomeFrame(page);
      const scene = h(page);
      const canvas = await scene.locator('canvas').elementHandle();
      expect(canvas).not.toBeNull();
      const initial = (await scene.getAttribute('data-local-camera'))!;
      const localHeader = page.locator('.explore-hud');
      const galaxyHeader = page.locator('.galaxy-header');
      const phone = await page.evaluate(
        () =>
          matchMedia('(max-width: 550px)').matches ||
          (matchMedia('(pointer: coarse)').matches &&
            Math.min(screen.width, screen.height) <= 550),
      );
      const compactTravel =
        phone || viewport.width <= 1100 || viewport.height <= 580;
      const btn = (root: ReturnType<Page['locator']>, name: string | RegExp) =>
        root.getByRole('button', { name, exact: true });
      const localAttrs = [
        'data-local-camera',
        'data-local-target',
        'data-scale',
        'data-solar-focus',
        'data-destination-anchor',
        'data-destination-focus',
        'data-local-travel',
      ] as const;
      const galaxyAttrs = [
        'data-galaxy-camera',
        'data-galaxy-radius',
        'data-galaxy-view',
        'data-galaxy-target',
      ] as const;
      const sameCanvas = async () => {
        expect(
          await canvas!.evaluate(
            (node) => node === document.querySelector('.solar-scene canvas'),
          ),
        ).toBe(true);
      };
      const holdPose = async (action: () => Promise<void>, galaxy = false) => {
        const attrs = galaxy ? galaxyAttrs : localAttrs;
        const before = await Promise.all(
          attrs.map((name) => scene.getAttribute(name)),
        );
        expect(before.every((value) => value !== null)).toBe(true);
        await action();
        expect(
          await Promise.all(attrs.map((name) => scene.getAttribute(name))),
        ).toEqual(before);
        await sameCanvas();
      };
      const hit = async (button: ReturnType<Page['locator']>) => {
        await expect(button).toHaveCount(1);
        await expect(button).toBeEnabled();
        await expect(button).toBeVisible();
        await button.scrollIntoViewIfNeeded();
        await button.click({ trial: true });
        const box = (await button.boundingBox())!;
        expect(box).not.toBeNull();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
        expect(box.width).toBeGreaterThan(0);
        expect(box.height).toBeGreaterThan(0);
        expect(
          await button.evaluate((element) => {
            const r = element.getBoundingClientRect();
            return element.contains(
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
            );
          }),
        ).toBe(true);
      };
      const verifyButtons = async (
        root: ReturnType<Page['locator']>,
        names: (string | RegExp)[],
      ) => {
        for (const name of names) await hit(btn(root, name));
      };
      const localHub = localHeader.locator('.phone-hub-toggle');
      const info = page.locator('#solar-overview-information');
      const localInfoToggle = phone
        ? localHeader.locator('.phone-info-toggle')
        : page.locator('summary[aria-controls="solar-overview-information"]');
      const showInfo = async () => {
        await expect(localInfoToggle).toBeVisible();
        if (!(await info.isVisible()))
          await holdPose(async () => {
            await localInfoToggle.click();
            await expect(info).toBeVisible();
          });
        await expect(info).toBeVisible();
        if (phone) {
          await expect(localInfoToggle).toHaveAttribute(
            'aria-expanded',
            'true',
          );
          await expect(localHub).toHaveAttribute('aria-expanded', 'false');
        }
      };
      const showLocalTools = async () => {
        if (phone) {
          await expect(localHub).toBeVisible();
          if ((await localHub.getAttribute('aria-expanded')) !== 'true')
            await holdPose(async () => {
              await localHub.click();
              await expect(localHub).toHaveAttribute('aria-expanded', 'true');
              await expect(localHeader.locator('#local-tools')).toBeVisible();
            });
          await expect(localHeader.locator('#local-tools')).toBeVisible();
          await expect(info).toBeHidden();
          await expect(localInfoToggle).toHaveAttribute(
            'aria-expanded',
            'false',
          );
        } else {
          await expect(localHub).toHaveCount(0);
          await showInfo();
        }
        await expect(
          page.getByRole('group', { name: 'Explorer tools', exact: true }),
        ).toBeVisible();
      };
      const showWorlds = async () => {
        await showLocalTools();
        const worldsButton = page.getByRole('button', {
          name: 'WORLDS',
          exact: true,
        });
        await expect(worldsButton).toBeVisible();
        await worldsButton.click();
        const rail = page.locator('#solar-world-rail');
        await expect(rail).toHaveClass(/\bopen\b/);
        await expect(rail).toHaveJSProperty('inert', false);
        return rail;
      };
      const arrivedWorld = async (id: string, name: string) => {
        await expect(scene).toHaveAttribute('data-solar-focus', id);
        await expect(scene).toHaveAttribute('data-local-travel', 'false');
        await expect(page.locator('.explore-location strong')).toHaveText(name);
        await showInfo();
        await expect(
          page.getByRole('region', {
            name: name + ' exploration controls',
            exact: true,
          }),
        ).toBeVisible();
      };
      const currentHome = async () => {
        await showLocalTools();
        await page.locator('.brand').click();
        await assertCurrentHomeFrame(page);
        await expect(scene).toHaveAttribute('data-local-camera', initial);
        await showInfo();
        await expect(page.locator('.system-intro')).toBeVisible();
        await sameCanvas();
      };
      const routes = [
        'Earth',
        'Sun',
        'Solar System',
        'Local Neighborhood',
        'Milky Way',
        'Universe',
      ];
      const auditTravel = async (
        header: ReturnType<Page['locator']>,
        galaxy: boolean,
      ) => {
        const toggle = galaxy
          ? header.locator('.galaxy-travel-toggle')
          : header
              .locator('.scene-popover > button')
              .filter({ hasText: /^Travel$/ });
        const group = header.getByRole('group', {
          name: 'Travel by scale',
          exact: true,
        });
        if (compactTravel) {
          await hit(toggle);
          await holdPose(async () => {
            await toggle.click();
            await expect(toggle).toHaveAttribute('aria-expanded', 'true');
            await expect(group).toBeVisible();
          }, galaxy);
          if (phone) {
            await expect(header.locator('.phone-hub-toggle')).toHaveAttribute(
              'aria-expanded',
              'false',
            );
            await expect(header.locator('.phone-info-toggle')).toHaveAttribute(
              'aria-expanded',
              'false',
            );
          }
        } else {
          // Both inline headers intentionally retain a non-visible Travel trigger.
          await expect(toggle).toHaveCount(1);
          await expect(toggle).toBeHidden();
          await expect(group).toBeVisible();
        }
        await expect(group.getByRole('button')).toHaveCount(routes.length);
        await verifyButtons(
          group,
          routes.map((name) => new RegExp('^' + name + '$', 'i')),
        );
        if (compactTravel)
          await holdPose(async () => {
            await toggle.focus();
            await expect(toggle).toBeFocused();
            await page.keyboard.press('Escape');
            await expect(toggle).toHaveAttribute('aria-expanded', 'false');
            await expect(group).toBeHidden();
            await expect(toggle).toBeFocused();
          }, galaxy);
      };

      await showLocalTools();
      const quality = localHeader.getByRole('combobox', {
        name: 'Graphics quality',
        exact: true,
      });
      await expect(quality).toBeVisible();
      await expect(quality).toBeEnabled();
      await quality.selectOption('BALANCED');
      await expect(quality).toHaveValue('BALANCED');
      let rail = await showWorlds();
      await btn(rail, 'Travel to The Sun').click();
      await arrivedWorld('sun', 'The Sun');
      rail = await showWorlds();
      await btn(rail, 'Previous world').click();
      await arrivedWorld('neptune', 'Neptune');
      rail = await showWorlds();
      await btn(rail, 'Next world').click();
      await arrivedWorld('sun', 'The Sun');
      await currentHome();

      await auditTravel(localHeader, false);
      await showLocalTools();
      const localTools = phone
        ? localHeader.locator('#local-tools')
        : localHeader;
      await verifyButtons(localTools, [
        'Controls',
        'Camera mode: Orbit / Free Roam',
        'CATALOG',
        'HIDE HUD',
      ]);
      const common = page.getByRole('group', {
        name: 'Explorer tools',
        exact: true,
      });
      await verifyButtons(common, [
        'EDUCATION',
        'WORLDS',
        'SCIENCE',
        'PAUSE MOTION',
      ]);
      if (phone) {
        await hit(localHub);
        await hit(localInfoToggle);
        await hit(localTools.locator('.brand'));
      } else await hit(localHeader.locator('.brand'));
      await hit(quality);
      await btn(localTools, 'HIDE HUD').click();
      await expect(
        page.getByRole('button', { name: 'CATALOG', exact: true }),
      ).not.toBeVisible();
      await page.getByRole('button', { name: /RESTORE HUD/ }).click();
      await assertCurrentHomeFrame(page);
      await showLocalTools();
      await page.getByRole('button', { name: 'SCIENCE', exact: true }).click();
      await expect(
        page.getByRole('dialog', {
          name: 'Scientific evidence and visualization limits',
        }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(
        page.getByRole('button', { name: 'OBSERVATIONS', exact: true }),
      ).toHaveCount(0);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await openUniverseTravel(page);
      await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
      await expect(scene).toHaveAttribute('data-galaxy-view', 'atlas');
      await expect(scene).toHaveAttribute('data-galaxy-target', '');
      await expect(galaxyHeader).toBeVisible();
      await sameCanvas();

      await auditTravel(galaxyHeader, true);
      const universeHub = galaxyHeader.locator('.phone-hub-toggle');
      const universeInfo = galaxyHeader.locator('.phone-info-toggle');
      if (phone) {
        await hit(universeHub);
        await hit(universeInfo);
        await holdPose(async () => {
          await universeHub.click();
          await expect(universeHub).toHaveAttribute('aria-expanded', 'true');
          await expect(universeInfo).toHaveAttribute('aria-expanded', 'false');
          await expect(galaxyHeader.locator('#atlas-tools')).toBeVisible();
        }, true);
      } else {
        await expect(universeHub).toHaveCount(0);
      }
      const atlasTools = galaxyHeader.locator('#atlas-tools');
      await expect(atlasTools).toBeVisible();
      await verifyButtons(phone ? atlasTools : galaxyHeader, [
        'Controls',
        'Camera mode: Orbit / Free Roam',
      ]);
      const atlasQuality = galaxyHeader.getByRole('combobox', {
        name: 'Graphics quality',
        exact: true,
      });
      await hit(atlasQuality);
      await verifyButtons(atlasTools, [
        '← Back',
        'Catalog',
        /^Destinations \d+$/,
        'Return to saved view',
        'HIDE HUD',
      ]);
      if (phone) {
        const universeCommon = atlasTools.getByRole('group', {
          name: 'Explorer tools',
          exact: true,
        });
        await verifyButtons(universeCommon, ['EDUCATION', 'Science library']);
        await verifyButtons(atlasTools, ['Wider View', 'Pause motion']);
        await expect(universeHub).toHaveAttribute('aria-expanded', 'true');
      }
      await btn(atlasTools, 'Return to saved view').click();
      await expect(page.locator('.galaxy-interface')).toHaveCount(0);
      await assertCurrentHomeFrame(page);
      await expect(scene).toHaveAttribute('data-local-camera', initial);
      await currentHome();
      expect(errors).toEqual([]);
    },
  );
