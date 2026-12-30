// Isolated browser profile. Never touches a player's cloud save.
import { launchQaBrowser } from './qa-browser.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createEmptyCampaign, completeRegion, consumeCampaignPostVictoryStep, getCampaignPostVictorySteps, CAMPAIGN_SAVE_KEY } from '../src/game/save/campaignSave.js';
import { getCampaignRegions } from '../src/game/content/campaign.js';
import { STORY_EPISODES } from '../src/game/content/storyEpisodes.js';
import { PLAYABLE_CHARACTERS } from '../src/game/content/characters.js';
import { resolveCharacterDialogueLine } from '../src/game/content/characterDialogue.js';
import { SCENARIO_SCRIPT, localizeSpeakerName } from '../src/ui/combat/combatPresentation.js';

const stories = Object.values(STORY_EPISODES).flatMap(episode =>
  episode.lines.map(line => ({ ...line, title:episode.title, subtitle:episode.subtitle })));
const radio = Object.keys(PLAYABLE_CHARACTERS).flatMap(id =>
  Object.entries(SCENARIO_SCRIPT).flatMap(([beat,lines])=>lines.map((entry,i)=>{
    const line=resolveCharacterDialogueLine(entry,beat,i,id);
    return {speaker:localizeSpeakerName(line.speaker),text:line.text};
  })));
const transmissions = [...new Map(radio.map(line=>[line.speaker+'|'+line.text,line])).values()];

// Measure the entire script against the rendered dialogue layout, including
// long names. Keep the original React nodes and current save untouched.
async function checkDialogue(page, mode, story) {
  const selector = story ? '.story-screen' : '.narrative-panel';
  const lines = story ? stories : transmissions;
  const issues = await page.locator(selector).evaluate(async (original,{story,lines})=>{
    await document.fonts.ready;
    const scope=original.cloneNode(true);
    const el=selector=>scope.querySelector(selector);
    const speaker=el(story?'.story-speaker strong':'.narrative-copy strong');
    const body=el(story?'.story-lines p':'.narrative-copy p');
    const problems=[];
    original.replaceWith(scope);
    try {
      for(const line of lines) {
        speaker.textContent=line.speaker;
        body.textContent=line.text;
        if(story){
          el('.story-header h1').textContent=line.title;
          el('.story-header span').textContent=line.subtitle;
        }
        const box=scope.getBoundingClientRect();
        const range=document.createRange();
        range.selectNodeContents(body);
        const r=range.getBoundingClientRect();
        const limit=story?el('.story-dialogue footer').getBoundingClientRect().top:box.bottom;
        if(body.scrollWidth>body.clientWidth+1 || body.scrollHeight>body.clientHeight+1 ||
          r.bottom>Math.min(innerHeight,limit)+1 || r.top<Math.max(box.top,0)-1 ||
          speaker.scrollWidth>speaker.clientWidth+1) {
          problems.push([line.speaker,line.text.slice(0,20),Math.ceil(r.bottom-limit),body.scrollHeight-body.clientHeight,speaker.scrollWidth-speaker.clientWidth]);
        }
      }
    } finally { scope.replaceWith(original); }
    return problems;
  },{story,lines});
  console.log(mode,selector,lines.length,'lines, overflow',issues.length,issues.slice(0,2));
  return issues.length;
}

