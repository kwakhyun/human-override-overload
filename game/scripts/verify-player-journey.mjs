// Fresh browser, real game controls. Against a public URL this creates a new guest save.
import { launchQaBrowser } from './qa-browser.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const [mode='desktop',label='local',duration='25']=process.argv.slice(2);
const mobile=mode==='phone';
const url=process.env.HORIZON_URL||'http://127.0.0.1:4175/';
const retryBoss = process.argv.includes('--retry-boss');
if (retryBoss) assert.equal(new URL(url).hostname, '127.0.0.1');
let interrupted = false;
const dir=fileURLToPath(new URL('../qa/journey/'+label+'-'+mode+'/',import.meta.url));
await mkdir(dir,{recursive:true});
const browser=await launchQaBrowser();
const viewport=mobile?{width:390,height:844}:{width:1440,height:900};
const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,locale:'ko-KR'});
const page=await ctx.newPage();
page.setDefaultTimeout(12000);
const report={mode,timings:{},network:[],errors:[],actions:[]};
const {timings,errors}=report;
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{
  const path=new URL(r.url()).pathname;
  if(path.startsWith('/api/')) report.network.push([path,r.request().method(),r.status()]);
  else if(r.status()>=400) errors.push([r.status(),path]);
});
const wait=t=>page.waitForTimeout(t);
const loc=s=>page.locator(s).first();
const see=(s,timeout=35000)=>loc(s).waitFor({timeout});
const shown=s=>loc(s).isVisible();
const click=s=>loc(s)[mobile?'tap':'click']();
const shot=async n=>{await page.screenshot({path:dir+n+'.jpg',quality:90,timeout:15000})};
const act=async (n,a,b)=>{
  const start=Date.now();
  await click(a);await see(b,70000);
  timings[n]=Date.now()-start;console.log(n,timings[n]);
};
const measure=async name=>{
  const r=await page.evaluate(()=>{
    const all=performance.getEntriesByType('resource');
    const sum=xs=>Math.round(xs.reduce((n,x)=>n+x.transferSize,0)/1024);
    return {elapsed:Math.round(performance.now()),paint:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime||0),kb:sum(all),js:sum(all.filter(x=>x.name.endsWith('.js'))),count:all.length,slow:all.sort((a,b)=>b.duration-a.duration).slice(0,5).map(e=>[new URL(e.name).pathname.split('/').at(-1),Math.round(e.duration)])};
  });
  timings[name]=r;console.log(name,JSON.stringify(r));
};
const cdp=await ctx.newCDPSession(page);
const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
const touch=(x,y,id=1)=>({x:Math.round(x),y:Math.round(y),id});
let held=null;
const stop=async()=>{
  if(!held)return;
  if(mobile)await send('touchEnd');else await page.keyboard.up(held);
  held=null;
};
async function move(i){
  await stop();
  if(mobile){
    const {width:w,height:h}=page.viewportSize();
    await send('touchStart',touch(w*.38,h*.5));
    held=touch(w*.38+Math.cos(i*Math.PI/2)*55,h*.5+Math.sin(i*Math.PI/2)*55);
    await send('touchMove',held);
  }else{
    held=['KeyD','KeyS','KeyA','KeyW'][i%4];
    await page.keyboard.down(held);
    await page.mouse.move(720+Math.cos(i*1.5)*340,450+Math.sin(i*1.5)*240);
  }
}
async function action(s,key){
  if(!mobile)return page.keyboard.press(key);
  const b=await loc(s).boundingBox();
  if(!b)return;
  const pt=touch(b.x+b.width/2,b.y+b.height/2,2);
  if(!held)return click(s);
  await send('touchStart',held,pt);await wait(70);await send('touchEnd',pt);
}
try{
  if (retryBoss) await page.route('**/boss-chamber.webp', route => {
    if (report.retrying) return route.continue();
    interrupted = true;
    return route.abort('failed');
  });
  await page.goto(url,{waitUntil:'commit',timeout:50000});await see('.intro-start',75000);
  await measure('cold');
  await page.locator('.intro-minimal-content').evaluate(el => Promise.all(el.getAnimations().map(a=>a.finished)).then(()=>true));
  await shot('title');
  await act('slots','.intro-start','.save-slot-card');
  assert.equal(await page.locator('.save-slot-card.is-empty').count(),3);
  await act('story','.save-slot-card.is-empty','.story-dialogue');await wait(600);await shot('story');
  for(let i=0;i<4;i++){await click('[data-story-next]');await wait(510);}
  await act('base','[data-story-next]','.home-base-screen');await wait(1400);await shot('base');
  await act('profile','.base-character-action','.character-info-tabs');await wait(450);await shot('profile');
  await click('[aria-label="전투원 정보 닫기"]');await wait(340);
  await measure('lobby');console.log('guest',report.network);
  await page.reload({waitUntil:'commit'});await see('.intro-start');await measure('warm');
  await act('resumeSlots','.intro-start','.save-slot-card.has-data');await shot('resume');
  await act('resume','.save-slot-card.has-data','.home-base-screen');
  await act('formation','.base-directive-action','#formation');await wait(600);await shot('formation');
  await act('guide','.region-sortie-launch','.ability-guide-next');await wait(300);await shot('guide');
  await click('.ability-guide-next');await wait(700);
  await act('enter','.ability-guide-next','.combat-runtime-shell.is-live');await wait(400);
  await measure('battle');await shot('radio');
  for(let i=0;i<10&&await shown('.narrative-panel button');i++){
    await click('.narrative-panel button');await wait(440);
  }
  await see('.combat-tutorial-next');await shot('tutorial');
  for(let i=0;i<5&&await shown('.combat-tutorial-next');i++){
    await click('.combat-tutorial-next');await wait(340);
  }
  await see('.skill-readiness');await move(0);await wait(300);
  await action('[data-combat-ability="dash"]','Space');await wait(190);
  await action('[data-combat-ability="empPulse"]','KeyQ');await wait(120);
  report.actions.push(await page.locator('[data-combat-ability]').evaluateAll(xs=>xs.map(x=>[x.dataset.combatAbility,x.dataset.skillState])));
  await stop();await shot('battle');console.log('actions',report.actions);
  if(await shown('.reward-card'))await click('.reward-card');
  await act('pause','.expedition-pause-toggle','.expedition-pause');await shot('pause');
  if(mobile){
    await page.setViewportSize({width:844,height:390});await wait(800);await shot('rotate');
  }
  if (process.argv.includes('--restart')) {
    await click('.expedition-pause button:has-text("처음부터")');
    await click('.pause-confirm-leave');
    await loc('.battle-restart').waitFor({state:'hidden'});
    assert.equal(await shown('.narrative-panel button'),false,'do not repeat the opening radio after a pause restart');
    await see('.skill-readiness');
    assert.equal(await page.locator('.phaser-host > canvas:not([data-regional-terrain])').count(), 1);
    await shot('restart');
  } else { await click('.pause-resume');await wait(400); }
  if (!mobile) await page.keyboard.press('Digit2'); // No offer is open yet.
  const start=Date.now();
  let i=0,nextTurn=0,rewards=0;
  while(Date.now()-start < Number(duration)*1000){
    const state=await page.evaluate(()=>{
      const has=s=>Boolean(document.querySelector(s));
      if(has('.battle-load-failure'))return 'recovery';
      if(has('.reward-card'))return 'reward';
      if(has('.narrative-panel button'))return 'radio';
      if(has('.overload-result'))return 'result';
      if(has('.expedition-pause'))return 'paused';
      if(has('.boss-parry-prompt'))return 'parry';
      return 'playing';
    });
    if(!mobile && state==='playing'){
      const target=await page.evaluate(()=>{
        const pos=el=>[parseFloat(el.style.left),parseFloat(el.style.top)];
        const me=document.querySelector('.route-minimap-player');
        if(!me)return null;
        const [x,y]=pos(me);
        const enemies=[...document.querySelectorAll('.route-minimap-enemy')].map(pos)
          .map(([a,b])=>[a-x,b-y,Math.hypot(a-x,b-y)]).sort((a,b)=>a[2]-b[2]);
        if(!enemies.length)return null;
        const [a,b,d]=enemies[0];
        return d?[720+a/d*230,450+b/d*230]:null;
      });
      if(target)await page.mouse.move(...target);
    }
    if(state==='recovery'){
      assert.ok(retryBoss && interrupted && !report.recovered);
      await stop();await shot('boss-retry');
      const canvas=await page.locator('.phaser-host > canvas:not([data-regional-terrain])').elementHandle();
      report.retrying = true;
      await click('.battle-load-failure [data-dialog-initial-focus]');
      await loc('.route-clear-transition').waitFor({state:'hidden'});
      assert.ok(await canvas.evaluate(node=>node.isConnected));
      report.recovered = true;
      console.log('boss entry resumed in the original battle');
      await shot('boss-resumed');
    }else if(state==='reward'){
      await stop();
      if(!rewards++)await shot('reward');
      if(!mobile && rewards===1) {
        await wait(400);
        assert.ok(await shown('.reward-card'), 'a stale key must not select the new offer');
        await page.keyboard.press('Digit1');
        await loc('.reward-card').waitFor({state:'hidden',timeout:3000});
      } else if (mobile) {
        const names = await page.locator('.reward-card').allTextContents();
        const plan = ['나나이트 수복','다중 탄두','화력 증폭','가속 격발','재생 방벽','유도 폭발탄','관통 레일탄','위상 대시'];
        const selection = plan.map(name=>names.findIndex(t=>t.includes(name))).find(n=>n>=0) ?? 0;
        await page.locator('.reward-card').nth(selection).tap();
      } else await click('.reward-card');
      await wait(200);
    }else if(state==='radio'){await stop();await click('.narrative-panel button');await wait(200);}
    else if(state==='result'||state==='paused'){await stop();await shot(state);console.log(state);break;}
    else if(state==='parry'){await action('.boss-parry-prompt','Shift');}
    else if(Date.now()>=nextTurn){
      await move(i);
      if(i%3===1)await action('[data-combat-ability="dash"]','Space');
      if(i%7===2)await action('[data-combat-ability="empPulse"]','KeyQ');
      if(i===3||i%15===12)await shot('field'+i);
      i++;nextTurn=Date.now()+1150;
    }
    await wait(155);
  }
  await stop();report.rewards=rewards;await shot('end');
  console.log('end',rewards,(await page.locator('body').innerText()).slice(0,235));
  if(await shown('.reward-card'))await click('.reward-card');
  if(await shown('.result-continue')){
    await click('.result-continue');
    await wait(1500);
    await shot('victory');
    await page.reload({waitUntil:'domcontentloaded'});
    await click('.intro-start');await see('.save-slot-card.has-data');
    console.log('afterVictory',await loc('.save-slot-card.has-data').innerText());
    await shot('saved');
    await click('.save-slot-card.has-data');await wait(1400);await shot('continue');
  }else if(await shown('.result-base-return')){
    await act('afterDefeat','.result-base-return','.home-base-screen');
    await shot('return');
  }else if(await shown('.expedition-pause-toggle')){
    if(!await shown('.expedition-pause'))await click('.expedition-pause-toggle');
    await click('.expedition-pause button:has-text("기지로")');
    await act('return','.pause-confirm-leave','.home-base-screen');await wait(1200);await shot('return');
  }
  console.log('network',report.network,'errors',errors);
  assert.deepEqual(errors,[]);
  if (retryBoss) assert.equal(report.recovered, true);
}catch(e){
  console.log('failed',(await page.locator('body').innerText().catch(()=>'' )).slice(0,340),report.network,errors);
  await shot('error').catch(()=>{});throw e;
}finally{
  await writeFile(dir+'report.json',JSON.stringify(report,null,2));
  await browser.close();
}
