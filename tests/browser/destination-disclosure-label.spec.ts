import { expect, test, type Locator, type Page } from '@playwright/test';

const closed = 'Show info & controls';
const opened = 'Hide info & controls';
const scene = (page: Page) => page.locator('.solar-scene');
const caption = (trigger: Locator) =>
  trigger.locator('.destination-disclosure-action');

async function openExplorer(page: Page, width: number) {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 980 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect((await page.goto('/'))?.status()).toBe(200);
  await expect(scene(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
}

async function verifyCaption(trigger: Locator, title: string, isOpen: boolean) {
  const label = caption(trigger);
  const expected = isOpen ? opened : closed;
  await expect(label).toHaveText(expected);
  await expect(label).toBeVisible();
  await expect(trigger).toHaveAccessibleName(title + ': ' + expected);
  const attrs = await label.evaluate((element) => {
    const labelBox = element.getBoundingClientRect();
    const labelStyle = getComputedStyle(element);
    const title = element.parentElement!.querySelector('.destination-name')!;
    const toggleBox = element.parentElement!.getBoundingClientRect();
    const caret = element.querySelector('svg')!;
    return {
      left: labelBox.left,
      right: labelBox.right,
      viewport: innerWidth,
      glow: labelStyle.textShadow,
      labelFont: parseFloat(labelStyle.fontSize),
      titleFont: parseFloat(getComputedStyle(title).fontSize),
      height: toggleBox.height,
      iconOnly: caret.getAttribute('aria-hidden'),
      rotation: getComputedStyle(caret).transform,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  expect(attrs.left).toBeGreaterThanOrEqual(-1);
  expect(attrs.right).toBeLessThanOrEqual(attrs.viewport + 1);
  expect(attrs.scrollWidth).toBeLessThanOrEqual(attrs.viewport + 1);
  expect(attrs.labelFont).toBeGreaterThanOrEqual(12);
  expect(attrs.labelFont).toBeLessThan(attrs.titleFont);
  expect(attrs.height).toBeGreaterThanOrEqual(43.5);
  expect(attrs.glow).not.toBe('none');
  expect(attrs.iconOnly).toBe('true');
  expect(attrs.rotation === 'none').toBe(!isOpen);
}

async function expectTools(content: Locator, solarWorlds = false) {
  for (const name of ['EDUCATION', 'SCIENCE']) {
    await expect(
      content.getByRole('button', { name, exact: true }),
    ).toBeEnabled();
  }
  const worlds = content.getByRole('button', { name: 'WORLDS', exact: true });
  if (solarWorlds) {
    await expect(worlds).toBeEnabled();
    await worlds.click();
    await expect(worlds).toHaveAttribute('aria-expanded', 'true');
    await worlds.click();
    await expect(worlds).toHaveAttribute('aria-expanded', 'false');
  } else {
    await expect(worlds).toHaveCount(0);
  }
}

for (const width of [1440, 390]) {
  test(
    '@webgl Home labels disclosure actions visibly at ' + width,
    async ({ page }, info) => {
      await openExplorer(page, width);
      const card = page.locator('details.scene-science-controls');
      const summary = card.locator(':scope > summary');
      const content = card.locator('#solar-overview-information');
      await expect(content).toBeHidden();
      await verifyCaption(summary, 'Home [Our Sun]', false);
      await summary.focus();
      await page.keyboard.press('Enter');
      await expect(content).toBeVisible();
      await verifyCaption(summary, 'Home [Our Sun]', true);
      await expectTools(content, true);
      await page.screenshot({
        path: info.outputPath('home-' + width + '-shown.png'),
      });
      await summary.press('Space');
      await expect(content).toBeHidden();
      await verifyCaption(summary, 'Home [Our Sun]', false);
      await expect(summary).toBeFocused();
    },
  );
}

test('@webgl GJ 832 catalog arrival preserves the native show/hide disclosure', async ({
  page,
}, info) => {
  await openExplorer(page, 1440);
  await page.getByRole('button', { name: 'CATALOG', exact: true }).click();
  const catalog = page.getByRole('complementary', {
    name: 'Helios object catalog',
  });
  await catalog.getByRole('textbox', { name: 'SEARCH OBJECTS' }).fill('GJ 832');
  await catalog
    .locator('.catalog-results .catalog-select')
    .filter({ has: page.getByText('GJ 832', { exact: true }) })
    .click();
  await catalog
    .getByRole('button', { name: 'TAKE ME THERE: GJ 832', exact: true })
    .click();
  await expect(scene(page)).toHaveAttribute(
    'data-destination-anchor',
    'gj-832',
  );
  await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
  const card = page.locator('details.scene-science-controls');
  const summary = card.locator(':scope > summary');
  const content = card.locator('#solar-overview-information');
  // Preserve prior open preference; exercise both states either way.
  if (await content.isVisible()) await summary.click();
  await verifyCaption(summary, 'GJ 832', false);
  await summary.click();
  await expect(content).toBeVisible();
  await verifyCaption(summary, 'GJ 832', true);
  await expectTools(content);
  await page.screenshot({ path: info.outputPath('gj832-open.png') });
  await content.getByRole('button', { name: 'SCIENCE', exact: true }).focus();
  await page.keyboard.press('Escape');
  await expect(summary).toBeFocused();
  await verifyCaption(summary, 'GJ 832', false);
});

test('@webgl Universe mobile disclosure relabels and still moves to Wider view', async ({
  page,
}, info) => {
  await openExplorer(page, 390);
  const travel = page.getByRole('button', { name: 'Travel', exact: true });
  if (await travel.isVisible()) await travel.click();
  await page
    .getByRole('group', { name: 'Travel by scale' })
    .getByRole('button', { name: /Milky Way/i })
    .click();
  await expect(scene(page)).toHaveAttribute('data-galaxy-view', 'milky-way');
  const trigger = page.locator('.galaxy-context-toggle');
  const content = page.locator('.galaxy-context-details');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(content).toBeHidden();
  await verifyCaption(trigger, 'Milky Way', false);
  await trigger.focus();
  await page.keyboard.press('Space');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await verifyCaption(trigger, 'Milky Way', true);
  await expectTools(content);
  await page.screenshot({ path: info.outputPath('milky-way-controls.png') });
  await content.getByRole('button', { name: /Wider view/i }).click();
  await expect(scene(page)).toHaveAttribute('data-galaxy-view', 'atlas');
  if (await content.isVisible()) await trigger.click();
  await verifyCaption(trigger, 'Islands of light', false);
  await trigger.press('Enter');
  await verifyCaption(trigger, 'Islands of light', true);
});