const dir = fileURLToPath(new URL('../qa/mobile-entry/',import.meta.url));
await mkdir(dir, { recursive:true });
const browser = await launchQaBrowser();
const sizes = {small:[320,568], short:[640,360], phone:[390,844], wide:[844,390], mini:[568,320], tablet:[820,1024], desktop:[1440,900]};
let seed = createEmptyCampaign();
for (const region of getCampaignRegions().slice(0,6)) seed = completeRegion(seed,'slot-1',region.id,{status:'victory',runId:region.id});
for (const step of getCampaignPostVictorySteps(seed,'slot-1')) seed = consumeCampaignPostVictoryStep(seed,'slot-1',step);
seed.slots[0].abilityGuideSeen = true;
seed.slots[0].combatOverlaySeen = true;
const modes = process.argv.slice(2);
const errors=[];
try {
  for(const mode of modes.length ? modes : Object.keys(sizes)) {
    const [width,height] = sizes[mode];
    const ctx = await browser.newContext({ viewport:{width,height},hasTouch:mode!=='desktop',isMobile:mode!=='desktop',reducedMotion:'reduce' });
    // Keep a single build snapshot for each profile while Vite is watching.
    if (ctx.routeWebSocket) await ctx.routeWebSocket(/.*/,()=>{});
    await ctx.addInitScript(([key,save])=>localStorage.setItem(key,JSON.stringify(save)),[CAMPAIGN_SAVE_KEY,seed]);
    const page = await ctx.newPage();
    await page.route('**/api/**', route => route.fulfill({status:503,body:'{}'}));
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(14000);
    const tap = selector => page.locator(selector).first()[mode==='desktop'?'click':'tap']();
    const wait = selector => page.locator(selector).first().waitFor();
    const report={};
    async function shot(name) {
      await page.waitForTimeout(180);
      await page.screenshot({path:dir+mode+'-'+name+'.jpg',quality:91});
      report[name]=await page.evaluate(()=>[...document.querySelectorAll('button,input,[class*="settings-content"],.story-lines,.story-dialogue,.ability-guide-detail,.ability-guide-console,.horizon-manual article')].filter(e=>!e.closest('[inert]')&&e.checkVisibility()).map(el=>{
        const {x,y,width,height}=el.getBoundingClientRect();
        const style=getComputedStyle(el);
        return [el.className||el.innerText.substring(0,12)||el.tagName,...[x,y,width,height].map(Math.round),el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight,style.overflowY];
      }));
      await writeFile(dir+mode+'.json',JSON.stringify(report));
    }
    try {
      await page.goto(process.env.HORIZON_URL || 'http://127.0.0.1:4181');
      await wait('.intro-start');
      await shot('title');
      await tap('.title-baseline button');
      await shot('manual');
      await tap('.horizon-manual button');
      await tap('.intro-settings-toggle');
      await wait('.game-settings-console');
      await shot('general');
      await tap('.settings-reset');
      await shot('reset');
      await tap('.settings-reset-actions button:last-child');
      for(const tab of ['audio','graphics','controls']){
        await tap('#settings-tab-'+tab);
        await shot(tab);
        assert.equal(await page.locator('#settings-panel').evaluate(e=>e.scrollTop),0);
        if(tab==='audio'&&mode!=='desktop'){
          const volume=page.locator('input[type=range]').first();
          const old=await volume.inputValue();
          assert.ok((await volume.boundingBox()).height>=44);
          await volume.tap({position:{x:32,y:20}});
          assert.notEqual(await volume.inputValue(),old);
        }
        if(tab==='graphics'){
          await tap('.settings-quality-options button:last-child');
          assert.equal(await page.locator('.settings-quality-options button:last-child').getAttribute('aria-pressed'),'true');
          await tap('.settings-section-grid .settings-toggle-row');
        }
      }
      await tap('.settings-confirm');
      await tap('.intro-start');
      await wait('.save-slot-card');
      await shot('save');
      await tap('.save-slot-card.has-data');
      await wait('.home-base-screen');
      await tap('.base-record-actions button');
      await wait('.story-archive');
      await shot('archive');
      await tap('.story-archive-grid button');
      await wait('.story-exit');
      await shot('replay');
      if (await checkDialogue(page,mode,true)) errors.push(mode+' story text overflow');
      await tap('.story-exit');
      await wait('.story-archive');
      await page.reload();
      await tap('.intro-start');
      await tap('.save-slot-card.is-empty');
      await wait('.story-exit');
      await shot('story');
      await tap('[data-story-next]');
      await shot('line2');
      await tap('.story-dialogue footer button:first-child');
      await tap('.story-art-toggle');
      await wait('.story-screen.is-gallery');
      await tap('.story-art-toggle');
      await tap('.story-exit');
      await wait('.home-base-screen');
      await tap('.base-directive-action');
      await wait('#formation');
      await tap('.region-sortie-launch');
      await wait('.ability-guide-next');
      await shot('guide');
      await tap('.ability-guide-next');
      await shot('guide2');
      if(mode!=='desktop') {
        assert.equal(await page.locator('.ability-guide-tabs kbd').count(),0);
        assert.ok(await page.locator('.ability-guide-detail').evaluate(e=>e.getBoundingClientRect().bottom<=document.querySelector('.ability-guide-actions').getBoundingClientRect().top));
      }
      await tap('.ability-guide-next');
      await page.locator('.narrative-panel').waitFor({timeout:48000});
      await shot('narrative');
      if (await checkDialogue(page,mode,false)) errors.push(mode+' radio text overflow');
      await tap('.narrative-panel button');
      console.log(mode,'OK');
    } catch (error) {
      console.error(mode,error.message?.slice(0,420));
      errors.push(mode+' failed');
      await shot('error');
    } finally {
      await ctx.close();
    }
  }
} finally { await browser.close(); }
assert.deepEqual(errors,[]);
