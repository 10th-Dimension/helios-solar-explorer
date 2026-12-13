import { revealHomeTools } from './universe-science';
import { expect, test, type Page, type Locator } from '@playwright/test';
import { EDUCATION_STORAGE_KEY, lessons } from '../../app/education';

async function openEducation(page: Page, no3d = true) {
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
  if (!no3d) {
    await page
      .getByRole('combobox', { name: 'Graphics quality' })
      .selectOption('BALANCED');
    await expect(page.locator('.solar-scene')).toHaveAttribute(
      'data-draw-calls',
      /[1-9]\d*/,
    );
  }
  await page.getByRole('button', { name: 'EDUCATION', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Education Mode' });
  await expect(panel.locator('.education-lesson-card')).toHaveCount(
    lessons.length,
  );
  return { panel, errors };
}
async function stage(panel: Locator, title: string) {
  await panel.locator('.education-outline-toggle').click();
  await panel
    .getByRole('navigation', { name: 'Lesson stage map' })
    .getByRole('button', { name: title, exact: false })
    .click();
  await expect(
    panel.getByRole('heading', { name: title, exact: true }),
  ).toBeFocused();
}
async function progress(page: Page) {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? '{}'),
    EDUCATION_STORAGE_KEY,
  );
}
async function fits(page: Page, target: Locator) {
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
}

test('education polish: desktop entries fit the library and remain reachable on short screens', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { panel, errors } = await openEducation(page);
  const reading = panel.locator('#education-reading');
  const entries = lessons.map((lesson) =>
    panel.getByRole('button', {
      name: `Start lesson: ${lesson.title}`,
      exact: true,
    }),
  );
  for (const entry of entries) {
    await fits(page, entry);
    await expect(entry).toBeInViewport({ ratio: 0.99 });
  }
  await page.screenshot({
    path: testInfo.outputPath('education-library-desktop.png'),
  });
  // At laptop height the teacher guide and cards share a scrollable reading pane.
  // Require each action to be fully reachable without scrolling the whole page.
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(reading).toHaveCSS('overflow-y', 'auto');
  for (const entry of entries) {
    await entry.scrollIntoViewIfNeeded();
    await fits(page, entry);
    await expect(entry).toBeInViewport({ ratio: 0.99 });
    await expect(entry).toBeEnabled();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }
  await entries[0].scrollIntoViewIfNeeded();
  const first = panel.locator('.education-lesson-card').first();
  await first.getByText('About this journey', { exact: true }).click();
  for (const objective of lessons[0].objectives)
    await expect(first).toContainText(objective);
  expect(errors).toEqual([]);
});

