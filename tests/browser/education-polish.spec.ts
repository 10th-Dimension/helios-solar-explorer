import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  educationReducer,
  initialEducationSession,
  EDUCATION_STORAGE_KEY,
} from '../../app/education';
import { revealHomeTools } from './universe-science';

const ids = [
  'solar-scales',
  'mars-pressure',
  'jupiter-jets',
  'solar-sound',
  'nearby-parallax',
  'weighing-exoplanets',
  'nebulae-hidden-stars',
  'andromeda-cepheid-distance',
  'eht-nearer-harder-to-image',
];
const card = (panel: Locator, id: string) =>
  panel.locator('[data-reading-id="' + id + '"]');
const educationButton = (page: Page) =>
  page.getByRole('button', { name: 'EDUCATION', exact: true });
const allLessons = (panel: Locator) =>
  panel.getByRole('button', { name: 'All lessons', exact: true });
const scene = (page: Page) => page.locator('.solar-scene');

async function library(page: Page, no3d = true) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  if (no3d)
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
  await revealHomeTools(page);
  if (no3d) await expect(page.locator('.webgl-fallback')).toBeVisible();
  else await expect(scene(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await educationButton(page).click();
  const panel = page.getByRole('complementary', { name: 'Education Mode' });
  await expect(panel).toHaveAttribute('data-view', 'library');
  await expect(panel.locator('[data-reading-id]')).toHaveCount(9);
  return { panel, errors };
}

test('Education 01: a valid saved classroom session cannot restore the old menu or be erased', async ({
  page,
}) => {
  const started = educationReducer(initialEducationSession(), {
    type: 'start',
    lessonId: 'inside-the-planets',
  });
  const saved = JSON.stringify(
    educationReducer(started, { type: 'alternative' }),
  );
  expect(started.lessonId).toBe('inside-the-planets');
  // Seed just once per browser context: a reload cannot conceal deletion of the old record.
  await page.addInitScript(
    ({ key, value }) => {
      if (!sessionStorage.getItem('helios.qa.education.seeded')) {
        localStorage.setItem(key, value);
        sessionStorage.setItem('helios.qa.education.seeded', '1');
      }
    },
    { key: EDUCATION_STORAGE_KEY, value: saved },
  );
  const { panel, errors } = await library(page);
  expect(
    await panel
      .locator('[data-reading-id]')
      .evaluateAll((elements) =>
        elements.map((e) => e.getAttribute('data-reading-id')),
      ),
  ).toEqual(ids);
  await expect(
    panel.getByText(
      /Start where you left off|Teacher guide|Start lesson: Inside the Planets/i,
    ),
  ).toHaveCount(0);
  await card(panel, ids[8]).click();
  await expect(panel.getByRole('article')).toBeVisible();
  await expect(panel.getByRole('group')).toHaveCount(3);
  await allLessons(panel).click();
  await expect(card(panel, ids[8])).toBeFocused();
  await page.reload();
  await revealHomeTools(page);
  await educationButton(page).click();
  await expect(panel).toHaveAttribute('data-view', 'library');
  expect(
    await page.evaluate(
      (key) => localStorage.getItem(key),
      EDUCATION_STORAGE_KEY,
    ),
  ).toBe(saved);
  expect(errors).toEqual([]);
});

for (const [name, width, height] of [
  ['desktop', 1280, 720],
  ['phone', 390, 844],
  ['landscape', 844, 390],
] as const) {
  test(
    'Education 02 ' +
      name +
      ': every card is reachable and text/questions fit without horizontal scrolling',
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      const { panel, errors } = await library(page);
      for (const id of ids) {
        const target = card(panel, id);
        await target.scrollIntoViewIfNeeded();
        await expect(target).toBeInViewport({ ratio: 0.9 });
      }
      await card(panel, ids[8]).press('Enter');
      const region = panel.getByRole('region', { name: 'Lesson workspace' });
      await expect(region).toBeVisible();
      const last = region.getByRole('button', {
        name: 'Back to the lesson library',
      });
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport({ ratio: 0.9 });
      expect(
        await region.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      ).toBe(true);
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth + 1 &&
            scrollY === 0,
        ),
      ).toBe(true);
      await last.click();
      await expect(card(panel, ids[8])).toBeFocused();
      expect(errors).toEqual([]);
    },
  );
}

test('Education 03: minimize, expand, Escape, keyboard resizing, and card focus preserve the reading workspace', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  const { panel, errors } = await library(page);
  await card(panel, 'mars-pressure').press('Enter');
  const label = await cardNameFromHeading(panel);
  const heading = panel.getByRole('heading', { name: label, exact: true });
  await expect(heading).toBeFocused();
  const handle = panel.getByRole('separator', { name: 'Resize lesson panel' });
  await handle.press('Home');
  await expect(handle).toHaveAttribute('aria-valuenow', '380');
  await handle.press('ArrowLeft');
  await expect(handle).toHaveAttribute('aria-valuenow', '404');
  await handle.press('Enter');
  await expect(handle).toHaveAttribute('aria-valuenow', '620');
  const field = panel.locator('fieldset').last();
  await field.getByRole('radio').first().check();
  await expect(field.getByRole('status')).not.toBeEmpty();
  const value = await field.locator('input:checked').inputValue();
  const region = panel.getByRole('region', { name: 'Lesson workspace' });
  const top = await region.evaluate((e) => e.scrollTop);
  await panel.getByRole('button', { name: 'Minimize', exact: true }).click();
  await expect(panel).toHaveAttribute('data-view', 'minimized');
  await expect(panel.locator('#education-reading')).toHaveJSProperty(
    'inert',
    true,
  );
  await panel.getByRole('button', { name: 'Expand education' }).press('Escape');
  await expect(region).toBeVisible();
  await expect(field.locator('input:checked')).toHaveValue(value);
  await expect
    .poll(() => region.evaluate((e) => e.scrollTop))
    .toBeCloseTo(top, 0);
  await allLessons(panel).click();
  await expect(card(panel, 'mars-pressure')).toBeFocused();
  await card(panel, 'mars-pressure').press('Escape');
  await expect(panel).toHaveCount(0);
  expect(errors).toEqual([]);
});
async function cardNameFromHeading(panel: Locator) {
  return (await panel.locator('h2').innerText()).trim();
}

