// CPU/source guard only. Check actual WebGL pixels separately.
// Run: node --experimental-strip-types scripts/verify-black-hole-fade.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { blackHoleDiskEmissionGain, blackHoleNucleusScale } from '../app/BlackHoleLens.ts';
import { blackHoleVisibility } from '../app/cosmicJourney.ts';

const source = readFileSync(new URL('../app/BlackHoleLens.ts', import.meta.url), 'utf8');
const shader = source.split('export const lensFragment = `')[1].split('`;')[0];
const post = source.split('this.outputMaterial =')[1].split('`')[1];
const cap = Number(post.match(/float extinction=lens\.a\*smoothstep\(0\.,([.\d]+),visibility\)/)?.[1]);
assert.ok(cap > 0 && cap <= 0.15, 'Opaque host light fades out early but continuously');
assert.ok(post.includes('mix(host.rgb*(1.-extinction),lens.rgb,visibility)'));
assert.ok(post.includes('mix(host.a,1.,visibility)'), 'Mask is never written to canvas transparency');
assert.equal((post.match(/texture2D\(/g) ?? []).length, 2, 'No extra texture lookup/pass');
assert.match(shader, /viewDepth<centerDepth\)\{gl_FragColor=vec4\(host,0\.\);return;/);
assert.equal((shader.match(/gl_FragColor=vec4\(mix\(host,sky\(v\),skyWeight\),0\.\)/g) ?? []).length,
  2, 'Both sky-only early exits carry no mask');
assert.ok(shader.includes('float occlusion=captured?1.:0.;'), 'Straight-ray horizon');
assert.ok(shader.includes('occlusion=max(occlusion,coverage);'), 'Straight-ray disk in front of horizon');
assert.ok(shader.includes('gl_FragColor=vec4(col,occlusion);return;}'));
assert.ok(shader.includes('float coverage=diskOuterFade(rad);'));
assert.ok(shader.includes('transmission*=mix(1.,.055,coverage);'), 'Old optical transfer unchanged');
assert.ok(shader.includes('occlusion+=coverage*(1.-occlusion);'), 'Accumulate true curved disk intersections only');
assert.ok(shader.includes('gl_FragColor=vec4(exposed,captured?1.:occlusion)'));
assert.ok(shader.includes('if(!captured){'), 'No procedural sky on captured rays');

// Compare the complete trace to the exact private v34, not an earlier release's
// snapshots. Project away ONLY our reviewed alpha bookkeeping and GLSL aliases.
// This fingerprint still covers the full sky, integrator, disk and all RGB paths.
const canon = (s) => s.replace(/\/\/[^\r\n]*/g,'').replace(/\s+/g,'');
const sha = (s) => createHash('sha256').update(s).digest('hex');
let rgbOnly = canon(shader);
const project = (from,to,n=1) => {
  assert.equal(rgbOnly.split(from).length-1,n,'Mask-only rewrite: '+from);
  rgbOnly=rgbOnly.split(from).join(to);
};
// Undo exactly one shared ray-local unit conversion to fingerprint the
// complete disk-onset shader; its foreground guard and both ray paths survive.
project('uniformfloatnucleusContraction;', '');
project('if(nucleusContraction>0.)origin/=1.-nucleusContraction;', '');
assert.equal(sha(rgbOnly), '44d180ed574fb816f6804f1ff880db68a2b89c6d514983d101e00ee01e61cf98', 'Exact prior disk-onset shader after removing size conversion');
// Project away ONLY the new disk-emission gain; all v35 alpha and
// background/lensing paths, including its post compositor, stay identical.
project('uniformfloatdiskEmissionAttenuation;', '');
project('col=mix(col,exposed*(1.-diskEmissionAttenuation),coverage);', 'col=mix(col,exposed,coverage);');
project('vec3diskLight=color;', '');
project('vec3exposed=pow(color,vec3(.9));if(diskEmissionAttenuation>0.&&any(greaterThan(diskLight,vec3(0.)))){' +
  'vec3diskOnly=captured?exposed:pow(vec3(1.)-exp(-diskLight*1.25),vec3(.9));' +
  'exposed-=diskEmissionAttenuation*diskOnly;}gl_FragColor=vec4(exposed,captured?1.:occlusion);',
  'gl_FragColor=vec4(pow(color,vec3(.9)),captured?1.:occlusion);');
assert.equal(sha(rgbOnly), '2948a4045c6154cdbbd6eda548900645ec0d2407cb4e8f25c61baed719291c85',
  'No other v35 trace or alpha change');
assert.equal(sha(canon(post)), '6b7f44ffa16c023acb1f4542daf3c849d35182a95ce23ff8eb302b6ecc25e7d6',
  'v35 host extinction, final lens blend and canvas alpha are unchanged');
assert.match(source, /diskEmissionAttenuation: \{ value: 0 \}/, "Unbound shader uniform preserves v35 brightness");
assert.match(source, /u\.diskEmissionAttenuation\.value = 1 - blackHoleDiskEmissionGain\(visibility\);\s*renderer\.setRenderTarget\(this\.traced\);/);
const journey = readFileSync(new URL('../app/cosmicJourney.ts', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const openGravityReference = 'https://arxiv.org/abs/2101.12098';
assert.equal(journey.split(openGravityReference).length - 1, 1, 'Exactly one reference migrated');
assert.equal(sha(journey.replace(openGravityReference, 'https://doi.org/10.1051/0004-6361/202040208')),
  '48d7035c9af733e73f628c9d056bf343f4b68083309b8e74388894c505d9d140', 'Exact v35 visibility code, ignoring only the reviewed GRAVITY link change');
// Bind the original render/LOD/camera bodies, not unrelated pointer handlers in the same class.
// The original v37 render/update bodies predate named multi-galaxy flights and cursor zoom.
// Lock the formatted v39 camera methods independently of the unchanged trace and compositor tests.
const domain = readFileSync(new URL('../app/GalaxyDomain.ts', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
assert.ok(canon(domain).includes('this.transit?.retainAtlasContext||(this.transit?.namedGalaxyVisit&&!this.transit.localScale)'));
assert.ok(canon(domain).includes('t.namedGalaxyVisit?5400:2400'));
assert.ok(canon(domain).includes('constscenicGalaxyVisit=t.namedGalaxyVisit&&!t.localScale;'));
// Verify the exact Wider → Atlas exception, then compare the remaining
// camera logic with the original baseline. Catalog guards are tested below.
const liftGuard = "!(t.returnAction === 'wider' && t.to.view === 'atlas') &&";
assert.equal(domain.split(liftGuard).length, 2);
assert.ok(canon(domain).includes(canon(
  "!t.nebulaScale && " + liftGuard + " t.from.view !== t.to.view) this.camera.position.y +=",
)));
const domainAst = ts.createSourceFile('GalaxyDomain.ts', domain.replace(liftGuard, ''), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const domainClass = domainAst.statements.find(n => ts.isClassDeclaration(n) && n.name?.text === 'GalaxyDomain');
assert.ok(domainClass);
function domainSyntax(n, omissions = new Set()) {
  if (omissions.has(n)) return undefined;
  const children = n.getChildren(domainAst).filter(x => x.kind !== ts.SyntaxKind.EndOfFileToken);
  if (n.kind === ts.SyntaxKind.SyntaxList && children.at(-1)?.kind === ts.SyntaxKind.CommaToken && !children.some(ts.isOmittedExpression)) children.pop();
  if (!children.length) {
    return [n.kind, ts.isStringLiteral(n) || ts.isNumericLiteral(n) ? n.text : n.getText(domainAst)];
  }
  return [n.kind, ...children.map(x => domainSyntax(x, omissions)).filter(x => x !== undefined)];
}
let catalogHoldCode;
for (const [name, expected] of [
  ['pose','2fc579976973b26bcbec6676e1645d013e56e9086286ee86ab585027e3dc20c5'],
  ['render','41035dcad36657bd8dae9b61d7d1ada14ffb3446a14ce2fe97d77e6744ec819c'],
  ['update','3b7fc50c9b00bca3e2e8998da3ca1aa8ef5ecab54653ce2a09fce44dece3fb5a'],
]) {
  const method = domainClass.members.find(n => ts.isMethodDeclaration(n) && n.name?.getText(domainAst) === name);
  const omitted = new Set();
  if (name === 'update') {
    const [open, close] = method.body.statements;
    assert.ok(ts.isIfStatement(open) && ts.isIfStatement(close));
    assert.equal(open.expression.getText(domainAst), "document.querySelector('.app-shell.galaxy-active.mode-catalog')");
    assert.equal(close.expression.getText(domainAst), "this.catalogHeldAt !== null");
    assert.equal(sha(JSON.stringify(domainSyntax(open))), 'f612f9f8cc35d6239c2aa7fa0b0e9d20e3b68e4676f4533bcd237efb302a1f25', 'Catalog hold guard');
    assert.equal(sha(JSON.stringify(domainSyntax(close))), '0c472634a18e3fae8ebcd83e445aa90c033d67c694f80fe1574ffa98ed74e3b0', 'Catalog resume guard');
    omitted.add(open); omitted.add(close);
    catalogHoldCode = [open, close].map(n => n.getText(domainAst)).join('\n');
  }
  assert.equal(sha(JSON.stringify(domainSyntax(method, omitted))), expected, 'Camera/renderer baseline: ' + name);
}
assert.ok(catalogHoldCode);
const browse = Function('document','now', ts.transpileModule(catalogHoldCode, {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText + '\nreturn "continue";');
for (const newRouteWhileHeld of [false,true]) {
  let modalOpen = true, blurred = 0, cancelled = 0;
  const ctx = {
    lastNow: 800, catalogHeldAt:null, transit:{started:600}, pacingRawDeltaMs:10, pacingClockDeltaMs:10,
    controls:{ enabled:true, cancelPointerGesture(){cancelled++} }, blur(){blurred++}
  };
  const document={querySelector(selector){assert.equal(selector,'.app-shell.galaxy-active.mode-catalog');return modalOpen;}};
  assert.equal(browse.call(ctx,document,1000), undefined, 'Reading Catalog returns before regular camera update');
  assert.equal(ctx.catalogHeldAt,800); assert.equal(ctx.lastNow,1000);
  assert.equal(ctx.controls.enabled,false); assert.equal(ctx.pacingRawDeltaMs,0); assert.equal(ctx.pacingClockDeltaMs,0);
  assert.equal(blurred,1); assert.equal(cancelled,1);
  assert.equal(browse.call(ctx,document,2000),undefined);
  assert.equal(ctx.catalogHeldAt,800); assert.equal(blurred,1); assert.equal(cancelled,1);
  assert.equal(ctx.transit.started,600);
  if(newRouteWhileHeld) ctx.transit = {started:2100};
  modalOpen=false;
  assert.equal(browse.call(ctx,document,2400),"continue");
  assert.equal(ctx.catalogHeldAt,null);
  assert.equal(ctx.transit.started,newRouteWhileHeld?2100:2200,'Frozen flight resumes without expiring; new explicit destination is not shifted');
  assert.equal(browse.call(ctx,document,2500),"continue");
  assert.equal(ctx.transit.started,newRouteWhileHeld?2100:2200);
}
console.log('PASS: camera and renderer baseline with Wider → Atlas exception verified. Catalog pause/resume guards hold flight and suppress repeated gesture cancellation, including retarget.');

project('gl_FragColor=vec4(host,0.);return;', 'gl_FragColor=texture2D(foreground,uvScreen);return;');
project('boolcaptured=horizon>0.&&horizon<1e8;floatocclusion=captured?1.:0.;vec3col=captured?',
  'vec3col=(horizon>0.&&horizon<1e8)?');
project('occlusion=max(occlusion,coverage);','');
project('vec4(col,occlusion);','vec4(col,1);');
project('turn=0.,occlusion=0.;','turn=0.;');
project('vec4(mix(host,sky(v),skyWeight),0.);','vec4(mix(host,sky(v),skyWeight),1);',2);
project('floatcoverage=diskOuterFade(rad);color+=','color+=');
project('transmission*=mix(1.,.055,coverage);occlusion+=coverage*(1.-occlusion);',
  'transmission*=mix(1.,.055,diskOuterFade(rad));');
project('vec4(pow(color,vec3(.9)),captured?1.:occlusion);','vec4(pow(color,vec3(.9)),1.);');
assert.equal(createHash('sha256').update(rgbOnly).digest('hex'),
  'a2456240552df9ee662846ba5ccf0b5851752c667d6002a518f4a493a3225363',
  'Trace RGB must remain identical to exact v34 after explicit alpha-only changes');

const smoothstep = (x) => { const t=Math.max(0,Math.min(1,x)); return t*t*(3-2*t); };
const lerp = (x,y,t) => x*(1-t)+y*t;
const composited = (host,lens,v,cover) => lerp(host*(1-cover*smoothstep(v/cap)),lens,v);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-12, `${a} vs ${b}`);
const vis=[...Array.from({ length: 1001 }, (_, i) => i/1000),cap].sort((a,b)=>a-b);
let checks=0;
for(const cover of [0,.01,.25,.5,.75,.99,1]){
  let last=Infinity;
  for(const v of vis) {
    const residual=composited(1,0,v,cover);
    assert.ok(residual>=0 && residual<=1 && residual<=last+1e-12); last=residual;
    near(composited(0,.76,v,cover),.76*v); // unchanged final compositor weight
    if(!cover) near(composited(.69,.33,v,cover),lerp(.69,.33,v)); // untouched outside lens
    if(v===0) near(composited(.75,.4,v,cover),.75);
    if(v===1) near(composited(.75,.4,v,cover),.4);
    if(cover===1 && v>=cap) near(residual,0);
    checks++;
  }
}
assert.ok(composited(1,0,.5,1)<1e-12 && lerp(1,0,.5)===.5, 'Original halfway regression');
assert.ok(composited(1,0,cap*.5,1)>0, 'No abrupt zero-visibility pop');
console.log('PASS: '+checks+' original v35 host/sky/capture/coverage samples; original compositing and backdrop preserved.');

// Drive the actual shared ramp with the actual camera-visibility function.
// There is no separate time state: the same camera radius must return the same
// disk brightness in either direction. It follows the existing outer onset.
const outward = Array.from({length: 4001}, (_, i) => 40 + i * .016);
let previous = Infinity;
const outbound = outward.map((r) => {
  const v = blackHoleVisibility(r);
  const w = v * blackHoleDiskEmissionGain(v);
  assert.ok(w >= 0 && w <= v && w <= previous + 1e-12, 'Disk dims monotonically as radius grows');
  assert.ok(v === 0 ? w === 0 : w > 0, 'Starts at existing lens onset');
  if (v >= .36) assert.equal(w, v, 'Once mature, disk is exact v35');
  previous = w;
  return w;
});
const inbound = outward.slice().reverse().map((r) => {
  const v = blackHoleVisibility(r);
  return v * blackHoleDiskEmissionGain(v);
});
assert.deepEqual(inbound, outbound.slice().reverse());
assert.equal(blackHoleDiskEmissionGain(0), 0);
assert.equal(blackHoleDiskEmissionGain(.36), 1);
assert.equal(blackHoleDiskEmissionGain(1), 1);
assert.ok(blackHoleDiskEmissionGain(1e-6) < 1e-9, 'No initial brightness kick');
assert.ok(1-blackHoleDiskEmissionGain(.36-1e-6) < 1e-9, 'No kick when v35 brightness takes over');
near(.06 * blackHoleDiskEmissionGain(.06), 1/225);
near(.12 * blackHoleDiskEmissionGain(.12), .12*7/27);

// The difference a backdrop star makes must equal v35 even through the
// original nonlinear filmic mapping. Only a disk-dependent additive term is
// removed from the established bent-ray path. For straight rays the original
// geometric coverage mix stays unchanged, including partially covered pixels.
const tone = (r) => Math.pow(1 - Math.exp(-r*1.25), .9);
const straight = (b, d, coverage, gain) => lerp(b, tone(d)*gain, coverage);
const curved = (b, d, gain) => tone(b+d) - (1-gain)*tone(d);
let diskCases = 0;
for (let i = 0; i <= 128; i++) {
  const v = i/128;
  const gain = blackHoleDiskEmissionGain(v);
  for (const d of [0,.01,.1,.5,1,4,12]) {
    for (const b of [0,.0001,.002,.04,.16,.75,2,8]) {
      const backgroundBoost = .31;
      const bent = curved(b,d,gain);
      assert.ok(bent >= 0 && bent <= 1, 'No extra unsigned-byte target clipping');
      near(curved(b+backgroundBoost,d,gain) - bent,
        tone(b+backgroundBoost+d) - tone(b+d));
      if (d === 0 || gain === 1) assert.equal(bent, tone(b+d));
      for (const coverage of [0,.01,.25,.62,1]) {
        const straightRay = straight(b/8,d,coverage,gain);
        assert.ok(straightRay >= 0 && straightRay <= 1);
        near(straight((b+backgroundBoost)/8,d,coverage,gain) - straightRay,
          straight((b+backgroundBoost)/8,d,coverage,1) - straight(b/8,d,coverage,1));
        if (d === 0 || gain === 1 || coverage === 0)
          assert.equal(straightRay, straight(b/8,d,coverage,1));
        diskCases++;
      }
      diskCases++;
    }
  }
}
console.log('PASS: '+outward.length*2+' camera positions in both directions; '+diskCases+
  ' disk and backdrop samples; exact v35 settled light and preserved original star contribution before encoding. CPU/source, not browser evidence.');

const cleanShader = canon(shader);
const trueGuard = 'if(depth<.999999&&viewDepth<centerDepth){gl_FragColor=vec4(host,0.);return;}';
const scaleRay = 'if(nucleusContraction>0.)origin/=1.-nucleusContraction;';
assert.ok(cleanShader.includes(trueGuard+scaleRay+'if(bending<.5)'), 'Unscaled depth test precedes both lens branches');
assert.ok(cleanShader.includes('vec3p=origin,v=rd;'), 'Numerical trace uses same converted origin as disk-plane branch');
assert.equal((cleanShader.match(/nucleusContraction/g) ?? []).length, 3, 'One shared conversion, no extra fades or passes');
assert.ok(source.includes('nucleusContraction: { value: 0 }'));
assert.ok(source.includes('u.nucleusContraction.value = 1 - blackHoleNucleusScale(visibility);'));
const fixtureCamera = Array.from({length:6001},(_,i)=>30+i*.012);
let lastRadius=Infinity, maximumStep=0;
const projected = fixtureCamera.map(r=>{
  const v=blackHoleVisibility(r), s=blackHoleNucleusScale(v), a=Math.asin(s/r);
  assert.ok(s >= .32-1e-14 && s <= 1 && a <= lastRadius+1e-12, 'Angular size grows monotonically as camera approaches');
  if (Number.isFinite(lastRadius)) maximumStep=Math.max(maximumStep,lastRadius-a);
  if(v>=.8) assert.equal(s,1,'Exact settled geometry');
  if (v<=.12) assert.ok(s*s < .14, 'Early disk projection uses less than fourteen percent of stock area, facing disk at same range');
  lastRadius=a;
  return a;
});
assert.deepEqual(fixtureCamera.slice().reverse().map(r=>Math.asin(blackHoleNucleusScale(blackHoleVisibility(r))/r)),projected.slice().reverse());
near(blackHoleNucleusScale(0),.32);
assert.ok(blackHoleNucleusScale(1e-6)-blackHoleNucleusScale(0)<1e-10);
assert.ok(1-blackHoleNucleusScale(.8-1e-6)<1e-10);
assert.ok(maximumStep<.00002,'No angular step in high-resolution camera sweep');
// Ray/unit equivalence: seeing the same physical disk-plane point and testing a
// world-space sphere of radius s must agree with the exact new local-unit ray.
const length = v=>Math.hypot(...v);
const dot = (a,b)=>a.reduce((acc,val,i)=>acc+val*b[i],0);
let projectionCases=0;
for (const s of [.32,.477,.75,1]) for (const x of [-20,-7,-.1,0,.1,7,20]) for (const tilt of [2,10,24]) for (const sign of [1,-1]) {
  const o=[1,tilt,58], qo=o.map(z=>z/s), dir=[x-o[0],-o[1],-o[2]];
  const rd=dir.map(z=>sign*z/length(dir)), t=-o[1]/rd[1], qt=-qo[1]/rd[1];
  const hit=o.map((n,i)=>n+rd[i]*t), qhit=qo.map((n,i)=>n+rd[i]*qt);
  assert.ok(Math.abs(length(qhit)*s-length(hit))<1e-10);
  const impact=dot(o,o)-Math.pow(dot(o,rd),2), qimpact=dot(qo,qo)-Math.pow(dot(qo,rd),2);
  assert.ok(Math.abs(qimpact*s*s-impact)<1e-9);
  assert.equal(impact<s*s && dot(o,rd)<0,qimpact<1 && dot(qo,rd)<0);
  assert.equal(impact<4900*s*s, qimpact<4900, 'Bounded tracing sphere scales with horizon');
  assert.equal(dot(o,rd)>0,dot(qo,rd)>0,'Outgoing ray stays outgoing');
  projectionCases++;
}
console.log('PASS: '+fixtureCamera.length*2+' compact approach/retreat samples, '+projectionCases+' off-axis/away/geometry probes; mature and real foreground unchanged. CPU/source, not a browser test.');
