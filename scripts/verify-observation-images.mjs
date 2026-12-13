import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';
import * as universeModule from '../app/universe.ts';
import * as resolution from '../app/observationImageResolution.ts';
import {
  observationDisplayWidth,
  observationSourceSet,
  isHighResolutionSource,
} from '../app/observationImageResolution.ts';
import { universeDestinations } from '../app/universe.ts';

const universe = JSON.parse(readFileSync('data/universe-observations.json'));
const nebulae = JSON.parse(readFileSync('docs/NEBULA_REFERENCE_ASSETS.json'));
const originals = {
  m31: '8b501c90c67f2441208cb56e65f341aaf1655b693d5b658e6cf682dcf5ee8135',
  m33: '5fc415b38c9e0002505fb977e68aba74f6e185bbb5d20989d02a0ada8fd29123',
  'orion-nebula':
    '7b9687e7b2548e45d3f3d789046e6814652f600e37d240c3ccbfe431572b20c2',
  'horsehead-nebula':
    'e942f71e9b57705bc684e9b1be740bcf5dd646bb4a457c320ef612bd8802e879',
  'pillars-of-creation':
    'a41e977bdb971698ddc5ae9de95233968a58c174270158b8a351056ef46c6721',
  'cosmic-cliffs':
    'f92b5de282288f06b0974dd0f075b0ca57db38635d312e93d959f7e2324402a0',
  'tarantula-nebula':
    'cd4834ec35006576ed05dc4514956bccca2608aad766861515053aac74e57731',
  'ngc-604': '4ae349b6d0e23bc0c132395b3f9a6b441616548147792e31c479920df918946b',
};
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
function jpegDimensions(bytes) {
  assert.equal(bytes.readUInt16BE(0), 0xffd8);
  let offset = 2;
  while (offset < bytes.length) {
    assert.equal(bytes[offset], 0xff);
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    const length = bytes.readUInt16BE(offset);
    if ([0xc0, 0xc1, 0xc2].includes(marker))
      return [bytes.readUInt16BE(offset + 5), bytes.readUInt16BE(offset + 3)];
    offset += length;
  }
  throw new Error('No JPEG dimensions');
}
for (const asset of [...universe.assets, ...nebulae.assets]) {
  const preview = readFileSync(
    asset.path.startsWith('public/') ? asset.path : `public${asset.path}`,
  );
  assert.equal(
    hash(preview),
    originals[asset.id],
    `${asset.id}: original bytes preserved`,
  );
  assert.equal(hash(preview), asset.sha256.toLowerCase());
  const high = asset.highResolution;
  assert(high && high.pixelsInspected);
  assert(high.path.startsWith('/observations/high-resolution/'));
  assert.notEqual(high.path, asset.path);
  const bytes = readFileSync(`public${high.path}`);
  assert.equal(hash(bytes), high.sha256);
  assert.equal(bytes.length, high.bytes);
  assert.deepEqual(jpegDimensions(bytes), [high.width, high.height]);
  assert(high.width > (asset.width ?? asset.dimensions[0]));
  assert(
    high.bytes <= 9_000_000,
    'Bounded display variant, not huge full mosaic',
  );
  assert(
    /^https:\/\/(?:esahubble|esawebb)\.org\/images\//.test(high.sourcePage),
  );
  assert(
    /^https:\/\/cdn\.(?:esahubble|esawebb)\.org\/archives\/images\/(?:publicationjpg|large)\//.test(
      high.assetUrl,
    ),
  );
  assert.equal(high.license, 'CC BY 4.0');
  assert.equal(high.licenseUrl, 'https://creativecommons.org/licenses/by/4.0/');
  assert(high.credit.length > 20 && high.sourcePolicy.endsWith('/copyright/'));
  assert(high.modifications.startsWith('None. Unchanged publisher JPEG'));
}
for (const destination of universeDestinations) {
  const manifest = universe.assets.find((asset) => asset.id === destination.id);
  assert.equal(destination.imageWidth, 1280);
  assert(manifest.bytes < 400_000, 'Initial preview bound retained');
  for (const field of ['path', 'width', 'height', 'bytes'])
    assert.equal(
      destination.highResolution[field],
      manifest.highResolution[field],
    );
}
for (const [width, zoom, expected] of [
  [800, 1, 800],
  [800, 3, 2400],
  [313.4, 1.25, 392],
  [0, 2, 0],
  [NaN, 2, 0],
  [-1, 2, 0],
  [800, NaN, 800],
  [800, 8, 2400],
])
  assert.equal(observationDisplayWidth(width, zoom), expected);
