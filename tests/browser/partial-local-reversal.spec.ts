import { test, expect, type Page } from '@playwright/test';

// The decorative sky is camera-centered and looks healthy even when the real
// catalog is behind the far plane. Count only projected, unobstructed catalog
// anchors, then click a mesh using the same physical canvas path as a visitor.
async function picks(page: Page) {
  return page.locator('.stellar-label-layer').evaluate((layer) => {
    const area = layer.getBoundingClientRect();
    const all = Array.from(
      layer.querySelectorAll<HTMLButtonElement>('button[data-stellar-id]'),
    ).flatMap((b) => {
      const id = b.dataset.stellarId!,
        rect = b.getBoundingClientRect();
      const leader = layer.querySelector<SVGLineElement>(
        `line[data-stellar-id="${id}"]`,
      );
      if (!leader || !rect.width || !rect.height) return [];
      const x = area.left + leader.x1.baseVal.value,
        y = area.top + leader.y1.baseVal.value;
      return [
        {
          id,
          x,
          y,
          reachable:
            document.elementFromPoint(x, y)?.matches('canvas') === true,
        },
      ];
    });
    return all.filter(
      (a) =>
        a.id !== 'sol' &&
        a.reachable &&
        all.every(
          (b) => b.id === a.id || Math.hypot(a.x - b.x, a.y - b.y) > 25,
        ),
    );
  });
}

test('@webgl partial bridge out-in-out preserves real catalog and repeatable wheel control', async ({
  page,
}, info) => {
  test.setTimeout(140_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  // Unlike the settled-turn v30 tests, retain animation and reverse in the overlap.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const scene = page.locator('.solar-scene'),
    canvas = scene.locator('canvas').first();
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  const travel = page.getByRole('button', { name: 'Travel', exact: true });
  if (
    (await travel.isVisible()) &&
    (await travel.getAttribute('aria-expanded')) !== 'true'
  )
    await travel.click();
  await page.getByRole('button', { name: /^Local Neighborhood$/i }).click();
  await expect(scene).toHaveAttribute('data-local-travel', 'false');
  await expect.poll(async () => (await picks(page)).length).toBeGreaterThan(0);
  const wheelSpot = async () => {
    const pt = await scene.evaluate((h) => {
      const b = h.getBoundingClientRect();
      for (const [u, v] of [
        [0.5, 0.5],
        [0.65, 0.45],
        [0.42, 0.48],
        [0.75, 0.4],
        [0.62, 0.6],
      ]) {
        const x = b.x + b.width * u,
          y = b.y + b.height * v;
        if (document.elementFromPoint(x, y)?.matches('canvas')) return { x, y };
      }
      throw Error('No unobstructed canvas for wheel');
    });
    await page.mouse.move(pt.x, pt.y);
  };
  const receipts = [];
  for (let cycle = 0; cycle < 3; cycle++) {
    await wheelSpot();
    // Stop before the Milky Way is fully displayed. Do NOT wait for settled
    // galaxy travel, and do not inject wheel events into the scene code.
    for (let i = 0; i < 24; i++) {
      if ((await scene.getAttribute('data-galaxy-active')) === 'true') break;
      await page.mouse.wheel(0, 280);
      await page.waitForTimeout(160);
    }
    await expect(canvas).toHaveAttribute(
      'aria-label',
      /3D Universe navigation/,
    );
    const weight = await scene.getAttribute('data-galaxy-bridge');
    expect(
      Number(weight),
      'reversed in the overlap, not the full galaxy',
    ).toBeLessThan(0.85);
    await wheelSpot();
    for (let i = 0; i < 30; i++) {
      if ((await scene.getAttribute('data-galaxy-active')) === 'false') break;
      await page.mouse.wheel(0, -290);
      await page.waitForTimeout(150);
    }
    await expect(canvas).toHaveAttribute(
      'aria-label',
      'Solar System 3D navigation',
    );
    await expect(scene).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
    // Wait past full local frame sampling. An empty sky with an old Local HUD
    // no longer passes. At the center of this explicit map, the local origin is Sol.
    await expect
      .poll(
        async () =>
          Math.hypot(
            ...(await scene.getAttribute('data-local-camera'))!
              .split(',')
              .map(Number),
          ),
        {
          message:
            'returned inside the 6000-unit rearm band around the catalog',
        },
      )
      .toBeLessThan(6000);
    await expect
      .poll(async () => (await picks(page)).length, {
        message: 'real, clickable foreground catalog stars',
      })
      .toBeGreaterThan(0);
    const candidates = await picks(page);
    receipts.push({
      cycle,
      bridgeWeight: weight,
      verifiedPickCount: candidates.length,
      eye: await scene.getAttribute('data-local-camera'),
    });
  }
  const [target] = await picks(page);
  expect(target).toBeTruthy();
  await page.mouse.click(target.x, target.y);
  await expect(scene).toHaveAttribute('data-destination-anchor', target.id, {
    timeout: 25_000,
  });
  await expect(scene).toHaveAttribute('data-scale', 'STELLAR_SYSTEM');
  await info.attach('repeated-mid-bridge-returns', {
    body: JSON.stringify({ receipts, picked: target.id }),
    contentType: 'application/json',
  });
});
