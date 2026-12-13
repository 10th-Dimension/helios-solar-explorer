import { openUniverseControls, openUniverseTravel } from './universe-science';
import {
  galaxyById,
  atlasPosition as catalogAtlasPosition,
} from '../../app/galaxies';
import { atlasToGalactic } from '../../app/ScaleBridge';
import { test, expect, type Page } from '@playwright/test';
import * as THREE from 'three';
async function ready(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-draw-calls',
    /[1-9]\d*/,
  );
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Milky Way$/i })
    .click();
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-galaxy-target',
    '',
  );
}
async function visit(page: Page, name: string, id: string) {
  await page
    .getByRole('button', { name: /^Destinations \d+$/, exact: true })
    .click();
  await page.getByLabel('Search Universe destinations').fill(name);
  await page
    .getByRole('button', { name: 'Visit ' + name, exact: true })
    .click();
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-galaxy-view',
    id,
  );
  await expect(page.locator('.solar-scene')).toHaveAttribute(
    'data-galaxy-target',
    '',
  );
}
async function wheelUntil(
  page: Page,
  accept: () => Promise<boolean>,
  delta: number,
  max = 30,
) {
  for (let i = 0; i < max; i++) {
    if (await accept()) return;
    await page.mouse.wheel(0, delta);
    await page.waitForTimeout(170);
  }
  expect(
    await accept(),
    JSON.stringify(
      await page
        .locator('.solar-scene')
        .evaluate((e) => ({ ...(e as HTMLElement).dataset })),
    ),
  ).toBe(true);
}
test('@webgl compact nuclei remain continuous across both host boundaries and Home works', async ({
  page,
}) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await ready(page);
  const h = page.locator('.solar-scene');
  expect(await h.getAttribute('data-renderer')).toMatch(/NVIDIA.*RTX 4050/i);
  for (const [name, id, parent] of [
    ['Sagittarius A*', 'sgr-a', 'milky-way'],
    ['M87*', 'm87-bh', 'm87'],
  ]) {
    await visit(page, name, id);
    await page.screenshot({ path: '.sites-runtime/v6-' + id + '-close.png' });
    await page.mouse.move(1000, 350);
    await wheelUntil(
      page,
      async () => (await h.getAttribute('data-galaxy-view')) === parent,
      180,
      20,
    );
    await page.waitForTimeout(300);
    const outer = Number(await h.getAttribute('data-galaxy-radius'));
    expect(outer).toBeGreaterThan(65 / 256);
    expect(outer).toBeLessThan(1);
    await page.screenshot({
      path: '.sites-runtime/v6-' + id + '-host-boundary.png',
    });
    await wheelUntil(
      page,
      async () => (await h.getAttribute('data-galaxy-view')) === id,
      -180,
      12,
    );
    await page.screenshot({ path: '.sites-runtime/v6-' + id + '-return.png' });
    await openUniverseTravel(page);
    await page
      .locator('.scale-route-controls')
      .getByRole('button', { name: /^Solar System$/i })
      .click();
    await expect(page.locator('.galaxy-interface')).toHaveCount(0);
    await expect(h).toHaveAttribute('data-scale', 'SYSTEM');
    const cam = (await h.getAttribute('data-local-camera'))!
      .split(',')
      .map(Number);
    expect(Math.hypot(cam[0], cam[1] - 57, cam[2] - 122)).toBeLessThan(0.1);
    await openUniverseTravel(page);
    await page
      .locator('.scale-route-controls')
      .getByRole('button', { name: /^Milky Way$/i })
      .click();
    await expect(h).toHaveAttribute('data-galaxy-target', '');
  }
  expect(errors).toEqual([]);
});
test('@webgl Milky Way center zoom and arm shortcut choose different destinations', async ({
  page,
}) => {
  test.setTimeout(150000);
  await ready(page);
  const h = page.locator('.solar-scene');
  await page.screenshot({ path: '.sites-runtime/v6-milky-way-overview.png' });
  const center = page
    .locator('.galaxy-labels button')
    .filter({ hasText: 'Galactic center' });
  await center.hover();
  await wheelUntil(
    page,
    async () => (await h.getAttribute('data-galaxy-view')) === 'sgr-a',
    -250,
    30,
  );
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Milky Way$/i })
    .click();
  await expect(h).toHaveAttribute('data-galaxy-target', '');
  const xyz = (await h.getAttribute('data-galaxy-camera'))!
      .split(',')
      .map(Number),
    camera = new THREE.PerspectiveCamera(42, 1440 / 1000, 0.005, 2000);
  camera.position.fromArray(xyz);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const arm = new THREE.Vector3(3, 0, -2).project(camera);
  await page.mouse.move((arm.x + 1) * 720, (1 - arm.y) * 500);
  await page.mouse.wheel(0, -250);
  await page.waitForTimeout(250);
  expect(await h.getAttribute('data-galaxy-view')).toBe('milky-way');
  await page.screenshot({ path: '.sites-runtime/v6-arm-home-route.png' });
  await wheelUntil(
    page,
    async () => (await page.locator('.galaxy-interface').count()) === 0,
    -700,
    30,
  );
  await expect(h).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  await wheelUntil(
    page,
    async () =>
      ['SYSTEM', 'PLANETARY'].includes(
        (await h.getAttribute('data-scale')) || '',
      ),
    -1000,
    15,
  );
  await expect(page.locator('canvas')).toHaveCount(1);
});