assert.equal(
  observationSourceSet('/preview.jpg', 1280, '/high.jpg?retry=1', 4000),
  '/preview.jpg 1280w, /high.jpg?retry=1 4000w',
);
assert(
  isHighResolutionSource(
    'http://127.0.0.1:4235/observations/high-resolution/m31-4000x935.jpg?retry=2',
    '/observations/high-resolution/m31-4000x935.jpg',
  ),
);
assert(
  !isHighResolutionSource(
    '/observations/universe/heic2501a.jpg',
    '/observations/high-resolution/m31-4000x935.jpg',
  ),
);
assert(
  !isHighResolutionSource('', '/observations/high-resolution/m31-4000x935.jpg'),
);
const journey = readFileSync(
  process.env.OBSERVATION_JOURNEY_TEST_SOURCE ?? 'app/UniverseJourney.tsx',
  'utf8',
);
assert(
  journey.includes('element.clientWidth') && journey.includes('ResizeObserver'),
);
assert(journey.includes('observationDisplayWidth(viewportWidth, zoom)'));
assert(journey.includes('srcSet=') && journey.includes('sizes='));
assert(
  journey.includes('isHighResolutionSource(') &&
    journey.includes('setFailedHighResolution(true)'),
);
assert(journey.includes('Retry higher-resolution image'));
assert(
  journey.includes('observer.disconnect()') &&
    journey.includes('cancelAnimationFrame(frame)'),
);
assert(
  !journey.includes('quality ===') &&
    !journey.includes("'ultra'") &&
    !journey.includes("'detail'"),
);
const panel = readFileSync('app/NebulaInformation.tsx', 'utf8');
assert(panel.includes('href={referenceImage.highResolution.path}'));
assert(
  panel.includes('src={referenceImage.path}'),
  'Compact image remains original',
);
assert(
  panel.includes('referenceImage.highResolution.credit') &&
    panel.includes('referenceImage.highResolution.licenseUrl'),
);
const renderer = readFileSync('app/nebulaReferenceField.ts', 'utf8');
assert(renderer.includes('asset.path,'));
assert(
  !renderer.includes('highResolution'),
  'Higher-resolution photos must not enter 3D texture delivery',
);
console.log(
  'Observation images: 8 original hashes preserved; 8 exact-source variants verified; responsive sizing, selection/fallback helpers, credit and render-path separation pass. Browser rendering remains a separate gate.',
);
const errorHandlerBody = journey.match(
  /onError=\{\(event\) => \{([\s\S]*?)\n\s*\}\}/,
)?.[1];
assert(errorHandlerBody, 'Extract actual component error handler');
const errorHandler = new Function(
  'event',
  'showingDetail',
  'failedHighResolution',
  'destination',
  'isHighResolutionSource',
  'setFailedHighResolution',
  'setFailedImage',
  errorHandlerBody,
);
const target = universeDestinations[1];
for (const [currentSrc, alreadyFailed, expected] of [
  [`http://localhost${target.highResolution.path}`, false, [['high', true]]],
  [
    `http://localhost${target.highResolution.path}?retry=1`,
    false,
    [['high', true]],
  ],
  [`http://localhost${target.image}`, false, [['image', true]]],
  [`http://localhost${target.image}`, true, [['image', true]]],
  ['', false, [['image', true]]],
]) {
  const events = [];
  errorHandler(
    { currentTarget: { currentSrc } },
    true,
    alreadyFailed,
    target,
    isHighResolutionSource,
    (value) => events.push(['high', value]),
    (value) => events.push(['image', value]),
  );
  assert.deepEqual(events, expected);
}
const retryBody = journey.match(
  /onClick=\{\(\) => \{\s*(setHighResolutionRetry\([\s\S]*?)\n\s*\}\}/,
)?.[1];
assert(retryBody, 'Extract actual higher-resolution retry handler');
let retries = 0,
  unavailable = true;
new Function('setHighResolutionRetry', 'setFailedHighResolution', retryBody)(
  (update) => {
    retries = update(retries);
  },
  (value) => {
    unavailable = value;
  },
);
assert.equal(retries, 1);
assert.equal(unavailable, false);
const sourceSetExpression = journey.match(/srcSet=\{([\s\S]*?)\n\s*\}/)?.[1];
assert(sourceSetExpression);
const selectedSources = new Function(
  'showingDetail',
  'failedHighResolution',
  'displayWidth',
  'observationSourceSet',
  'previewSource',
  'destination',
  'highResolutionSource',
  `return (${sourceSetExpression});`,
);
for (const graphicsQuality of ['AUTO', 'ULTRA']) {
  // The actual JSX expression has no graphics-quality input or dependency.
  assert.equal(
    selectedSources(
      true,
      false,
      2400,
      observationSourceSet,
      target.image,
      target,
      target.highResolution.path,
    ),
    `${target.image} 1280w, ${target.highResolution.path} 4000w`,
    graphicsQuality,
  );
  assert.equal(
    selectedSources(
      true,
      true,
      2400,
      observationSourceSet,
      target.image,
      target,
      target.highResolution.path,
    ),
    undefined,
    graphicsQuality,
  );
  assert.equal(
    selectedSources(
      true,
      false,
      0,
      observationSourceSet,
      target.image,
      target,
      target.highResolution.path,
    ),
    undefined,
    graphicsQuality,
  );
  assert.equal(
    selectedSources(
      false,
      false,
      2400,
      observationSourceSet,
      target.overview.image,
      target,
      target.highResolution.path,
    ),
    undefined,
    'Wide-field JPEG must not advertise a distinct mosaic as a resolution variant',
  );
}
console.log(
  'Actual component handlers: 5 Hubble image-error events, retry state transition, and 8 responsive-source/quality-independent expression cases pass. No browser event delivery claimed.',
);
for (const destination of universeDestinations) {
  const image = destination.overview;
  const bytes = readFileSync(`public${image.image}`);
  assert.equal(hash(bytes), image.sha256);
  assert.equal(bytes.length, image.bytes);
  assert.deepEqual(jpegDimensions(bytes), [image.width, image.height]);
  assert(image.bytes <= 5_200_000);
}
const events = [];
errorHandler(
  {
    currentTarget: {
      currentSrc: `https://helios.invalid${target.overview.image}`,
    },
  },
  false,
  false,
  target,
  isHighResolutionSource,
  (value) => events.push(['high', value]),
  (value) => events.push(['image', value]),
);
assert.deepEqual(
  events,
  [['image', true]],
  'Wide-field failure must not silently request the mosaic',
);
console.log(
  'Wide-field originals: exact official JPEGs match checksum, dimensions and byte ceilings; overview error retains explicit view selection.',
);

// Run the actual JSX and production click/error callbacks with controlled
// hooks. No browser layout, network delivery or native focus is implied.
let cursor = 0;
const slots = [];
let minimized = false,
  closeCalls = 0,
  effects = [];
const useState = (initial) => {
  const i = cursor++;
  if (!(i in slots)) slots[i] = initial;
  return [
    slots[i],
    (next) => (slots[i] = typeof next === 'function' ? next(slots[i]) : next),
  ];
};
const react = {
  useState,
  useReducer(reduce, initial) {
    const [value, set] = useState(initial);
    return [value, (action) => set((previous) => reduce(previous, action))];
  },
  useRef: (initial) => useState({ current: initial })[0],
  useEffect(fn) {
    effects.push(fn);
  },
};
const exports = {};
const compiled = ts.transpileModule(journey, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
  },
});
const imports = {
  react,
  'react/jsx-runtime': jsx,
  './AccessibleDialog': { AccessibleDialog() {} },
  './observationImageResolution': resolution,
  './universe': universeModule,
};
class FakeElement {
  isConnected = true;
  clicks = 0;
  focus() {
    this.clicks++;
  }
  closest() {
    return null;
  }
}
const opener = new FakeElement();
runInNewContext(compiled.outputText, {
  require(name) {
    if (name.endsWith('.css')) return {};
    assert.ok(Object.hasOwn(imports, name), name);
    return imports[name];
  },
  exports,
  window: { innerWidth: 1440 },
  document: { activeElement: opener },
  HTMLElement: FakeElement,
  HTMLButtonElement: FakeElement,
});
const render = () => {
  cursor = 0;
  effects = [];
  return exports.default({
    onClose() {
      closeCalls++;
    },
    pauseMotion: false,
    minimized,
    onMinimizedChange(value) {
      minimized = value;
    },
  });
};
const nodes = (value) =>
  !value || typeof value !== 'object'
    ? []
    : Array.isArray(value)
      ? value.flatMap(nodes)
      : [value, ...nodes(value.props?.children)];
