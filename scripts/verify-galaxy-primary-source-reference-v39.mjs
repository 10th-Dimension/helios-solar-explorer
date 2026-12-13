import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { galaxyCatalog, galaxyById } from '../app/galaxies.ts';
const path = new URL('../app/GalaxyNavigator.tsx', import.meta.url);
const raw = readFileSync(path, 'utf8');
const portraitSources = JSON.parse(
  readFileSync(
    new URL('../data/galaxy-portrait-references.json', import.meta.url),
  ),
);
const parsed = ts.createSourceFile(
  'GalaxyNavigator.tsx',
  raw,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const helper = parsed.statements.find(
  (s) =>
    ts.isFunctionDeclaration(s) && s.name?.text === 'panelPrimaryReference',
);
assert(helper, 'Real panel uses a separately testable source selector.');
assert.match(raw, /const primaryReference = panelPrimaryReference\(g\);/);
assert.match(
  raw,
  /<a\s+href=\{primaryReference\.url\}\s+target="_blank"\s+rel="noreferrer"\s*>\s*\{primaryReference\.label\}/,
);
assert.match(
  raw,
  /<GalaxyLibraryEvidence record=\{g\}/,
  'Detailed sources must remain in place.',
);
const helperJs = ts.transpileModule(helper.getText(parsed), {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;
const choose = runInNewContext(helperJs + '\npanelPrimaryReference;', {
  portraitSources,
});
assert.equal(choose(undefined), null);
const galaxy = galaxyCatalog.filter((g) => g.kind === 'galaxy');
assert.equal(galaxy.length, 42);
let replaced = 0;
for (const g of galaxy) {
  const source = choose(g),
    portrait = portraitSources.rows.find((row) => row.id === g.id);
  assert.equal(source.url, portrait?.url ?? g.reference, g.id);
  assert.match(source.url, /^https:\/\//);
  if (g.sourceGroup === 'PHANGS-JWST') {
    assert.notEqual(
      source.url,
      g.reference,
      'The prominent reference cannot open the shared survey for ' + g.id,
    );
    assert.equal(
      source.url,
      'https://science.nasa.gov/asset/webb/webb-and-hubbles-views-of-spiral-galaxy-' +
        g.id +
        '/',
    );
    replaced++;
  }
}
assert.equal(replaced, 19);
for (const id of ['m31', 'm33'])
  assert.equal(choose(galaxyById(id)).label, 'ESA/Hubble image', id);
assert.match(choose(galaxyById('ngc-4151')).label, /^Research study:/);
assert.match(choose(galaxyById('m77')).label, /^NASA\/Hubble feature:/);
assert.match(choose(galaxyById('ngc-5128')).label, /^ESO observing release:/);
assert.match(choose(galaxyById('ngc-253')).label, /^Observatory imagery:/);
const noPortrait = choose({
  id: 'unlisted',
  kind: 'galaxy',
  name: 'Other',
  reference: 'https://example.com/survey',
  sourceGroup: 'PHANGS-JWST',
});
assert.equal(noPortrait.label, 'Survey reference');
assert.equal(noPortrait.url, 'https://example.com/survey');
for (const g of galaxyCatalog.filter((g) => g.kind !== 'galaxy'))
  assert.equal(choose(g).url, g.reference, g.id);
console.log(
  '42 primary galaxy links selected; all 19 exact NASA PHANGS comparisons preferred to generic survey; label types, absent rows and all other object redirects preserved.',
);