test('@webgl repeated Wider View shrinks both nuclei without a scale blowup', async ({
  page,
}) => {
  test.setTimeout(150000);
  await ready(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const h = page.locator('.solar-scene');
  for (const [name, id, parent] of [
    ['M87*', 'm87-bh', 'm87'],
    ['Sagittarius A*', 'sgr-a', 'milky-way'],
  ]) {
    for (let cycle = 0; cycle < 3; cycle++) {
      await visit(page, name, id);
      await page.waitForTimeout(180);
      if (cycle === 1) {
        await page.mouse.move(1000, 400);
        await page.mouse.down();
        await page.mouse.move(1050, 300, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(180);
      }
      await page.screenshot({
        path: '.sites-runtime/v6-' + id + '-orbit-' + cycle + '.png',
      });
      const start = Number(await h.getAttribute('data-galaxy-radius')) / 256;
      await openUniverseControls(page);
      await page
        .getByRole('button', { name: /Wider view/, exact: true })
        .click();
      await page.waitForTimeout(160);
      const samples: number[] = [];
      for (let i = 0; i < 8; i++) {
        samples.push(Number(await h.getAttribute('data-galaxy-radius')));
        if (i === 0 || i === 3 || i === 7)
          await page.screenshot({
            path:
              '.sites-runtime/v6-' + id + '-wider-' + cycle + '-' + i + '.png',
          });
        await page.waitForTimeout(230);
      }
      await expect(h).toHaveAttribute('data-galaxy-view', parent);
      await expect(h).toHaveAttribute('data-galaxy-target', '');
      expect(samples[0]).toBeLessThan(start * 2.5);
      for (let i = 1; i < samples.length; i++)
        expect(samples[i]).toBeGreaterThanOrEqual(samples[i - 1] - 0.002);
      expect(samples[samples.length - 1]).toBeGreaterThan(10);
      console.log('WIDER_DISPLAY_RADII', id, cycle, JSON.stringify(samples));
    }
  }
});

test('@webgl closest approach tilt and partial retreat preserves the lensed star tunnel', async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1793, height: 982 });
  await ready(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const h = page.locator('.solar-scene');
  for (const [name, id] of [
    ['Sagittarius A*', 'sgr-a'],
    ['M87*', 'm87-bh'],
  ]) {
    await visit(page, name, id);
    await page.mouse.move(1200, 400);
    await wheelUntil(
      page,
      async () => Number(await h.getAttribute('data-galaxy-radius')) <= 14.05,
      -500,
      12,
    );
    await page.mouse.move(1150, 410);
    await page.mouse.down();
    await page.mouse.move(1190, 385, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(250);
    for (let i = 0; i < 4; i++) {
      if (i) await page.mouse.wheel(0, 160);
      await page.waitForTimeout(250);
      await page.screenshot({
        path: '.sites-runtime/v6-' + id + '-tunnel-' + i + '.png',
      });
      console.log(
        'TUNNEL_POSE',
        id,
        i,
        await h.getAttribute('data-galaxy-camera'),
        await h.getAttribute('data-galaxy-radius'),
      );
    }
  }
});

test('@webgl Wider View retreats from all eight destinations at two orbital angles', async ({
  page,
}) => {
  test.setTimeout(220000);
  await ready(page);
  await page.bringToFront();
  page.on('pageerror', (error) =>
    console.log('WIDER_PAGE_ERROR', error.message),
  );
  page.on('crash', () => console.log('WIDER_PAGE_CRASH'));
  await page.evaluate(() => {
    const probe = { frames: 0, last: 0, visibility: [] as string[] };
    (window as Window & { widerProbe?: typeof probe }).widerProbe = probe;
    document.addEventListener('visibilitychange', () =>
      probe.visibility.push(document.visibilityState),
    );
    const count = (now: number) => {
      probe.frames++;
      probe.last = now;
      requestAnimationFrame(count);
    };
    requestAnimationFrame(count);
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const h = page.locator('.solar-scene');
  for (const [name, id] of [
    ['Milky Way', 'milky-way'],
    ['Andromeda', 'm31'],
    ['Triangulum', 'm33'],
    ['Large Magellanic Cloud', 'lmc'],
    ['Messier 87', 'm87'],
    ['Sombrero', 'm104'],
    ['Sagittarius A*', 'sgr-a'],
    ['M87*', 'm87-bh'],
  ]) {
    const record = galaxyById(id as 'milky-way')!,
      parent = record.parent ? galaxyById(record.parent)! : record,
      anchor =
        parent.id === 'milky-way'
          ? new THREE.Vector3()
          : atlasToGalactic(catalogAtlasPosition(parent));
    for (let angle = 0; angle < 2; angle++) {
      await visit(page, name, id);
      await page.waitForTimeout(150);
      if (angle) {
        await page.mouse.move(1000, 360);
        await page.mouse.down();
        await page.mouse.move(1160, 480, { steps: 12 });
        await page.mouse.up();
        await page.waitForTimeout(180);
      }
      const initial =
        Number(await h.getAttribute('data-galaxy-radius')) *
        (record.kind === 'black-hole' ? 1 / 256 : 1);
      await openUniverseControls(page);
      await page
        .getByRole('button', { name: /Wider view/, exact: true })
        .click();
      await page.waitForTimeout(170);
      const samples: number[] = [];
      for (let i = 0; i < 9; i++) {
        const pos = new THREE.Vector3().fromArray(
          (await h.getAttribute('data-galaxy-camera'))!.split(',').map(Number),
        );
        samples.push(pos.distanceTo(anchor));
        await page.waitForTimeout(260);
      }
      console.log(
        'WIDER_PRESENTATION',
        id,
        angle,
        JSON.stringify(
          await page.evaluate(() => ({
            ...(
              window as Window & {
                widerProbe?: {
                  frames: number;
                  last: number;
                  visibility: string[];
                };
              }
            ).widerProbe,
            now: performance.now(),
            visible: document.visibilityState,
            target: document
              .querySelector('.solar-scene')
              ?.getAttribute('data-galaxy-target'),
          })),
        ),
      );
      await expect(h).toHaveAttribute(
        'data-galaxy-view',
        record.parent ?? 'atlas',
      );
      await expect(h).toHaveAttribute('data-galaxy-target', '');
      console.log(
        'ALL_WIDER_RADII',
        id,
        angle,
        initial,
        JSON.stringify(samples),
      );
      expect(
        Math.min(...samples),
        id + ' angle ' + angle + ' grew larger during pullback',
      ).toBeGreaterThanOrEqual(initial * 0.98);
      for (let i = 1; i < samples.length; i++)
        expect(
          samples[i],
          id + ' angle ' + angle + ' reversed pullback',
        ).toBeGreaterThanOrEqual(samples[i - 1] - 0.05);
      expect(samples[samples.length - 1]).toBeGreaterThan(initial * 1.5);
    }
  }
});

test('@webgl magnified star profiles remain continuous across angular cells', async ({
  page,
}) => {
  const { readFileSync, writeFileSync } = await import('node:fs');
  const { lensFragment } = await import('../../app/BlackHoleLens');
  const original = readFileSync(
    'tests/fixtures/black-hole-sky-v5.glsl',
    'utf8',
  );
  await page.goto('/');
  const result = await page.evaluate(
    ({ before, after }) => {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 320;
      const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true })!;
      if (!gl) throw Error('No WebGL2');
      const vertex =
        '#version 300 es\nout vec2 uvScreen;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uvScreen=p;gl_Position=vec4(p*2.-1.,0,1);}';
      const program = (fragment: string) => {
        const p = gl.createProgram()!;
        for (const [type, source] of [
          [gl.VERTEX_SHADER, vertex],
          [gl.FRAGMENT_SHADER, fragment],
        ] as const) {
          const s = gl.createShader(type)!;
          gl.shaderSource(s, source);
          gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
            throw Error(gl.getShaderInfoLog(s)!);
          gl.attachShader(p, s);
          gl.deleteShader(s);
        }
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS))
          throw Error(gl.getProgramInfoLog(p)!);
        return p;
      };
      const header =
        '#version 300 es\n#define varying in\n#define texture2D texture\nout highp vec4 outputColor;\n#define gl_FragColor outputColor\n';
      const prefix = (s: string) =>
        header + s.slice(0, s.indexOf('vec3 acceleration'));
      const finder = program(
        prefix(before) +
          `void main(){vec2 id=floor(gl_FragCoord.xy);float h=hash(vec3(id,7.));vec2 offset=vec2(hash(vec3(id,11.)),hash(vec3(id,19.)))*.7+.15;float width=mix(.045,.13,pow(hash(vec3(id,31.)),5.));float distance=min(offset.x,1.-offset.x);float peak=.65+pow(hash(vec3(id,53.)),6.)*3.;float score=h>=.973?exp(-distance*distance/(width*width))*peak:0.;gl_FragColor=vec4(score/4.,offset.y,offset.x,1);}`,
      );
      gl.viewport(0, 0, 640, 320);
      gl.useProgram(finder);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const cells = new Uint8Array(640 * 320 * 4);
      gl.readPixels(0, 0, 640, 320, gl.RGBA, gl.UNSIGNED_BYTE, cells);
      let chosen = 0;
      for (let i = 0; i < 640 * 320; i++)
        if (cells[i * 4] > cells[chosen * 4]) chosen = i;
      const x = chosen % 640,
        y = Math.floor(chosen / 640),
        boundary = x + (cells[chosen * 4 + 2] > 127 ? 1 : 0),
        centerY = y + cells[chosen * 4 + 1] / 255;
      const render = (
        source: string,
        width: number,
        height: number,
        span: number,
      ) => {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
        const p = program(
          prefix(source) +
            `uniform vec2 anchor,span;void main(){vec2 a=(anchor+(uvScreen-.5)*span)/vec2(640.,320.);float lon=(a.x-.5)*6.2831853,lat=(a.y-.5)*3.14159265;vec3 d=vec3(cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon));gl_FragColor=vec4(sky(d),1);}`,
        );
        gl.useProgram(p);
        gl.uniform2f(gl.getUniformLocation(p, 'anchor'), boundary, centerY);
        gl.uniform2f(
          gl.getUniformLocation(p, 'span'),
          span,
          height > 1 ? span : 0,
        );
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const data = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
        const png = canvas.toDataURL('image/png');
        gl.deleteProgram(p);
        return { data: [...data], png };
      };
      const old = render(before, 2, 1, 0.004),
        now = render(after, 2, 1, 0.004),
        jump = (data: number[]) =>
          Math.max(...[0, 1, 2].map((c) => Math.abs(data[c] - data[4 + c])));
      const a = render(before, 256, 256, 0.8),
        b = render(after, 256, 256, 0.8);
      const report = {
        oldJump: jump(old.data),
        newJump: jump(now.data),
        cell: [x, y],
        before: a.png,
        after: b.png,
        error: gl.getError(),
      };
      gl.deleteProgram(finder);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return report;
    },
    { before: original, after: lensFragment },
  );
  writeFileSync(
    '.sites-runtime/v6-star-cell-before.png',
    Buffer.from(result.before.split(',')[1], 'base64'),
  );
  writeFileSync(
    '.sites-runtime/v6-star-cell-after.png',
    Buffer.from(result.after.split(',')[1], 'base64'),
  );
  console.log(
    'STAR_CELL_CONTINUITY',
    JSON.stringify({ ...result, before: undefined, after: undefined }),
  );
  expect(result.error).toBe(0);
  expect(result.oldJump).toBeGreaterThan(10);
  expect(result.newJump).toBeLessThan(4);
});

