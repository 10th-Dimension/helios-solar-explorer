import { expect, test, type Page } from '@playwright/test';
import { BRIDGE_IN } from '../../app/cosmicJourney';
import { solarNavigationEnvelope } from '../../app/solarDisplayScale';

const scene = (page: Page) => page.locator('.solar-scene');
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

async function closeCompactTools(page: Page, domain: 'local' | 'atlas') {
  const hub = page.locator(
    domain === 'local'
      ? '.explore-hud .phone-hub-toggle'
      : '.galaxy-header .phone-hub-toggle',
  );
  if (!(await hub.isVisible())) return;
  if ((await hub.getAttribute('aria-expanded')) === 'true') await hub.click();
  await expect(hub).toHaveAttribute('aria-expanded', 'false');
  await expect(
    page.locator(domain === 'local' ? '#local-tools' : '#atlas-tools'),
  ).toBeHidden();
}

const scaleNames = [
  'Earth',
  'Sun',
  'Solar System',
  'Local Neighborhood',
  'Milky Way',
  'Universe',
];

async function selectScale(page: Page, name: string) {
  const scope = (await page.locator('.galaxy-interface').isVisible())
    ? page.locator('.galaxy-interface')
    : page.locator('.explore-hud');
  const travel = scope.getByRole('button', { name: 'Travel', exact: true });
  if (
    (await travel.isVisible()) &&
    (await travel.getAttribute('aria-expanded')) !== 'true'
  )
    await travel.click();
  await scope
    .getByRole('group', { name: 'Travel by scale', exact: true })
    .getByRole('button', { name: new RegExp('^' + name + '$', 'i') })
    .click();
}

async function pointAtCanvas(page: Page) {
  const point = await scene(page).evaluate((host) => {
    const r = host.getBoundingClientRect();
    for (const [u, v] of [
      [0.5, 0.49],
      [0.62, 0.46],
      [0.41, 0.43],
      [0.74, 0.44],
      [0.65, 0.7],
      [0.34, 0.65],
    ]) {
      const x = r.x + r.width * u,
        y = r.y + r.height * v;
      if (document.elementFromPoint(x, y)?.matches('canvas')) return { x, y };
    }
    throw Error('No unobstructed scene canvas');
  });
  await page.mouse.move(point.x, point.y);
}

async function wheelTo(
  page: Page,
  delta: number,
  expected: string,
  limit: number,
  pause: number,
  compactLocalReturnSamples?: Array<Record<string, unknown>>,
) {
  // A different aim mid-gesture is a deliberate request for a different
  // galaxy or Galactic Center. Retain the same real canvas point per leg.
  await pointAtCanvas(page);
  const logPerPixel = Math.log(1.45) / 100;
  // Account for the full bounded pending input as well as an individual
  // notch; WebKit may drain that input before the next real wheel dispatch.
  const nearBridge = BRIDGE_IN * Math.exp(480 * logPerPixel) * 1.1;
  for (let i = 0; i < limit; i++) {
    let realDelta = delta;
    if (compactLocalReturnSamples) {
      const before = await scene(page).evaluate((host) => ({
        active: host.getAttribute('data-galaxy-active') === 'true',
        view: host.getAttribute('data-galaxy-view'),
        sunDistance: Number(host.getAttribute('data-galaxy-sun-distance')),
        bridge: Number(host.getAttribute('data-galaxy-bridge')),
        localCamera: host.getAttribute('data-local-camera'),
        localWheelSteps: Number(host.getAttribute('data-wheel-steps')),
        time: performance.now(),
      }));
      // The old final capped -320px event could go 5000→1522.6 on return,
      // across the compact Local Neighborhood altogether. Preserve real
      // large outer events; when measured geometry gets within reach of a
      // full notch, use a smaller ordinary inward event to reach the actual
      // Local Neighborhood checkpoint, never a Travel or scale shortcut.
      if (!before.active) {
        compactLocalReturnSamples.push({ phase: 'already-local', before });
        return;
      }
      expect(before.view).toBe('milky-way');
      expect(
        Number.isFinite(before.sunDistance) && before.sunDistance > 0,
      ).toBe(true);
      if (before.sunDistance <= nearBridge) {
        const aspect = await scene(page).evaluate(
          (el) => el.clientWidth / el.clientHeight,
        );
        expect(5000 * Math.exp(-50 * logPerPixel)).toBeGreaterThan(
          solarNavigationEnvelope(aspect).stellarClassification,
        );
        realDelta = -50;
      }
      compactLocalReturnSamples.push({
        phase: 'before-wheel',
        index: i,
        before,
        realDelta,
        nearBridge,
      });
    }
    await page.mouse.wheel(0, realDelta);
    await page.waitForTimeout(pause);
    const s = await scene(page).evaluate((host) => ({
      active: host.getAttribute('data-galaxy-active') === 'true',
      view: host.getAttribute('data-galaxy-view'),
      target: host.getAttribute('data-galaxy-target'),
    }));
    if (compactLocalReturnSamples) {
      const after = await scene(page).evaluate((host) => ({
        active: host.getAttribute('data-galaxy-active') === 'true',
        view: host.getAttribute('data-galaxy-view'),
        sunDistance: Number(host.getAttribute('data-galaxy-sun-distance')),
        bridge: Number(host.getAttribute('data-galaxy-bridge')),
        localCamera: host.getAttribute('data-local-camera'),
        localWheelSteps: Number(host.getAttribute('data-wheel-steps')),
        scale: host.getAttribute('data-scale'),
        time: performance.now(),
      }));
      compactLocalReturnSamples.push({
        phase: 'after-wheel',
        index: i,
        realDelta,
        after,
      });
    }
    if (
      expected === 'local'
        ? !s.active
        : s.active &&
          s.view === expected &&
          (!s.target || (expected === 'atlas' && s.target === 'atlas'))
    )
      return;
  }
  throw Error('Physical wheel never entered ' + expected);
}

