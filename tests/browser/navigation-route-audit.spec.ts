import {
  openScience,
  openUniverseControls,
  openUniverseTravel,
} from './universe-science';
import { test, expect, type Page } from '@playwright/test';
const scene = (page: Page) => page.locator('.solar-scene');
async function arrived(page: Page, id: string) {
  await expect(scene(page)).toHaveAttribute('data-galaxy-view', id);
  await expect(scene(page)).toHaveAttribute('data-galaxy-target', '');
}
async function ready(page: Page) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(scene(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Milky Way$/i })
    .click();
  await arrived(page, 'milky-way');
}
async function visit(page: Page, name: string, id: string) {
  await page
    .getByRole('button', { name: /^Destinations \d+$/, exact: true })
    .click();
  await page.getByLabel('Search Universe destinations').fill(name);
  await page
    .getByRole('button', { name: 'Visit ' + name, exact: true })
    .click();
  await arrived(page, id);
}
test('@webgl Sun marker completes the animated Wider View return without another scroll', async ({
  page,
}) => {
  test.setTimeout(45000);
  await ready(page);
  await visit(page, 'Sagittarius A*', 'sgr-a');
  await openUniverseControls(page);
  await page.getByRole('button', { name: /Wider view/, exact: true }).click();
  await arrived(page, 'milky-way');
  await page.locator('[data-galaxy-route="sun"]').click();
  await page.waitForTimeout(5500);
  console.log(
    'SUN_ROUTE_STATE',
    JSON.stringify(
      await scene(page).evaluate((e) => ({ ...(e as HTMLElement).dataset })),
    ),
  );
  await page.screenshot({ path: '.sites-runtime/v8-sun-route.png' });
  await expect(page.locator('.galaxy-interface')).toHaveCount(0, {
    timeout: 2000,
  });
  await expect(scene(page)).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  const before = await scene(page).getAttribute('data-local-camera');
  await page.mouse.move(1000, 350);
  await page.mouse.wheel(0, -500);
  await expect(scene(page)).not.toHaveAttribute('data-local-camera', before!);
});

const destinations = [
  ['Milky Way', 'milky-way'],
  ['Andromeda', 'm31'],
  ['Triangulum', 'm33'],
  ['Large Magellanic Cloud', 'lmc'],
  ['Messier 87', 'm87'],
  ['Sombrero', 'm104'],
  ['Sagittarius A*', 'sgr-a'],
  ['M87*', 'm87-bh'],
] as const;
async function solarHome(page: Page) {
  await page.locator('.brand').click();
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  await expect(scene(page)).toHaveAttribute('data-scale', 'SYSTEM');
  await expect
    .poll(async () => {
      const p = (await scene(page).getAttribute('data-local-camera'))!
        .split(',')
        .map(Number);
      return Math.hypot(p[0], p[1] - 57, p[2] - 122);
    })
    .toBeLessThan(0.1);
}
test('@webgl every Universe destination completes Wider View through the Sun neighborhood and home', async ({
  page,
}) => {
  test.setTimeout(240000);
  await ready(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (let index = 0; index < destinations.length; index++) {
    const [name, id] = destinations[index];
    if (index) {
      await openUniverseTravel(page);
      await page
        .locator('.scale-route-controls')
        .getByRole('button', { name: /^Milky Way$/i })
        .click();
      await arrived(page, 'milky-way');
    }
    if (id !== 'milky-way') await visit(page, name, id);
    await openUniverseControls(page);
    await page.getByRole('button', { name: /Wider view/, exact: true }).click();
    await arrived(
      page,
      id === 'sgr-a' ? 'milky-way' : id === 'm87-bh' ? 'm87' : 'atlas',
    );
    if (id === 'm87-bh') {
      await openUniverseControls(page);
      await page
        .getByRole('button', { name: /Wider view/, exact: true })
        .click();
      await arrived(page, 'atlas');
    }
    if (id !== 'sgr-a') await visit(page, 'Milky Way', 'milky-way');
    await page.locator('[data-galaxy-route="sun"]').click();
    await expect(page.locator('.galaxy-interface')).toHaveCount(0, {
      timeout: 15000,
    });
    await expect(scene(page)).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
    await expect(
      page.getByRole('button', { name: 'UNIVERSE', exact: true }),
    ).toBeEnabled();
    await page.mouse.move(1000, 350);
    for (let i = 0; i < 16; i++) {
      if (
        ['SYSTEM', 'PLANETARY'].includes(
          (await scene(page).getAttribute('data-scale')) || '',
        )
      )
        break;
      await page.mouse.wheel(0, -1200);
      await page.waitForTimeout(200);
    }
    await expect(scene(page)).toHaveAttribute('data-scale', /SYSTEM|PLANETARY/);
    await solarHome(page);
    console.log('UNIVERSE_END_TO_END_PASS', id);
  }
  expect(errors).toEqual([]);
});
test('@webgl repeated Sun requests cancel safely and complete without a stale transition', async ({
  page,
}) => {
  test.setTimeout(90000);
  await ready(page);
  await openScience(page);
  const button = () =>
    page.getByRole('button', {
      name: 'Approach Sun / local neighborhood',
      exact: true,
    });
  await button().click();
  await page.waitForTimeout(500);
  await button().click();
  await page.waitForTimeout(400);
  await page
    .getByRole('button', { name: 'Cancel travel', exact: true })
    .click();
  await arrived(page, 'milky-way');
  const canceled = await scene(page).getAttribute('data-galaxy-camera');
  await page.waitForTimeout(4200);
  await expect(page.locator('.galaxy-interface')).toHaveCount(1);
  expect(await scene(page).getAttribute('data-galaxy-camera')).toBe(canceled);
  await button().click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0, {
    timeout: 15000,
  });
  await expect(scene(page)).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  await solarHome(page);
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Milky Way$/i })
    .click();
  await arrived(page, 'milky-way');
  await button().click();
  await page.waitForTimeout(450);
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await page.waitForTimeout(4200);
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await expect(scene(page)).toHaveAttribute('data-scale', 'SYSTEM');
});
test('@webgl saved view return restores Earth from all eight Universe destinations', async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(scene(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
  await page
    .getByRole('button', { name: 'Travel to Earth', exact: true })
    .click();
  await expect(
    page.getByRole('region', { name: 'Earth exploration controls' }),
  ).toBeVisible();
  await expect(scene(page)).toHaveAttribute('data-scale', 'PLANETARY');
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  const earth = (await scene(page).getAttribute('data-local-camera'))!
    .split(',')
    .map(Number);
  for (const [name, id] of destinations) {
    await openUniverseTravel(page);
    await page
      .locator('.scale-route-controls')
      .getByRole('button', { name: /^Milky Way$/i })
      .click();
    await arrived(page, 'milky-way');
    if (id !== 'milky-way') await visit(page, name, id);
    const exit = page.getByRole('button', {
      name: 'Return to saved view',
      exact: true,
    });
    await expect(exit).toHaveAttribute(
      'title',
      /Restore the Solar System or nearby-star view/,
    );
    await exit.click();
    await expect(page.locator('.galaxy-interface')).toHaveCount(0);
    await expect(
      page.getByRole('region', { name: 'Earth exploration controls' }),
    ).toBeVisible();
    await expect
      .poll(async () => {
        const p = (await scene(page).getAttribute('data-local-camera'))!
          .split(',')
          .map(Number);
        return Math.hypot(...p.map((v, i) => v - earth[i]));
      })
      .toBeLessThan(2);
    console.log('SAVED_EARTH_RETURN_PASS', id);
  }
});
