import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {launchQaBrowser} from './qa-browser.mjs';
import {createEmptyCampaign,createCampaignSlot,completeRegion,getCampaignPostVictorySteps,consumeCampaignPostVictoryStep,CAMPAIGN_SAVE_KEY} from '../src/game/save/campaignSave.js';
import {getCampaignRegions} from '../src/game/content/campaign.js';
import {terminalQaProgression} from './simulate-terminal-campaign.mjs';

const browser=await launchQaBrowser();
const output=new URL('../qa/phone-actions/',import.meta.url);
await mkdir(output,{recursive:true});
const url=process.env.HORIZON_URL||'http://127.0.0.1:4181/';
const tasks=process.argv.slice(2);
const errors=[],report=[];
const profiles={phone:[390,844],wide:[844,390],short:[640,360],mini:[320,568],compact:[360,640],tablet:[820,1180],desktop:[1440,900]};
const regions=getCampaignRegions();
try{
 for(const task of (tasks.length?tasks:['phone-sector1','wide-sector1','short-reward','mini-parry','phone-bombs'])){
  const [profile,scene,sector='1']=task.split('-');
  const [width,height]=profiles[profile];
  const touch=profile!=='desktop';
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
  if(ctx.routeWebSocket)await ctx.routeWebSocket(/.*/,()=>{});
  await ctx.route('**/api/**',r=>r.fulfill({status:503,body:'{}'}));
  // Observe the real scene only in the intercepted dev response. No game state edits.
  await ctx.route('**/src/phaser/scenes/OverloadScene.ts*',async r=>{
   const res=await r.fetch();
   await r.fulfill({response:res,body:(await res.text()).replace('this.state = createSwarmState({','window.phoneScene=this;this.state = createSwarmState({')});
  });
  let seed=createEmptyCampaign();
  if(scene==='tutorial')seed=createCampaignSlot(seed,'slot-1');
  for(const r of regions.slice(0,scene==='tutorial'?0:8))seed=completeRegion(seed,'slot-1',r.id,{status:'victory',runId:'phone-'+r.id});
  for(const step of getCampaignPostVictorySteps(seed,'slot-1'))seed=consumeCampaignPostVictoryStep(seed,'slot-1',step);
  Object.assign(seed.slots[0],{progression:terminalQaProgression(),abilityGuideSeen:true,combatOverlaySeen:scene!=='tutorial'});
  await ctx.addInitScript(({key,seed})=>localStorage.setItem(key,JSON.stringify(seed)),{key:CAMPAIGN_SAVE_KEY,seed});
  const p=await ctx.newPage();
  p.setDefaultTimeout(32000);
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,150))});
  const tap=async selector=>p.locator(selector).first()[touch?'tap':'click']();
  const shot=async name=>{
   await p.screenshot({path:fileURLToPath(new URL(task+'-'+name+'.jpg',output)),quality:90});
   const stats=await p.evaluate(()=>{
    const s=window.phoneScene;
    const items={};
    for(const el of document.querySelectorAll('.expedition-hud-actions button,.combat-ability-chip,.combat-tag-switch,.boss-parry-prompt,.reward-card,.game-canvas canvas:last-child,.hd-dock')){
     const rect=el.getBoundingClientRect();
     if(!rect.width)continue;
     const key=el.dataset.combatAbility||el.classList[0]||'canvas';
     items[key]=[rect.x,rect.y,rect.width,rect.height].map(Math.round);
    }
    return {items,portrait:s?.portraitPresentation,auto:s?.mobileAutoAim,zoom:s?.view?.mainCamera.zoom,
     vw:s?.view?.mainCamera.width,vh:s?.view?.mainCamera.height,position:[s?.state?.player.x,s?.state?.player.y],time:s?.state?.time};
   });
   console.log(task,name,stats.auto,stats.portrait,stats.vw,stats.vh,stats.zoom?.toFixed(2),stats.items.dash,stats.items['combat-tag-switch']);
   report.push({task,name,...stats});
   return stats;
  };
  await p.goto(url+(scene==='normal'||scene==='tutorial'?'':'?debug=1&scene='+scene));
  await tap('.intro-start:not([disabled])');
  await tap('.save-slot-card');
  await p.locator('.home-base-screen').waitFor();
  if(await p.locator('.base-dialogue:visible').count())await p.keyboard.press('Escape');
  await tap('.base-sortie-action');
  await p.locator('.region-map-hotspot').nth(Math.floor((Number(sector)-1)/3))[touch?'tap':'click']();
  const region=p.locator('.region-card').nth((+sector-1)%3);
  await region.scrollIntoViewIfNeeded();
  await p.waitForTimeout(420);
  await region[touch?'tap':'click']();
  await tap('.region-sortie-launch');
  await p.locator('.combat-runtime-shell.is-live').waitFor({timeout:60000});
  await p.waitForTimeout(460);
  const start=await shot('start');
  if(start.auto!==undefined && touch){
    assert.equal(start.auto,true);
    assert.equal(start.portrait,height>=width);
    assert.equal(start.vw,width);
    assert.equal(start.vh,height);
  }
  const session=touch ? await ctx.newCDPSession(p) : null;
  const send=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
  const point=(x,y,id=1)=>({x:Math.round(x),y:Math.round(y),id});
  const secondThumb=async (finger,selector)=>{
    const box=await p.locator(selector).first().boundingBox();
    assert.ok(box && box.width>=44 && box.height>=44,selector);
    const thumb=point(box.x+box.width/2,box.y+box.height/2,2);
    await send('touchStart',finger,thumb);
    // Chromium takes the released contacts, not the remaining finger.
    await send('touchEnd',thumb);
  };
  if(scene==='reward'){
    const rects=await p.locator('.reward-card').evaluateAll(cards=>cards.map(c=>{
      const b=c.getBoundingClientRect();
      return b.x>=0 && b.right<=innerWidth+1 && b.y>=0 && b.bottom<=innerHeight+1;
    }));
    assert.deepEqual(rects,[true,true,true]);
    await tap('.reward-card');
    await p.locator('.reward-modal').waitFor({state:'hidden'});
  }
  if(scene==='parry'){
    const a=point(70,height*.45), b=point(120,height*.45);
    await send('touchStart',a);
    await send('touchMove',b);
    assert.ok(await p.evaluate(()=>window.phoneScene.virtualMovement.x>.8));
    await secondThumb(b,'.boss-parry-prompt');
    await send('touchEnd');
    await p.waitForFunction(()=>window.phoneScene.state.stats.bossParries>0);
    await shot('counter');
  }
  if(scene==='bombs'){
    await p.waitForFunction(()=>window.phoneScene.state.boss.bombSequence?.phase==='armed');
    const count=await p.evaluate(()=>window.phoneScene.state.boss.bombSequence.bombs.length);
    for(let i=0;i<count;i++){
      const pos=await p.evaluate(()=>{
        const s=window.phoneScene,c=s.cameras.main,q=s.state.boss.bombSequence;
        const b=q.bombs.find(v=>v.order===q.expectedOrder);
        return [(b.x-c.worldView.left)*c.zoom,(b.y-c.worldView.top)*c.zoom];
      });
      await p.touchscreen.tap(...pos);
      await p.waitForFunction(i=>window.phoneScene.state.stats.bossBombsDefused>i,i);
    }
    await shot('defused');
  }
  if(scene==='victory'||scene==='tutorial'||scene==='normal'){
    for(let i=0;i<20 && await p.locator('.narrative-panel button').count();i++){
      const next=p.locator('.narrative-panel button').first();
      if(!await next.isVisible())break;
      await next[touch?'tap':'click']({timeout:2500}).catch(async err=>{
        if(await next.isVisible())throw err;
      });
      await p.waitForTimeout(390);
    }
    if(scene==='victory')await p.locator('.overload-result').waitFor();
    if(scene==='tutorial'){
      await p.locator('.combat-tutorial-next').waitFor({timeout:5000});
      for(let i=0;i<10 && await p.locator('.combat-tutorial-next').count();i++){
        await shot('step'+i);
        const card=await p.locator('.combat-tutorial-copy p').innerText();
        if(touch)assert.doesNotMatch(card,/\b[QEFR]\b|포인터|키보드/);
        assert.equal(await p.locator('.combat-ability-chip.is-tutorial-target').count(),1);
        await tap('.combat-ability-chip.is-tutorial-target');
        await p.waitForTimeout(200);
      }
      await p.locator('.combat-tutorial-layer').waitFor({state:'hidden'});
    }
    await shot('after');
  }
  if(scene==='sector1'||scene==='normal'){
   if(touch && scene==='sector1'){
    const a=point(width*.19,height*.51), b=point(a.x+65,a.y);
    await send('touchStart',a);
    await send('touchMove',b);
    await p.waitForFunction(()=>window.phoneScene.virtualMovement.x>.8);
    await secondThumb(b,'[data-combat-ability=empPulse]');
    await p.locator('[data-combat-ability=empPulse].is-cooling').waitFor({timeout:4000});
    assert.ok(await p.evaluate(()=>window.phoneScene.virtualMovement.x>.8));
    await shot('joystick');
    const c=point(width*.8,height*.4,2);
    await send('touchStart',b,c);
    await send('touchEnd',c);
    await p.locator('[data-combat-ability=dash].is-cooling').waitFor({timeout:3500});
    await send('touchEnd');
    await p.waitForFunction(()=>window.phoneScene.virtualMovement.x===0);
    await tap('.combat-tag-switch');
    await p.waitForFunction(()=>window.phoneScene.state.stats.tags===1);
    await p.waitForTimeout(1250);
    await shot('swap');
   }
   await tap('.expedition-pause-toggle');
   await p.waitForTimeout(300);
   await shot('pause');
   if(touch){
     await tap('.touch-options fieldset button');
     await tap('.touch-options [role=switch]');
     assert.equal(await p.locator('.expedition-game').getAttribute('data-touch-hand'),'left');
   }
   await tap('.pause-resume');
   if(touch) {
     await p.setViewportSize({width:height,height:width});
     await p.locator('.pause-resume').waitFor();
     await p.waitForTimeout(300);
     await tap('.pause-resume');
     await p.waitForTimeout(620);
     const rotated=await shot('rotated');
     const frame=await p.locator('.expedition-canvas-frame').boundingBox();
     assert.equal(Math.round(frame.width),height);assert.equal(Math.round(frame.height),width);
     if(rotated.auto!==undefined){
       assert.equal(rotated.vw,height);assert.equal(rotated.vh,width);
       assert.equal(rotated.portrait,width>=height);
       assert.ok(rotated.time>=start.time && rotated.time>0);
     }
     assert.ok(rotated.items.dash[0]<height*.25);
   }
  }
  await ctx.close();
 }
 assert.deepEqual(errors,[]);
}finally{await writeFile(new URL((tasks[0]||'report')+'.json',output),JSON.stringify({errors,report},null,2));await browser.close()}
