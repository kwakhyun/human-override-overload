import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { COMBAT_ART_JOBS, checkCombatArt, inspectCombatPng, validateCombatSource } from '../scripts/artcraft/build-combat-art.mjs';
import { artcraftLifetimeFrame, artcraftStratosFrame, artcraftWardFrame, artcraftProjectileFrame, artcraftRotorFrame } from '../src/phaser/view/animation/artcraftCombatAnimation.ts';

test('combat art is reproduced by pinned VectorCraft with verified editable originals and isolated profiles', async () => {
  const result=checkCombatArt();
  assert.equal(result.assets,7);
  assert.equal(result.renderedCells,208);
  const provenance=JSON.parse(await readFile(new URL('../reference/source-assets/overload/artcraft/combat/provenance.json',import.meta.url),'utf8'));
  assert.equal(provenance.tool.version,'0.11.0');
  for(const job of COMBAT_ART_JOBS) {
    const record=provenance.assets.find(asset=>asset.id===job.id);
    assert.ok(record.native.path.endsWith('.vectorcraft'));
    assert.equal(record.native.inspection.kinds.Image||0,job.id==='impact'?0:32);
    assert.equal(record.pixelReview.transparentGutters,true);
    assert.ok(record.pixelReview.maximumMeanAlpha<=65);
    for(const row of record.pixelReview.frameHashes) assert.equal(new Set(row).size,8,'each temporal composite is distinct');
    for(const [field,scale] of [['runtime',1],['performance',.5]]) {
      const bytes=await readFile(new URL('../'+record[field].path,import.meta.url));
      const info=inspectCombatPng(bytes,job,scale);
      assert.equal(info.width/job.columns,job.cell*scale);
      assert.equal(info.height/job.rows,job.cell*scale);
    }
  }
});

test('combat authoring rejects external SVG resources and unreviewed dimensions', () => {
  const job=COMBAT_ART_JOBS[0], prefix='<svg width="2048" height="1024">';
  assert.throws(()=>validateCombatSource(Buffer.from(prefix+'<image href="https://invalid.test/a.png"/></svg>'),job),/self-contained/);
  assert.throws(()=>validateCombatSource(Buffer.from(prefix+'<script>alert(1)</script></svg>'),job),/self-contained/);
  assert.throws(()=>validateCombatSource(Buffer.from(prefix+'<image href="data:image/svg+xml;base64,AAAA"/></svg>'),job),/self-contained/);
  assert.throws(()=>validateCombatSource(Buffer.from(prefix+'<image href="data:image/png;base64,AAAA"/></svg>'),job),/invalid embedded PNG/);
  assert.throws(()=>validateCombatSource(Buffer.from('<svg width="100" height="100"/>'),job),/dimensions/);
  assert.throws(()=>inspectCombatPng(Buffer.alloc(80),job),/PNG/);
});

test('ArtCraft cells follow paused simulation progress and never spill beyond a row', () => {
  assert.deepEqual([-1,0,.125,.5,.99,1,2,NaN].map(artcraftLifetimeFrame),[0,0,1,4,7,7,7,0]);
  assert.deepEqual([0,.49,.5,1].map(p=>artcraftStratosFrame(false,p,0)),[0,0,1,1]);
  assert.deepEqual([0,.5,1].map(p=>artcraftStratosFrame(true,1,p)),[2,5,7]);
  const paused=artcraftWardFrame(.5,3.25);
  for(let i=0;i<20;i++)assert.equal(artcraftWardFrame(.5,3.25),paused);
  assert.equal(artcraftWardFrame(0,10),0);
  assert.equal(artcraftWardFrame(1,10),7);
});

test('crescent flight art remains in an active phase for the entire engine lifetime', () => {
  assert.equal(artcraftProjectileFrame(0,1.25),0);
  assert.equal(artcraftProjectileFrame(.48,.77),3);
  assert.equal(artcraftProjectileFrame(1,.25),6);
  assert.equal(artcraftProjectileFrame(1.25,0),7);
  assert.equal(artcraftProjectileFrame(NaN,NaN),0);
});

test('sustained ward and rotor stay in active source poses until collapse', () => {
  for(let t=0;t<60;t+=.031) {
    assert.ok(artcraftWardFrame(.5,t)>=2 && artcraftWardFrame(.5,t)<=4);
    assert.ok(artcraftRotorFrame(.5,t)>=2 && artcraftRotorFrame(.5,t)<=4);
  }
  assert.equal(artcraftRotorFrame(0,0),0);
  assert.equal(artcraftRotorFrame(.95,Math.PI),7);
});
