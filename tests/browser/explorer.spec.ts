import { revealHomeTools } from './universe-science';
import { expect, test, type Page } from '@playwright/test';
import type { ReadingLesson } from '../../app/readingLessons';
import { readingTopics } from '../../app/readingLibrary';

async function disableWebGL(page: Page) {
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
}

async function openExplorer(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await revealHomeTools(page);
  await expect(
    page.getByRole('button', { name: 'EDUCATION', exact: true }),
  ).toBeVisible();
  if (
    page.viewportSize()!.width >= 760 &&
    !(await page.locator('.webgl-fallback').isVisible())
  ) {
    await page
      .getByRole('combobox', { name: 'Graphics quality' })
      .selectOption('BALANCED');
  }
  return errors;
}

async function renderScene(page: Page) {
  const errors = await openExplorer(page);
  await page
    .getByRole('combobox', { name: 'Graphics quality' })
    .selectOption('BALANCED');
  await expect(page.locator('.solar-scene canvas')).toHaveCount(1);
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-draw-calls',
    /[1-9]\d*/,
  );
  return errors;
}

async function travelToEarth(page: Page) {
  await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
  await page
    .getByRole('button', { name: 'Travel to Earth', exact: true })
    .click();
  await expect(
    page.getByRole('region', { name: 'Earth exploration controls' }),
  ).toBeVisible();
}

test('@webgl renders one scene, selects Earth, inspects layers and keeps its leader attached', async ({
  page,
}) => {
  const errors = await renderScene(page);
  await travelToEarth(page);
  await page.getByRole('button', { name: /^INTERIOR/ }).click();
  const inspector = page.getByRole('complementary', {
    name: 'Earth 3D interior layers',
  });
  await expect(inspector).toBeVisible();
  await inspector.getByRole('button', { name: /^Mantle/ }).click();
  await expect(inspector.locator('.active-layer-note')).toContainText('Mantle');
  await inspector
    .locator('summary')
    .filter({ hasText: 'Evidence for selected interior region' })
    .click();
  await expect(inspector).toContainText(/illustrative/i);
  // The disclosure can push the note outside its scroll viewport. The leader
  // is deliberately hidden in that state; restore the note before testing it.
  await inspector
    .locator('summary')
    .filter({ hasText: 'Evidence for selected interior region' })
    .click();
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-scale',
    'PLANETARY',
  );
  await expect(page.locator('.planetary-layer-leader')).toHaveAttribute(
    'data-visible',
    'true',
  );
  const path = page.locator('.planetary-layer-leader path');
  const before = await path.getAttribute('d');
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 180);
  await expect.poll(() => path.getAttribute('d')).not.toBe(before);
  await page.mouse.move(650, 450);
  await page.mouse.down();
  await page.mouse.move(720, 480, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.solar-scene canvas')).toHaveCount(1);
  await page.getByRole('button', { name: 'RESTORE EXTERIOR' }).click();
  await expect(inspector).toHaveCount(0);
  expect(errors).toEqual([]);
});