const image = () => nodes(render()).find((n) => n.type === 'img');
const button = (name) => {
  const node = nodes(render()).find(
    (n) =>
      n.type === 'button' &&
      (n.props['aria-label'] === name || n.props.children === name),
  );
  assert.ok(node, name);
  return node;
};
const zoom = () => nodes(render()).find((n) => n.props?.type === 'range');
const findLink = (href) => nodes(render()).find((n) => n.props?.href === href);
const press = (name) => button(name).props.onClick();
assert.equal(image(), undefined);
for (const destination of universeDestinations) {
  const overview = destination.overview;
  press(`Travel to ${destination.name}`);
  assert.equal(image(), undefined, 'The wide photo must not load mid-flight');
  press('Skip transition');
  assert.equal(button(overview.label).props['aria-pressed'], true);
  assert.equal(image().props.src, overview.image);
  assert.equal(image().props.srcSet, undefined);
  assert.equal(findLink(overview.imageSource).props.children, overview.credit);
  assert.ok(findLink(overview.terms));
  zoom().props.onChange({ target: { value: '3' } });
  assert.equal(image().props.style.width, '300%');
  image().props.onError({ currentTarget: { currentSrc: overview.image } });
  assert.equal(image(), undefined);
  press('Retry image');
  assert.equal(image().props.src, overview.image + '?retry=1');
  const detail = 'Hubble detail · optical mosaic';
  press(detail);
  assert.equal(image().props.style.width, '100%');
  assert.equal(image().props.src, destination.image);
  assert.equal(button(detail).props['aria-pressed'], true);
  assert.equal(
    findLink(destination.imageSource).props.children,
    destination.credit,
  );
  assert.equal(image().props.alt, destination.alt);
  press('Reset image view');
  assert.equal(button(detail).props['aria-pressed'], true);
}
console.log(
  'Actual observation component: both destinations default to the exact wider asset, do not load before arrival, maintain same-image retry, reset zoom on mode switch, show mode-specific credits and preserve the optical detail on zoom reset.',
);