test('education polish: browsing, resume, replacement confirmation and all-stage completion are independent', async ({
  page,
}) => {
  const lesson = lessons.find((item) => item.id === 'inside-the-sun')!;
  const { panel, errors } = await openEducation(page);
  await panel
    .getByRole('button', { name: `Start lesson: ${lesson.title}` })
    .click();
  await stage(panel, lesson.stages.at(-1)!.title);
  await panel
    .getByRole('button', { name: 'Use this alternative for this stage' })
    .click();
  await panel.getByRole('radio').first().check();
  await expect(
    panel.getByRole('button', { name: 'Complete lesson', exact: true }),
  ).toHaveCount(0);
  await panel
    .getByRole('button', { name: 'Continue unfinished stage' })
    .click();
  await expect(
    panel.getByRole('heading', { name: lesson.stages[0].title, exact: true }),
  ).toBeFocused();
  await panel
    .getByRole('button', { name: 'Lesson library', exact: true })
    .click();
  await panel
    .getByRole('button', {
      name: 'Start lesson: Inside the Planets',
      exact: true,
    })
    .click();
  await expect(
    panel.getByRole('region', { name: 'Confirm changing lesson' }),
  ).toBeVisible();
  await panel.getByRole('button', { name: 'Keep current lesson' }).click();
  await panel
    .getByRole('button', {
      name: `Resume lesson: ${lesson.title}`,
      exact: true,
    })
    .click();
  expect((await progress(page)).alternativeStageIds).toEqual([
    lesson.stages.at(-1)!.id,
  ]);
  await panel
    .getByRole('button', { name: 'Pause lesson', exact: true })
    .click();
  await page.reload();
  await revealHomeTools(page);
  await page.getByRole('button', { name: 'EDUCATION', exact: true }).click();
  await panel
    .getByRole('button', { name: 'Resume lesson', exact: true })
    .click();
  for (const item of lesson.stages.slice(0, -1).reverse()) {
    await stage(panel, item.title);
    await panel
      .getByRole('button', { name: 'Use this alternative for this stage' })
      .click();
    await panel.getByRole('radio').first().check();
  }
  await panel
    .getByRole('button', { name: 'Complete lesson', exact: true })
    .click();
  await expect(panel).toContainText(
    'Finishing a journey records participation, not a perfect score.',
  );
  expect((await progress(page)).attemptCompleted).toBe(true);
  await page.reload();
  await revealHomeTools(page);
  await page.getByRole('button', { name: 'EDUCATION', exact: true }).click();
  await expect(
    panel.getByRole('heading', { name: 'Lesson complete', exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('education polish: long evidence never hides the route to alternatives or questions', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const { panel, errors } = await openEducation(page);
  await panel
    .getByRole('button', {
      name: 'Start lesson: Inside the Planets',
      exact: true,
    })
    .click();
  const flow = panel.getByRole('navigation', {
    name: 'Current stage sections',
  });
  await flow.getByRole('button', { name: /Read/ }).click();
  await panel.locator('.source-inspector > summary').click();
  await expect(panel.locator('.source-inspector-body')).toBeVisible();
  await flow.getByRole('button', { name: /Check/ }).click();
  await expect(panel.getByRole('radio').first()).toBeFocused();
  await fits(page, panel.getByRole('radio').first());
  await panel.getByRole('radio').first().check();
  await expect(panel.locator('.education-feedback')).toContainText('Not quite');
  await panel.locator('.education-next-hint').click();
  await expect(panel.locator('.education-alternative > summary')).toBeFocused();
  await panel
    .getByRole('button', { name: 'Use this alternative for this stage' })
    .click();
  const next = panel.getByRole('button', { name: /^Next stage/ });
  await expect(next).toBeEnabled();
  await expect(next).toBeFocused();
  await flow.getByRole('button', { name: /Check/ }).click();
  await page.screenshot({
    path: testInfo.outputPath('education-workspace-desktop.png'),
  });
  await panel
    .getByRole('button', { name: 'Retry question', exact: true })
    .click();
  await expect(panel.getByRole('radio').first()).toBeFocused();
  await expect(
    panel.getByRole('button', { name: /^Next stage/ }),
  ).toBeDisabled();
  expect(errors).toEqual([]);
});

test('education polish: no-question stages keep useful Check navigation', async ({
  page,
}) => {
  const { panel } = await openEducation(page);
  await panel
    .getByRole('button', {
      name: 'Start lesson: Our Solar System',
      exact: true,
    })
    .click();
  const unquizzed = lessons[0].stages.find((item) => !item.question)!;
  await stage(panel, unquizzed.title);
  await panel
    .getByRole('navigation', { name: 'Current stage sections' })
    .getByRole('button', { name: /Check/ })
    .click();
  await expect(
    panel.getByRole('region', { name: 'Check your understanding' }),
  ).toBeFocused();
  await expect(panel.locator('.education-no-question')).toBeVisible();
  await panel.locator('.education-next-hint').click();
  await panel
    .getByRole('button', { name: 'Use this alternative for this stage' })
    .click();
  const next = panel.getByRole('button', { name: /^Next stage/ });
  await expect(next).toBeEnabled();
  await expect(next).toBeFocused();
  await page.keyboard.press('Enter');
  await panel.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(
    panel.getByRole('heading', { name: unquizzed.title }),
  ).toBeFocused();
  await expect(
    panel.getByRole('button', { name: 'Use this alternative for this stage' }),
  ).toBeDisabled();
});

test('education polish: keyboard resize, stage-map focus and Escape preserve the workspace', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { panel } = await openEducation(page);
  await panel
    .getByRole('button', { name: 'Start lesson: Inside the Sun', exact: true })
    .click();
  const handle = panel.getByRole('separator', { name: 'Resize lesson panel' });
  await handle.focus();
  const before = Number(await handle.getAttribute('aria-valuenow'));
  await page.keyboard.press('ArrowLeft');
  await expect(handle).toHaveAttribute('aria-valuenow', String(before + 24));
  await page.keyboard.press('Enter');
  await expect(handle).toHaveAttribute('aria-valuenow', '620');
  const toggle = panel.locator('.education-outline-toggle');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toBeFocused();
  await stage(panel, lessons[1].stages[0].title);
  await expect(
    panel.getByRole('heading', {
      name: lessons[1].stages[0].title,
      exact: true,
    }),
  ).toBeFocused();
  await expect(panel).toBeVisible();
});

for (const width of [390, 320])
  test(`education polish: ${width}px written route is readable without horizontal overflow`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { panel, errors } = await openEducation(page);
    await fits(
      page,
      panel.getByRole('button', {
        name: 'Start lesson: Our Solar System',
        exact: true,
      }),
    );
    await panel
      .getByRole('button', {
        name: 'Start lesson: Inside the Sun',
        exact: true,
      })
      .click();
    await expect(panel.locator('.education-alternative')).toHaveAttribute(
      'open',
      '',
    );
    await panel.locator('.education-next-hint').click();
    const alternative = panel.getByRole('button', {
      name: 'Use this alternative for this stage',
    });
    await alternative.press('Enter');
    await expect(alternative).toBeDisabled();
    await alternative.evaluate((button: HTMLButtonElement) => button.click());
    await expect(
      panel.getByRole('status').filter({
        hasText: 'Written alternative recorded for this stage.',
      }),
    ).toBeVisible();
    await expect(panel.getByRole('radio').first()).toBeFocused();
    await expect(panel.getByRole('radio').first()).not.toBeChecked();
    const stageId = lessons[1].stages[0].id;
    await expect
      .poll(async () => (await progress(page)).alternativeStageIds)
      .toEqual([stageId]);
    expect((await progress(page)).observedStageIds).not.toContain(stageId);
    await fits(page, panel.getByRole('radio').first());
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const header = await page.locator('.explore-hud').boundingBox();
    const bounds = await panel.boundingBox();
    expect(bounds!.y).toBeGreaterThanOrEqual(header!.y + header!.height - 1);
    await page.screenshot({
      path: testInfo.outputPath(`education-written-${width}.png`),
    });
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect.poll(async () => (await progress(page)).status).toBe('paused');
    expect((await progress(page)).alternativeStageIds).toEqual([stageId]);
    expect(errors).toEqual([]);
  });

test('@webgl education polish: mobile scene retains the task and a direct written route', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { panel, errors } = await openEducation(page, false);
  await panel
    .getByRole('button', { name: 'Start lesson: Inside the Sun', exact: true })
    .click();
  await panel.locator('.education-travel').click();
  const guide = panel.getByRole('region', { name: 'Current scene task' });
  await expect(guide).toContainText(lessons[1].stages[0].instruction);
  await expect(panel).toHaveAttribute('data-view', 'scene');
  await expect(page.locator('.interior-inspector')).toBeVisible();
  await expect(guide).toContainText('Exploration recorded');
  await fits(page, guide);
  await page.screenshot({
    path: testInfo.outputPath('education-mobile-scene.png'),
  });
  await guide.getByRole('button', { name: 'Go to question' }).click();
  await expect(panel.getByRole('radio').first()).toBeFocused();
  await expect(panel).toHaveAttribute('data-view', 'lesson');
  await panel.getByRole('button', { name: 'View scene', exact: true }).click();
  await panel.getByRole('button', { name: 'Read lesson', exact: true }).click();
  await expect(page.locator('.solar-scene canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('@webgl education polish: switching topics during travel cannot open a stale interior', async ({
  page,
}) => {
  await page.clock.install();
  const { panel, errors } = await openEducation(page, false);
  await panel
    .getByRole('button', {
      name: 'Start lesson: Inside the Planets',
      exact: true,
    })
    .click();
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 1000)),
  );
  await panel.locator('.education-travel').click();
  await expect(page.locator('.spatial-travel')).toHaveCount(1);
  await stage(panel, lessons[2].stages[1].title);
  await page.clock.fastForward(4000);
  await expect(page.locator('.interior-inspector')).toHaveCount(0);
  expect((await progress(page)).observedStageIds).not.toContain(
    lessons[2].stages[1].id,
  );
  await panel.locator('.education-travel').click();
  await panel
    .getByRole('button', { name: 'Pause lesson', exact: true })
    .click();
  await page.clock.fastForward(4000);
  await expect(page.locator('.interior-inspector')).toHaveCount(0);
  await panel
    .getByRole('button', { name: 'Resume lesson', exact: true })
    .click();
  await panel.locator('.education-travel').click();
  await expect(page.locator('.interior-inspector')).toBeVisible();
  expect(errors).toEqual([]);
});