// The installed read-through library replaces the gated classroom journeys.
const readings: readonly ReadingLesson[] = (
  readingTopics as readonly { lessons: readonly ReadingLesson[] }[]
).flatMap((topic) => topic.lessons);
for (const story of readings) {
  test(`Education 07 no-3D: ${story.id} is readable, sourced, and every answer gives its own feedback`, async ({
    page,
  }) => {
    await disableWebGL(page);
    const errors = await openExplorer(page);
    await page.getByRole('button', { name: 'EDUCATION', exact: true }).click();
    const panel = page.getByRole('complementary', { name: 'Education Mode' });
    const card = panel.locator('[data-reading-id="' + story.id + '"]');
    await card.click();
    const article = panel.getByRole('article', {
      name: story.title,
      exact: true,
    });
    await expect(article).toBeVisible();
    await expect(
      article.getByText(story.introduction, { exact: true }),
    ).toBeVisible();
    await expect(article.locator('.reading-scene')).toHaveCount(0);
    await expect(
      panel.getByRole('button', { name: 'Show current view' }),
    ).toHaveCount(0);
    for (const section of story.sections) {
      const region = article.getByRole('region', {
        name: section.title,
        exact: true,
      });
      await expect(region).toBeVisible();
      for (const paragraph of section.paragraphs)
        await expect(
          region.getByText(paragraph, { exact: true }),
        ).toBeVisible();
      const sources = region.getByRole('list', {
        name: 'Sources for ' + section.title,
      });
      const links = sources.getByRole('link');
      expect(
        await links.evaluateAll((nodes) =>
          nodes.map((n) => n.getAttribute('href')),
        ),
      ).toEqual(section.sources.map((s) => s.href));
      for (const link of await links.all())
        await expect(link).toHaveAttribute('rel', /noopener/);
    }
    // Every question is visible before any response; nothing depends on a correct answer.
    const groups = article.locator('fieldset');
    await expect(groups).toHaveCount(story.questions.length);
    for (let i = 0; i < story.questions.length; i++) {
      const q = story.questions[i],
        group = groups.nth(i);
      await expect(group.locator('legend')).toContainText(q.prompt);
      const feedback = group.getByRole('status');
      await expect(feedback).toBeEmpty();
      for (const option of q.options) {
        await group
          .getByRole('radio', { name: option.label, exact: true })
          .check();
        await expect(feedback).toContainText(
          option.id === q.correct ? 'Correct.' : 'Not quite.',
        );
        await expect(feedback).toContainText(option.feedback);
      }
      const source = story.sections.find((s) => s.id === q.sectionId)!;
      await group
        .getByRole('button', { name: 'Revisit: ' + source.title, exact: true })
        .click();
      await expect(
        article.getByRole('heading', { name: source.title, exact: true }),
      ).toBeFocused();
    }
    if (story.id === 'nebulae-hidden-stars') {
      const folds = article.locator('details.education-webb-illustration');
      await expect(folds).toHaveCount(2);
      for (const fold of await folds.all())
        await fold.locator(':scope > summary').click();
      const images = article.locator('figure img');
      await expect(images).toHaveCount(2);
      for (const img of await images.all()) {
        await img.scrollIntoViewIfNeeded();
        await expect
          .poll(() =>
            img.evaluate(
              (n) =>
                n instanceof HTMLImageElement &&
                n.complete &&
                n.naturalWidth > 0,
            ),
          )
          .toBe(true);
        await expect(img).toHaveAttribute('alt', /.{15}/);
        const figure = img.locator('..');
        await figure.getByText('Photo credits', { exact: true }).click();
        await expect(
          figure.getByRole('link', { name: /Original photo/ }),
        ).toHaveAttribute(
          'href',
          /^https:\/\/(esawebb\.org\/images\/pillarsofcreation_composite\/|www\.astropix\.org\/image\/stsci\/2022-031a)$/,
        );
      }
    }
    await article
      .getByRole('button', { name: 'Back to the lesson library' })
      .click();
    await expect(card).toBeFocused();
    await expect(page.locator('.travel-telemetry')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('@webgl closing a lesson cancels its pending interior action', async ({
  page,
}) => {
  await page.clock.install();
  await renderScene(page);
  await page.getByRole('button', { name: 'EDUCATION', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Education Mode' });
  await panel.locator('[data-reading-id="solar-sound"]').click();
  // Freeze before travel so slow GPUs cannot complete the approach before
  // the dismissal click. Then deliver arrival after the lesson is closed.
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 1000)),
  );
  await panel.locator('.reading-scene').click();
  await expect(page.locator('.spatial-travel')).toHaveCount(1);
  // The full reader owns the top-right corner. Return to the scene without
  // closing the lesson or advancing its pending trip before opening Catalog.
  await panel.getByRole('button', { name: 'Show current view' }).click();
  await expect(panel).toHaveAttribute('data-view', 'scene');
  await expect(panel.locator('#education-reading')).toBeHidden();
  await expect(
    panel.getByRole('button', { name: 'Read lesson' }),
  ).toBeVisible();
  await expect(page.locator('.spatial-travel')).toHaveCount(1);
  await page.getByRole('button', { name: 'CATALOG', exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(
    page.getByRole('complementary', { name: 'Helios object catalog' }),
  ).toBeVisible();
  await page.clock.fastForward(3000);
  await expect(page.locator('.spatial-travel')).toHaveCount(0);
  await expect(page.locator('.interior-inspector')).toHaveCount(0);
});

test('science dialog contains keyboard focus and restores it on Escape', async ({
  page,
}) => {
  await disableWebGL(page);
  await openExplorer(page);
  const trigger = page.getByRole('button', { name: 'SCIENCE', exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', {
    name: 'Scientific evidence and visualization limits',
  });
  await expect(dialog).toBeVisible();
  // Native Tab navigation may visit browser chrome (activeElement becomes body).
  // Background page controls must remain unreachable while the modal is open.
  for (let index = 0; index < 14; index++) {
    await page.keyboard.press('Tab');
    expect(
      await dialog.evaluate(
        (element) =>
          element.contains(document.activeElement) ||
          document.activeElement === document.body,
      ),
    ).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('@webgl pause and reduced motion stop the visual clock while manual travel remains available', async ({
  page,
}) => {
  await renderScene(page);
  const scene = page.locator('.solar-scene');
  await page.getByRole('button', { name: 'PAUSE MOTION', exact: true }).click();
  await expect(scene).toHaveAttribute('data-motion', 'PAUSED');
  const paused = await scene.getAttribute('data-visual-seconds');
  await travelToEarth(page);
  await expect(scene).toHaveAttribute('data-visual-seconds', paused!);
  await page
    .getByRole('button', { name: 'RESUME MOTION', exact: true })
    .click();
  await expect(scene).toHaveAttribute('data-motion', 'ANIMATED');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(scene).toHaveAttribute('data-motion', 'PAUSED');
});

test('WebGL failure still exposes world information and lesson alternatives', async ({
  page,
}) => {
  await disableWebGL(page);
  await openExplorer(page);
  await expect(
    page.getByText('3D rendering is unavailable.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
  await page
    .getByRole('button', { name: 'Travel to Earth', exact: true })
    .click();
  const information = page.getByRole('complementary', {
    name: 'Earth information',
  });
  await expect(information).toBeVisible();
  await expect(
    information.getByRole('heading', { name: 'Earth', exact: true }),
  ).toBeFocused();
  await expect(page.locator('.spatial-travel')).toHaveCount(0);
  await expect(
    information.getByRole('button', { name: 'OPEN 3D INTERIOR' }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'EDUCATION', exact: true }).click();
  await expect(
    page.getByRole('button', {
      name: 'Our Solar System',
      exact: true,
    }),
  ).toBeVisible();
});

test('narrow layout starts on AUTO and keeps lesson switching within the viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openExplorer(page);
  const fallback = await page.locator('.webgl-fallback').isVisible();
  const assertQuality = async () => {
    const graphics = page.getByRole('combobox', { name: 'Graphics quality' });
    if (fallback) {
      await expect(
        page.getByText('3D rendering is unavailable.', { exact: true }),
      ).toBeVisible();
      await expect(graphics).toHaveCount(0);
    } else {
      await expect(page.locator('.solar-scene canvas')).toHaveCount(1);
      await expect(page.locator('.solar-scene')).toHaveAttribute(
        'data-draw-calls',
        /[1-9]\d*/,
      );
      await expect(graphics).toHaveValue('AUTO');
    }
  };
  await assertQuality();
  await page.getByRole('button', { name: 'EDUCATION', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Education Mode' });
  await panel.locator('[data-reading-id="solar-sound"]').click();
  const reading = panel.getByRole('article');
  if (await page.locator('.solar-scene canvas').count()) {
    await panel.locator('.reading-scene').click();
    await expect(panel).toHaveAttribute('data-view', 'scene');
    await expect(
      page.locator('.interior-inspector .active-layer-note strong'),
    ).toContainText(/convect/i);
    await panel
      .getByRole('button', { name: 'Read lesson', exact: true })
      .click();
  } else {
    await expect(
      page.getByText('3D rendering is unavailable.', { exact: true }),
    ).toBeVisible();
    await expect(panel.locator('.reading-scene')).toHaveCount(0);
  }
  await expect(reading).toBeVisible();
  await expect(
    reading.getByRole('heading', { name: 'Check your reasoning' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  const hub = page.locator('.explore-hud .phone-hub-toggle');
  const phoneTools = page.locator('#local-tools');
  await expect(hub).toHaveAttribute('aria-expanded', 'false');
  await expect(phoneTools).toBeHidden();
  await expect(
    page.getByRole('combobox', { name: 'Graphics quality' }),
  ).toHaveCount(0);
  const savedQuality = phoneTools.locator(
    'select[aria-label="Graphics quality"]',
  );
  if (fallback) {
    await expect(savedQuality).toHaveCount(0);
  } else {
    await expect(savedQuality).toHaveCount(1);
    await expect(savedQuality).toHaveValue('AUTO');
    await expect(page.locator('.solar-scene')).toHaveAttribute(
      'data-solar-focus',
      'sun',
    );
  }
  await panel
    .getByRole('button', { name: 'Exit education', exact: true })
    .click();
  await expect(panel).toHaveCount(0);
  if ((await hub.getAttribute('aria-expanded')) !== 'true') await hub.click();
  await expect(hub).toHaveAttribute('aria-expanded', 'true');
  await expect(phoneTools).toBeVisible();
  await assertQuality();
  if (!fallback) {
    await expect(
      page.getByRole('combobox', { name: 'Graphics quality' }),
    ).toBeEnabled();
    await expect(page.locator('.solar-scene')).toHaveAttribute(
      'data-solar-focus',
      'sun',
    );
    await expect(
      page.locator('.interior-inspector .active-layer-note strong'),
    ).toContainText(/convect/i);
  } else {
    await expect(page.locator('.explore-location strong')).toHaveText(
      'Home [Our Sun]',
    );
  }
});

test('@webgl travels from the catalog to an exoplanet and returns Home', async ({
  page,
}) => {
  await renderScene(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'CATALOG', exact: true }).click();
  const catalog = page.getByRole('complementary', {
    name: 'Helios object catalog',
  });
  await catalog
    .getByRole('textbox', { name: 'SEARCH OBJECTS' })
    .fill('Proxima Centauri b');
  await expect(
    catalog.getByRole('region', { name: 'Proxima Centauri b catalog detail' }),
  ).toBeVisible();
  await catalog
    .getByRole('button', {
      name: 'TAKE ME THERE: Proxima Centauri b',
      exact: true,
    })
    .click();
  const planet = page.getByRole('region', {
    name: 'Proxima Centauri b exoplanet selection',
  });
  await expect(planet).toBeVisible();
  await expect(planet).toContainText('CONFIRMED');
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-destination-focus',
    'proxima-centauri-b',
  );
  await expect(
    planet.getByRole('button', { name: 'APPROACH', exact: true }),
  ).toHaveCount(0);
  const disclosure = page.locator('details.scene-science-controls');
  const summary = disclosure.locator(
    'summary[aria-controls="solar-overview-information"]',
  );
  const actualDock = page.locator(
    'section[aria-label="Proxima Centauri b exoplanet selection"]',
  );
  await expect(summary).toHaveAccessibleName('Hide Info: Proxima Centauri b');
  await summary.click();
  await expect(disclosure).not.toHaveAttribute('open', '');
  await expect(actualDock).toHaveCount(1);
  await expect(actualDock).toBeHidden();
  await expect(actualDock.locator('.destination-information')).toHaveCount(0);
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-destination-focus',
    'proxima-centauri-b',
  );
  await expect(page.locator('.explore-location strong')).toHaveText(
    'Proxima Centauri b',
  );
  await expect(
    planet.getByRole('button', { name: 'APPROACH', exact: true }),
  ).toHaveCount(0);
  await expect(summary).toHaveAccessibleName('Show Info: Proxima Centauri b');
  await summary.click();
  await expect(disclosure).toHaveAttribute('open', '');
  await expect(planet).toBeVisible();
  await expect(
    planet.getByRole('region', {
      name: 'Proxima Centauri b information',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    planet.getByRole('button', { name: 'APPROACH', exact: true }),
  ).toHaveCount(0);
  await planet
    .getByRole('button', { name: 'BACK TO SYSTEM', exact: true })
    .click();
  await expect(
    page.getByRole('region', { name: 'Proxima Centauri destination system' }),
  ).toBeVisible();
  await page.locator('.brand').click();
  await expect(page.locator('.system-intro')).toBeVisible();
  await expect(page.locator('.solar-scene canvas')).toHaveCount(1);
});

test('no-3D Education and Catalog never start frozen interstellar travel', async ({
  page,
}) => {
  await disableWebGL(page);
  const errors = await openExplorer(page);
  await expect(
    page.getByText('3D rendering is unavailable.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'EDUCATION', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Education Mode' });
  await panel.locator('[data-reading-id="weighing-exoplanets"]').click();
  const story = readings.find((s) => s.id === 'weighing-exoplanets')!;
  const article = panel.getByRole('article', {
    name: story.title,
    exact: true,
  });
  for (const section of story.sections) {
    await expect(
      article.getByRole('heading', { name: section.title, exact: true }),
    ).toBeVisible();
    await expect(
      article.getByText(section.paragraphs[0], { exact: true }),
    ).toBeVisible();
  }
  await expect(
    article.getByRole('button', { name: /Take me there/i }),
  ).toHaveCount(0);
  await expect(page.locator('.travel-telemetry')).toHaveCount(0);
  const location = page.locator('.explore-location strong');
  await expect(location).toHaveText('Home [Our Sun]');
  await panel
    .getByRole('button', { name: 'Exit education', exact: true })
    .click();
  await expect(panel).toHaveCount(0);
  await expect(
    page.locator('summary[aria-controls="solar-overview-information"]'),
  ).toBeFocused();
  await expect(location).toHaveText('Home [Our Sun]');
  await expect(
    page.getByText('3D rendering is unavailable.', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('.travel-telemetry')).toHaveCount(0);
  await page.getByRole('button', { name: 'CATALOG', exact: true }).click();
  const catalog = page.getByRole('complementary', {
    name: 'Helios object catalog',
  });
  await catalog
    .getByRole('textbox', { name: 'SEARCH OBJECTS' })
    .fill('Sirius A');
  await expect(
    catalog.getByRole('region', {
      name: 'Sirius A catalog detail',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    catalog.getByRole('button', {
      name: '3D TRAVEL UNAVAILABLE: Sirius A',
      exact: true,
    }),
  ).toBeDisabled();
  await expect(page.locator('.travel-telemetry')).toHaveCount(0);
  await catalog.getByRole('textbox', { name: 'SEARCH OBJECTS' }).fill('Home');
  await catalog
    .getByRole('button', { name: 'RETURN HOME: Home [Our Sun]', exact: true })
    .click();
  await expect(page.locator('.explore-location strong')).toHaveText(
    'Home [Our Sun]',
  );
  await expect(page.locator('.travel-telemetry')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('short Catalog scrolls all nine hosts without moving the scene', async ({
  page,
}) => {
  await disableWebGL(page);
  await page.setViewportSize({ width: 390, height: 500 });
  await openExplorer(page);
  await page.getByRole('button', { name: 'CATALOG', exact: true }).click();
  const catalog = page.getByRole('complementary', {
    name: 'Helios object catalog',
  });
  await catalog
    .getByRole('button', { name: 'PLANETARY SYSTEM', exact: true })
    .click();

  const rowCards = catalog.locator('.catalog-result');
  await expect(rowCards).toHaveCount(9);
  for (const index of [0, 4, 8]) {
    const card = rowCards.nth(index);
    await card.scrollIntoViewIfNeeded();
    const select = card.locator('.catalog-select');
    const travel = card.locator('.catalog-travel');
    const selectBox = await select.boundingBox();
    const travelBox = await travel.boundingBox();
    expect(selectBox).not.toBeNull();
    expect(travelBox).not.toBeNull();
    expect(travelBox!.height).toBeGreaterThanOrEqual(44);
    expect(travelBox!.x).toBeGreaterThanOrEqual(
      selectBox!.x + selectBox!.width,
    );
    expect(travelBox!.x + travelBox!.width).toBeLessThanOrEqual(390);
    await expect(travel).toBeDisabled();
    await select.click();
    await expect(select).toHaveAttribute('aria-pressed', 'true');
    await expect(catalog).toHaveAttribute('aria-hidden', 'false');
  }
  await expect(catalog.locator('.catalog-page-summary')).toContainText(
    'All 9 objects',
  );
  await expect(
    catalog.getByRole('button', { name: 'Next', exact: true }),
  ).toHaveCount(0);
  await catalog.hover();
  await page.mouse.wheel(0, 1600);
  await expect
    .poll(() => catalog.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  await catalog.focus();
  await page.keyboard.press('End');
  await expect
    .poll(() =>
      catalog.evaluate((element) =>
        Math.abs(
          element.scrollHeight - element.clientHeight - element.scrollTop,
        ),
      ),
    )
    .toBeLessThan(3);
  expect(
    await page.locator('.space-stage').evaluate((element) => element.scrollTop),
  ).toBe(0);
  await page.keyboard.press('Escape');
  // Role queries exclude hidden regions unless explicitly requested.
  await expect(
    page.getByRole('complementary', {
      name: 'Helios object catalog',
      includeHidden: true,
    }),
  ).toHaveAttribute('aria-hidden', 'true');
  const hub = page.getByRole('button', { name: 'All Controls', exact: true });
  await expect(hub).toBeVisible();
  await expect(hub).toBeFocused();
  await expect(
    page.getByRole('button', { name: 'CATALOG', exact: true }),
  ).toHaveCount(0);
});

for (const reducedMotion of [false, true]) {
  test(`@webgl Sun glow stays in the scene after repeated approaches and departures (${reducedMotion ? 'narrow, reduced motion' : 'desktop'})`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(
      reducedMotion
        ? { width: 390, height: 844 }
        : { width: 1000, height: 700 },
    );
    if (reducedMotion) {
      await page.emulateMedia({ reducedMotion: 'reduce' });
    }
    const errors = await renderScene(page);
    const shell = page.locator('main.app-shell');
    const scene = page.locator('.solar-scene');
    const canvas = scene.locator('canvas');
    const scale = page.locator('.explore-location > span');
    const controls = page.getByRole('region', {
      name: 'The Sun exploration controls',
    });
    const { solarInspectionArrival } =
      await import('../../app/solarInspection');
    const { solarSystem } = await import('../../app/spatial');
    const sunRadius = solarSystem.entities.find(
      ({ id }) => id === 'sun',
    )!.renderRadius;
    const phoneInfo = page.locator('.explore-hud .phone-info-toggle');
    const arrived = async (id: string) => {
      await expect(scene).toHaveAttribute('data-solar-focus', id);
      await expect(scene).toHaveAttribute('data-local-travel', 'false');
    };
    const showObjectInfo = async () => {
      if (await phoneInfo.isVisible()) {
        if ((await phoneInfo.getAttribute('aria-expanded')) !== 'true')
          await phoneInfo.click();
        await expect(phoneInfo).toHaveAttribute('aria-expanded', 'true');
      } else {
        const summary = page.locator(
          'summary[aria-controls="solar-overview-information"]',
        );
        if (!(await page.locator('#solar-overview-information').isVisible()))
          await summary.click();
      }
      await expect(page.locator('#solar-overview-information')).toBeVisible();
    };
    const radius = () =>
      scene.evaluate((el) => {
        const d = (el as HTMLElement).dataset;
        const c = d.localCamera!.split(',').map(Number);
        const t = d.localTarget!.split(',').map(Number);
        return Math.hypot(...c.map((x, i) => x - t[i]));
      });
    for (let visit = 0; visit < 2; visit++) {
      await revealHomeTools(page);
      await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
      await page
        .getByRole('button', { name: 'Travel to The Sun', exact: true })
        .click();
      await arrived('sun');
      await showObjectInfo();
      await expect(controls).toBeVisible();
      const box = (await canvas.boundingBox())!;
      const framing = solarInspectionArrival(
        'sun',
        sunRadius,
        box.width / box.height,
        34,
      );
      await expect
        .poll(async () => Math.abs((await radius()) - framing.distance))
        .toBeLessThan(0.1);
      await expect
        .poll(async () =>
          Number(await scene.getAttribute('data-solar-focus-offset')),
        )
        .toBeLessThan(0.003);
      if (await phoneInfo.isVisible()) {
        await phoneInfo.click();
        await expect(phoneInfo).toHaveAttribute('aria-expanded', 'false');
      }
      const point = await canvas.evaluate((surface) => {
        const { x, y, width, height } = surface.getBoundingClientRect();
        const options = [
          [x + 40, y + 100],
          [x + width * 0.73, y + height * 0.62],
          [x + width * 0.55, y + height * 0.65],
          [x + width * 0.35, y + height * 0.7],
        ];
        const hit = options.find(
          ([px, py]) => document.elementFromPoint(px, py) === surface,
        );
        return hit ? { x: hit[0], y: hit[1] } : null;
      });
      expect(point).not.toBeNull();
      await page.mouse.move(point!.x, point!.y);
      // A valid framed arrival is farther than the 30-unit planetary boundary.
      // Cross it with a real, hit-tested wheel gesture before checking the glow
      // on the way back out; simply checking SYSTEM at arrival is insufficient.
      await page.mouse.wheel(
        0,
        (100 * Math.log(25 / framing.distance)) / Math.log(1.45),
      );
      await expect
        .poll(async () => Math.abs((await radius()) - 25))
        .toBeLessThan(0.45);
      await expect
        .poll(async () =>
          Math.abs(Number(await scene.getAttribute('data-wheel-pending'))),
        )
        .toBeLessThan(0.01);
      await expect(scene).toHaveAttribute('data-solar-focus', 'sun');
      await expect(scene).toHaveAttribute('data-scale', 'PLANETARY');
      await expect(scale).toHaveText('PLANETARY');
      // Leave with the real wheel path while the Sun remains selected. A
      // selection reset alone cannot fix the screen-fixed orange background.
      const near = await radius();
      await page.mouse.wheel(0, 2400);
      // 320 normalized pixels is the cap for one real event.
      const expectedOut = near * Math.pow(1.45, 3.2);
      await expect
        .poll(async () => Math.abs((await radius()) / expectedOut - 1))
        .toBeLessThan(0.03);
      await expect
        .poll(async () =>
          Math.abs(Number(await scene.getAttribute('data-wheel-pending'))),
        )
        .toBeLessThan(0.01);
      await expect(scene).toHaveAttribute('data-solar-focus', 'sun');
      await expect(scene).toHaveAttribute('data-scale', 'SYSTEM');
      await expect(scale).toHaveText('SYSTEM');
      await expect(shell).toHaveCSS('background-image', 'none');
      await expect(canvas).toHaveCount(1);
      await showObjectInfo();
      await page.getByRole('button', { name: 'SYSTEM', exact: true }).click();
      await expect(scene).toHaveAttribute('data-solar-focus', '');
      await expect(controls).toHaveCount(0);
      await expect(scale).toHaveText('SYSTEM');
      await expect(shell).toHaveCSS('background-image', 'none');
    }
    await testInfo.attach('departed-sun-system', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    // Switching worlds must not replace the orange haze with another tint.
    await revealHomeTools(page);
    await page.getByRole('button', { name: 'WORLDS', exact: true }).click();
    await page
      .getByRole('button', { name: 'Travel to Earth', exact: true })
      .click();
    await arrived('earth');
    await showObjectInfo();
    await expect(
      page.getByRole('region', { name: 'Earth exploration controls' }),
    ).toBeVisible();
    await expect(shell).toHaveCSS('background-image', 'none');
    await page.getByRole('button', { name: 'SYSTEM', exact: true }).click();
    await expect(scale).toHaveText('SYSTEM');
    await expect(shell).toHaveCSS('background-color', 'rgb(3, 5, 9)');
    await testInfo.attach('departed-system', {
      body: await page.screenshot(),
      contentType: 'image/png',
    });
    expect(errors).toEqual([]);
  });
}

test('@webgl render diagnostics refresh after long frames', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.clock.install();
  const errors = await renderScene(page);
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 1000)),
  );
  const scene = page.locator('.solar-scene');
  // Resume between second boundaries after a suspended/slow frame. Metrics
  // must refresh even when the clamped animation step never crosses a second.
  for (let frame = 0; frame < 3; frame++) {
    await scene.evaluate((element) => {
      const node = element as HTMLElement;
      node.dataset.drawCalls = 'stale';
      node.dataset.scale = 'STALE';
    });
    const gap =
      2500 - (await page.evaluate(() => Math.floor(performance.now()) % 1000));
    await page.clock.fastForward(gap);
    expect(await scene.getAttribute('data-draw-calls')).toMatch(/^[1-9]\d*$/);
    expect(await scene.getAttribute('data-scale')).toBe('SYSTEM');
  }
  expect(errors).toEqual([]);
});
