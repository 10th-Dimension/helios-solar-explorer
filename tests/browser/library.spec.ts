import { solarOverviewFrame } from '../../app/solarDisplayScale';
import {
  openScience,
  openUniverseControls,
  openUniverseTravel,
} from './universe-science';
import { test, expect, type Page } from '@playwright/test';
import {
  galaxyCatalog,
  atlasPosition as skyAtlasPosition,
  type GalaxyRecord,
} from '../../app/galaxies';
import { atlasToGalactic, localFrameRotation } from '../../app/ScaleBridge';
import * as THREE from 'three';
const h = (p: Page) => p.locator('.solar-scene');
// These real compact disclosures are independent of Travel and each other.
async function compactTools(page: Page, domain: 'local' | 'atlas') {
  const header = page.locator(
    domain === 'local' ? '.explore-hud' : '.galaxy-header',
  );
  const hub = header.locator('.phone-hub-toggle');
  const compact = await page.evaluate(
    () =>
      matchMedia('(max-width: 550px)').matches ||
      (matchMedia('(pointer: coarse)').matches &&
        Math.min(screen.width, screen.height) <= 550),
  );
  if (compact) await expect(hub).toBeVisible();
  if (!(await hub.isVisible())) return false;
  if ((await hub.getAttribute('aria-expanded')) !== 'true') await hub.click();
  await expect(hub).toHaveAttribute('aria-expanded', 'true');
  await expect(
    page.locator(domain === 'local' ? '#local-tools' : '#atlas-tools'),
  ).toBeVisible();
  return true;
}

async function arrived(p: Page, id: string) {
  await expect(h(p)).toHaveAttribute('data-galaxy-view', id);
  await expect(h(p)).toHaveAttribute('data-galaxy-target', '');
  await expect(p.locator('.galaxy-status')).toContainText('Exploring');
}
async function ready(p: Page, reduced = true) {
  await p.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await p.goto('/');
  await expect(h(p)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await compactTools(p, 'local');
  const quality = p.getByRole('combobox', { name: 'Graphics quality' });
  await expect(quality).toBeVisible();
  await quality.selectOption('BALANCED');
  await expect(quality).toHaveValue('BALANCED');
  await openUniverseTravel(p);
  await p
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Milky Way$/i })
    .click();
  await arrived(p, 'milky-way');
}
async function visit(p: Page, g: GalaxyRecord) {
  // Each compact visit closes All Controls; the next Destinations action
  // must reopen the real atlas tools, not a hidden peer of Travel.
  await compactTools(p, 'atlas');
  await p
    .getByRole('button', {
      name: `Destinations ${galaxyCatalog.length}`,
      exact: true,
    })
    .click();
  await p.getByLabel('Search Universe destinations').fill(g.name);
  await p.getByRole('button', { name: 'Visit ' + g.name, exact: true }).click();
  await arrived(p, g.id);
}
async function home(p: Page) {
  await openUniverseTravel(p);
  await p
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  await expect(p.locator('.galaxy-interface')).toHaveCount(0);
  await expect(h(p)).toHaveAttribute('data-local-travel', 'false');
  const aspect = await h(p).evaluate(
    (host) => host.clientWidth / host.clientHeight,
  );
  const overview = new THREE.Vector3(0, 57, 122)
    .normalize()
    .multiplyScalar(solarOverviewFrame(aspect).distance);
  await expect
    .poll(async () => {
      const v = (await h(p).getAttribute('data-local-camera'))!
        .split(',')
        .map(Number);
      return new THREE.Vector3().fromArray(v).distanceTo(overview);
    })
    .toBeLessThan(0.1);
}
async function bounded(p: Page) {
  await expect
    .poll(async () =>
      Number(await h(p).getAttribute('data-galaxy-detailed-models')),
    )
    .toBeLessThanOrEqual(4);
  const camera = (await h(p).getAttribute('data-galaxy-camera'))!
    .split(',')
    .map(Number);
  expect(camera.every(Number.isFinite)).toBe(true);
}