test('@webgl education polish: leaving a planet topic cancels its delayed selection and approach', async ({
  page,
}) => {
  await page.clock.install();
  const { panel, errors } = await openEducation(page, false);
  await panel
    .getByRole('button', {
      name: 'Start lesson: Beyond Our Solar System',
      exact: true,
    })
    .click();
  await stage(panel, lessons[3].stages[1].title);
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 1000)),
  );
  await panel.locator('.education-travel').click();
  await panel.locator('.education-travel').click();
  await stage(panel, lessons[3].stages[2].title);
  await page.clock.fastForward(12000);
  await expect(
    page.getByRole('region', {
      name: 'Proxima Centauri b exoplanet selection',
    }),
  ).toHaveCount(0);
  expect((await progress(page)).observedStageIds).not.toContain(
    lessons[3].stages[1].id,
  );
  await expect(page.locator('.solar-scene canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('education polish: landscape reading, stage map and completion controls stay usable', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const { panel, errors } = await openEducation(page);
  await panel
    .getByRole('button', { name: 'Start lesson: Inside the Sun', exact: true })
    .click();
  await panel.locator('.education-outline-toggle').click();
  await page.screenshot({
    path: testInfo.outputPath('education-stage-map-landscape.png'),
  });
  await panel
    .getByRole('navigation', { name: 'Lesson stage map' })
    .getByRole('button', { name: /Plasma rises and sinks/ })
    .click();
  await panel
    .getByRole('navigation', { name: 'Current stage sections' })
    .getByRole('button', { name: /Check/ })
    .click();
  const firstRadio = panel.getByRole('radio').first();
  await expect(firstRadio).toBeFocused();
  await fits(page, firstRadio);
  expect(
    await firstRadio.evaluate((element) => {
      const r = element.getBoundingClientRect();
      return (
        element ===
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
      );
    }),
  ).toBe(true);
  await firstRadio.check();
  await panel.locator('.education-next-hint').click();
  await panel
    .getByRole('button', { name: 'Use this alternative for this stage' })
    .click();
  await panel.getByRole('button', { name: /^Next stage/ }).click();
  await expect(
    panel.getByRole('heading', {
      name: lessons[1].stages[3].title,
      exact: true,
    }),
  ).toBeFocused();
  await page.screenshot({
    path: testInfo.outputPath('education-reading-landscape.png'),
  });
  expect(errors).toEqual([]);
});

