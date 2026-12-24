// Isolated campaign saves only. No live slots, remote profile or developer scene overrides.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {launchQaBrowser} from './qa-browser.mjs';
import {createEmptyCampaign, completeRegion, getCampaignPostVictorySteps, consumeCampaignPostVictoryStep, CAMPAIGN_SAVE_KEY} from '../src/game/save/campaignSave.js';
import {getCampaignRegions} from '../src/game/content/campaign.js';
import {terminalQaProgression} from './simulate-terminal-campaign.mjs';

const url=process.env.ATLAS_URL||'http://127.0.0.1:4181/';
const out=new URL('../qa/nightjar/',import.meta.url);
await mkdir(out,{recursive:true});
const errors=[], evidence=[];
const browser=await launchQaBrowser();
const regions=getCampaignRegions();
const profiles={desktop:[1440,900],portrait:[390,844],landscape:[844,390],compact:[360,640],tablet:[820,1180],laptop:[1280,720],small:[320,568],short:[640,360]};
const tasks=process.argv.slice(2);
try {
  for(const name of (tasks.length ? tasks : Object.keys(profiles))){
    const [width,height]=profiles[name];
    const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<1000});
    await ctx.route('**/api/**',route=>route.fulfill({status:503,body:'{}'}));
    let seed=createEmptyCampaign();
    const cleared=name==='compact'?1:8;
    for(const r of regions.slice(0,cleared)) seed=completeRegion(seed,'slot-1',r.id,{status:'victory',runId:'chart-'+r.id});
    for(const step of getCampaignPostVictorySteps(seed,'slot-1'))seed=consumeCampaignPostVictoryStep(seed,'slot-1',step);
    Object.assign(seed.slots[0],{progression:terminalQaProgression(),abilityGuideSeen:true,combatOverlaySeen:true});
    await ctx.addInitScript(({key,seed})=>localStorage.setItem(key,JSON.stringify(seed)),{key:CAMPAIGN_SAVE_KEY,seed});
    const p=await ctx.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror',e=>{console.log(e.message.slice(0,180));errors.push(e.message)});
    p.on('response',r=>{if(r.status()>=400&&r.url().includes('/assets/'))errors.push([r.status(),r.url()])});
    p.on('request',r=>{if(r.url().includes('/campaign/sortie/'))errors.push('unexpected departure movie request')});
    const click=selector=>p.locator(selector).first().click({timeout:20000});
    const shot=async id=>{
      await p.evaluate(()=>Promise.all([...document.querySelectorAll('#nightjar-atlas img')].map(i=>i.decode())));
      await p.waitForTimeout(360);
      await p.screenshot({path:fileURLToPath(new URL(name+'-'+id+'.jpg',out)),quality:91});
      const rects=await p.locator('.region-map-hotspot,.chart-next,.region-card,.region-sortie-launch').evaluateAll(els=>els.filter(e=>e.checkVisibility()).map(e=>{
        const r=e.getBoundingClientRect();
        return [e.classList[0],Math.round(r.x),Math.round(r.y),Math.round(r.right),Math.round(r.bottom)];
      }));
      for(const [type,x,y,r,b] of rects) {
        if(type!=='region-card'||innerGrid(width,height))assert.ok(x>=-1&&r<=width+1,JSON.stringify(rects));
        assert.ok(y>=-1&&b<=height+1,JSON.stringify(rects));
      }
      evidence.push({name,id,rects});
    };
    function innerGrid(w,h){return (w>760||h<=480)&&w/h>1.1;}
    await p.goto(url);
    await p.locator('.intro-start:not([disabled])').click({timeout:15000}).catch(async e=>{
      console.log((await p.locator('body').innerText()).slice(0,300));
      throw e;
    });
    await click('.save-slot-card');
    await p.locator('.home-base-screen').waitFor();
    if(await p.locator('.base-dialogue:visible').count())await p.keyboard.press('Escape');
    await click('.base-defense-action');
    await p.locator('#fronts').waitFor();
    await p.waitForFunction(()=>document.querySelector('#fronts .front-sky')?.naturalWidth>0);
    assert.equal(await p.locator('.defense-stage-card:enabled').count(),1);
    await shot('fronts');
    const hitTest=await p.locator('.defense-stage-card').evaluateAll(cards=>cards.map(card=>{
      const a=card.querySelector('.defense-stage-card-top').getBoundingClientRect();
      const b=card.querySelector('.front-title').getBoundingClientRect();
      return a.right<=b.left || a.bottom<=b.top;
    }));
    assert.ok(hitTest.every(Boolean),name+' defense stage label overlaps its title');
    const first=p.locator('.defense-stage-card').first();
    assert.match(await first.innerText(),/335/);
    await p.keyboard.press('3');
    assert.match(await first.innerText(),/30/);
    await p.locator('.fronts-doctrine button').nth(1).click();
    assert.match(await first.innerText(),/270/);
    if (name==='laptop') {
      await p.keyboard.press('Escape');
      await p.locator('.home-base-screen').waitFor();
      await click('.base-defense-action');
      await p.locator('.fronts-doctrine button').nth(1).click();
    }
    {
      await first.click();
      await p.locator('.hd-board canvas').waitFor();
      await p.locator('.hd-load').waitFor({state:'hidden',timeout:45000});
      for (let step=1;step<=4;step++) {
        const guide=p.locator('[data-defense-guide-step="'+step+'"]');
        await guide.waitFor();
        if (step===2) await shot('guide');
        await guide.locator('.defense-guide-next').click();
      }
      assert.equal(await p.locator('.hd-credit b').innerText(),'270');
      await shot('palette');
      await click('.hd-towers button');
      // Construction advances to the next free pad. Re-select 04 for upgrades.
      await click('.defense-pad-stepper button:first-child');
      await p.locator('.hd-management').waitFor();
      assert.equal(await p.locator('.hd-credit b').innerText(),'200');
      assert.ok(await p.locator('.hd-board').evaluate(el=>el.clientHeight>=180));
      await shot('deployment');
      const overflow=await p.locator('.hd-dock, .hd-dock>*, .hd-dock button').evaluateAll(elements=>elements.flatMap(el=>{
        const r=el.getBoundingClientRect();
        if(!r.width || (r.left>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&r.top>=el.closest('.hd-dock').getBoundingClientRect().top-1))return [];
        return [[el.className,getComputedStyle(el).gridArea,Math.round(r.x),Math.round(r.y),Math.round(r.bottom)]];
      }));
      assert.deepEqual(overflow,[],name+' '+JSON.stringify(overflow));
      await click('.hd-back');
    }
    await p.locator('.home-base-screen').waitFor();
    await click('.base-sortie-action');
    await p.locator('.region-world-map').waitFor();
    await shot('map');
    await click('.chart-next');
    assert.match(await p.locator('#region-sortie-title').innerText(),new RegExp(regions[cleared].koreanName));
    await shot('next');
    await p.keyboard.press('Escape');await p.keyboard.press('Escape');
    for(const i of (cleared===1?[0]:name==='desktop'?[0,1,2]:[2])){
      await p.locator('.region-map-hotspot').nth(i).click();
      await p.mouse.move(width-4,5);
      await shot('sector-'+i);
      if(name==='desktop'){
        for(let j=0;j<3;j++){
          const card=p.locator('.region-card').nth(j);
          await card.hover();
          await p.waitForFunction(path=>document.querySelector('.region-focus-background').src.endsWith(path),regions[i*3+j].assets.dom.thumbnail.path.slice(1));
          await shot('preview-'+(i*3+j+1));
        }
      } else if(!innerGrid(width,height)){
        await click('.region-card-position button:last-child');
        await p.waitForTimeout(500);
        assert.match(await p.locator('.region-card-position b').innerText(),/2 \/ 3/);
      }
      if(i!==2 || name!=='desktop'){await p.keyboard.press('Escape');continue}
      await p.locator('.region-card').nth(1).click();
      await click('.region-sortie-repeat-intel summary');
      await shot('briefing');
      await click('.region-sortie-launch');
      await p.locator('.combat-runtime-shell.is-live').waitFor({timeout:60000});
      await shot('live');
    }
    console.log(name,'OK');
    await ctx.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  await writeFile(new URL('report.json',out),JSON.stringify({evidence,errors},null,2));
  await browser.close();
}
