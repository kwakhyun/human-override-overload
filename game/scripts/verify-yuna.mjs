// Use isolated, historical slots to exercise retroactive recruitment without a cloud connection.
import { launchQaBrowser } from './qa-browser.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createEmptyCampaign, createCampaignSlot, completeRegion, consumeCampaignPostVictoryStep,
  getCampaignPostVictorySteps, CAMPAIGN_SAVE_KEY, recordEchoVictory } from '../src/game/save/campaignSave.js';
import { getCampaignRegions } from '../src/game/content/campaign.js';

const output = fileURLToPath(new URL('../qa/yuna/', import.meta.url));
await mkdir(output, {recursive:true});
const browser = await launchQaBrowser();
const sizes = { desktop:[1440,900], portrait:[390,844], landscape:[844,390], small:[320,568], laptop:[1280,720] };
const modes = process.argv.slice(2);
const first = Boolean(process.env.YUNA_FIRST);
let seed = createCampaignSlot(createEmptyCampaign(),'slot-1');
for (const region of getCampaignRegions().slice(0,first ? 0 : 3)) {
  seed = completeRegion(seed, 'slot-1', region.id, {status:'victory',runId:'old-'+region.id});
}
for (const step of getCampaignPostVictorySteps(seed,'slot-1')) seed=consumeCampaignPostVictoryStep(seed,'slot-1',step);
seed = recordEchoVictory(seed, 'slot-1', {bestScore:50500, bestTime:106, clears:2, endingMask:3});
const slot = seed.slots[0];
slot.storyFlags = slot.storyFlags.filter(flag=>!flag.startsWith('yuna-'));
slot.pendingPostVictorySteps = [];
slot.abilityGuideSeen = slot.combatOverlaySeen = !first;
delete slot.progression.augmentationRanks['yuna-skill-link'];
const errors=[];
try {
  for (const mode of modes.length ? modes : ['desktop', 'portrait', 'landscape']) {
    const [width,height] = sizes[mode];
    const context = await browser.newContext({viewport:{width,height}, isMobile:width<1024,hasTouch:width<1024,reducedMotion:'reduce'});
    await context.route('**/api/**',route=>route.fulfill({status:503,body:'{}'}));
    await context.addInitScript(([key,save])=>{
      if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(save));
    }, [CAMPAIGN_SAVE_KEY,seed]);
    const page = await context.newPage();
    page.setDefaultTimeout(14000);
    page.on('pageerror',err=>{console.log(err.message);errors.push(err.message)});
    page.on('response',res=>{if(res.status()>=400 && !res.url().includes('/api/')) errors.push(res.url())});
    const click = selector => page.locator(selector).first().click();
    const wait = selector => page.locator(selector).first().waitFor();
    const readSlot = () => page.evaluate(k=>JSON.parse(localStorage.getItem(k)).slots[0], CAMPAIGN_SAVE_KEY);
    async function shot(name) {
      await page.waitForTimeout(220);
      await page.screenshot({path:output+mode+'-'+name+'.png'});
      assert.deepEqual(await page.locator('img').evaluateAll(images=>images.filter(i=>i.complete && !i.naturalWidth).map(i=>i.src)),[]);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth), width);
      console.log(mode,name);
    }
    async function enterSlot() {
      await page.goto(process.env.HORIZON_URL || 'http://127.0.0.1:4174/');
      await click('.intro-start');
      await click('.save-slot-card.has-data');
    }
    try {
      await enterSlot();
      await wait('.story-screen');
      assert.equal(await page.locator('.story-screen h1').innerText(),'줄의 이쪽 끝');
      await shot('boarding');
      await click('.story-exit');
      await wait('.yuna-lead');
      await shot('welcome');
      await click('.yuna-lead');
      await wait('.base-motion-portrait.is-yuna [data-portrait-renderer="rescue-mesh"]');
      assert.equal((await readSlot()).loadout.characterId,'yuna');
      await shot('lobby');
      if (first) {
        await click('.base-directive-action');
        await click('.region-sortie-launch');
        await click('.ability-guide-next');
        await click('.ability-guide-next');
        assert.equal(await page.locator('.sortie-cinematic video').count(), 0);
        await page.locator('.combat-runtime-shell.is-live').waitFor({timeout:60000});
        await wait('.narrative-panel');
        for(let i=0;i<14 && await page.locator('.narrative-panel').count();i++) {
          await page.keyboard.press('Enter');
          await page.waitForTimeout(150);
        }
        await wait('.combat-tutorial-next');
        assert.equal(await page.locator('#combat-tutorial-title').innerText(),'탐색 부표');
        await shot('first-guide');
        const guide = page.locator('.combat-tutorial-card');
        assert.ok(await guide.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight), 'Guide contents must fit');
        const card = await guide.boundingBox();
        const target = await page.locator('.is-tutorial-target').boundingBox();
        assert.ok(card.x >= 0 && card.y >= 0 && card.x + card.width <= width + 1 && card.y + card.height <= target.y, 'Guide must fit above the highlighted skill');
        await click('.is-tutorial-target[data-combat-ability="sonarBeacon"]');
        await page.locator('.combat-tutorial-layer').waitFor({state:'hidden'});
        await click('[data-combat-ability="sonarBeacon"]');
        await wait('[data-combat-ability="sonarBeacon"][data-skill-state="cooling"]');
        assert.equal(await page.locator('[data-skill-state="locked"]').count(),3);
        await shot('first-cast');
        for (const action of await page.locator('.combat-tag-switch,.combat-ability-chip').all()) {
          const rect = await action.boundingBox();
          assert.ok(rect.x >= 0 && rect.x + rect.width <= width + 1 && rect.y + rect.height <= height + 1, 'All five actions and tag must remain visible');
        }
        continue;
      }
      await click('.base-motion-portrait .portrait-touch-zone.is-face');
      await shot('voice');
      await click('.base-character-action');
      await wait('.character-art-stage.is-yuna');
      await shot('profile');
      assert.equal(await page.locator('.character-roster-rail button').count(),5);
      await click('.character-info-tabs button:nth-child(2)');
      await wait('.character-skill-node.is-next');
      assert.equal(await page.locator('.character-skill-node.is-unlocked').count(),1);
      await shot('skills');
      for(let i=1;i<=3;i++){
        await click('.character-skill-node.is-next button');
        assert.equal((await readSlot()).progression.augmentationRanks['yuna-skill-link'],i);
      }
      assert.equal(await page.locator('.character-skill-node.is-unlocked').count(),4);
      await shot('unlocked');
      await page.keyboard.press('Escape');
      await enterSlot();
      await wait('.base-motion-portrait.is-yuna');
      assert.equal((await readSlot()).storyFlags.includes('yuna-recruit-seen'),true);
      await click('.base-sortie-action');
      await click('.region-map-hotspot');
      await click('.region-card');
      await wait('#formation');
      await shot('party');
      assert.match(await page.locator('.sortie-party-order').innerText(),/선봉.*유나/);
      if(process.env.YUNA_UI_ONLY) continue;
      await click('.region-sortie-launch');
      await page.locator('.combat-runtime-shell.is-live').waitFor({timeout:60000});
      await wait('.harpoon-gauge');
      for (let i=0;i<10 && await page.locator('.narrative-panel').count();i++){
        await page.keyboard.press('Enter');
        await page.waitForTimeout(150);
      }
      // A level reward can pause play between the third skill and the next
      // gate. Answer it through the normal card, then wait for a live target.
      const reward = page.locator('.reward-card').first();
      for(const id of ['sonarBeacon','tidalTow','rescueBuoy','whaleSong']){
        const sel='[data-combat-ability="'+id+'"]';
        if (mode==='desktop' && id==='sonarBeacon') {
          await page.mouse.move(width*.6,height*.53);
          await page.waitForTimeout(120);
          await page.keyboard.press('q');
          await wait('[data-combat-ability="tidalTow"][data-amplified="true"]');
          await shot('link');
        } else if (mode==='desktop' && id==='tidalTow') await page.keyboard.press('f');
        else if (id==='whaleSong') {
          const ready=page.locator(sel+'[data-skill-state="ready"]');
          const cooling=page.locator(sel+'[data-skill-state="cooling"]');
          for(let i=0;i<5 && !(await cooling.isVisible());i++){
            await ready.or(reward).or(cooling).first().waitFor();
            if(await cooling.isVisible())break;
            if(await reward.isVisible())await reward.click();
            else await ready.click();
            await page.waitForTimeout(180);
          }
        } else await click(sel);
        await wait(sel+'[data-skill-state="cooling"]');
        if(id==='rescueBuoy') await wait('.harpoon-shield');
      }
      await shot('combat');
      await page.addLocatorHandler(reward, async card=>card.click());
      await click('.combat-tag-switch');
      await wait('[data-combat-ability="empPulse"]');
      await shot('tag');
    } catch(e) {
      console.error((await page.locator('body').innerText()).slice(-650));
      await page.screenshot({path:output+mode+'-diagnostic.png'});
      throw e;
    } finally { await context.close(); }
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
