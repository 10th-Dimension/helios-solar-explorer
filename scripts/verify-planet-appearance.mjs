import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { PLANET_MAPS, createVenusCloudMaterial, createMappedRockMaterial, createIllustrativeExoplanetMaterial } from '../app/planetAppearance.ts';
const materials=[createVenusCloudMaterial(),createMappedRockMaterial(new THREE.Texture(),'mercury'),createMappedRockMaterial(new THREE.Texture(),'mars'),createIllustrativeExoplanetMaterial('#998877','#ffccaa',17),createIllustrativeExoplanetMaterial('#887766','#aabbff',43,true)];
for(const material of materials){
 assert.equal(material.transparent,false);
 assert.equal(material.depthWrite,true);
 for(const uniform of ['uTime','uActivity','uQuality','uOpacity','uSunPosition']) assert.ok(material.uniforms[uniform]);
 assert.equal(material.uniforms.uTime.value,0);
 assert.equal(material.uniforms.uOpacity.value,1);
 assert.ok(material.vertexShader.includes('modelMatrix'));
 assert.ok(material.fragmentShader.includes('uSunPosition-vWorld'));
 material.dispose();
}
assert.deepEqual(Object.keys(PLANET_MAPS).sort(),['jupiter','mars','mercury']);
for(const path of Object.values(PLANET_MAPS)){
 const bytes=readFileSync(new URL('../public'+path,import.meta.url));
 assert.equal(bytes.readUInt16BE(0),0xffd8,'must be a JPEG, not a redirected HTML download');
 assert.ok(bytes.length>100000&&bytes.length<1000000,'bounded, non-empty observation asset');
}
const reference=readFileSync(new URL('../docs/PLANET_APPEARANCE.md',import.meta.url),'utf8');
for(const term of ['PIA07782','Viking','MESSENGER','PIA00111','not current']) assert.ok(reference.includes(term));
console.log('Planet material construction, shared animation/light uniforms, opaque depth, three bounded JPEG observation assets, and source provenance passed. GPU compile/appearance must be checked separately.');
