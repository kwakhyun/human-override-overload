import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { launchQaBrowser } from './qa-browser.mjs';
import { createEmptyCampaign, completeRegion, consumeCampaignPostVictoryStep, getCampaignPostVictorySteps, CAMPAIGN_SAVE_KEY } from '../src/game/save/campaignSave.js';
import { getCampaignRegions } from '../src/game/content/campaign.js';

const out = fileURLToPath(new URL('../qa/touch-sortie/',import.meta.url));
await mkdir(out,{recursive:true});
const sizes = { small:[320,568], short:[640,360], portrait:[390,844], landscape:[844,390], tablet:[820,1180], narrow:[568,320] };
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
  for (const mode of requested.length ? requested : Object.keys(sizes)) {
    const [width,height] = sizes[mode];
    const ctx = await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    if(ctx.routeWebSocket) await ctx.routeWebSocket(/.*/,()=>{});
    await ctx.addInitScript(([key,slot])=>localStorage.setItem(key,JSON.stringify(slot)),[CAMPAIGN_SAVE_KEY,campaign]);
    const p = await ctx.newPage();
    await p.route('**/api/**', route=>route.abort());
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(14000);
    const tap = async selector=> p.locator(selector).first().tap();
    const shot = async name=>{
      await p.waitForTimeout(260);
      await p.screenshot({path:out+mode+'-'+name+'.jpg',quality:92});
      console.log(mode,name);
    };
    try {
      await p.goto(process.env.HORIZON_URL || 'http://127.0.0.1:4181');
      await p.locator('.intro-start:not([disabled])').waitFor({timeout:45000});
      await tap('.intro-start:not([disabled])');
      await tap('.save-slot-card');
      await p.locator('#haven').waitFor();
      await tap('#haven .npc-lark');
      await tap('.base-interaction-cta');
      await p.locator('.flight-plan-card').first().waitFor();
      await tap('.flight-plan-card:nth-child(2)');
      await shot('support');
      const controls = p.locator('.flight-plan-card, .flight-plan-activate, .flight-ops-heading button');
      assert.deepEqual(await controls.evaluateAll(buttons=>buttons.flatMap(b=>{
        const r=b.getBoundingClientRect();
        return r.left < -1 || r.right>innerWidth+1 || r.height < 44 || r.top < -1 || r.bottom>innerHeight+1 || !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))?[b.className]:[];
      })),[]);
      await tap('.flight-plan-activate');
      await p.locator('.flight-plan-card:nth-child(2).is-active').waitFor();
      assert.equal(await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).slots[0].flightOperations.activePlanId,CAMPAIGN_SAVE_KEY),'lifeline-corridor');
      await tap('.campaign-back');
      await tap('.base-character-action');
      await p.locator('#haven-operatives').waitFor();
      await shot('roster');
      await tap('#haven-operatives .facility-close');
      await tap('.base-sortie-action');
      await tap('.chart-next');
      await shot('briefing');
      const launch = p.locator('.region-sortie-launch');
      assert.ok(await launch.evaluate(el=>el.clientHeight<84 && el.scrollWidth<=el.clientWidth+2));
      const jump=p.locator('.sortie-jump');
      if(await jump.isVisible()) await jump.tap();
      await shot('party');
      if(await jump.isVisible()) {
        assert.match(await jump.innerText(),/작전 정보/);
        await jump.tap();
        await p.waitForFunction(()=>document.querySelector('.region-sortie-layout').scrollTop<2);
        await jump.tap();
      }
      await tap('.sortie-character-card:nth-child(3)');
      assert.match(await p.locator('.sortie-party-order').innerText(),/베스퍼/);
      await tap('.sortie-party-order button:nth-child(2)');
      assert.match(await p.locator('.region-sortie-launch').innerText(),/베스퍼 선봉/);
      await tap('.sortie-character-card:nth-child(1)');
      assert.equal(await p.locator('.sortie-party-order button').count(),1);
      await tap('.sortie-character-card:nth-child(4)');
      assert.match(await p.locator('.region-sortie-launch').innerText(),/녹스 교대/);
      await shot('changed');
      assert.ok(await p.locator('.region-sortie-launch').isEnabled());
      await tap('.region-sortie-close');
      await p.locator('.region-card-grid').waitFor();
      await tap('.campaign-back');
      await tap('.campaign-back');
      await p.locator('#haven').waitFor();
    } catch(error) {
      await shot('error');
      throw error;
    } finally { await ctx.close(); }
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
