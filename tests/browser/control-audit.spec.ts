import { openUniverseTravel } from './universe-science';
import { getStellarObject, localStellarObjects, stellarObjects } from '../../app/stellar';
import { majorMoons } from '../../app/majorMoons';
import { worlds } from '../../app/worlds';
import { test, expect, type Page } from '@playwright/test';
import { catalogObjects } from '../../app/catalog';
const h = (page: Page) => page.locator('.solar-scene');
async function ready(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(h(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await page
    .getByRole('combobox', { name: 'Graphics quality' })
    .selectOption('BALANCED');
}
async function home(page: Page) {
  await page.locator('.brand').click();
  await expect(page.locator('.system-intro')).toBeVisible();
  await expect(h(page)).toHaveAttribute('data-local-travel', 'false');
  await expect
    .poll(async () => {
      const p = (await h(page).getAttribute('data-local-camera'))!
        .split(',')
        .map(Number);
      return Math.hypot(p[0], p[1] - 57, p[2] - 122);
    })
    .toBeLessThan(0.1);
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
        console.log(
          'CATALOG_AUDIT_START',
          object.id,
          object.name,
          object.arrivalSelection.kind,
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
          console.log('CATALOG_AUDIT_PASS', object.id);
          continue;
        }
        let dock;
        if (object.arrivalSelection.kind === 'STELLAR') {
          dock = page.getByRole('region', {
            name: object.name + ' stellar selection',
            exact: true,
          });
          await expect(dock).toBeVisible();
          await expect(dock).toContainText('ARRIVED');
          await dock
            .getByRole('button', { name: 'INSPECT STAR', exact: true })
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
        await dock
          .getByRole('button', {
            name: 'Close ' + object.name + ' information',
            exact: true,
          })
          .click();
        await expect(dock.locator('.destination-information')).toHaveCount(0);
        await dock
          .getByRole('button', {
            name: 'Open ' + object.name + ' information',
            exact: true,
          })
          .click();
        await expect(dock.locator('.destination-information')).toBeVisible();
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
        console.log('CATALOG_AUDIT_PASS', object.id);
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
        await page
          .getByRole('button', { name: 'SCIENCE', exact: true })
          .click();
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
        const dock = page.getByRole('region', {
          name: star.name + ' stellar selection',
          exact: true,
        });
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
    await page.getByRole('button', { name: 'SCIENCE', exact: true }).click();
    return page
      .getByRole('dialog', {
        name: 'Scientific evidence and visualization limits',
      })
      .getByRole('region', { name: 'Science workbench' });
  };
  let tools = await open();
  const before = await h(page).getAttribute('data-local-camera');
  const sources = stellarObjects.filter((o) => o.astrometry);
  for (const star of sources) {
    await tools
      .getByRole('combobox', { name: 'Inspect motion', exact: true })
      .selectOption(star.id);
    await expect(
      tools.getByRole('link', { name: 'Open catalog source', exact: true }),
    ).toHaveAttribute('href', star.astrometry!.sourceUrl);
    await expect(tools).not.toContainText('NaN');
  }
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
    await expect(
      page.getByRole('region', {
        name:
          worlds.find((w) => w.id === moon.parent)!.name +
          ' exploration controls',
        exact: true,
      }),
    ).toBeVisible();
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
  await expect(
    page.getByRole('region', {
      name: 'Sirius A stellar selection',
      exact: true,
    }),
  ).toContainText('ARRIVED');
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
      await ready(page);
      await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
      await page
        .getByRole('button', { name: 'Travel to The Sun', exact: true })
        .click();
      await expect(
        page.getByRole('region', {
          name: 'The Sun exploration controls',
          exact: true,
        }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
      await page
        .getByRole('button', { name: 'Previous world', exact: true })
        .click();
      await expect(
        page.getByRole('region', {
          name: 'Neptune exploration controls',
          exact: true,
        }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
      await page
        .getByRole('button', { name: 'Next world', exact: true })
        .click();
      await expect(
        page.getByRole('region', {
          name: 'The Sun exploration controls',
          exact: true,
        }),
      ).toBeVisible();
      await home(page);
      for (const button of await page
        .locator('.explore-hud nav button')
        .all()) {
        await expect(button).toBeVisible();
        const box = await button.boundingBox();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
        expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
      }
      await page.getByRole('button', { name: 'HIDE HUD', exact: true }).click();
      await expect(
        page.getByRole('button', { name: 'CATALOG', exact: true }),
      ).not.toBeVisible();
      await page.getByRole('button', { name: /RESTORE HUD/ }).click();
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
      await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
      await expect(h(page)).toHaveAttribute('data-galaxy-target', '');
      for (const button of await page.locator('.galaxy-header button').all()) {
        const box = await button.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
        expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
      }
      await openUniverseTravel(page);
      await page
        .getByRole('button', { name: 'Return to saved view', exact: true })
        .click();
      await expect(page.locator('.galaxy-interface')).toHaveCount(0);
      await home(page);
    },
  );
