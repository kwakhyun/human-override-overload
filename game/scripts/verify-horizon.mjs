import { launchQaBrowser } from './qa-browser.mjs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createEmptyCampaign, completeRegion, consumeCampaignPostVictoryStep, getCampaignPostVictorySteps, CAMPAIGN_SAVE_KEY, recordEchoVictory } from '../src/game/save/campaignSave.js';
import { getCampaignRegions } from '../src/game/content/campaign.js';
const dir = fileURLToPath(new URL('../qa/horizon/',import.meta.url));
await mkdir(dir, { recursive:true });
const browser = await launchQaBrowser();
const sizes = {desktop:[1440,900], portrait:[390,844], landscape:[844,390], laptop:[1280,720], small:[320,568], compact:[680,360], tablet:[820,1024]};
let seed = createEmptyCampaign();
for (const region of getCampaignRegions().slice(0,6)) seed = completeRegion(seed,'slot-1',region.id,{status:'victory',runId:region.id});
for (const step of getCampaignPostVictorySteps(seed,'slot-1')) seed = consumeCampaignPostVictoryStep(seed,'slot-1',step);
seed.slots[0].abilityGuideSeen = true;
seed.slots[0].combatOverlaySeen = true;
seed = recordEchoVictory(seed,'slot-1',{bestScore:37840,bestTime:109,clears:3,endingMask:7});
for (const step of getCampaignPostVictorySteps(seed,'slot-1')) seed = consumeCampaignPostVictoryStep(seed,'slot-1',step);
const errors = [];
const modes = process.argv.slice(2);
try {
  for(const mode of modes.length ? modes : ['desktop','portrait','landscape']) {
    const [width,height] = sizes[mode];
    const context = await browser.newContext({ viewport:{width,height},hasTouch:width<1024,isMobile:width<1024,reducedMotion:'reduce' });
    await context.addInitScript(([key,save])=>localStorage.setItem(key,JSON.stringify(save)),[CAMPAIGN_SAVE_KEY,seed]);
    const page = await context.newPage();
    await page.route('**/api/v1/**', route => route.abort());
    page.on('pageerror',error=>{ errors.push(error.message); console.error(error.message); });
    page.on('response',response=>{ if(response.status()>=400 && !response.url().includes('/api/')) errors.push(response.url()); });
    page.setDefaultTimeout(9000);
    const click = selector => page.locator(selector).first().click();
    const wait = selector => page.locator(selector).first().waitFor();
    async function shot(name) {
      await page.waitForTimeout(name==='lobby'?620:180);
      await page.screenshot({path:dir+mode+'-'+name+'.png'});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      const broken = await page.locator('img').evaluateAll(nodes=>nodes.filter(e=>e.complete && !e.naturalWidth).map(e=>e.src));
      assert.deepEqual(broken,[]);
      console.log(mode, name);
    }
    try {
      await page.goto(process.env.HORIZON_URL || 'http://127.0.0.1:4174');
      await wait('.intro-start');
      await shot('title');
      await click('.title-baseline button');
      await wait('.horizon-manual');
      await page.keyboard.press('Escape');
      await click('.intro-start');
      await wait('.save-slot-card');
      await shot('save');
      if (process.env.FIRST_RUN) {
        await click('.save-slot-card.is-empty');
        await wait('.story-exit');
        await click('.story-auto');
        await page.locator('.story-position').filter({hasText:'02'}).waitFor({timeout:16000});
        await click('.story-auto');
        await click('.story-art-toggle');
        await wait('.story-screen.is-gallery');
        await page.keyboard.press('Escape');
        await click('.story-exit');
        await wait('.home-base-screen');
        assert.equal(await page.locator('.base-dialogue').count(),0);
        await click('.base-directive-action');
        await wait('#formation');
        assert.equal(await page.locator('#formation button.sortie-character-card').count(), 1);
        assert.equal(await page.locator('#formation .formation-lock').count(), 4);
        await shot('first-party');
        await click('.region-sortie-launch');
        await click('.ability-guide-next');
        await shot('guide');
        await click('.ability-guide-next');
        assert.equal(await page.locator('.sortie-cinematic video').count(), 0);
        await page.locator('.combat-runtime-shell.is-live').waitFor({timeout:60000});
        await wait('.narrative-panel');
        for (let line = 0; line < 12 && await page.locator('.narrative-panel').count(); line++) {
          await page.keyboard.press('Enter');
          await page.waitForTimeout(140);
        }
        await click('.combat-tutorial-next');
        await wait('.resonance-strip');
        await page.keyboard.down('KeyD');
        await page.waitForTimeout(500);
        await page.keyboard.up('KeyD');
        await click('[data-combat-ability="dash"]');
        await wait('[data-combat-ability="dash"][data-skill-state="cooling"]');
        await shot('combat');
        await click('.expedition-pause-toggle');
        await wait('.expedition-pause');
        await click('.pause-resume');
        await click('[data-combat-ability="empPulse"]');
        await wait('[data-combat-ability="empPulse"][data-skill-state="cooling"]');
        await shot('cast');
        await page.keyboard.press('Escape');
        await wait('.expedition-pause');
        const saved = await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),CAMPAIGN_SAVE_KEY);
        assert.ok(saved.slots[1].combatOverlaySeen && saved.slots[1].abilityGuideSeen);
        continue;
      }
      await click('.save-slot-card.has-data');
      await wait('.home-base-screen');
      await shot('lobby');
      if (process.env.FULL_QA) {
        const sky = page.locator('.deck-sky');
        const dawn = await sky.getAttribute('src');
        await click('[aria-label="야간 배경으로 전환"]');
        const night = await sky.getAttribute('src');
        assert.ok(night && night !== dawn);
        await shot('night');
        await click('.npc-hana'); await wait('.base-dialogue'); await shot('npc'); await page.keyboard.press('Escape');
        await click('.base-character-action'); await shot('profile'); await page.keyboard.press('Escape');
        await click('.base-record-actions button'); await wait('.story-archive'); await shot('archive');
        await click('.story-archive-grid button'); await wait('.story-stage'); await shot('story');
        await click('.story-exit'); await wait('.story-archive');
        await click('.story-library nav button:nth-child(2)');
        assert.equal(await page.locator('.story-archive-grid button').count(),4);
        await page.locator('.story-archive-grid button').last().click();
        await wait('.story-exit'); await shot('song');
        await click('.story-exit'); await wait('.story-archive'); await page.keyboard.press('Escape');
        await wait('[aria-label="새벽 배경으로 전환"]');
        assert.equal(await sky.getAttribute('src'), night);
        await click('[aria-label="새벽 배경으로 전환"]');
        assert.equal(await sky.getAttribute('src'), dawn);
        await click('.base-sortie-action'); await wait('.region-map-hotspot'); await shot('map');
        await click('.region-map-hotspot'); await click('.region-card'); await wait('.region-sortie-launch'); await shot('sortie');
      }
    } catch (error) {
      console.warn(await page.locator('body').innerText().then(t=>t.slice(0,400)));
      await page.screenshot({path:dir+mode+'-failure.png'});
      throw error;
    } finally { await context.close(); }
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
