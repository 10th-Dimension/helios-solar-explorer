import { test, expect, type Page, type Locator } from '@playwright/test';
async function openAt(page: Page, route: RegExp) {
  expect((await page.goto('/'))?.status()).toBe(200);
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-draw-calls',
    /[1-9]\d*/,
  );
  const travel = page.getByRole('button', { name: 'Travel', exact: true });
  if (await travel.isVisible()) await travel.click();
  await page
    .getByRole('group', { name: 'Travel by scale' })
    .getByRole('button', { name: route })
    .click();
}
async function tooltipSource(buttons: Locator) {
  // Native hover tooltips can also be inherited from a titled ancestor.
  return buttons.evaluateAll((nodes) =>
    nodes.flatMap((el) => {
      const tip = el.closest('[title]')?.getAttribute('title');
      return tip ? [tip] : [];
    }),
  );
}
test('Atlas labels keep a name without the duplicate native hover tooltip', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1917, height: 1100 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAt(page, /^universe$/i);
  const markers = page.locator('.galaxy-labels button[data-galaxy-route]'),
    m87 = page.locator('.galaxy-labels button[data-galaxy-route="m87"]');
  await expect(markers.first()).toBeVisible();
  // Atlas labels are projected and bounded to the viewport. Back away to include M87.
  await page.mouse.move(800, 475);
  for (let n = 0; n < 14 && !(await m87.isVisible()); n++) {
    await page.mouse.wheel(0, 350);
    await expect.poll(() => markers.count()).toBeGreaterThan(0);
    await page.waitForTimeout(350);
  }
  await expect(m87).toBeVisible();
  await expect(m87).toHaveAccessibleName(/Messier 87/i);
  await m87.hover();
  expect(await tooltipSource(markers)).toEqual([]);
  if ((await m87.getAttribute('data-identity-marker')) !== null) {
    await expect(m87.locator('.galaxy-marker-name')).toHaveText('Messier 87');
    await expect(m87.locator('.galaxy-marker-name')).toBeVisible();
  } else {
    await expect(m87).toHaveText(/Messier 87/);
  }
  await m87.focus();
  await expect(m87).toBeFocused();
  await expect(m87).toHaveAccessibleName(/Messier 87/i);
});
test('Neighborhood star labels retain the travel action for keyboard and no native hover duplicate', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAt(page, /^local neighborhood$/i);
  const markers = page.locator('.stellar-label-layer button[data-stellar-id]');
  const star = page
    .locator(
      '.stellar-label-layer button[data-stellar-id]:not([data-stellar-id="sol"]):visible',
    )
    .first();
  await expect(star).toBeVisible();
  const name = (await star.innerText()).trim();
  expect(name.length).toBeGreaterThan(0);
  await star.hover();
  expect(await tooltipSource(markers)).toEqual([]);
  await expect(star).toHaveAccessibleName('Travel to ' + name);
  await star.focus();
  await expect(star).toBeFocused();
  await expect(star).toHaveText(name);
});
