import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { CREW_ATLAS, ACTION, CrewMotion, STYLE } from '../src/phaser/view/animation/crewAnimation.ts';
import { anchors } from '../src/phaser/view/animation/crewEmitters.js';

const actor={characterId:'aegis', mainWeaponId:'pulse-rifle', vx:0, vy:0, angle:0, dashTimer:0,
  dashDuration:.16, dead:false, stunTimer:0};
const shot={aegis:{type:'shot',kind:'pulse'},sword:{type:'swordSlash'},mika:{type:'mikaHaloAttack'},
  vesper:{type:'vesperNeedleAttack'},nox:{type:'noxWarrantAttack'}};

test('crew profiles have one producer and the review gallery points to current runtime sheets',async()=>{
  const json=async path=>JSON.parse(await readFile(new URL('../'+path,import.meta.url),'utf8'));
  const legacy=await json('scripts/sprite-quality-recipes.json');
  const crew=await json('scripts/crew-motion-recipes.json');
  const gallery=await json('tools/combat-sprite-index.json');
  assert.equal(crew.length,Object.keys(STYLE).length);
  for(const {id,columns,rows,packer} of crew){
    assert.equal(packer,'pack-crew-art.mjs');
    assert.equal(legacy.some(r=>r.id===id),false,id+' must not be rebuilt by the legacy resizer');
    const sheet=await readFile(new URL('../public/assets/overload/quality-v3/'+id+'.png',import.meta.url));
    const version=createHash('sha256').update(sheet).digest('hex').slice(0,16);
    assert.deepEqual(gallery.filter(r=>r.id===id),[{id,columns,rows,version}]);
  }
});

for(const [kit, style] of Object.entries(STYLE)){
  const p=Object.freeze({...actor,characterId:kit==='sword'?'aegis':kit,mainWeaponId:kit==='sword'?'beam-sword':'pulse-rifle'});
  test(kit+' plays every authored cel with the correct anchor, mirrored at the torso',()=>{
    const samples = [
      i=>[{},(i+.1)/3.5],
      i=>[{vx:80},(i+.1)/13],
      i=>[{},1+(i+.1)*style.attack/4,shot[kit]],
      i=>[{},1+(i+.1)*style.cast/4,{type:'manualAbilityActivated'}],
      i=>[{angle:-1},1+(i+.1)*style.attack/4,shot[kit]],
      i=>[{angle:1},1+(i+.1)*style.attack/4,shot[kit]],
    ];
    assert.equal(samples.length,CREW_ATLAS.rows);
    for (const [row,sample] of samples.entries()){
      for(let col=0;col<CREW_ATLAS.columns;col++){
        const [args,at,e]=sample(col);
        const motion=new CrewMotion();
        if(e)motion.impact(e,1);
        const r=motion.sample({...p,...args},at,128,false);
        const l=motion.sample({...p,...args,angle:Math.PI-(args.angle||0)},at,128,false);
        assert.deepEqual([r.kit,r.row,r.column,r.flipX,l.flipX],[kit,row,col,false,true]);
        const [x,y]=anchors[kit][row][col];
        assert.ok(x>0 && y>0 && x<128 && y<128);
        assert.ok(Math.abs(r.muzzle.x+r.recoil*Math.cos(r.angle)-(x-64))<1e-7);
        assert.ok(Math.abs(r.muzzle.y+r.recoil*Math.sin(r.angle)-(y-64))<1e-7);
        assert.ok(Math.abs(r.muzzle.x+l.muzzle.x)<1e-7);
        assert.ok(Math.abs(r.muzzle.y-l.muzzle.y)<1e-7);
      }
    }
  });
}
test('rapid fire pulses are decoupled from pose restart, with no full recoil for reduced motion',()=>{
  const motion=new CrewMotion();
  motion.impact(shot.vesper,0);
  motion.impact(shot.vesper,.07);
  const p={...actor,characterId:'vesper'};
  const view=motion.sample(p,.10,128,false);
  assert.equal(view.column,2);
  assert.ok(view.recoil>0 && view.flash);
  assert.equal(motion.sample(p,.10,96,true).recoil,0);
});
test('diagonal aim does not flicker on the vertical axis, dashes turn with travel, stun interrupts',()=>{
  const motion=new CrewMotion();
  motion.impact(shot.aegis,1);
  assert.equal(motion.sample({...actor,angle:Math.PI},1,128,false).flipX,true);
  const up=motion.sample({...actor,angle:-1.55},1.04,128,false);
  assert.equal(up.flipX,true);
  assert.equal(up.row,ACTION.up);
  const dash=motion.sample({...actor,angle:Math.PI,vx:320,dashTimer:.11},1.08,128,false);
  assert.equal(dash.flipX,false);
  assert.equal(dash.row,ACTION.run);
  assert.equal(dash.flash,false);
  assert.equal(motion.sample({...actor,stunTimer:.3},1.09,128,false).row,ACTION.idle);
});
test('cast, tag and manual rejection own distinct timelines, even with automatic fire',()=>{
  const motion=new CrewMotion();
  motion.impact({type:'manualAbilityRejected'},.5);
  assert.equal(motion.sample(actor,.6,128,false).row,ACTION.idle);
  motion.impact({type:'manualAbilityActivated'},1);
  motion.impact(shot.aegis,1.2);
  const cast=motion.sample(actor,1.21,128,false);
  assert.equal(cast.row,ACTION.cast);
  assert.ok(!cast.flash && !cast.firing);
  motion.impact({type:'characterTagged'},1.23);
  const next=motion.sample({...actor,characterId:'mika'},1.24,128,false);
  assert.equal(next.kit,'mika');
  assert.equal(next.column,0);
  assert.equal(next.row,ACTION.cast);
  assert.equal(motion.sample({...actor,characterId:'mika'},2,128,false).row,ACTION.idle);
});
test('sword and ring attacks do not consume continuous idle shots or spawn rifle flashes on tag',()=>{
  const motion=new CrewMotion();
  motion.impact({type:'shot',kind:'sonarHarpoon'},.6);
  assert.equal(motion.sample(actor,.61,128,false).row,ACTION.idle);
  motion.impact({...shot.sword,angle:Math.PI},1);
  const swing=motion.sample({...actor,mainWeaponId:'beam-sword'},1.12,128,false);
  assert.equal(swing.kit,'sword');
  assert.ok(swing.flipX && swing.recoil===0 && swing.firing);
  motion.impact({type:'characterTagged'},1.13);
  assert.ok(!motion.sample({...actor,characterId:'mika'},1.13,128,false).flash);
});
