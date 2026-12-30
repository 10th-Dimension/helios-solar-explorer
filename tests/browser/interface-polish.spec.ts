import { openUniverseTravel, revealHomeTools } from './universe-science';
import { expect, test, type Page } from '@playwright/test';

async function openUniverse(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Milky Way$/i })
    .click();
  await expect(
    page.getByRole('region', { name: '3D Universe explorer' }),
  ).toBeVisible();
  const phone = page.locator('.galaxy-interface .phone-info-toggle');
  if (await phone.isVisible()) {
    await expect(page.locator('.galaxy-context-location')).toHaveText(
      'Milky Way',
    );
    await expect(phone).toBeVisible();
  } else
    await expect(
      page.getByRole('heading', { name: 'Milky Way', exact: true }),
    ).toBeVisible();
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-galaxy-view',
    'milky-way',
  );
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-galaxy-target',
    '',
  );
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 700, height: 600 },
]) {
  test(`@webgl compact Universe details preserve the sky and remain accessible at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await openUniverse(page);
    const context = page.locator('.galaxy-context');
    const details = context.locator('.galaxy-context-details');
    const phoneToggle = page.locator('.galaxy-interface .phone-info-toggle');
    const phone = await phoneToggle.isVisible();
    const toggle = phone
      ? phoneToggle
      : context.locator('button[aria-controls="galaxy-context-details"]');
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAccessibleName(
      phone ? 'Show Info' : 'Milky Way: Show info & controls',
    );
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toHaveAttribute(
      'aria-controls',
      'galaxy-context-details',
    );
    await expect(details).toBeHidden();
    await expect(context.locator('.galaxy-distance')).toBeHidden();
    await expect(context.locator('.galaxy-distance')).toContainText(
      'from Sun to center',
    );
    await expect(
      context.getByRole('button', { name: 'Science & sources', exact: true }),
    ).toBeHidden();
    await page.screenshot({
      animations: 'disabled',
      path: test.info().outputPath('universe-compact.png'),
    });
    const compactHeight = phone ? 0 : (await context.boundingBox())!.height;
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(details).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveAccessibleName(
      phone ? 'Hide Info' : 'Milky Way: Hide info & controls',
    );
    await expect(toggle).toBeFocused();
    await expect(
      context.getByRole('button', { name: 'Science & sources', exact: true }),
    ).toBeVisible();
    expect((await context.boundingBox())!.width).toBeLessThanOrEqual(
      phone ? Math.min(410, viewport.width) : 320,
    );
    await expect(details).toContainText('Aim at the center');
    const statusBottom = await page
      .locator('.galaxy-status')
      .evaluate((e) => e.getBoundingClientRect().bottom);
    expect((await context.boundingBox())!.y).toBeGreaterThanOrEqual(
      statusBottom + 4,
    );
    await page.screenshot({
      animations: 'disabled',
      path: test.info().outputPath('universe-expanded.png'),
    });
    expect((await context.boundingBox())!.height).toBeGreaterThanOrEqual(
      compactHeight,
    );
    await toggle.focus();
    await page.keyboard.press('Space');
    await expect(details).toBeHidden();
    await expect(toggle).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(details).toBeVisible();
    await context
      .getByRole('button', { name: 'Science & sources', exact: true })
      .click();
    const sources = page.getByRole('dialog', {
      name: 'Universe science and sources',
    });
    await expect(sources).toBeVisible();
    await sources
      .getByRole('button', { name: 'Close sources', exact: true })
      .click();
    await expect(sources).toHaveCount(0);
    await expect(
      context.getByRole('button', { name: 'Science & sources', exact: true }),
    ).toBeFocused();
    await toggle.click();
    const hub = page.locator('.galaxy-interface .phone-hub-toggle');
    if (phone && (await hub.getAttribute('aria-expanded')) !== 'true')
      await hub.click();
    const controls = page.getByRole('button', {
      name: 'Controls',
      exact: true,
    });
    const guide = page.locator('#universe-movement-guide');
    await expect(controls).toHaveAttribute('aria-expanded', 'false');
    const quality = page.getByRole('combobox', { name: 'Graphics quality' });
    await expect(quality).toBeVisible();
    await expect(quality).toHaveCount(1);
    await controls.focus();
    await page.keyboard.press('Space');
    await expect(guide).toBeVisible();
    await expect(
      page.getByRole('combobox', { name: 'Graphics quality' }),
    ).toHaveCount(1);
    await expect(
      details.locator('select, #universe-movement-guide'),
    ).toHaveCount(0);
    await expect(guide).toContainText('Press or hold = or + to zoom in');
    await expect(guide).toContainText(
      'Right-drag or slide two fingers to pan.',
    );
    await expect(guide).toContainText('circle the center of the view');
    await expect(guide).toContainText('cancels a trip or goes back.');
    await controls.focus();
    await page.keyboard.press('Escape');
    await expect(guide).toBeHidden();
    await expect(controls).toBeFocused();
    await expect(quality).toBeVisible();
    await page.getByRole('button', { name: /^Destinations / }).click();
    await page
      .getByRole('button', { name: 'Open intergalactic atlas', exact: true })
      .click();
    if (phone)
      await expect(page.locator('.galaxy-context-location')).toHaveText(
        'Islands of light',
      );
    else
      await expect(
        page.getByRole('heading', { name: 'Islands of light', exact: true }),
      ).toBeVisible();
    await expect(page.locator('.solar-scene')).toHaveAttribute(
      'data-galaxy-view',
      'atlas',
    );
    await expect(page.locator('.solar-scene')).toHaveAttribute(
      'data-galaxy-target',
      '',
    );
    await expect(details).toBeHidden();
    await expect(toggle).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      animations: 'disabled',
      path: test.info().outputPath('atlas-compact.png'),
    });
    const panel = (await (phone ? toggle : context).boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.y).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(viewport.width);
    expect(panel.y + panel.height).toBeLessThanOrEqual(viewport.height);
    await openUniverseTravel(page);
    await page
      .locator('.scale-route-controls')
      .getByRole('button', { name: /^Solar System$/i })
      .click();
    await expect(
      page.getByRole('region', { name: '3D Universe explorer' }),
    ).toHaveCount(0);
    await revealHomeTools(page);
    await expect(
      page.getByRole('button', { name: 'EDUCATION', exact: true }),
    ).toBeVisible();
  });
}

test('@webgl desktop controls are readable and compact Science preserves all destination details', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await revealHomeTools(page);
  const education = page.getByRole('button', {
    name: 'EDUCATION',
    exact: true,
  });
  await expect(education).toBeVisible();
  const control = await education.evaluate((element) => ({
    font: parseFloat(getComputedStyle(element).fontSize),
    height: element.getBoundingClientRect().height,
  }));
  expect(control.font).toBeGreaterThanOrEqual(10);
  expect(control.height).toBeGreaterThanOrEqual(36);
  await openUniverse(page);
  const context = page.getByRole('complementary', {
    name: 'Current Universe destination',
  });
  const details = context.locator('.galaxy-context-details');
  await expect(details).toBeHidden();
  const science = context.locator(
    'button[aria-controls="galaxy-context-details"]',
  );
  await expect(science).toBeVisible();
  await expect(context.locator('.galaxy-distance')).toBeHidden();
  const compact = (await context.boundingBox())!;
  expect(compact.width).toBeLessThanOrEqual(320);
  expect(compact.height).toBeLessThan(130);
  await science.click();
  await expect(details).toBeVisible();
  await expect(context.locator('.galaxy-distance')).toBeVisible();
  await expect(science).toHaveAttribute('aria-expanded', 'true');
  await expect(context.locator('.galaxy-description')).toHaveCSS(
    'font-size',
    '13px',
  );
  await expect(
    context.getByRole('button', { name: 'Science & sources', exact: true }),
  ).toBeVisible();
  await expect(context).toContainText('Our Solar System is embedded');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 },
]) {
  test(`@webgl polished controls remain reachable at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/');
    await expect(page.locator('.solar-scene')).toHaveAttribute(
      'data-draw-calls',
      /[1-9]\d*/,
    );
    const navButtons = page.locator('.explore-hud nav button');
    for (const button of await navButtons.all()) {
      if (!(await button.isVisible())) continue;
      expect(
        await button.evaluate((element) => {
          const r = element.getBoundingClientRect();
          return (
            r.left >= 0 &&
            r.right <= innerWidth &&
            r.top >= 0 &&
            r.bottom <= innerHeight &&
            element.contains(
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
            )
          );
        }),
      ).toBe(true);
    }
    await page.screenshot({
      animations: 'disabled',
      path: test.info().outputPath('home-controls.png'),
    });
    await revealHomeTools(page);
    await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
    await page
      .getByRole('button', { name: 'Travel to Earth', exact: true })
      .click();
    const earth = page.getByRole('region', {
      name: 'Earth exploration controls',
    });
    await expect(page.locator('.solar-scene')).toHaveAttribute(
      'data-scale',
      'PLANETARY',
    );
    await expect(page.locator('.explore-location strong')).toHaveText('Earth');
    const phoneInfo = page.locator('.explore-hud .phone-info-toggle');
    if (await phoneInfo.isVisible()) {
      if ((await phoneInfo.getAttribute('aria-expanded')) !== 'true')
        await phoneInfo.click();
      await expect(phoneInfo).toHaveAttribute('aria-expanded', 'true');
    } else if (!(await earth.isVisible())) {
      await page
        .locator('details.scene-science-controls summary:visible')
        .click();
    }
    await expect(earth).toBeVisible();
    await expect(earth).toHaveCount(1);
    await expect(earth.locator('.scene-object-kind')).toContainText(
      'Ocean-bearing terrestrial planet',
    );
    const legend = earth.locator('.scene-object-details > p');
    await expect(legend).toHaveCount(1);
    await expect(legend).toHaveText(
      /ORBIT.*drag to circle.*use Camera mode to switch/i,
    );
    // These are the current in-scene objects and controls, not the retired <em> tagline.
    const compact = await phoneInfo.isVisible();
    // Keyboard shortcut badges intentionally disappear on the touch layout.
    // Assert the exact accessibility names exposed in each layout, not just a prefix.
    const actionNames = compact
      ? ['INFO', 'INTERIOR', 'RELEASE', 'SYSTEM']
      : ['INFO I', 'INTERIOR X', 'RELEASE', 'SYSTEM'];
    for (const key of await earth.locator('.object-actions kbd').all()) {
      if (compact) await expect(key).toBeHidden();
      else await expect(key).toBeVisible();
    }
    for (const name of actionNames) {
      const action = earth.getByRole('button', { name, exact: true });
      await expect(action).toBeEnabled();
      await expect(action).toBeVisible();
      await action.scrollIntoViewIfNeeded();
      const hit = await action.evaluate((button) => {
        const r = button.getBoundingClientRect();
        const x = r.x + r.width / 2,
          y = r.y + r.height / 2;
        return (
          r.width > 0 &&
          r.height > 0 &&
          x >= 0 &&
          y >= 0 &&
          x < innerWidth &&
          y < innerHeight &&
          button.contains(document.elementFromPoint(x, y))
        );
      });
      expect(
        hit,
        name + ' must be reachable at its actual on-screen center',
      ).toBe(true);
    }
    await expect(page.locator('.spatial-travel')).toHaveCount(0);
    await expect(page.locator('.solar-scene')).toHaveAttribute(
      'data-scale',
      'PLANETARY',
    );
    await page.screenshot({
      animations: 'disabled',
      path: test.info().outputPath('earth-controls.png'),
    });
    await page.getByRole('button', { name: /^INTERIOR/ }).click();
    const inspector = page.getByRole('complementary', {
      name: 'Earth 3D interior layers',
    });
    await expect(inspector).toBeVisible();
    const hudBottom = await page
      .locator('.explore-hud')
      .evaluate((e) => e.getBoundingClientRect().bottom);
    expect((await inspector.boundingBox())!.y).toBeGreaterThanOrEqual(
      hudBottom + 4,
    );
    await inspector.getByRole('button', { name: /^Mantle/ }).click();
    await expect(inspector.locator('.active-layer-note')).toContainText(
      'Mantle',
    );
    await page.screenshot({
      animations: 'disabled',
      path: test.info().outputPath('earth-interior.png'),
    });
    await page
      .getByRole('button', { name: 'RESTORE EXTERIOR', exact: true })
      .click();
    const localHub = page.locator('.explore-hud .phone-hub-toggle');
    if (
      (await localHub.isVisible()) &&
      (await localHub.getAttribute('aria-expanded')) !== 'true'
    )
      await localHub.click();
    await page.getByRole('button', { name: 'CATALOG', exact: true }).click();
    const catalog = page.getByRole('complementary', {
      name: 'Helios object catalog',
    });
    await expect(catalog).toBeVisible();
    await expect(catalog).toHaveCSS('opacity', '1');
    for (const button of await catalog
      .locator('.catalog-filters button')
      .all()) {
      const metrics = await button.evaluate((element) => ({
        font: parseFloat(getComputedStyle(element).fontSize),
        height: element.getBoundingClientRect().height,
      }));
      expect(metrics.font).toBeGreaterThanOrEqual(9);
      expect(metrics.height).toBeGreaterThanOrEqual(36);
    }

    await expect
      .poll(() =>
        catalog.evaluate((e) =>
          Math.abs(e.getBoundingClientRect().right - innerWidth),
        ),
      )
      .toBeLessThan(1);
    await catalog
      .getByRole('textbox', { name: 'SEARCH OBJECTS' })
      .fill('Proxima Centauri b');
    await expect(
      catalog.getByRole('region', {
        name: 'Proxima Centauri b catalog detail',
      }),
    ).toBeVisible();
    await page.screenshot({
      animations: 'disabled',
      path: test.info().outputPath('catalog-controls.png'),
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}

for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(
    '@webgl Milky Way route labels are separate and clickable at ' +
      viewport.width +
      'x' +
      viewport.height,
    async ({ page }) => {
      await page.setViewportSize(viewport);
      await openUniverse(page);
      const sun = page.locator('[data-galaxy-route="sun"]');
      const center = page.locator('[data-galaxy-route="sgr-a"]');
      await expect(sun).toBeVisible();
      await expect(center).toBeVisible();
      const a = (await sun.boundingBox())!;
      const b = (await center.boundingBox())!;
      expect(
        a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y,
      ).toBe(true);
      for (const label of [sun, center]) {
        await expect
          .poll(() =>
            label.evaluate((e) => {
              const r = e.getBoundingClientRect();
              const hit = document.elementFromPoint(
                r.x + r.width / 2,
                r.y + r.height / 2,
              );
              return hit === e || Boolean(hit && e.contains(hit));
            }),
          )
          .toBe(true);
      }
      await page.screenshot({
        path: test.info().outputPath('milky-way-routes.png'),
      });
      await sun.click();
      await expect(page.locator('.galaxy-interface')).toHaveCount(0);
      await expect(page.locator('.solar-scene')).toHaveAttribute(
        'data-scale',
        'LOCAL_STELLAR',
      );
      const localHub = page.locator('.explore-hud .phone-hub-toggle');
      if (
        (await localHub.isVisible()) &&
        (await localHub.getAttribute('aria-expanded')) !== 'true'
      )
        await localHub.click();
      await page.locator('.brand:visible').click();
      await openUniverseTravel(page);
      await page
        .locator('.scale-route-controls')
        .getByRole('button', { name: /^Milky Way$/i })
        .click();
      await expect(page.locator('.solar-scene')).toHaveAttribute(
        'data-galaxy-view',
        'milky-way',
      );
      await expect(page.locator('.solar-scene')).toHaveAttribute(
        'data-galaxy-target',
        '',
      );
      await center.click();
      await expect(page.locator('.solar-scene')).toHaveAttribute(
        'data-galaxy-view',
        'sgr-a',
      );
      await expect(page.locator('.solar-scene')).toHaveAttribute(
        'data-galaxy-target',
        '',
      );
    },
  );
}
