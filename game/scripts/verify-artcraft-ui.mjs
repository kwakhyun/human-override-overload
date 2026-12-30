// Focused real-browser QA. Uses isolated browser profiles and synthetic saves.
// No scene accessor or test hooks are shipped in application source.
import assert from 'node:assert/strict';
import { launchQaBrowser } from './qa-browser.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createEmptyCampaign, completeRegion, consumeCampaignPostVictoryStep, getCampaignPostVictorySteps, CAMPAIGN_SAVE_KEY } from '../src/game/save/campaignSave.js';
import { getCampaignRegions } from '../src/game/content/campaign.js';
const base = process.env.ARTCRAFT_QA_URL || 'http://127.0.0.1:4174';
const out = new URL('../qa/artcraft-ui/', import.meta.url);
await mkdir(out, { recursive: true });
const kits = [
  { id: 'aegis-rifle', character: 'aegis', name: '이지스', weapon: 'pulse-rifle', icons: ['empPulse','aegisWard','stratosRun','helixTempest'] },
  { id: 'aegis-sword', character: 'aegis', name: '이지스', weapon: 'beam-sword', icons: ['spectralSwordArray','phantomRend','imperialSwordDomain','heavenfallExecution'] },
  { id: 'mika', character: 'mika', name: '미카', weapon: 'pulse-rifle', icons: ['prismRicochet','ribbonVortex','cometDuet','heartbeatCarnival'] },
  { id: 'vesper', character: 'vesper', name: '베스퍼', weapon: 'pulse-rifle', icons: ['vectorStep','zeroMark','railBurst','deadline'] },
  { id: 'nox', character: 'nox', name: '녹스', weapon: 'pulse-rifle', icons: ['censorGrid','nullAppeal','redWarrant','finalDecree'] },
];
let seed = createEmptyCampaign();
for (const [slot, count] of [['slot-1',6],['slot-2',9]]) {
  for (const region of getCampaignRegions().slice(0,count)) seed = completeRegion(seed,slot,region.id,{status:'victory',runId:`artcraft-${slot}-${region.id}`});
  for (const step of getCampaignPostVictorySteps(seed,slot)) seed = consumeCampaignPostVictoryStep(seed,slot,step);
}
for (const slot of seed.slots.filter(Boolean)) {
  slot.abilityGuideSeen = true;
  slot.combatOverlaySeen = true;
  slot.progression.augmentationRanks = Object.fromEntries(['aegis','mika','vesper','nox'].map(id=>[`${id}-skill-link`,3]));
}
// Dirty legacy data must not inflate visible progress or prematurely mark completion.
seed.slots[0].completedRegionIds.push('wrong-engine-core','retired-region-id');
seed.slots[1].completedRegionIds.push('wrong-engine-core','retired-region-id');
const browser = await launchQaBrowser();
const errors = [], evidence = [];
const shot = (page,name,fullPage=false) => page.screenshot({path:fileURLToPath(new URL(`${name}.png`,out)),fullPage});
async function loadedIcons(page, selector, ids) {
  await page.waitForFunction(({selector,ids})=>{
    const nodes=[...document.querySelectorAll(selector)];
    return nodes.length===ids.length && nodes.every((node,i)=>node.dataset.abilityIcon===ids[i] && node.querySelector('img')?.naturalWidth>0);
  },{selector,ids});
  return page.locator(selector).evaluateAll(nodes=>nodes.map(node=>({id:node.dataset.abilityIcon,src:node.querySelector('img').getAttribute('src')})));
}
async function openSave(page) {
  await page.goto(`${base}/?debug=1&scene=sector1`);
  await page.locator('.intro-start:not([disabled])').click({timeout:60000});
  await page.locator('.save-slot-card').first().waitFor();
}
try {
  // The persistent review renders the actual runtime component at each promised size.
  const review = await browser.newPage({viewport:{width:1440,height:1100}});
  review.on('pageerror',e=>errors.push(e.message));
  await review.goto(`${base}/tools/ability-art-review.html`);
  await review.waitForFunction(()=>document.querySelectorAll('.review-grid .ability-art-icon img').length===80 && [...document.querySelectorAll('.review-grid .ability-art-icon img')].every(img=>img.naturalWidth>0));
  const sizes = await review.locator('[data-review-size]').evaluateAll(nodes=>nodes.map(node=>({expected:Number(node.dataset.reviewSize),width:node.querySelector('.ability-art-icon').getBoundingClientRect().width,height:node.querySelector('.ability-art-icon').getBoundingClientRect().height})));
  assert.ok(sizes.every(({expected,width,height})=>expected===width&&expected===height));
  await shot(review,'review-art',true);
  await review.getByRole('button',{name:'이미지 오류 시 대체 아이콘 보기'}).click();
  await review.waitForFunction(()=>document.querySelectorAll('.review-grid .ability-art-icon svg').length===80);
  await shot(review,'review-fallback',true);
  await review.getByRole('button',{name:'아트 다시 불러오기'}).click();
  await review.waitForFunction(()=>document.querySelectorAll('.review-grid .ability-art-icon img').length===80 && [...document.querySelectorAll('.review-grid .ability-art-icon img')].every(img=>img.naturalWidth>0));
  await review.setViewportSize({width:390,height:844});
  assert.equal(await review.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await shot(review,'review-portrait',true);
  evidence.push({review:{icons:20,samples:80,sizes:[24,32,48,64],fallback:true,recovery:true}});
  await review.close();

  for (const mobile of [false,true]) {
    const context = await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
    await context.addInitScript(({key,seed})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));},{key:CAMPAIGN_SAVE_KEY,seed});
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror',e=>errors.push(e.message));
    const mode = mobile?'portrait':'desktop';
    await openSave(page);
    for (const [index,count,percent] of [[0,6,67],[1,9,100]]) {
      const card=page.locator('.save-slot-card').nth(index);
      assert.ok((await card.textContent()).includes(`해방 구역 ${count} / 9`));
      assert.equal(await card.locator('.save-slot-meter').getAttribute('aria-label'),`전체 달성률 ${percent}%`);
      assert.equal(await card.locator('.save-slot-meter > i').evaluate(el=>el.style.width),`${percent}%`);
      assert.equal(await card.locator('.save-slot-status-tag').textContent(),index===0?'진행 중':'완료');
    }
    await shot(page,`${mode}-save-progress`);
    for (const kit of kits) {
      const value=structuredClone(seed);
      value.slots[0].loadout={characterId:kit.character,mainWeaponId:kit.weapon};
      if(!mobile && kit.id==='aegis-rifle') value.slots[0].progression.augmentationRanks['aegis-skill-link']=0;
      await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key:CAMPAIGN_SAVE_KEY,value});
      let testFailure = !mobile && kit.id==='aegis-rifle';
      if(testFailure) await context.route('**/assets/overload/ui/abilities/empPulse.png',route=>route.abort('failed'));
      await openSave(page);
      await page.locator('.save-slot-card').first().click();
      await page.locator('.home-base-screen').waitFor();
      if(await page.locator('.base-dialogue:visible').count()) await page.keyboard.press('Escape');
      await page.locator(mobile ? '.base-character-action' : '.motion-portrait-caption').click();
      await page.getByRole('button',{name:`${kit.name} 정보 보기`,exact:true}).click();
      if(testFailure) {
        await page.locator('.character-active-kit [data-ability-icon="empPulse"] > svg').waitFor();
        assert.equal(await page.locator('.character-active-kit [data-ability-icon="empPulse"] > img').count(),0);
        await shot(page,'desktop-image-failure-fallback');
        await context.unroute('**/assets/overload/ui/abilities/empPulse.png');
        await page.locator('.character-weapon-card').filter({hasText:'빔 소드'}).click();
        await loadedIcons(page,'.character-active-kit .ability-art-icon',kits[1].icons);
        await page.locator('.character-weapon-card').filter({hasText:'펄스 소총'}).click();
      }
      const roster=await loadedIcons(page,'.character-active-kit .ability-art-icon',kit.icons);
      await page.locator('.character-active-kit').scrollIntoViewIfNeeded();
      await shot(page,`${mode}-${kit.id}-roster`);
      await page.getByRole('button',{name:'전투원 정보 닫기'}).click();
      await page.locator('.base-sortie-action').click();
      await page.locator('.region-map-hotspot').first().click();
      await page.locator('.region-card').first().click();
      await page.locator('.region-sortie-launch').click();
      const first=page.locator(`[data-combat-ability="${kit.icons[0]}"]`);
      await page.locator('.combat-runtime-shell.is-live').waitFor({timeout:60000});
      await first.waitFor({timeout:60000});
      for(let i=0;i<12&&await page.locator('.narrative-panel button').count();i++) await page.locator('.narrative-panel button').click();
      await page.waitForFunction(id=>document.querySelector(`[data-combat-ability="${id}"]`)?.dataset.skillState==='ready',kit.icons[0]);
      const combat=await loadedIcons(page,'.combat-ability-chip:not([data-combat-ability="dash"]) .ability-art-icon',kit.icons);
      assert.deepEqual(combat,roster,'roster and active HUD must use identical skill identities and sources');
      assert.equal(await page.getByRole('progressbar',{name:`${kit.name} 체력`,exact:true}).count(),1);
      const bounds=await page.locator('.skill-readiness').evaluate(el=>({dock:el.getBoundingClientRect().toJSON(),cards:[...el.querySelectorAll('.combat-ability-chip')].map(card=>({bounds:card.getBoundingClientRect().toJSON(),state:card.dataset.skillState,statusSize:parseFloat(getComputedStyle(card.querySelector('.combat-skill-status')).fontSize),nameVisible:getComputedStyle(card.querySelector('.combat-ability-copy')).display!=='none'}))}));
      assert.ok(bounds.cards.every(card=>card.nameVisible&&card.statusSize>=12));
      assert.ok(bounds.cards.every(card=>card.bounds.left>=0&&card.bounds.right<=page.viewportSize().width+1&&card.bounds.bottom<=page.viewportSize().height+1));
      assert.equal(await page.locator('.combat-ability-chip.is-ready').first().evaluate(el=>getComputedStyle(el).animationName),'none','reduced-motion mode must suppress ready flashes');
      if(!mobile && kit.id==='aegis-rifle') {
        assert.equal(await page.locator('.combat-ability-chip.is-locked .ability-art-icon img').count(),3);
        assert.equal(await page.locator('.combat-ability-chip.is-locked[aria-disabled="true"]').count(),3);
      }
      await shot(page,`${mode}-${kit.id}-combat`);
      if (kit.id==='aegis-rifle') {
        await first.click();
        await page.waitForFunction(()=>document.querySelector('[data-combat-ability="empPulse"]')?.dataset.skillState==='cooling');
        assert.equal(await first.getAttribute('aria-disabled'),'true');
        await page.keyboard.press('Escape');
        await page.locator('.expedition-pause').waitFor();
        await page.waitForTimeout(150);
        const paused=await first.locator('.combat-skill-status').textContent();
        await page.waitForTimeout(400);
        assert.equal(await first.locator('.combat-skill-status').textContent(),paused,'paused cooldown must remain simulation-driven');
        await shot(page,`${mode}-paused-cooldown`);
        await page.keyboard.press('Escape');
        const dash=page.locator('[data-combat-ability="dash"]');
        await dash.click();
        await page.waitForFunction(()=>document.querySelector('[data-combat-ability="dash"]')?.dataset.skillState==='cooling');
        await page.waitForFunction(()=>document.querySelector('[data-combat-ability="dash"]')?.dataset.skillState==='ready',null,{timeout:12000});
      }
      if(!mobile && kit.id==='aegis-rifle') {
        await page.locator('.combat-tag-switch').click();
        await loadedIcons(page,'.combat-ability-chip:not([data-combat-ability="dash"]) .ability-art-icon',kits[2].icons);
        assert.equal(await page.getByRole('progressbar',{name:'미카 체력',exact:true}).count(),1);
        await shot(page,'desktop-live-tag-mika');
        evidence.push({liveTag:{from:'aegis',to:'mika',icons:kits[2].icons,healthLabel:'미카 체력'}});
      }
      evidence.push({mode,kit:kit.id,roster,combat,healthLabel:`${kit.name} 체력`,bounds,fallbackRecovery:testFailure});
      console.log(`${mode} ${kit.id}: roster, combat, health label, responsive bounds passed`);
    }
    await context.close();
  }
  assert.deepEqual(errors,[]);
  await writeFile(new URL('evidence.json',out),JSON.stringify({errors,evidence},null,2));
  console.log('ArtCraft UI browser verification passed. Evidence: qa/artcraft-ui/evidence.json');
} catch(error) {
  for (const [index,page] of browser.contexts().flatMap(context=>context.pages()).entries()) await shot(page,`failure-${index}`).catch(()=>{});
  await writeFile(new URL('failure.json',out),JSON.stringify({error:String(error),stack:error.stack,errors,evidence},null,2));
  throw error;
} finally { await browser.close(); }
