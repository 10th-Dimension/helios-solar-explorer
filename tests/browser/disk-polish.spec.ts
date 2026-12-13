import { openUniverseControls, openUniverseTravel } from './universe-science';
import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { lensFragment } from '../../app/BlackHoleLens';
import { galaxyCatalog } from '../../app/galaxies';

// This patch deliberately changes emissivity only. These whitespace-independent
// snapshots protect the established sky, ray integration and radiometric model.
test('disk polish leaves the approved lens and radiometric model unchanged', () => {
  const s = readFileSync('app/BlackHoleLens.ts', 'utf8');
  const digest = (text: string) =>
    createHash('sha256').update(text.replace(/\s+/g, '')).digest('hex');
  expect(
    digest(s.slice(s.indexOf('vec3 sky('), s.indexOf('vec3 acceleration('))),
  ).toBe('aeded591becc50187a23d3bd4a554373678596745301738f1f993984ef133aeb');
  expect(
    digest(
      s.slice(s.indexOf('void main(){vec2 xy'), s.indexOf('const vertex')),
    ),
  ).toBe('852e77be3ba0af00910154d6bb63d783e9cbfcf1f1f541ee1643c523b130c0a3');
  expect(
    digest(s.slice(s.indexOf('float heat='), s.indexOf('float structure='))),
  ).toBe('934f55310c9f75f6cf45ce57cfc40cae9a4ff2910a2a77e39b194f23e1842be0');
  expect(
    digest(
      s.slice(s.indexOf('float inner='), s.indexOf('void main(){vec2 xy')),
    ),
  ).toBe('649b2f8b03981dbd57b3ddab7a02979b6ac52520eace0290a48ad4c3c5a26576');
  expect(s).not.toContain('r*24.+n*12.-flow*5.');
  expect(s).not.toContain('noise(q*17.)');
});

