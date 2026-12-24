// Real guest UI, ephemeral browser storage, no backend. DEV_FIXTURES additionally
// feeds deterministic battle-end snapshots into the intermissions in Vite only.
import { launchQaBrowser } from './qa-browser.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const out = fileURLToPath(new URL('../qa/mobile-echo/',import.meta.url));
await mkdir(out,{recursive:true});
const sizes={mini:[568,320], small:[320,568], short:[640,360], phone:[390,844], wide:[844,390],tablet:[820,1024]};
const modes=process.argv.slice(2);
const browser=await launchQaBrowser();
const errors=[];
try{
  for(const mode of modes.length ? modes : Object.keys(sizes)){
    const [width,height]=sizes[mode];
    const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    await ctx.route('**/api/**',r=>r.fulfill({status:503,body:'{}'}));
    if(ctx.routeWebSocket)await ctx.routeWebSocket(/.*/,()=>{});
    const page=await ctx.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror',error=>errors.push(error.message));
    const tap=sel=>page.locator(sel).first().tap();
    const observe=async id=>{
      await page.waitForTimeout(220);
      await page.screenshot({path:out+mode+'-'+id+'.jpg',quality:92});
      return page.locator('.last-echo button,.echo-perk,.echo-members,.echo-choice-label,.echo-note,.echo-leg').evaluateAll(elements=>elements.map(e=>{
        const {x,y,width,height}=e.getBoundingClientRect();
        return [e.className||e.getAttribute('aria-label'),...[x,y,width,height].map(Math.round),e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight];
      }));
    };
    const log={};
    try{
      if(process.env.DEV_FIXTURES) await page.route('**/src/operations/LastEcho.jsx*',async route=>{
        const response=await route.fetch();
        const text=await response.text();
        const body=text.replace('if (launch) {','if (launch) return React.createElement("button",{id:"mock-finish", onClick:()=>finishBattle({status:"victory",regionId:launch.regionId,kills:70,time:52,player:{hp:75,maxHp:100}})},"complete"); if (launch) {');
        await route.fulfill({response,body});
      });
      await page.goto(process.env.HORIZON_URL||'http://127.0.0.1:4181/');
      await tap('.echo-entry');
      await page.locator('.echo-route').first().waitFor();
      log.open=await observe('open');
      const checkControls=rows=>{
        for(const [name,x,y,w,h,dw] of rows){
          if(['echo-launch','이전 분대','다음 분대','echo-route','echo-back','echo-record'].includes(name)){
            assert.ok(x>=0&&y>=0&&x+w<=width+1&&y+h<=height+1&&w>=44&&h>=44,[mode,name,x,y,w,h].join(' '));
          }
          if(['echo-perk','echo-members','echo-note','echo-leg'].includes(name))assert.ok(dw<=1,[mode,name,dw].join(' '));
        }
      };
      checkControls(log.open);
      await tap('.echo-record');
      log.records=await observe('records');
      await tap('.echo-close');
      await tap('.echo-route[data-risk=high]');
      assert.equal(await page.locator('.echo-route[data-risk=high]').getAttribute('aria-pressed'),'true');
      const names=new Set();
      for(let i=0;i<6;i++){
        await tap('.echo-team button:last-child');
        names.add(await page.locator('.echo-members').innerText());
      }
      assert.equal(names.size,6);
      log.selected=await observe('selected');
      const chosenPerk=()=>page.locator('.echo-route[aria-pressed=true] .echo-perk').innerText();
      let perk=await chosenPerk();
      await tap('.echo-deploy .echo-launch');
      if(process.env.DEV_FIXTURES){
        for(let i=2;i<=3;i++){
          await tap('#mock-finish');
          log['step'+i]=await observe('step'+i);
          checkControls(log['step'+i]);
          assert.ok((await page.locator('.echo-choice-label').innerText()).includes(perk.trim()));
          await tap('.echo-back');
          log.exit=await observe('exit');
          await tap('.echo-dialog .echo-launch');
          perk=await chosenPerk();
          await tap('.echo-deploy .echo-launch');
        }
        await tap('#mock-finish');
        log.result=await observe('result');
        checkControls(log.result);
        await tap('.echo-result .echo-launch');
        await tap('.echo-back');
        await page.locator('.intro-start').waitFor();
      } else {
        await page.locator('.combat-runtime-shell.is-live').waitFor({timeout:50000});
      }
      console.log(mode,'OK');
    }catch(error){
      errors.push(mode+' '+error.message?.slice(0,180));
      await observe('error');
    }finally{
      await writeFile(out+mode+(process.env.DEV_FIXTURES?'-fixtures':'')+'.json',JSON.stringify(log));
      await ctx.close();
    }
  }
}finally{await browser.close()}
assert.deepEqual(errors,[]);
