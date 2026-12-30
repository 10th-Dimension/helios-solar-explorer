import {
  openScience,
  openUniverseControls,
  openUniverseTravel,
} from './universe-science';
import { expect, test } from '@playwright/test';
import { lensFragment } from '../../app/BlackHoleLens';
import * as THREE from 'three';

test('@webgl continuous wheel journey reverses from atlas through Sun without the picker', async ({
  page,
}) => {
  test.setTimeout(180000);
  await page.goto('/');
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await page.mouse.move(1000, 350);
  for (let i = 0; i < 18; i++) {
    await page.mouse.wheel(0, 2000);
    await page.waitForTimeout(250);
    if (await scene.getAttribute('data-galaxy-camera')) break;
  }
  await expect(scene).toHaveAttribute('data-galaxy-active', 'true');
  await expect(scene).toHaveAttribute('data-galaxy-camera', /\d/);
  await expect(scene).toHaveAttribute('data-galaxy-entry-roll-error', /\d/);
  expect(
    Number(await scene.getAttribute('data-galaxy-entry-roll-error')),
  ).toBeLessThan(1e-6);
  for (let i = 0; i < 35; i++) {
    await page.mouse.wheel(0, 1000);
    await page.waitForTimeout(250);
    if ((await scene.getAttribute('data-galaxy-view')) === 'atlas') break;
  }
  await expect(scene).toHaveAttribute('data-galaxy-view', 'atlas');
  const cameraBefore = await scene.getAttribute('data-galaxy-camera');
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(350);
  await expect(scene).not.toHaveAttribute('data-galaxy-camera', cameraBefore!);
  for (let i = 0; i < 40; i++) {
    await page.mouse.wheel(0, -1000);
    await page.waitForTimeout(250);
    if ((await scene.getAttribute('data-galaxy-active')) === 'false') break;
  }
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await expect(scene).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
  await expect(scene).toHaveAttribute('data-galaxy-return-roll-error', /\d/);
  expect(
    Number(await scene.getAttribute('data-galaxy-return-roll-error')),
  ).toBeLessThan(1e-6);
  for (let i = 0; i < 10; i++) {
    await page.mouse.wheel(0, -1300);
    await page.waitForTimeout(200);
    if ((await scene.getAttribute('data-scale')) === 'SYSTEM') break;
  }
  await expect(scene).toHaveAttribute('data-scale', /SYSTEM|PLANETARY/);
  await expect(page.locator('canvas')).toHaveCount(1);
});

test('@webgl Sun approach, interrupted flight, inward return and repeated entry preserve controls', async ({
  page,
}) => {
  test.setTimeout(150000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  for (let cycle = 0; cycle < 3; cycle++) {
    await openUniverseTravel(page);
    await page
      .locator('.scale-route-controls')
      .getByRole('button', { name: /^Milky Way$/i })
      .click();
    await expect(scene).toHaveAttribute('data-galaxy-view', 'milky-way');
    await expect(scene).toHaveAttribute('data-galaxy-target', '');
    await openScience(page);
    await page
      .getByRole('button', {
        name: 'Approach Sun / local neighborhood',
        exact: true,
      })
      .click();
    await expect(page.locator('.galaxy-interface')).toHaveCount(0);
    await expect(scene).toHaveAttribute('data-scale', 'LOCAL_STELLAR');
    await expect(scene).toHaveAttribute('data-galaxy-active', 'false');
    for (const name of [
      'Travel to Home [Our Sun]',
      'Travel to Proxima Centauri',
    ]) {
      const marker = page.getByRole('button', { name, exact: true });
      await expect(marker).toBeVisible();
      await expect(marker).toBeEnabled();
    }
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Milky Way$/i })
    .click();
  await expect(
    page.getByRole('button', { name: 'Cancel travel', exact: true }),
  ).toBeVisible();
  await page.mouse.move(900, 350);
  await page.mouse.down();
  await page.mouse.move(960, 380, { steps: 4 });
  await page.mouse.up();
  await expect(scene).toHaveAttribute('data-galaxy-target', '');
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
});

