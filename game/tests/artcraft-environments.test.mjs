import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { ENVIRONMENT_STYLES, environmentConfig, environmentPaths } from '../scripts/artcraft/build-environment-art.mjs';
import { inspectPng } from '../scripts/artcraft/build-ability-art.mjs';
const source = readFileSync(new URL('../src/render/environment/ArtCraftTextureLibrary.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { ArtCraftTextureLibrary } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
function setup(t) {
  const images = [], original = globalThis.Image;
  globalThis.Image = class { constructor() { images.push(this); } src = ''; onload = null; onerror = null; };
  t.after(() => { if (original === undefined) delete globalThis.Image; else globalThis.Image = original; });
  return { images, library: new ArtCraftTextureLibrary() };
}

test('ArtCraft environment loads each image once and shares it across route/boss UV textures', t => {
  const { images, library } = setup(t), a = { image: 'fallback-a', needsUpdate: false, dispose() { this.released = true; } }, b = { image: 'fallback-b', needsUpdate: false, dispose() { this.released = true; } };
  library.bind(a, './deck.png'); library.bind(b, './deck.png');
  assert.equal(images.length, 1); assert.equal(a.image, 'fallback-a'); assert.equal(b.image, 'fallback-b');
  images[0].onload();
  assert.equal(a.released, true); assert.equal(b.released, true); assert.equal(a.image, images[0]); assert.equal(b.image, images[0]); assert.equal(a.needsUpdate, true);
  const c = { image: 'fallback-c', needsUpdate: false, dispose() { this.released = true; } }; library.bind(c, './deck.png');
  assert.equal(c.image, images[0]); assert.equal(images.length, 1);
  assert.deepEqual(library.snapshot(), { requested: 1, loaded: 1, failed: 0 });
  assert.equal(images[0].onload, null); assert.equal(images[0].onerror, null);
});

test('missing ArtCraft materials retain procedural fallback without retries or uploads', t => {
  const { images, library } = setup(t), texture = { image: 'procedural-fallback', needsUpdate: false };
  library.bind(texture, './missing.png'); images[0].onerror();
  assert.equal(texture.image, 'procedural-fallback'); assert.equal(texture.needsUpdate, false);
  library.bind({ image: 'other-fallback' }, './missing.png'); assert.equal(images.length, 1);
  assert.deepEqual(library.snapshot(), { requested: 1, loaded: 0, failed: 1 });
});

test('disposal aborts pending material loads and a queued callback cannot revive textures', t => {
  const { images, library } = setup(t), texture = { image: 'fallback', needsUpdate: false };
  library.bind(texture, './late.png'); const queuedLoad = images[0].onload;
  library.dispose(); library.dispose(); queuedLoad();
  assert.equal(texture.image, 'fallback'); assert.equal(texture.needsUpdate, false);
  assert.equal(images[0].src, ''); assert.equal(images[0].onload, null);
  library.bind(texture, './after-dispose.png'); assert.equal(images.length, 1);
  assert.deepEqual(library.snapshot(), { requested: 0, loaded: 0, failed: 0 });
});

test('environment build requires all nine canonical private source names and manifest ownership', () => {
  const manifest = { floorByStyle: Object.fromEntries(ENVIRONMENT_STYLES.map(style => [style, './assets/overload/artcraft/environments/' + style + '-deck.png'])), metal: './assets/overload/artcraft/environments/machined-metal.png' };
  const paths = environmentPaths(manifest);
  assert.equal(Object.keys(paths.floors).length, 9); assert.equal(Object.keys(paths.metal).length, 1);
  assert.equal(environmentConfig('floors').abilityArt.width, 1024); assert.equal(environmentConfig('metal').abilityArt.width, 512);
  assert.throws(() => environmentPaths({ ...manifest, floorByStyle: { ...manifest.floorByStyle, transit: '/unowned.png' } }));
  delete manifest.floorByStyle.glass; assert.throws(() => environmentPaths(manifest));
});

test('opaque RGB export is accepted only when the environment contract explicitly permits it', () => {
  const bytes = Buffer.alloc(69), signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]); signature.copy(bytes);
  bytes.writeUInt32BE(13,8); bytes.write('IHDR',12); bytes.writeUInt32BE(1024,16); bytes.writeUInt32BE(1024,20); bytes[24] = 8; bytes[25] = 2;
  bytes.writeUInt32BE(12,33); bytes.write('IDAT',37); bytes.writeUInt32BE(0,57); bytes.write('IEND',61);
  const config = environmentConfig('floors'); assert.equal(inspectPng(bytes,config).width,1024);
  const rgbaOnly = structuredClone(config); delete rgbaOnly.abilityArt.pngColorTypes;
  assert.throws(() => inspectPng(bytes,rgbaOnly), /RGBA/);
});