test('@webgl library all61 destinations have correct sources, direct Home, Wider View and bounded detail', async ({
  page,
}) => {
  test.setTimeout(600000);
  await ready(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let maxGeometry = 0,
    maxTextures = 0;
  for (const [index, g] of galaxyCatalog.entries()) {
    await visit(page, g);
    await bounded(page);
    await openScience(page);
    await page
      .getByRole('button', { name: 'Science & sources', exact: true })
      .click();
    const dialog = page.getByRole('dialog', {
      name: 'Universe science and sources',
    });
    await expect(dialog).toContainText(g.name);
    await expect(dialog).not.toContainText('NaN');
    await expect(
      dialog.getByRole('link', {
        name: 'Distance / research source',
        exact: true,
      }),
    ).toHaveAttribute('href', g.distanceSource);
    if (g.mass) await expect(dialog).toContainText(g.mass);
    await dialog
      .getByRole('button', { name: 'Close sources', exact: true })
      .click();
    await home(page);
    await openUniverseTravel(page);
    await page
      .locator('.scale-route-controls')
      .getByRole('button', { name: /^Milky Way$/i })
      .click();
    await arrived(page, 'milky-way');
    await visit(page, g);
    await openUniverseControls(page);
    await page.getByRole('button', { name: /Wider view/, exact: true }).click();
    await arrived(page, g.parent ?? 'atlas');
    await expect(h(page)).toHaveAttribute(
      'data-galaxy-nucleus-visibility',
      '0.00000',
    );
    if (g.parent) {
      await openUniverseControls(page);
      await page
        .getByRole('button', { name: /Wider view/, exact: true })
        .click();
      await arrived(page, 'atlas');
    }
    await bounded(page);
    maxGeometry = Math.max(
      maxGeometry,
      Number(await h(page).getAttribute('data-geometries')),
    );
    maxTextures = Math.max(
      maxTextures,
      Number(await h(page).getAttribute('data-textures')),
    );
    if (
      [
        'cartwheel',
        'antennae',
        'm82',
        'smc',
        'ngc-5128',
        'ngc-3115',
        'ngc-1600',
      ].includes(g.id)
    ) {
      await visit(page, g);
      await page.screenshot({
        path: '.sites-runtime/v9-family-' + g.id + '.png',
      });
    }
    console.log('LIBRARY_ROUTE_PASS', index + 1, g.id);
  }
  expect(errors).toEqual([]);
  expect(maxGeometry).toBeLessThan(400);
  expect(maxTextures).toBeLessThan(50);
  console.log(
    'LIBRARY_RESOURCE_PEAK',
    JSON.stringify({ maxGeometry, maxTextures }),
  );
});

test('@webgl library every61 destination remains reachable at390x844 and atlas fits after resize', async ({
  page,
}) => {
  test.setTimeout(360000);
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);
  for (const [index, g] of galaxyCatalog.entries()) {
    const started = Date.now();
    console.log(
      'LIBRARY_MOBILE_START',
      index + 1,
      g.id,
      new Date(started).toISOString(),
    );
    await visit(page, g);
    console.log(
      'LIBRARY_MOBILE_ARRIVED',
      index + 1,
      g.id,
      Date.now() - started,
      'ms',
    );
    await bounded(page);
    await expect(h(page)).toHaveAttribute(
      'data-galaxy-nucleus-visibility',
      g.kind === 'black-hole' ? '1.00000' : '0.00000',
    );
    await openUniverseControls(page);
    await page.getByRole('button', { name: /Wider view/, exact: true }).click();
    await arrived(page, g.parent ?? 'atlas');
    console.log(
      'LIBRARY_MOBILE_PASS',
      index + 1,
      g.id,
      Date.now() - started,
      'ms',
    );
  }
  const g = galaxyCatalog.find((g) => g.id === 'm81')!;
  await visit(page, g);
  await openUniverseControls(page);
  await page.getByRole('button', { name: /Wider view/, exact: true }).click();
  await arrived(page, 'atlas');
  // Wider view is behind All Controls on a phone but it need not close the
  // panel. Test the atlas labels themselves, not the temporary tool overlay.
  const atlasHub = page.locator('.galaxy-header .phone-hub-toggle');
  if (await atlasHub.isVisible()) {
    if ((await atlasHub.getAttribute('aria-expanded')) === 'true')
      await atlasHub.click();
    await expect(atlasHub).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#atlas-tools')).toBeHidden();
  }
  await arrived(page, 'atlas');
  for (const size of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 1440, height: 1000 },
  ]) {
    await page.setViewportSize(size);
    await expect(h(page)).toHaveAttribute('data-galaxy-atlas-in-view', '42');
    await expect
      .poll(() => page.locator('.galaxy-labels [data-galaxy-route]').count())
      .toBeGreaterThan(0);
    await expect
      .poll(() =>
        page.locator('.galaxy-labels button').evaluateAll((buttons) =>
          buttons.every((b) => {
            const r = b.getBoundingClientRect();
            const hit = document.elementFromPoint(
              r.x + r.width / 2,
              r.y + r.height / 2,
            );
            return hit === b || Boolean(hit && b.contains(hit));
          }),
        ),
      )
      .toBe(true);
    await page.waitForTimeout(400);
    await arrived(page, 'atlas');
    await bounded(page);
  }
  await home(page);
});