test('@webgl destination buttons reveal each black hole only after a visible host approach', async ({
  page,
}) => {
  test.setTimeout(90000);
  await ready(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const h = page.locator('.solar-scene');
  for (const [name, id] of [
    ['M87*', 'm87-bh'],
    ['Sagittarius A*', 'sgr-a'],
  ]) {
    await page
      .getByRole('button', { name: /^Destinations \d+$/, exact: true })
      .click();
    await page.getByLabel('Search Universe destinations').fill(name);
    await page
      .getByRole('button', { name: 'Visit ' + name, exact: true })
      .click();
    const samples: { radius: number; visibility: number }[] = [];
    let captured = false;
    await page.waitForTimeout(120);
    for (let i = 0; i < 24; i++) {
      const radius = Number(await h.getAttribute('data-galaxy-nucleus-radius')),
        visibility = Number(
          await h.getAttribute('data-galaxy-nucleus-visibility'),
        );
      samples.push({ radius, visibility });
      if (visibility > 0 && visibility < 1 && !captured) {
        await page.screenshot({
          path: '.sites-runtime/v7-' + id + '-reveal-mid.png',
        });
        captured = true;
      }
      await page.waitForTimeout(100);
    }
    await expect(h).toHaveAttribute('data-galaxy-view', id);
    await expect(h).toHaveAttribute('data-galaxy-target', '');
    await expect(h).toHaveAttribute(
      'data-galaxy-nucleus-visibility',
      '1.00000',
    );
    expect(
      samples.some(
        (s) => s.radius > 512 && s.radius < 12800 && s.visibility === 0,
      ),
      id + ' has a host-galaxy stage before reveal',
    ).toBe(true);
    expect(samples.some((s) => s.visibility > 0 && s.visibility < 1)).toBe(
      true,
    );
    for (const s of samples)
      if (s.radius >= 96.01) expect(s.visibility).toBe(0);
    for (let i = 1; i < samples.length; i++)
      expect(samples[i].visibility).toBeGreaterThanOrEqual(
        samples[i - 1].visibility - 0.001,
      );
    console.log('LATE_REVEAL', id, JSON.stringify(samples));
    await page.screenshot({ path: '.sites-runtime/v7-' + id + '-close.png' });
  }
});
test('@webgl both nuclei fade early during Wider View and stay absent in the galaxy', async ({
  page,
}) => {
  test.setTimeout(90000);
  await ready(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const h = page.locator('.solar-scene');
  for (const [name, id, parent] of [
    ['M87*', 'm87-bh', 'm87'],
    ['Sagittarius A*', 'sgr-a', 'milky-way'],
  ]) {
    await visit(page, name, id);
    await expect(h).toHaveAttribute(
      'data-galaxy-nucleus-visibility',
      '1.00000',
    );
    await openUniverseControls(page);
    await page.getByRole('button', { name: /Wider view/, exact: true }).click();
    await page.waitForTimeout(120);
    const values: number[] = [];
    for (let i = 0; i < 24; i++) {
      values.push(
        Number(await h.getAttribute('data-galaxy-nucleus-visibility')),
      );
      await page.waitForTimeout(100);
    }
    expect(values.some((v) => v > 0 && v < 1)).toBe(true);
    for (let i = 1; i < values.length; i++)
      expect(values[i]).toBeLessThanOrEqual(values[i - 1] + 0.001);
    expect(values[10]).toBe(0);
    await expect(h).toHaveAttribute('data-galaxy-view', parent);
    await expect(h).toHaveAttribute(
      'data-galaxy-nucleus-visibility',
      '0.00000',
    );
    await page.screenshot({
      path: '.sites-runtime/v7-' + id + '-galaxy-no-dot.png',
    });
    console.log('EARLY_HIDE', id, JSON.stringify(values));
  }
});
test('@webgl late reveal is reversible by wheel and default mobile close-ups stay intact', async ({
  page,
}) => {
  test.setTimeout(90000);
  await ready(page);
  const h = page.locator('.solar-scene');
  for (const [name, id, parent] of [
    ['M87*', 'm87-bh', 'm87'],
    ['Sagittarius A*', 'sgr-a', 'milky-way'],
  ]) {
    await visit(page, name, id);
    await page.mouse.move(1000, 350);
    await wheelUntil(
      page,
      async () =>
        (await h.getAttribute('data-galaxy-view')) === parent &&
        Number(await h.getAttribute('data-galaxy-nucleus-visibility')) === 0,
      100,
      20,
    );
    await expect(h).toHaveAttribute(
      'data-galaxy-nucleus-visibility',
      '0.00000',
    );
    await wheelUntil(
      page,
      async () =>
        (await h.getAttribute('data-galaxy-view')) === id &&
        Number(await h.getAttribute('data-galaxy-nucleus-visibility')) === 1,
      -100,
      20,
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, id] of [
    ['M87*', 'm87-bh'],
    ['Sagittarius A*', 'sgr-a'],
  ]) {
    await visit(page, name, id);
    await expect(h).toHaveAttribute(
      'data-galaxy-nucleus-visibility',
      '1.00000',
    );
    await page.screenshot({
      path: '.sites-runtime/v7-' + id + '-mobile-close.png',
    });
  }
});
