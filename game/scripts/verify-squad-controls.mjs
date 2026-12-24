// No runtime hooks. Exercise the title-to-guest flow and the visible controls.
import { launchQaBrowser } from './qa-browser.mjs';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SIGNAL_TEAM, SIGNAL_TEAMS } from '../src/operations/signalRun.js';
import { getPlayableCharacter } from '../src/game/content/characters.js';
import assert from 'node:assert/strict';
const target=process.env.HORIZON_URL || 'http://127.0.0.1:4175/';
const out=new URL('../qa/balance/controls/',import.meta.url);
await mkdir(out,{recursive:true});
const browser=await launchQaBrowser();
const errors=[];
try{
  for(const [i,team] of SIGNAL_TEAMS.entries()){
    const [lead,reserve]=team.party,hero=team.sword?'sword':lead;
    const touch=i%2===1;
    const viewport=touch?{width:390,height:844}:{width:1366,height:768};
    const context=await browser.newContext({viewport,hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
    await context.route('**/api/**',r=>r.fulfill({status:503,body:'{}'}));
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    const shot=part=>page.screenshot({path:fileURLToPath(new URL(hero+'-'+part+'.png',out))});
    const click=async query=>touch?page.locator(query).first().tap():page.locator(query).first().click();
    try{
      await page.goto(target);
      await click('.echo-entry');
      for(let n=(i-DEFAULT_SIGNAL_TEAM+SIGNAL_TEAMS.length)%SIGNAL_TEAMS.length;n>0;n--)await click('[aria-label="다음 분대"]');
      const names=team.party.map(id=>getPlayableCharacter(id).koreanName);
      assert.equal(await page.locator('.echo-members b').innerText(),names.join(' · '));
      await click('.echo-route[data-risk=high]');
      await shot('deploy');
      await click('.echo-deploy .echo-launch');
      await page.locator('.combat-runtime-shell.is-live .route-objective').waitFor({timeout:60000});
      const chip=key=>'[aria-keyshortcuts="'+key+'"][data-combat-ability]';
      await page.locator(chip('Q')+'[data-skill-state="ready"]').waitFor({timeout:15000});
      if(!touch){
        await page.mouse.move(1050,390);
        await page.keyboard.down('d');await page.waitForTimeout(320);await page.keyboard.up('d');
      }else await page.waitForTimeout(440);
      for(const key of (lead==='vesper'?['E','F']:lead==='yuna'?['Q','F']:['Q'])){
        if(touch)await click(chip(key));else await page.keyboard.press(key.toLowerCase());
        await page.locator(chip(key)+'[data-skill-state="cooling"]').waitFor({timeout:3500});
      }
      await page.locator('.combat-tag-switch[data-relay="window"]').waitFor({timeout:3000});
      await shot('skill');
      if(touch)await click('.combat-tag-switch');else await page.keyboard.press('t');
      await page.locator('.combat-tag-switch[data-relay="active"]').waitFor({timeout:4000});
      assert.equal(await page.locator('.combat-tag-switch strong').innerText(),names[0]);
      assert.ok((await page.locator('.relay-strip').innerText()).includes('지원'));
      await page.waitForTimeout(210);
      await shot('tag');
      console.log(hero,touch?'touch':'keyboard',await page.locator('.relay-strip').innerText());
    }catch(error){await shot('issue');throw error;}finally{await context.close();}
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