test('@webgl library categories search and source scrolling are truthful without camera travel', async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await ready(page);
  const before = await h(page).getAttribute('data-galaxy-camera');
  await page
    .getByRole('button', {
      name: `Destinations ${galaxyCatalog.length}`,
      exact: true,
    })
    .click();
  const menu = page.getByRole('complementary', {
    name: 'Universe destinations',
  });
  await menu
    .getByRole('button', { name: 'Black holes (13)', exact: true })
    .click();
  await expect(menu.locator('.galaxy-destination-list button')).toHaveCount(13);
  await menu
    .getByRole('button', { name: 'Galaxies (42)', exact: true })
    .click();
  await expect(menu.locator('.galaxy-destination-list button')).toHaveCount(42);
  await page.getByLabel('Search Universe destinations').fill('PHANGS');
  await expect(menu.locator('.galaxy-destination-list button')).toHaveCount(19);
  await menu
    .getByRole('button', { name: `All (${galaxyCatalog.length})`, exact: true })
    .click();
  await page
    .getByLabel('Search Universe destinations')
    .fill('not a known galaxy');
  await expect(menu).toContainText('No destination matches');
  await page.getByLabel('Search Universe destinations').fill('');
  await expect(menu.locator('.galaxy-destination-list button')).toHaveCount(
    galaxyCatalog.length,
  );
  await menu
    .getByRole('button', { name: 'Close destinations', exact: true })
    .click();
  expect(await h(page).getAttribute('data-galaxy-camera')).toBe(before);
  await visit(
    page,
    galaxyCatalog.find((g) => g.id === 'm31-bh')!,
  );
  await openScience(page);
  await page
    .getByRole('button', { name: 'Science & sources', exact: true })
    .click();
  const d = page.getByRole('dialog', { name: 'Universe science and sources' });
  await expect(d).toContainText('broader modeled range');
  await expect(d).toContainText(
    'Calculated non-rotating horizon diameter: 5.5 AU',
  );
  await expect(d).toContainText(
    'not a measured shadow or accretion-disk diameter',
  );
  await expect(d).toContainText('host galaxy’s inclination');
  const frozen = await h(page).getAttribute('data-galaxy-camera');
  await d.hover();
  await page.mouse.wheel(0, 1700);
  await page.waitForTimeout(200);
  expect(await h(page).getAttribute('data-galaxy-camera')).toBe(frozen);
  await d.getByRole('button', { name: 'Close sources', exact: true }).click();
  await home(page);
});

