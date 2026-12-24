import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { launchQaBrowser } from './qa-browser.mjs';
import { builds, launchFor } from './balance-pilot.mjs';
import { resolveSignalLeg } from '../src/operations/signalRun.js';

// Real BootScene, Phaser battlefield, collision and input code. Render sampled
// frames at accelerated speed, no changes to HP, stats, spawn or time limits.
const root=process.env.BALANCE_URL||'http://127.0.0.1:4181';
const [heroes=builds.join(','), stages='1,2,3,4,5,6,7,8,9,NNN,HHH', label='field', seed='37']=process.argv.slice(2);
if(!/^[a-z0-9-]+$/i.test(label))throw new Error('Invalid label');
const output=new URL('../qa/balance/browser/'+label+'/',import.meta.url);
await mkdir(output,{recursive:true});
const browser=await launchQaBrowser();
const results=[],errors=[];
const helper=(await readFile(new URL('./simulate-terminal-campaign.mjs',import.meta.url),'utf8'))
  .replace(/^import .* from 'node:.*';\r?\n/gm,'').split('if(import.meta.url===')[0];
try{
  const context=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  await context.route('**/__balance',route=>route.fulfill({contentType:'text/html',body:'<body style="margin:0;background:#011016"><main style="width:1280px;height:720px"></main></body>'}));
  await context.route('**/simulate-terminal-campaign.mjs*',route=>route.fulfill({contentType:'application/javascript',body:helper}));
  // Inject the same seeded PRNG used in batch comparisons, only inside this test context.
  await context.route('**/OverloadScene.ts*',async route=>{
    const response=await route.fetch(),source=await response.text();
    const hook='this.state = createSwarmState({';
    assert.ok(source.includes(hook));
    await route.fulfill({response,body:source.replace(hook,hook+' random: window.sortieRandom,')});
  });
  for(const hero of heroes.split(',')){
    const page=await context.newPage();
    page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
    page.on('response',res=>{if(res.status()>=400)errors.push(res.url())});
    await page.goto(root+'/__balance');
    await page.evaluate(async()=>{
      window.modules=await Promise.all([import('/src/phaser/createOverloadGame.ts'),import('/scripts/balance-pilot.mjs'),import('/src/swarm/engine.js')]);
    });
    for(const item of stages.split(',')){
      const plan={hero,seed:Number(seed),...(/^\d+$/.test(item)?{stage:Number(item)}:{branch:item})};
      const history=[];
      do{
        const launch=launchFor(plan,history);
        const leg=history.length;
        const name=[hero,item,leg+1].join('-');
        await page.evaluate(async ({plan,history})=>{
          const [{createOverloadGame},pilot]=window.modules;
          const opts=pilot.launchFor(plan,history);
          window.sortieRandom=opts.random;
          window.play={frame:0,plan,memory:pilot.newPilot()};
          const ready=new Promise(resolve=>{
            window.ctrl=createOverloadGame(document.querySelector('main'),
              {onReady:resolve,onEvent(){},onHud(){},onFinish(){}},{...opts,qualityPreference:'performance',startSuspended:true});
          });
          await Promise.race([ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Boot timed out')),35000))]);
          const scene=window.ctrl.game.scene.getScene('OverloadBattle');
          if(scene.state.player.characterId!==opts.characterId || scene.state.regionId!==opts.regionId)throw Error('Launch mismatch');
          window.battle=scene;
        },{plan,history});
        let report,shot=false;
        for(let part=0;part<200;part++){
          report=await page.evaluate(async ()=>{
            const scene=window.battle,s=scene.state,p=window.play;
            const [,pilot,engine]=window.modules;
            if(s.expedition.awaitingBossEntry){
              await new Promise(resolve=>scene.prepareBossAssets(resolve));
              if(!engine.enterBossRoom(s))throw Error('Entry blocked');
              p.bossAt=s.time;
            }
            // Settle level choices through the same public API as the reward UI.
            for(let i=0;i<360 && s.status==='running'&&!s.expedition.awaitingBossEntry;i++){
              if(s.levelupPending)pilot.selectReward(s);
              if(p.frame%8===0)p.input=pilot.steer(s,p.plan,p.memory);
              engine.stepSwarm(s,p.input,1/60);engine.clearPressedInput(p.input);p.frame++;
              if(p.frame%16===0)scene.consumeEvents();
            }
            scene.consumeEvents();window.ctrl.continueStory();
            scene.refreshHud();scene.view.syncCamera(s);scene.view.render(s,scene.governor.preset);
            const h=engine.getSwarmHud(s);
            return {status:h.status,regionId:s.regionId,time:s.time,kills:h.kills,player:{hp:s.player.hp,maxHp:s.player.maxHp},
              bossAt:p.bossAt,combos:s.stats.skillCombos,damage:s.stats.damageTaken,stage:s.boss.stage};
          });
          if(part===1 || (report.bossAt && !shot)){
            const boss=!!report.bossAt;
            if(boss)shot=true;
            await page.waitForTimeout(90);
            await page.screenshot({path:fileURLToPath(new URL(name+(boss?'-boss':'-swarm')+'.jpg',output)),quality:80});
          }
          if(report.status!=='running')break;
        }
        assert.notEqual(report.status,'running');
        results.push({name,...report});
        console.log(name,report.status,report.time.toFixed(1),report.combos);
        if(!plan.stage)history.push(resolveSignalLeg(launch,report));
        await writeFile(new URL('results.json',output),JSON.stringify({results,errors},null,2));
        await page.evaluate(()=>window.ctrl.destroy());
        await page.waitForTimeout(65);
        if(report.status!=='victory')break;
      }while(!plan.stage&&history.length<3);
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
