import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { launchQaBrowser } from './qa-browser.mjs';
import { createEmptyCampaign, completeRegion, consumeCampaignPostVictoryStep, getCampaignPostVictorySteps, CAMPAIGN_SAVE_KEY } from '../src/game/save/campaignSave.js';
import { getCampaignRegions } from '../src/game/content/campaign.js';

const out = fileURLToPath(new URL('../qa/haven-contacts/',import.meta.url));
await mkdir(out,{recursive:true});
const sizes = {desktop:[1440,900], laptop:[1280,720], tablet:[820,1024], portrait:[390,844], small:[320,568], landscape:[844,390], compact:[640,360]};
const requested = process.argv.slice(2);
let campaign = createEmptyCampaign();
for (const region of getCampaignRegions().slice(0,6)) {
  campaign = completeRegion(campaign,'slot-1',region.id,{status:'victory',runId:region.id});
}
for (const step of getCampaignPostVictorySteps(campaign,'slot-1')) campaign=consumeCampaignPostVictoryStep(campaign,'slot-1',step);
campaign.slots[0].abilityGuideSeen = true;
campaign.slots[0].combatOverlaySeen = true;
const browser = await launchQaBrowser();
const errors = [];
try {
  for (const mode of requested.length ? requested : ['desktop','portrait','landscape']) {
    const [width,height] = sizes[mode];
    const ctx = await browser.newContext({viewport:{width,height},hasTouch:width<1024,isMobile:width<1024,reducedMotion:'reduce'});
    if(ctx.routeWebSocket) await ctx.routeWebSocket(/.*/,()=>{});
    await ctx.addInitScript(([key,slot])=>localStorage.setItem(key,JSON.stringify(slot)),[CAMPAIGN_SAVE_KEY,campaign]);
    const page = await ctx.newPage();
    await page.route('**/api/v1/**', route=>route.abort());
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',r=>{if(r.status()>=400 && !r.url().includes('/api/'))errors.push(r.url())});
    page.setDefaultTimeout(18000);
    const balance = () => page.evaluate(key=>JSON.parse(localStorage.getItem(key)).slots[0].progression,CAMPAIGN_SAVE_KEY);
    const click = async selector => {
      const el = page.locator(selector).first();
      if(width<1024) await el.tap();
      else await el.click();
    };
    const shot = async name=>{
      await page.waitForTimeout(name==='lobby'?700:280);
      await page.screenshot({path:out+mode+'-'+name+'.jpg',quality:88});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      const broken = await page.locator('img').evaluateAll(imgs=>imgs.filter(i=>i.complete && !i.naturalWidth).map(i=>i.src));
      assert.deepEqual(broken,[]);
      console.log(mode,name);
    };
    try {
      await page.goto(process.env.HORIZON_URL || 'http://127.0.0.1:4181');
      await page.locator('.intro-start:not([disabled])').waitFor({timeout:45000});
      await click('.intro-start:not([disabled])');
      await click('.save-slot-card');
      await page.locator('#haven').waitFor();
      await shot('lobby');
      await click('#haven .npc-hana');
      const contact = page.locator('#haven-contact');
      const speech = contact.locator('.contact-speech p');
      const firstLine = await speech.innerText();
      await contact.locator('.base-dialogue-next').focus();
      await page.keyboard.press('Space');
      assert.notEqual(await speech.innerText(),firstLine);
      await page.keyboard.press('ArrowLeft');
      assert.equal(await speech.innerText(),firstLine);
      await page.keyboard.press('ArrowRight');
      await click('.contact-switch [aria-label^="일리야"]');
      assert.equal(await contact.getAttribute('data-contact'),'ilya');
      assert.ok(await contact.locator('.contact-pages button').first().isDisabled());
      await page.keyboard.press('Escape');
      await contact.waitFor({state:'detached'});
      if(width>=1024)assert.ok(await page.locator('#haven .npc-hana').evaluate(el=>el===document.activeElement));
      for (const [person,trigger,target] of [
        ['hana','.base-facility-cta','.facility-research'],
        ['ilya','.base-facility-cta','.facility-equipment'],
        ['lark','.base-interaction-cta','.flight-ops-console'],
        ['rhea','.base-interaction-cta','.ability-guide-console'],
      ]) {
        await click('#haven .npc-'+person);
        await page.locator('.base-dialogue').waitFor();
        await shot(person);
        const clipped = await contact.evaluate(el=>{
          const fog = Number(getComputedStyle(el.parentElement,'::after').zIndex);
          const issues = fog>=Number(getComputedStyle(el).zIndex)?['modal below fog']:[];
          for(const child of el.querySelectorAll('button, .contact-speech, .contact-status')){
            const r=child.getBoundingClientRect();
            if(r.left<-.5 || r.right>window.innerWidth+.5 || r.bottom>window.innerHeight+.5 || r.top<-.5 ||
                child.scrollWidth>child.clientWidth+2)issues.push([child.className,r.toJSON(),child.scrollWidth,child.clientWidth]);
          }
          return issues;
        });
        assert.deepEqual(clipped,[]);
        await click(trigger);
        await page.locator(target).waitFor();
        await shot(person+'-work');
        if(person==='hana'||person==='ilya') {
          const field = person==='hana'?'researchData':'equipmentParts';
          const before = await balance();
          const host = page.locator('.facility-npc-dialogue p');
          const line = await host.innerText();
          await click('.facility-npc-portrait');
          assert.notEqual(await host.innerText(),line);
          await click('.facility-upgrade .is-ready-cta');
          const after = await balance();
          assert.ok(after[field] < before[field]);
          assert.equal(Number(await page.locator('.facility-resource strong').innerText()),after[field]);
          assert.match(await page.locator('.workshop-receipt').innerText(),/강화 완료/);
          await click('.workshop-lines button:nth-child(2)');
          assert.ok(await page.locator('.workshop-lines button:nth-child(2)').getAttribute('aria-pressed')==='true');
          if(person==='hana'){
            await click('.workshop-alchemy');
            await click('.facility-exchange-grid article:first-child button');
            const changed = await balance();
            assert.equal(changed.researchData,after.researchData-6);
            assert.equal(changed.equipmentParts,after.equipmentParts+3);
            assert.match(await page.locator('.workshop-receipt').innerText(),/획득/);
            await shot('exchange');
          }
          await click('.facility-close');
        }
        else await click('.campaign-back');
        await page.locator('#haven:not([inert])').waitFor();
      }
      await click('.base-character-action');
      await page.locator('.character-info-panel, .character-information-panel, .facility-augmentation').first().waitFor();
      await shot('profile');
      const beforeSkill=await balance();
      await click('.character-active-kit article:nth-child(2) .skill-jump');
      const inspected = page.locator('[data-skill-slot="E"][data-inspecting="true"]');
      await inspected.waitFor();
      await page.waitForFunction(() => document.activeElement?.dataset.skillSlot==='E');
      assert.equal((await balance()).augmentationCores,beforeSkill.augmentationCores);
      await shot('skills');
      await click('[data-skill-slot="E"] button.is-ready-cta');
      assert.ok((await balance()).augmentationCores<beforeSkill.augmentationCores);
      assert.equal(await page.locator('.character-info-tabs [aria-pressed=true] b').innerText(),'2/4');
      await click('.character-info-tabs button:first-child');
      await click('.character-roster-rail button:nth-child(2)');
      await page.locator('#character-information-name').filter({hasText:'미카'}).waitFor({state:'attached'});
      await page.keyboard.press('Escape');
      await page.locator('#haven:not([inert])').waitFor();
    }catch(error){
      console.log(errors.slice(0,8));
      await shot('error');
      throw error;
    }finally{await ctx.close()}
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