test('@webgl library normal-animation pilot routes preserve coherent hosts and unchanged reference framing', async ({
  page,
}) => {
  test.setTimeout(210000);
  await ready(page, false);
  const ids = [
    'm31',
    'm31-bh',
    'm81',
    'm81-bh',
    'm51',
    'ngc-628',
    'ngc-1300',
    'm104',
    'm104-bh',
    'circinus-bh',
    'ngc-1600-bh',
    'sgr-a',
    'm87-bh',
  ];
  for (const id of ids) {
    const g = galaxyCatalog.find((g) => g.id === id)!;
    await visit(page, g);
    await bounded(page);
    if (g.kind === 'black-hole') {
      const radius = Number(await h(page).getAttribute('data-galaxy-radius'));
      expect(
        Math.abs(radius * (g.presentationScale ?? 1) - Math.hypot(16, 4.5, 24)),
      ).toBeLessThan(0.02);
      await expect(h(page)).toHaveAttribute(
        'data-galaxy-nucleus-visibility',
        '1.00000',
      );
    }
    if (
      [
        'm81',
        'ngc-628',
        'ngc-1300',
        'm104-bh',
        'circinus-bh',
        'ngc-1600-bh',
      ].includes(id)
    )
      await page.screenshot({ path: '.sites-runtime/v9-pilot-' + id + '.png' });
    await openUniverseControls(page);
    await page.getByRole('button', { name: /Wider view/, exact: true }).click();
    await arrived(page, g.parent ?? 'atlas');
    await expect(h(page)).toHaveAttribute(
      'data-galaxy-nucleus-visibility',
      '0.00000',
    );
    console.log('LIBRARY_ANIMATED_PILOT_PASS', id);
  }
  await home(page);
});

test('@webgl library detail eviction stays bounded and reconstructs a stable seeded view', async ({
  page,
}) => {
  test.setTimeout(150000);
  await ready(page);
  const g = galaxyCatalog.find((g) => g.id === 'm81')!;
  await visit(page, g);
  await page.mouse.move(700, 300);
  await page.waitForTimeout(150);
  const first = await page.screenshot();
  for (const id of [
    'm51',
    'ngc-628',
    'ngc-1300',
    'ngc-5128',
    'ngc-1600',
    'm104',
    'circinus',
    'm77',
    'ngc-3115',
    'ngc-4151',
  ]) {
    await visit(
      page,
      galaxyCatalog.find((g) => g.id === id)!,
    );
    await bounded(page);
  }
  await expect(h(page)).not.toHaveAttribute(
    'data-galaxy-detail-ids',
    /\bm81\b/,
  );
  await visit(page, g);
  await page.mouse.move(700, 300);
  await page.waitForTimeout(150);
  const second = await page.screenshot();
  const changed = await page.evaluate(
    async ([a, b]) => {
      const load = (s: string) =>
        new Promise<HTMLImageElement>((resolve) => {
          const i = new Image();
          i.onload = () => resolve(i);
          i.src = s;
        });
      const [x, y] = await Promise.all([load(a), load(b)]);
      const c = document.createElement('canvas');
      c.width = x.width;
      c.height = x.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(x, 0, 0);
      const p = ctx.getImageData(0, 0, c.width, c.height).data;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(y, 0, 0);
      const q = ctx.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < p.length; i += 4)
        if (
          Math.max(
            Math.abs(p[i] - q[i]),
            Math.abs(p[i + 1] - q[i + 1]),
            Math.abs(p[i + 2] - q[i + 2]),
          ) > 8
        )
          n++;
      return n / (c.width * c.height);
    },
    [
      'data:image/png;base64,' + first.toString('base64'),
      'data:image/png;base64,' + second.toString('base64'),
    ],
  );
  expect(changed).toBeLessThan(0.005);
  console.log('CACHE_SEEDED_VIEW_CHANGED_FRACTION', changed);
  await home(page);
});