test('@webgl disk texture stays continuous at field resets and bounded after ten minutes', async ({
  page,
}) => {
  await page.setContent('<canvas width="512" height="256"></canvas>');
  const report = await page.evaluate((shader) => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!;
    if (!gl) throw new Error('No WebGL2');
    const makeProgram = (fragment: string) => {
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
    const functions = shader.slice(0, shader.indexOf('void main(){vec2 xy'));
    const prefix =
      '#version 300 es\n#define varying in\n#define texture2D texture\nout highp vec4 outputColor;\n#define gl_FragColor outputColor\n';
    const p = makeProgram(
      prefix +
        functions +
        `
      void main(){float r=mix(3.3,8.,uvScreen.x),a=uvScreen.y*6.2831853;
      vec3 col=disk(vec3(r*cos(a),0,r*sin(a)),vec3(0,-1,0));
      gl_FragColor=vec4(pow(vec3(1.)-exp(-col*1.25),vec3(.9)),1.);}`,
    );
    gl.useProgram(p);
    gl.viewport(0, 0, 512, 256);
    const render = (time: number) => {
      gl.uniform1f(gl.getUniformLocation(p, 'time'), time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const data = new Uint8Array(512 * 256 * 4);
      gl.readPixels(0, 0, 512, 256, gl.RGBA, gl.UNSIGNED_BYTE, data);
      return data;
    };
    const delta = (a: Uint8Array, b: Uint8Array) => {
      let sum = 0,
        maximum = 0;
      for (let i = 0; i < a.length; i++)
        if (i % 4 !== 3) {
          const d = Math.abs(a[i] - b[i]);
          sum += d;
          maximum = Math.max(maximum, d);
        }
      return { mean: sum / (512 * 256 * 3), maximum };
    };
    const roughness = (data: Uint8Array) => {
      let radial = 0,
        angular = 0,
        sum = 0;
      for (let y = 1; y < 255; y++)
        for (let x = 1; x < 511; x++) {
          const i = (y * 512 + x) * 4;
          radial += Math.abs(data[i - 4] - 2 * data[i] + data[i + 4]);
          angular += Math.abs(data[i - 2048] - data[i + 2048]);
          sum += data[i];
        }
      return {
        radial: radial / (254 * 510),
        angular: angular / (254 * 510),
        mean: sum / (254 * 510),
      };
    };
    const resets = [3, 6, 120, 600].map((t) => ({
      time: t,
      ...delta(render(t - 0.001), render(t + 0.001)),
    }));
    const samples = [0, 1.5, 3, 4.5, 12, 121.5, 600].map((t) => ({
      time: t,
      ...roughness(render(t)),
    }));
    const moving = delta(render(1), render(1.2));
    const error = gl.getError();
    gl.deleteProgram(p);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { resets, samples, moving, error };
  }, lensFragment);
  console.log('DISK_TEXTURE', JSON.stringify(report));
  expect(report.error).toBe(0);
  for (const reset of report.resets) {
    expect(reset.mean).toBeLessThan(0.7);
    expect(reset.maximum).toBeLessThan(12);
  }
  expect(report.moving.mean).toBeGreaterThan(0.5);
  for (const sample of report.samples) {
    expect(sample.mean).toBeGreaterThan(20);
    expect(sample.angular).toBeGreaterThan(0.2);
    expect(sample.radial).toBeLessThan(6);
  }
  const early = report.samples[0],
    late = report.samples.at(-1)!;
  expect(late.radial / early.radial).toBeLessThan(1.5);
  expect(late.radial / early.radial).toBeGreaterThan(0.65);
});

test('@webgl full app retains both established holes and mass-scaled extremes with smooth top and bottom disks', async ({
  page,
}) => {
  test.setTimeout(180000);
  mkdirSync('.sites-runtime/disk-polish', { recursive: true });
  const errors: string[] = [];
  const iconWarnings: string[] = [];
  const resourceErrors: string[] = [];
  page.on('response', (r) => {
    if (r.status() >= 400) resourceErrors.push(`${r.status()} ${r.url()}`);
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const url = m.location().url ?? '';
    // Chromium additionally probes favicon.ico; HELIOS supplies favicon.svg.
    if (url.endsWith('/favicon.ico') && m.text().includes('404'))
      iconWarnings.push(`${m.text()} ${url}`);
    else errors.push(`${m.text()} ${url}`);
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const scene = page.locator('.solar-scene');
  await expect(scene).toHaveAttribute('data-draw-calls', /[1-9]\d*/);
  await page.getByRole('button', { name: 'UNIVERSE', exact: true }).click();
  await expect(scene).toHaveAttribute('data-galaxy-target', '');
  const scaled = galaxyCatalog
    .filter((g) => g.kind === 'black-hole' && g.presentationScale)
    .sort((a, b) => a.presentationScale! - b.presentationScale!);
  const targets = [
    galaxyCatalog.find((g) => g.id === 'sgr-a')!,
    galaxyCatalog.find((g) => g.id === 'm87-bh')!,
    scaled[0],
    scaled.at(-1)!,
  ];
  const cameraRecord: object[] = [];
  for (const target of targets) {
    await page.getByRole('button', { name: /^Destinations / }).click();
    await page.getByLabel('Search Universe destinations').fill(target.name);
    await page
      .getByRole('button', { name: 'Visit ' + target.name, exact: true })
      .click();
    await expect(scene).toHaveAttribute('data-galaxy-view', target.id);
    await expect(scene).toHaveAttribute('data-galaxy-target', '');
    await expect(scene).toHaveAttribute(
      'data-galaxy-nucleus-visibility',
      '1.00000',
    );
    await expect(page.locator('canvas')).toHaveCount(1);
    await page.screenshot({
      path: `.sites-runtime/disk-polish/app-${target.id}-tilted.png`,
    });
    const initialY = Number(
      (await scene.getAttribute('data-galaxy-camera'))!.split(',')[1],
    );
    for (const [name, deltaY] of [
      ['top', 225],
      ['bottom', -275],
      ['edge', -24],
    ] as const) {
      await page.getByRole('button', { name: 'Recenter', exact: true }).click();
      await page.mouse.move(900, 420);
      await page.mouse.down();
      await page.mouse.move(900, 420 + deltaY, { steps: 16 });
      await page.mouse.up();
      await page.waitForTimeout(200);
      const actualY = Number(
        (await scene.getAttribute('data-galaxy-camera'))!.split(',')[1],
      );
      if (name === 'top') expect(actualY).toBeGreaterThan(initialY + 10);
      if (name === 'bottom') expect(actualY).toBeLessThan(initialY - 10);
      await page.screenshot({
        path: `.sites-runtime/disk-polish/app-${target.id}-${name}.png`,
      });
      cameraRecord.push({
        id: target.id,
        pose: name,
        camera: await scene.getAttribute('data-galaxy-camera'),
        radius: await scene.getAttribute('data-galaxy-radius'),
      });
      await openUniverseControls(page);
      await page
        .getByRole('button', { name: 'Simple disk (no lensing)', exact: true })
        .click();
      await expect(scene).toHaveAttribute('data-galaxy-lensing', 'false');
      await page.screenshot({
        path: `.sites-runtime/disk-polish/app-${target.id}-${name}-straight.png`,
      });
      await openUniverseControls(page);
      await page
        .getByRole('button', { name: 'Restore lensing', exact: true })
        .click();
      await expect(scene).toHaveAttribute('data-galaxy-lensing', 'true');
    }
    await openUniverseControls(page);
    await page.getByRole('button', { name: /Wider view/, exact: true }).click();
    await expect(scene).toHaveAttribute('data-galaxy-view', target.parent!);
    await expect(scene).toHaveAttribute('data-galaxy-target', '');
    await expect(scene).toHaveAttribute(
      'data-galaxy-nucleus-visibility',
      '0.00000',
    );
  }
  await openUniverseTravel(page);
  await page
    .locator('.scale-route-controls')
    .getByRole('button', { name: /^Solar System$/i })
    .click();
  await expect(page.locator('.galaxy-interface')).toHaveCount(0);
  await expect(page.locator('canvas')).toHaveCount(1);
  console.log('DISK_APP_VIEWS', JSON.stringify(cameraRecord));
  console.log('DISK_APP_RESOURCE_ERRORS', JSON.stringify(resourceErrors));
  console.log('DISK_APP_ICON_WARNINGS', JSON.stringify(iconWarnings));
  expect(resourceErrors).toEqual([]);
  expect(errors).toEqual([]);
});