const trips = [
  ['solar-scales', 0, 'world', 'jupiter'],
  ['solar-scales', 1, 'world', 'venus'],
  ['mars-pressure', 0, 'world', 'mars'],
  ['jupiter-jets', 0, 'world', 'jupiter'],
  ['solar-sound', 0, 'interior', 'sun'],
  ['nearby-parallax', 0, 'star', 'proxima-centauri'],
  ['weighing-exoplanets', 0, 'planet', 'proxima-centauri-b'],
  ['nebulae-hidden-stars', 0, 'galaxy', 'pillars-of-creation'],
  ['nebulae-hidden-stars', 1, 'galaxy', 'cosmic-cliffs'],
  ['andromeda-cepheid-distance', 0, 'galaxy', 'm31'],
  ['eht-nearer-harder-to-image', 0, 'galaxy', 'sgr-a'],
  ['eht-nearer-harder-to-image', 1, 'galaxy', 'm87-bh'],
] as const;

// Software-WebGL fixture creation can consume >80s before a page exists.
// Keep the strict configured per-assertion timeout; allow setup plus real travel/return.
test.describe('actual Education scene trips', () => {
  test.describe.configure({ timeout: 210000 });
  for (const [id, index, kind, destination] of trips) {
    test(
      '@webgl Education 04 ' +
        id +
        ' actually reaches ' +
        destination +
        ' and retains its story',
      async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const { panel, errors } = await library(page, false);
        await card(panel, id).click();
        const title = await cardNameFromHeading(panel);
        const question = panel.locator('fieldset').first();
        await question.getByRole('radio').first().check();
        const choice = await question.locator('input:checked').inputValue();
        await panel.locator('.reading-scene').nth(index).click();
        if (kind === 'galaxy') {
          await expect(scene(page)).toHaveAttribute(
            'data-galaxy-view',
            destination,
          );
          await expect(scene(page)).toHaveAttribute('data-galaxy-target', '');
          await expect(page.locator('.galaxy-status')).toContainText(
            'Exploring',
          );
          await expect(panel).toHaveAttribute('data-view', 'scene');
        } else if (kind === 'star' || kind === 'planet') {
          await expect(scene(page)).toHaveAttribute(
            'data-destination-anchor',
            'proxima-centauri',
          );
          if (kind === 'planet')
            await expect(scene(page)).toHaveAttribute(
              'data-destination-focus',
              destination,
            );
          else
            await expect(scene(page)).toHaveAttribute(
              'data-destination-focus',
              '',
            );
        } else {
          await expect(scene(page)).toHaveAttribute(
            'data-solar-focus',
            destination,
          );
          if (kind === 'interior')
            await expect(
              page.locator('.interior-inspector .active-layer-note strong'),
            ).toContainText(/convect/i);
        }
        const read = panel.getByRole('button', {
          name: 'Read lesson',
          exact: true,
        });
        if (await read.isVisible()) await read.click();
        await expect(
          panel.getByRole('article', { name: title, exact: true }),
        ).toBeVisible();
        await expect(question.locator('input:checked')).toHaveValue(choice);
        await allLessons(panel).click();
        await expect(card(panel, id)).toBeFocused();
        expect(errors).toEqual([]);
      },
    );
  }

  test('@webgl Education 05: a reading can return from a Universe nebula straight to a different Solar reading target', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { panel, errors } = await library(page, false);
    await card(panel, 'nebulae-hidden-stars').click();
    await panel.locator('.reading-scene').first().click();
    await expect(scene(page)).toHaveAttribute(
      'data-galaxy-view',
      'pillars-of-creation',
    );
    await expect(scene(page)).toHaveAttribute('data-galaxy-target', '');
    await expect(page.locator('.galaxy-status')).toContainText('Exploring');
    await panel
      .getByRole('button', { name: 'Read lesson', exact: true })
      .click();
    await allLessons(panel).click();
    await card(panel, 'solar-scales').click();
    await panel.locator('.reading-scene').first().click();
    await expect(page.locator('.galaxy-interface')).toHaveCount(0);
    await expect(scene(page)).toHaveAttribute('data-solar-focus', 'jupiter');
    await expect(page.locator('.solar-scene canvas')).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}); // actual Education scene trips

test("@webgl Education 06: switching stories cancels the retired story's pending exoplanet child selection", async ({
  page,
}) => {
  await page.clock.install();
  const { panel, errors } = await library(page, false);
  await card(panel, 'weighing-exoplanets').click();
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 1000)),
  );
  await panel.locator('.reading-scene').click();
  await allLessons(panel).click();
  await card(panel, 'mars-pressure').click();
  await page.clock.fastForward(12000);
  await expect(
    page.getByRole('region', {
      name: 'Proxima Centauri b exoplanet selection',
    }),
  ).toHaveCount(0);
  await expect(scene(page)).not.toHaveAttribute(
    'data-destination-focus',
    'proxima-centauri-b',
  );
  expect(errors).toEqual([]);
});