test('@webgl library visible light-year distances match all61 selected destinations and their reference points', async ({
  page,
}) => {
  test.setTimeout(240000);
  await ready(page);
  const { destinationDistanceLabel } = await import('../../app/galaxies');
  for (const g of galaxyCatalog) {
    await page
      .getByRole('button', {
        name: `Destinations ${galaxyCatalog.length}`,
        exact: true,
      })
      .click();
    await page.getByLabel('Search Universe destinations').fill(g.name);
    const button = page.getByRole('button', {
      name: 'Visit ' + g.name,
      exact: true,
    });
    await expect(button.locator('span')).toContainText('light-years');
    await expect(button.locator('span')).toContainText(
      destinationDistanceLabel(g),
    );
    await button.click();
    await arrived(page, g.id);
    const distance = page.locator('.galaxy-distance');
    await expect(distance).toBeVisible();
    await expect(distance).toHaveText(
      destinationDistanceLabel(g) +
        (g.id === 'milky-way' ? ' from Sun to center' : ' from Earth'),
    );
    console.log('VISIBLE_DISTANCE_PASS', g.id, await distance.innerText());
  }
  await home(page);
});

test('@webgl library every central-hole link and published Earth-direction control reaches its named view', async ({
  page,
}) => {
  test.setTimeout(210000);
  await ready(page);
  for (const hole of galaxyCatalog.filter((g) => g.kind === 'black-hole')) {
    const host = galaxyCatalog.find((g) => g.id === hole.parent)!;
    await visit(page, host);
    await openScience(page);
    await page
      .getByRole('button', {
        name: 'Explore central black hole ' + hole.name,
        exact: true,
      })
      .click();
    await arrived(page, hole.id);
    await openScience(page);
    await page
      .getByRole('button', { name: 'Host galaxy', exact: true })
      .click();
    await arrived(page, host.id);
    console.log('LIBRARY_HOST_LINK_PASS', host.id, hole.id);
  }
  for (const g of galaxyCatalog.filter((g) => g.orientation)) {
    await visit(page, g);
    await openScience(page);
    await page
      .getByRole('button', { name: 'Earth direction', exact: true })
      .click();
    await arrived(page, g.id);
    expect(
      Math.abs(Number(await h(page).getAttribute('data-galaxy-radius')) - 25),
    ).toBeLessThan(0.02);
    const ra = (g.raDeg * Math.PI) / 180,
      dec = (g.decDeg * Math.PI) / 180;
    const center =
      g.id === 'milky-way'
        ? new THREE.Vector3()
        : atlasToGalactic(skyAtlasPosition(g));
    const expected = center
      .clone()
      .add(
        new THREE.Vector3(
          -Math.cos(dec) * Math.cos(ra),
          -Math.sin(dec),
          Math.cos(dec) * Math.sin(ra),
        )
          .applyQuaternion(localFrameRotation)
          .multiplyScalar(25),
      );
    const actual = (await h(page).getAttribute('data-galaxy-camera'))!
      .split(',')
      .map(Number);
    expect(
      new THREE.Vector3().fromArray(actual).distanceTo(expected),
    ).toBeLessThan(0.002);
    await bounded(page);
    if (g.id === 'ngc-628')
      await page.screenshot({
        path: '.sites-runtime/v9-earth-direction-ngc-628.png',
      });
    console.log('LIBRARY_EARTH_DIRECTION_PASS', g.id);
  }
  await visit(
    page,
    galaxyCatalog.find((g) => g.id === 'm33')!,
  );
  await openScience(page);
  await expect(
    page.getByRole('button', { name: /Explore central black hole/ }),
  ).toHaveCount(0);
  await home(page);
});

test('@webgl library atlas labels never obscure one another and the Andromeda sky label remains clickable', async ({
  page,
}) => {
  test.setTimeout(60000);
  await ready(page);
  await openUniverseControls(page);
  await page.getByRole('button', { name: /Wider view/, exact: true }).click();
  await arrived(page, 'atlas');
  for (const size of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(size);
    await expect(h(page)).toHaveAttribute('data-galaxy-atlas-in-view', '42');
    await expect
      .poll(() =>
        page.locator('.galaxy-labels button').evaluateAll((buttons) =>
          buttons.every((b) => {
            const r = b.getBoundingClientRect();
            const hit = document.elementFromPoint(
              r.x + r.width / 2,
              r.y + r.height / 2,
            );
            return hit === b || Boolean(hit && b.contains(hit));
          }),
        ),
      )
      .toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('[data-galaxy-route="m31"]').click();
  await arrived(page, 'm31');
  await home(page);
});