// Exact production handlers/effects are used; showModal, close and scrolling
// here are fixture methods, not a claim of real browser event delivery.
press('Travel to Andromeda');
assert(
  !nodes(render()).some(
    (n) => n.type === 'button' && n.props.children === 'Minimize observations',
  ),
);
press('Skip transition');
press('Hubble detail · optical mosaic');
zoom().props.onChange({ target: { value: '3' } });
assert.ok(
  button('Minimize observations'),
  'A settled observation has a non-closing Minimize action',
);
let observed = nodes(render());
const byTag = (tag) => observed.find((n) => n.type === tag);
const modal = {
  open: false,
  scrollTop: 190,
  shows: 0,
  closes: 0,
  showModal() {
    this.open = true;
    this.shows++;
  },
  close() {
    this.open = false;
    this.closes++;
  },
};
const viewport = {
  scrollLeft: 284,
  scrollTop: 76,
  scrollTo({ left, top }) {
    this.scrollLeft = left;
    this.scrollTop = top;
  },
};
const heading = new FakeElement(),
  resume = new FakeElement();
byTag('dialog').props.ref.current = modal;
byTag('h2').props.ref.current = heading;
observed.find(
  (n) => n.props?.className === 'universe-image-viewport',
).props.ref.current = viewport;
const cleanup = effects[0]();
effects[1]();
assert.equal(modal.open, true);
press('Minimize observations');
observed = nodes(render());
const resumeButton = button('Resume Andromeda observations');
resumeButton.props.ref.current = resume;
effects[1]();
assert.equal(modal.open, false);
assert.equal(modal.closes, 1);
assert.equal(resume.clicks, 1);
assert.equal(closeCalls, 0);
assert.equal(image().props.src, universeDestinations[0].image);
assert.equal(image().props.style.width, '300%');
modal.scrollTop = 0;
viewport.scrollLeft = 0;
viewport.scrollTop = 0;
resumeButton.props.onClick();
observed = nodes(render());
effects[1]();
assert.equal(modal.open, true);
assert.equal(modal.shows, 2);
assert.equal(heading.clicks, 1);
assert.deepEqual(
  [modal.scrollTop, viewport.scrollLeft, viewport.scrollTop],
  [190, 284, 76],
);
assert.equal(
  button('Hubble detail · optical mosaic').props['aria-pressed'],
  true,
);
assert.equal(image().props.style.width, '300%');
let escape = 0;
byTag('dialog').props.onKeyDown({
  key: 'Escape',
  preventDefault() {
    escape++;
  },
  stopPropagation() {},
});
assert.equal(closeCalls, 1);
assert.equal(escape, 1);
cleanup();
assert.equal(modal.open, false);
assert.equal(opener.clicks, 1);
console.log(
  'Observations window: exact Minimize/Resume existing item and Hubble zoom, both scroll containers, modeled native modal release, focus, and Escape as explicit Close. Mid-travel minimize stays unavailable.',
);

const page = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
assert.doesNotMatch(page, /UniverseLoader|openObservations|observationsMinimized|observationScope|>\s*OBSERVATIONS\s*</);
assert.match(page, /pauseAnimations=\{pauseAnimations\}/);
assert.match(page, /\['atlas', 'UNIVERSE', 'View the all-galaxy atlas'\]/);
const sources = readFileSync(new URL('../app/GalaxyNavigator.tsx', import.meta.url), 'utf8');
assert.match(sources, /primaryReference\.url/);
assert.match(sources, /Science &amp; sources/);
assert.doesNotMatch(sources, /onReferences/);
console.log('Archived observation media and component behavior preserved; no standalone two-galaxy viewer is mounted from public navigation. 3D Universe and exact-object reference links remain.');