test('@webgl education polish: landscape scene guide and interior occupy separate usable columns', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { panel, errors } = await openEducation(page, false);
  await panel
    .getByRole('button', { name: 'Start lesson: Inside the Sun', exact: true })
    .click();
  await panel.locator('.education-travel').click();
  const inspector = page.locator('.interior-inspector');
  await expect(inspector).toBeVisible();
  await expect(panel).toHaveAttribute('data-view', 'scene');
  await fits(page, panel);
  await fits(page, inspector);
  const left = (await inspector.boundingBox())!,
    right = (await panel.boundingBox())!;
  expect(left.x + left.width).toBeLessThanOrEqual(right.x);
  const hud = (await page.locator('.explore-hud').boundingBox())!;
  expect(left.y).toBeGreaterThan(hud.y + hud.height);
  expect(left.width).toBeLessThanOrEqual(340);
  expect(right.width).toBeLessThanOrEqual(300);
  expect(right.height).toBeLessThanOrEqual(190);
  expect(
    (await panel.locator('.education-header').boundingBox())!.height,
  ).toBeLessThanOrEqual(60);
  // Panels merely not overlapping is insufficient: preserve a central area
  // large enough to orbit the actual object, not a thin strip of exposed sky.
  const dragRegion = {
    x: left.x + left.width + 12,
    y: Math.max(100, hud.y + hud.height + 24),
    width: right.x - (left.x + left.width) - 24,
    height: 180,
  };
  expect(dragRegion.width).toBeGreaterThanOrEqual(160);
  expect(dragRegion.x).toBeLessThan(844 / 2);
  expect(dragRegion.x + dragRegion.width).toBeGreaterThan(844 / 2);
  expect(dragRegion.y + dragRegion.height).toBeLessThan(390);
  expect(
    await page.evaluate((area) => {
      const canvas = document.querySelector('.solar-scene canvas');
      return [0, 0.5, 1].every((fx) =>
        [0, 0.5, 1].every(
          (fy) =>
            document.elementFromPoint(
              area.x + area.width * fx,
              area.y + area.height * fy,
            ) === canvas,
        ),
      );
    }, dragRegion),
  ).toBe(true);
  const scene = page.locator('.solar-scene');
  const cameraBefore = await scene.getAttribute('data-local-camera');
  expect(cameraBefore).not.toBeNull();
  await page.mouse.move(dragRegion.x + 30, dragRegion.y + 50);
  await page.mouse.down();
  await page.mouse.move(
    dragRegion.x + dragRegion.width - 30,
    dragRegion.y + 90,
    { steps: 6 },
  );
  await page.mouse.up();
  await expect
    .poll(() => scene.getAttribute('data-local-camera'))
    .not.toBe(cameraBefore);
  await inspector.getByRole('button', { name: /^Convective zone/ }).click();
  await panel.getByRole('button', { name: 'Read lesson', exact: true }).click();
  await panel.locator('.education-outline-toggle').click();
  await panel
    .getByRole('navigation', { name: 'Lesson stage map' })
    .getByRole('button', { name: /Plasma rises and sinks/ })
    .click();
  await panel.locator('.education-travel').click();
  await expect(
    panel.getByRole('region', { name: 'Current scene task' }),
  ).toContainText('Exploration recorded');
  await page.screenshot({
    path: testInfo.outputPath('education-scene-landscape.png'),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await fits(page, panel);
  await fits(page, inspector);
  expect(
    (await panel.locator('.education-header').boundingBox())!.height,
  ).toBeLessThanOrEqual(60);
  expect((await panel.boundingBox())!.height).toBeLessThanOrEqual(190);
  await page.screenshot({
    path: testInfo.outputPath('education-scene-resized-portrait.png'),
  });
  expect(errors).toEqual([]);
});

test('@webgl education polish: desktop stage map stays named and resizable beside its live scene', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const { panel, errors } = await openEducation(page, false);
  await panel
    .getByRole('button', {
      name: 'Start lesson: Inside the Planets',
      exact: true,
    })
    .click();
  await panel.locator('.education-travel').click();
  await expect(page.locator('.interior-inspector')).toBeVisible();
  await panel.locator('.education-outline-toggle').click();
  await expect(
    panel
      .getByRole('navigation', { name: 'Lesson stage map' })
      .getByRole('button'),
  ).toHaveCount(lessons[2].stages.length);
  await page.screenshot({
    path: testInfo.outputPath('education-stage-map-desktop.png'),
  });
  await expect(page.locator('.solar-scene canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});