for (const [width, height, wide] of [
  [1440, 900, true],
  [433, 875, false],
] as const) {
  test(
    '@webgl wheel handoff preserves scale navigation: ' + width + 'px',
    async ({ page }, info) => {
      test.setTimeout(100000);
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      expect((await page.goto('/'))?.status()).toBe(200);
      await expect(scene(page)).toHaveAttribute('data-draw-calls', /[1-9]\d*/, {
        timeout: 30000,
      });
      const compactOriginalCanvas = wide
        ? null
        : await scene(page).locator('canvas').elementHandle();
      await compactTools(page, 'local');
      const quality = page.getByRole('combobox', { name: 'Graphics quality' });
      await expect(quality).toBeVisible();
      await quality.selectOption('BALANCED');
      await expect(quality).toHaveValue('BALANCED');
      const localHeader = page.locator('.explore-hud');
      const localTravel = localHeader.getByRole('button', {
        name: 'Travel',
        exact: true,
      });
      const localScaleGroup = localHeader.getByRole('group', {
        name: 'Travel by scale',
      });
      const localHide = localHeader.getByRole('button', {
        name: /^hide hud$/i,
      });
      await expect(localHide).toBeVisible();
      if (wide) {
        await expect(localTravel).toBeHidden();
        await expect(localScaleGroup.getByRole('button')).toHaveCount(6);
      } else {
        await expect(localTravel).toBeVisible();
        await expect(localScaleGroup).toBeHidden();
      }
      await selectScale(page, 'Local Neighborhood');
      await expect(scene(page)).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
      await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
      const compactDepartureCamera = wide
        ? null
        : await scene(page).evaluate((el) =>
            (el.getAttribute('data-local-camera') ?? '').split(',').map(Number),
          );
      await wheelTo(page, 1000, 'milky-way', 28, 140);
      await wheelTo(page, 1250, 'atlas', 22, 135);
      await pointAtCanvas(page);
      for (let i = 0; i < 14; i++) {
        await page.mouse.wheel(0, 1200);
        await page.waitForTimeout(105);
      }
      await page.waitForTimeout(300);
      // The original return/Hide HUD action ordering is still present,
      // but on phones it is a peer belonging to All Controls.
      await compactTools(page, 'atlas');
      const groupActions = page.locator('.galaxy-header .galaxy-view-actions');
      await expect(groupActions.getByRole('button').nth(0)).toHaveText(
        'Return to saved view',
      );
      await expect(groupActions.getByRole('button').nth(1)).toHaveText(
        /^hide hud$/i,
      );
      await groupActions.getByRole('button').nth(1).click({ trial: true });
      await expect(
        page.getByRole('button', { name: /^hide hud$/i }),
      ).toHaveCount(1);
      // Do not allow an open compact panel to intercept the actual return
      // gestures. The existing pointAtCanvas still hit-tests each physical leg.
      await closeCompactTools(page, 'atlas');
      await wheelTo(page, -1000, 'milky-way', 26, 155);
      const compactReturnSamples: Array<Record<string, unknown>> = [];
      await wheelTo(
        page,
        -950,
        'local',
        25,
        140,
        wide ? undefined : compactReturnSamples,
      );
      await expect(scene(page)).toHaveAttribute('data-galaxy-active', 'false');
      await expect(scene(page)).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
      if (!wide) {
        await expect
          .poll(async () =>
            Math.abs(
              Number(await scene(page).getAttribute('data-wheel-pending')),
            ),
          )
          .toBeLessThan(0.1);
        await expect(scene(page)).toHaveAttribute(
          'data-scale',
          'LOCAL_STELLAR',
        );
        const local = await scene(page).evaluate((el) => ({
          camera: (el.getAttribute('data-local-camera') ?? '')
            .split(',')
            .map(Number),
          pending: Number(el.getAttribute('data-wheel-pending')),
          aspect: el.clientWidth / el.clientHeight,
        }));
        const radius = Math.hypot(...local.camera);
        const threshold = solarNavigationEnvelope(
          local.aspect,
        ).stellarClassification;
        expect(local.camera).toHaveLength(3);
        expect(local.camera.every(Number.isFinite)).toBe(true);
        expect(radius).toBeGreaterThan(threshold);
        // Actual local return must stay in the physical bridge endpoint band:
        // clipped radius5000 through at most one fresh ordinary -50px step.
        const minimumReturnedRadius =
          5000 * Math.exp((-50 * Math.log(1.45)) / 100);
        expect(radius).toBeGreaterThanOrEqual(minimumReturnedRadius * 0.97);
        expect(radius).toBeLessThanOrEqual(5000 * 1.03);
        expect(compactDepartureCamera).not.toBeNull();
        expect(compactDepartureCamera).toHaveLength(3);
        expect(compactDepartureCamera!.every(Number.isFinite)).toBe(true);
        const departureRadius = Math.hypot(...compactDepartureCamera!);
        const departureRay = compactDepartureCamera!.map(
          (v) => v / departureRadius,
        );
        const returnedRay = local.camera.map((v) => v / radius);
        const rayError = Math.hypot(
          ...returnedRay.map((v, i) => v - departureRay[i]),
        );
        expect(rayError).toBeLessThan(0.03);
        // Local physical camera diagnostics publish once per wall second.
        // Cross the next sample with no input to prove the return is settled,
        // not a transient Local label while an old wheel keeps moving.
        await page.waitForTimeout(1400);
        await expect(scene(page)).toHaveAttribute(
          'data-galaxy-active',
          'false',
        );
        await expect(scene(page)).toHaveAttribute(
          'data-scale',
          'LOCAL_STELLAR',
        );
        const settled = await scene(page).evaluate((el) => ({
          camera: (el.getAttribute('data-local-camera') ?? '')
            .split(',')
            .map(Number),
          pending: Number(el.getAttribute('data-wheel-pending')),
        }));
        expect(settled.camera).toHaveLength(3);
        expect(settled.camera.every(Number.isFinite)).toBe(true);
        expect(Math.abs(settled.pending)).toBeLessThan(0.1);
        expect(
          Math.hypot(...settled.camera.map((v, i) => v - local.camera[i])),
        ).toBeLessThan(0.05);
        expect(Math.hypot(...settled.camera)).toBeCloseTo(radius, 1);
        expect(
          compactReturnSamples.some((sample) => sample.realDelta === -50),
        ).toBe(true);
        expect(compactOriginalCanvas).not.toBeNull();
        expect(
          await compactOriginalCanvas!.evaluate(
            (el) =>
              el === document.querySelector('.solar-scene canvas') &&
              el.isConnected,
          ),
        ).toBe(true);
        await info.attach('compact-physical-return', {
          body: JSON.stringify({
            samples: compactReturnSamples,
            local,
            radius,
            threshold,
            minimumReturnedRadius,
            compactDepartureCamera,
            rayError,
            settled,
          }),
          contentType: 'application/json',
        });
      }

      const hud = page.locator('.explore-hud');
      await expect(hud).toBeVisible();
      await expect(hud).toHaveAttribute('aria-hidden', 'false');
      await compactTools(page, 'local');
      await expect(
        hud.getByRole('combobox', { name: 'Graphics quality' }),
      ).toBeVisible();
      await expect(
        hud.getByRole('button', { name: 'Controls', exact: true }),
      ).toBeVisible();
      const travel = hud.getByRole('button', { name: 'Travel', exact: true });
      if (wide) await expect(travel).toBeHidden();
      else {
        await expect(travel).toBeVisible();
        await expect(travel).toHaveAttribute('aria-expanded', 'false');
        await travel.click();
      }
      const group = hud.getByRole('group', { name: 'Travel by scale' });
      for (const name of scaleNames) {
        const route = group.getByRole('button', {
          name: new RegExp('^' + name + '$', 'i'),
        });
        await expect(route).toBeVisible();
        await route.click({ trial: true });
      }
      await group.getByRole('button', { name: /^sun$/i }).click();
      await expect(scene(page)).toHaveAttribute('data-solar-focus', 'sun');
      await expect(scene(page)).toHaveAttribute('data-local-travel', 'false');
      // Selecting a Travel route closes All Controls on a phone. Reopen
      // that actual disclosure before the original real Hide HUD action.
      await compactTools(page, 'local');
      // Manual HUD hiding must continue to take precedence over wide-route continuity.
      await expect(
        page.getByRole('button', { name: /^hide hud$/i }),
      ).toHaveCount(1);
      await localHide.click();
      const restore = page.getByRole('button', { name: /Restore HUD/i });
      await expect(restore).toBeVisible();
      await expect(hud).toHaveAttribute('aria-hidden', 'true');
      await restore.click();
      await expect(restore).toBeHidden();
      await expect(hud).toHaveAttribute('aria-hidden', 'false');
    },
  );
}