// Render the production lens shader against an actual WebGL depth attachment. This isolates
// foreground occlusion from UI snapshots and checks camera-dependent rays deterministically.
test('@webgl lens kernel changes disk shape with viewpoint and preserves foreground depth', async ({
  page,
}) => {
  await page.goto('/');
  const camera = (eye: number[]) => {
    const c = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    c.position.fromArray(eye);
    c.lookAt(0, 0, 0);
    c.updateMatrixWorld();
    return {
      world: c.matrixWorld.toArray(),
      inverse: c.projectionMatrixInverse.toArray(),
    };
  };
  const report = await page.evaluate(
    ({ shader, views }) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 96;
      const gl = canvas.getContext('webgl2')!;
      if (!gl) throw new Error('No WebGL2 for lens regression');
      const program = (fragment: string) => {
        const p = gl.createProgram()!;
        for (const [type, source] of [
          [
            gl.VERTEX_SHADER,
            '#version 300 es\nout vec2 uvScreen;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uvScreen=p;gl_Position=vec4(p*2.-1.,0,1);}',
          ],
          [gl.FRAGMENT_SHADER, fragment],
        ] as const) {
          const s = gl.createShader(type)!;
          gl.shaderSource(s, source);
          gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
            throw new Error(gl.getShaderInfoLog(s)!);
          gl.attachShader(p, s);
          gl.deleteShader(s);
        }
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS))
          throw new Error(gl.getProgramInfoLog(p)!);
        return p;
      };
      const lens = program(
        '#version 300 es\n#define varying in\n#define texture2D texture\nout highp vec4 outputColor;\n#define gl_FragColor outputColor\n' +
          shader,
      );
      const paint = program(
        '#version 300 es\nprecision highp float;out vec4 outputColor;uniform float depth;void main(){outputColor=vec4(0,1,0,1);gl_FragDepth=depth;}',
      );
      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      const textures: WebGLTexture[] = [];
      for (let i = 0; i < 2; i++) {
        const t = gl.createTexture()!;
        textures.push(t);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          i ? gl.DEPTH_COMPONENT24 : gl.RGBA8,
          96,
          96,
          0,
          i ? gl.DEPTH_COMPONENT : gl.RGBA,
          i ? gl.UNSIGNED_INT : gl.UNSIGNED_BYTE,
          null,
        );
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          i ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0,
          gl.TEXTURE_2D,
          t,
          0,
        );
      }
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw new Error('Incomplete depth fixture');
      const render = (
        view: (typeof views)[number],
        bending: number,
        foreground = false,
      ) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.viewport(0, 0, 96, 96);
        gl.enable(gl.DEPTH_TEST);
        gl.clearColor(0, 0, 0, 1);
        gl.clearDepth(1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        if (foreground) {
          gl.useProgram(paint);
          gl.uniform1f(
            gl.getUniformLocation(paint, 'depth'),
            (200 * (2 - 0.1)) / (2 * (200 - 0.1)),
          );
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.disable(gl.DEPTH_TEST);
        gl.useProgram(lens);
        gl.uniformMatrix4fv(
          gl.getUniformLocation(lens, 'invProjection'),
          false,
          view.inverse,
        );
        gl.uniformMatrix4fv(
          gl.getUniformLocation(lens, 'cameraWorld'),
          false,
          view.world,
        );
        gl.uniform3f(gl.getUniformLocation(lens, 'center'), 0, 0, 0);
        for (const [name, value] of Object.entries({
          time: 0,
          nearPlane: 0.1,
          farPlane: 200,
          steps: 192,
          bending,
          skyWeight: 1,
        }))
          gl.uniform1f(gl.getUniformLocation(lens, name), value);
        textures.forEach((t, i) => {
          gl.activeTexture(gl.TEXTURE0 + i);
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.uniform1i(
            gl.getUniformLocation(lens, i ? 'foregroundDepth' : 'foreground'),
            i,
          );
        });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const data = new Uint8Array(96 * 96 * 4);
        gl.readPixels(0, 0, 96, 96, gl.RGBA, gl.UNSIGNED_BYTE, data);
        return data;
      };
      const edge = render(views[0], 1),
        pole = render(views[1], 1),
        below = render(views[2], 1),
        straight = render(views[0], 0),
        foreground = render(views[0], 1, true);
      const center = (48 * 96 + 48) * 4;
      const changed = (a: Uint8Array, b: Uint8Array) =>
        a.reduce(
          (n, v, i) => n + (i % 4 !== 3 && Math.abs(v - b[i]) > 20 ? 1 : 0),
          0,
        );
      const vertical = (a: Uint8Array) => {
        let n = 0;
        for (let y = 0; y < 96; y++)
          for (let x = 44; x < 52; x++) if (a[(y * 96 + x) * 4] > 60) n++;
        return n;
      };
      const result = {
        shadow: [...edge.slice(center, center + 3)],
        foreground: [...foreground.slice(center, center + 3)],
        changedPole: changed(edge, pole),
        changedBelow: changed(edge, below),
        lensedHeight: vertical(edge),
        straightHeight: vertical(straight),
        error: gl.getError(),
      };
      textures.forEach((t) => gl.deleteTexture(t));
      gl.deleteFramebuffer(fbo);
      gl.deleteProgram(lens);
      gl.deleteProgram(paint);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return result;
    },
    {
      shader: lensFragment,
      views: [camera([0, 4, 30]), camera([0, 30, 0.01]), camera([0, -4, 30])],
    },
  );
  expect(report.error).toBe(0);
  expect(Math.max(...report.shadow)).toBeLessThan(12);
  expect(report.foreground).toEqual([0, 255, 0]);
  expect(report.changedPole).toBeGreaterThan(500);
  expect(report.changedBelow).toBeGreaterThan(300);
  expect(report.lensedHeight).toBeGreaterThan(report.straightHeight * 1.3);
});

