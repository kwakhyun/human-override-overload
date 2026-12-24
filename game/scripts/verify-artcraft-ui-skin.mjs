import assert from 'node:assert/strict';
import { launchQaBrowser } from './qa-browser.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createEmptyCampaign, completeRegion, consumeCampaignPostVictoryStep, getCampaignPostVictorySteps, CAMPAIGN_SAVE_KEY } from '../src/game/save/campaignSave.js';
import { getCampaignRegions } from '../src/game/content/campaign.js';
const out = new URL('../qa/artcraft-ui-skin/', import.meta.url); await mkdir(out, {recursive:true});
let seed = createEmptyCampaign();
for (const region of getCampaignRegions().slice(0,6)) seed = completeRegion(seed,'slot-1',region.id,{status:'victory',runId:`skin-${region.id}`});
for (const step of getCampaignPostVictorySteps(seed,'slot-1')) seed = consumeCampaignPostVictoryStep(seed,'slot-1',step);
seed.slots[0].abilityGuideSeen = true; seed.slots[0].combatOverlaySeen = true;
const browser = await launchQaBrowser();
const errors = [], evidence = [];
async function shot(page, mode, name) {
  await page.screenshot({path:fileURLToPath(new URL(`${mode}-${name}.png`,out)),fullPage:false});
  const metrics = await page.evaluate(()=>({width:innerWidth,documentWidth:document.documentElement.scrollWidth,images:[...document.querySelectorAll('img')].filter(img=>img.complete&&!img.naturalWidth).map(img=>img.getAttribute('src'))}));
  assert.equal(metrics.documentWidth,metrics.width, mode+' '+name+' horizontal overflow');
  const materialSelector = {title:'.intro-start',saves:'.save-slot-card',lobby:'.base-sortie-action',settings:'.settings-toggle-row',briefing:'.region-sortie-launch',defense:'.defense-command-dock'}[name];
  if(materialSelector) assert.match(await page.locator(materialSelector).first().evaluate(el=>getComputedStyle(el).backgroundImage),/artcraft\/ui\//,mode+' '+name+' uses the actual ArtCraft plate');
  if(name==='settings') assert.equal(await page.locator('.game-settings-tabs button.is-active').evaluate(el=>getComputedStyle(el).color),'rgb(237, 249, 244)','Selected settings tab stays readable');
  if(mode==='landscape' && name==='title') {
    const heading=await page.locator('.horizon-wordmark').boundingBox();
    const panel=await page.locator('.intro-minimal-content').boundingBox();
    assert.ok(heading.y>=0 && panel.y>=0 && panel.y+panel.height<=390,'Short title panel keeps its heading in the viewport');
  }
  evidence.push({mode,name,...metrics});
}
try {
  for(const [mode,viewport] of [['desktop',{width:1440,height:900}],['portrait',{width:390,height:844}],['landscape',{width:844,height:390}]]) {
    const context = await browser.newContext({viewport,reducedMotion:'reduce',isMobile:mode!=='desktop',hasTouch:mode!=='desktop'});
    await context.addInitScript(({key,seed})=>localStorage.setItem(key,JSON.stringify(seed)),{key:CAMPAIGN_SAVE_KEY,seed});
    const page = await context.newPage(); page.setDefaultTimeout(25000); page.on('pageerror',e=>errors.push(e.message));
    await page.goto((process.env.ARTCRAFT_QA_URL || 'http://127.0.0.1:4174')+'/?debug=1&scene=sector1');
    await page.locator('.intro-start:not([disabled])').waitFor({timeout:60000});
    const plates = await page.evaluate(async()=>{
      const names=['--artcraft-panel-grain','--artcraft-command-frame','--artcraft-action-rail'];
      return Promise.all(names.map(async name=>{const value=getComputedStyle(document.documentElement).getPropertyValue(name); const img=new Image();img.src=value.match(/url\("?([^"\)]+)"?\)/)[1];await img.decode();return {name,width:img.naturalWidth,height:img.naturalHeight};}));
    });
    assert.equal(plates.length,3); evidence.push({mode,plates});
    await shot(page,mode,'title'); await page.locator('.intro-start').click(); await page.locator('.save-slot-card').first().waitFor(); await shot(page,mode,'saves');
    await page.locator('.save-slot-card').first().click(); await page.locator('.home-base-screen').waitFor();
    if(await page.locator('.base-dialogue:visible').count()) await page.keyboard.press('Escape');
    await shot(page,mode,'lobby');
    await page.locator('.base-settings-button').click(); await page.locator('.game-settings-console').waitFor(); await shot(page,mode,'settings');
    const highContrast=page.getByRole('button',{name:/고대비 인터페이스/}); await highContrast.click();
    const highContrastImage = await page.locator('.game-settings-console').evaluate(el=>getComputedStyle(el).backgroundImage); assert.ok(!highContrastImage.includes('png'));
    await highContrast.click(); await page.locator('.settings-close').click();
    await page.locator('.base-sortie-action').click(); await page.locator('.region-map-hotspot').first().waitFor();
    const hotspot=page.locator('.region-map-hotspot').first(); const before=await hotspot.boundingBox(); await hotspot.hover(); const after=await hotspot.boundingBox(); assert.deepEqual(after,before,'Hotspot must keep map anchor');
    await shot(page,mode,'region-map'); await hotspot.click(); await page.locator('.region-card').first().waitFor(); await shot(page,mode,'regions');
    await page.locator('.region-card').first().click(); await page.locator('.region-sortie-dialog').waitFor(); await shot(page,mode,'briefing');
    await page.locator('.region-sortie-close').click(); await page.locator('.campaign-back').click(); await page.locator('.campaign-back').click();
    await page.locator('.base-defense-action').click(); await page.locator('.defense-stage-card').first().waitFor(); await shot(page,mode,'defense-select');
    await page.locator('.defense-stage-card').first().click(); await page.locator('.defense-runtime-screen').waitFor({timeout:60000});
    if(await page.locator('.defense-guide-skip:visible').count()) await page.locator('.defense-guide-skip').click();
    await page.locator('.defense-load-chip').waitFor({state:'hidden',timeout:60000}); await page.locator('.defense-tower-palette button').first().waitFor(); await page.waitForFunction(()=>document.querySelector('.defense-wave-button')?.disabled===false); await shot(page,mode,'defense');
    await context.close();
  }
  assert.deepEqual(errors,[]); await writeFile(new URL('evidence.json',out),JSON.stringify({status:'passed',evidence,errors},null,2));console.log(JSON.stringify({status:'passed',screenshots:evidence.filter(e=>e.name).length,errors}));
} catch(error) {await writeFile(new URL('failure.json',out),JSON.stringify({error:error.stack,evidence,errors},null,2));throw error;} finally {await browser.close();}