test('@webgl black-hole orbit, scale, quality and straight-light fallback recover to the host', async ({
  page,
}) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Milky Way$/i })
    .click();
  await expect(scene).toHaveAttribute('data-galaxy-target', '');
  await page
    .getByRole('button', { name: /^Destinations \d+$/, exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Visit Sagittarius A*', exact: true })
    .click();
  await expect(scene).toHaveAttribute('data-galaxy-view', 'sgr-a');
  await expect(scene).toHaveAttribute('data-galaxy-target', '');
  const before = await scene.getAttribute('data-galaxy-camera');
  await scene.locator('canvas').focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp');
  await expect(scene).not.toHaveAttribute('data-galaxy-camera', before!);
  await openUniverseControls(page);
  await page
    .getByRole('button', { name: 'Simple disk (no lensing)', exact: true })
    .click();
  await expect(scene).toHaveAttribute('data-galaxy-lensing', 'false');
  await expect(page.locator('.galaxy-model-notes')).toContainText(
    'Straight-light fallback',
  );
  await openUniverseControls(page);
  await page
    .getByRole('button', { name: 'Restore lensing', exact: true })
    .click();
  await expect(scene).toHaveAttribute('data-galaxy-lensing', 'true');
  const quality = page.getByRole('combobox', { name: 'Graphics quality' });
  await expect(quality).toBeVisible();
  await quality.focus();
  await page.keyboard.press('Escape');
  await expect(quality).toBeFocused();
  await expect(scene).toHaveAttribute('data-galaxy-view', 'sgr-a');
  await expect(scene).toHaveAttribute('data-galaxy-target', '');
  for (const [setting, internal] of [
    ['ULTRA', 'DETAIL'],
    ['HIGH', 'HIGH'],
    ['BALANCED', 'ECONOMY'],
  ]) {
    await quality.selectOption(setting);
    await expect(scene).toHaveAttribute('data-galaxy-quality', internal);
  }
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    const shell = page.locator('main');
    const phoneHub = page.locator('.galaxy-interface .phone-hub-toggle');
    await expect
      .poll(() =>
        page.evaluate(() => ({
          width: innerWidth,
          height: innerHeight,
          narrow: matchMedia('(max-width: 550px)').matches,
        })),
      )
      .toEqual({ ...viewport, narrow: viewport.width <= 550 });
    const compact = await page.evaluate(
      () =>
        matchMedia('(max-width: 550px)').matches ||
        (matchMedia('(pointer: coarse)').matches &&
          Math.min(screen.width, screen.height) <= 550),
    );
    // This asserts the actual rendered transition; no extra resize, forced input,
    // CSS manipulation, or renderer error filtering is permitted.
    if (compact) {
      await expect(shell).toHaveAttribute(
        'data-phone-hub',
        /^(?:open|closed)$/,
      );
      await expect(phoneHub).toBeVisible();
      await openUniverseControls(page);
      await expect(
        page.locator('.galaxy-interface .phone-hub-toggle'),
      ).toHaveAttribute('aria-expanded', 'true');
    } else {
      await expect(shell).not.toHaveAttribute('data-phone-hub', /.+/);
      await expect(phoneHub).toHaveCount(0);
    }
    const recenter = page.getByRole('button', {
      name: 'Recenter',
      exact: true,
    });
    await expect(recenter).toBeVisible();
    await expect(recenter).toBeEnabled();
    await recenter.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        page.locator('.galaxy-navigation button').evaluateAll((buttons) =>
          buttons.every((button) => {
            const r = button.getBoundingClientRect();
            const hit = document.elementFromPoint(
              r.x + r.width / 2,
              r.y + r.height / 2,
            );
            return (
              r.top >= 0 &&
              r.bottom <= innerHeight &&
              r.left >= 0 &&
              r.right <= innerWidth &&
              (hit === button || Boolean(hit && button.contains(hit)))
            );
          }),
        ),
      )
      .toBe(true);
    await openScience(page);
    if (viewport.width <= 550) {
      await expect(
        page.locator('.galaxy-interface .phone-hub-toggle'),
      ).toHaveAttribute('aria-expanded', 'false');
    }
    await page
      .getByRole('button', { name: 'Science & sources', exact: true })
      .click();
    await expect(page.locator('.galaxy-science')).toBeVisible();
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  const canvas = scene.locator('canvas');
  await canvas.focus();
  await expect(canvas).toBeFocused();
  const initialRadius = Number(await scene.getAttribute('data-galaxy-radius'));
  await page.keyboard.press('=');
  await expect
    .poll(async () => Number(await scene.getAttribute('data-galaxy-radius')))
    .toBeLessThan(initialRadius);
  for (let i = 1; i < 5; i++) await page.keyboard.press('=');
  await expect
    .poll(async () => Number(await scene.getAttribute('data-galaxy-radius')))
    .toBeLessThan(15);
  expect(
    Number(await scene.getAttribute('data-galaxy-radius')),
  ).toBeGreaterThanOrEqual(14);
  const bounds = await canvas.boundingBox();
  const point = {
    x: bounds!.x + bounds!.width * 0.6,
    y: bounds!.y + bounds!.height * 0.3,
  };
  const wheelHitsCanvas = () =>
    canvas.evaluate((element, p) => {
      const hit = document.elementFromPoint(p.x, p.y);
      return hit === element || Boolean(hit && element.contains(hit));
    }, point);
  await page.mouse.move(point.x, point.y);
  await expect.poll(wheelHitsCanvas).toBe(true);
  const beforeOutward = Number(await scene.getAttribute('data-galaxy-radius'));
  await page.mouse.wheel(0, 2000);
  // A single high-delta wheel event is deliberately normalized to 320 pixels.
  // Check the actual consumed motion before crossing the 65-radius exit.
  const onePulseRadius = beforeOutward * Math.pow(1.45, 3.2);
  await expect
    .poll(async () =>
      Math.abs(
        Number(await scene.getAttribute('data-galaxy-radius')) - onePulseRadius,
      ),
    )
    .toBeLessThanOrEqual(0.1);
  await expect(scene).toHaveAttribute('data-galaxy-view', 'sgr-a');
  await expect(scene).toHaveAttribute('data-galaxy-target', '');
  await expect(scene).toHaveAttribute('data-galaxy-navigation-mode', 'ORBIT');
  const physicalRay = async () => {
    const camera = new THREE.Vector3().fromArray(
      (await scene.getAttribute('data-galaxy-camera'))!.split(',').map(Number),
    );
    const target = new THREE.Vector3().fromArray(
      (await scene.getAttribute('data-galaxy-camera-target'))!
        .split(',')
        .map(Number),
    );
    return camera.sub(target);
  };
  const beforeHandoff = await physicalRay();
  const expectedHostRadius =
    (beforeHandoff.length() * Math.pow(1.45, 1.2)) / 256;
  await expect.poll(wheelHitsCanvas).toBe(true);
  await page.mouse.wheel(0, 120);
  await expect(scene).toHaveAttribute('data-galaxy-view', 'milky-way');
  await expect(scene).toHaveAttribute('data-galaxy-target', '');
  await expect(scene).toHaveAttribute(
    'data-galaxy-navigation-mode',
    'FREE_ROAM',
  );
  await expect
    .poll(
      async () =>
        Math.abs((await physicalRay()).length() - expectedHostRadius) /
        expectedHostRadius,
    )
    .toBeLessThan(0.03);
  expect(
    (await physicalRay())
      .normalize()
      .distanceTo(beforeHandoff.clone().normalize()),
  ).toBeLessThan(0.03);
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await expect(scene).not.toHaveAttribute('data-scale', 'GALACTIC');
  expect(errors).toEqual([]);
});
