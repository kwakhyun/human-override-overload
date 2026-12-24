// Play the production React combat screen with Edge keyboard/pointer events.
// Fast-forward only the field. By default hold between input samples for
// repeatability on software renderers. Pass "live" last for actual RAF timing.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { playField } from './play-field-browser.mjs';
import { launchQaBrowser } from './qa-browser.mjs';
const [label='controls', runs='7-sword-103,1-yuna,2-sword,3-nox,4-aegis,5-vesper,6-mika,8-sword,9-yuna',interval='10',layout='desktop',clockMode='fixed',playStyle='standard']=process.argv.slice(2);
const relay=clockMode==='relay-run'||clockMode==='relay-live';
const live=clockMode==='live'||clockMode==='relay-live';
const fields=relay||['field','field-keys','field-live'].includes(clockMode);
const frames=Number(interval);
assert.ok(/^[a-z0-9-]+$/i.test(label) && frames>=1 && frames<=30);
const out=new URL('../qa/'+(relay?'relay':fields?'fields':'bosses')+'/'+label+'/',import.meta.url);
await mkdir(out,{recursive:true});
const browser=await launchQaBrowser();
const results=[], errors=[];
const helper=(await readFile(new URL('./simulate-terminal-campaign.mjs',import.meta.url),'utf8'))
  .replace(/^import .* from 'node:.*';\r?\n/gm,'').split('if(import.meta.url===')[0];
try {
  const ctx=await browser.newContext({viewport:layout==='portrait'?{width:390,height:844}:layout==='landscape'?{width:844,height:390}:{width:1366,height:768},hasTouch:layout!=='desktop'});
  if(ctx.routeWebSocket)await ctx.routeWebSocket(/.*/,()=>{});
  await ctx.route('**/simulate-terminal-campaign.mjs*',route=>route.fulfill({contentType:'application/javascript',body:helper}));
  for (const [path,transform] of [
    ['main.jsx',src=>src.split('applyArtcraftTheme();')[0]+'applyArtcraftTheme(); window.startDuel = props => createRoot(document.getElementById("root")).render(React.createElement(window.arena,props));'],
    ['App.jsx',src=>src.replace('controllerRef.current = controller;', 'window.ctrl=controller; controllerRef.current = controller;')+'\nwindow.arena=PhaserArenaScreen;window.region=getRegion;'],
    ['phaser/scenes/OverloadScene.ts',src=>src.replace('this.state = createSwarmState({','window.scene=this; this.state = createSwarmState({ random:window.qaRandom,').replace('update(time, deltaMs) {','update(time, deltaMs) { if(!window.stepClock)return;')],
  ])await ctx.route('**/src/'+path+'*',async r=>{
    const res=await r.fetch(); const src=await res.text(); const body=transform(src);
    assert.notEqual(src,body,path); await r.fulfill({response:res,body});
  });
  for(const name of runs.split(',')){
    assert.ok(/^(?:[1-9]|[NH]{3}[123])-[a-z]+(-\d+)?$/.test(name));
    const [stage,hero,seed='37']=name.split('-');
    if(relay)assert.ok(['7','8'].includes(stage),'Continuous runs require a sector 7 or 8 launch');
    const page=await ctx.newPage();
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,400))});
    page.on('response',r=>{if(r.status()>=400)console.warn(r.status(),r.url())});
    await page.goto(process.env.BALANCE_URL||'http://127.0.0.1:4181');
    await page.waitForFunction(()=>window.startDuel&&window.arena);
    await page.evaluate(async plan=>{
      window.plan=plan;
      const [pilot,engine]=await Promise.all([import('/scripts/balance-pilot.mjs'),import('/src/swarm/engine.js')]);
      const history=[];
      const {incomingShot}=await import('/src/swarm/shotThreat.js');
      const {resolveSignalLeg}=await import('/src/operations/signalRun.js');
      const cadence=plan.frames===20?20:8;
      window.fieldInput=(s,mem)=>{
        const input=pilot.steer(s,plan,mem);
        if(cadence===20){
          if(s.time%5<.75)input.moveX=input.moveY=0;
          if(plan.leg>1 && s.phase==='swarm' && !s.player.dashCooldown && incomingShot(s.enemyProjectiles,s.player)){
            input.dashPressed=true;
          }
          if(input.empPulsePressed||input.aegisWardPressed||input.stratosRunPressed||input.helixTempestPressed)mem.nextSkill=s.time+1.25;
        }
        return input;
      };
      // Play preceding rescue legs from scratch, including their perk choices.
      while(history.length+1<plan.leg){
        const launch=pilot.launchFor(plan,history),s=engine.createSwarmState(launch);
        const m=pilot.newPilot();
        let input;
        for(let f=0;f<48000&&s.status==='running';f++){
          if(s.levelupPending)pilot.selectReward(s);
          if(s.expedition.awaitingBossEntry)engine.enterBossRoom(s);
          if(f%cadence===0)input=window.fieldInput(s,m);
          engine.stepSwarm(s,input,1/60);engine.clearPressedInput(input);engine.drainSwarmEvents(s);
        }
        if(s.status!=='victory')throw Error('Rescue path interrupted');
        history.push(resolveSignalLeg(launch,engine.getSwarmHud(s)));
      }
      const opts=pilot.launchFor(plan,history);
      window.qaRandom=opts.random;
      window.pilot=pilot;window.engine=engine;window.mem=pilot.newPilot();
      const noop=()=>{};
      window.startDuel({...opts,assets:{},region:window.region(opts.regionId),skipOpeningNarrative:true,soundEnabled:false,
        audioSettings:{graphicsQuality:'performance',hapticsEnabled:false,screenShakeEnabled:false},
        sfx:{play:noop},onBase:noop,onFinish:noop,onRuntimeReady:()=>window.booted=true});
    },{stage:+stage||undefined,branch:stage.slice(0,3),leg:+stage[3]||1,hero,seed:+seed,frames,live,touch:layout!=='desktop',
      orbit:playStyle==='counter',reserveBurst:playStyle==='counter',tactics:relay||playStyle.startsWith('mission'),legacyBoss:playStyle==='mission-old',
      noParry:playStyle==='mission-dodge',testEvade:playStyle==='mission-dodge',
      fast:playStyle.endsWith('-fast'),early:playStyle==='mission-early',freeRend:playStyle==='mission-free',
      dockBurst:playStyle.startsWith('ark-dock'),arkLegacy:playStyle.startsWith('ark-old'),arkDodge:playStyle.startsWith('ark-dodge')});
    await page.waitForFunction(()=>window.booted&&window.scene?.state&&window.ctrl,null,{timeout:45000});
    if(fields){
      const record=await playField(page,out,name,clockMode);
      results.push({...record,frames,playStyle});
      console.log(name,record.status,record.time.toFixed(1),record.hp.toFixed(1),record.midTime?.toFixed(1),record.breaks,record.reason);
      await writeFile(new URL('runs.json',out),JSON.stringify({results,errors},null,2));
      await page.close();
      assert.notEqual(record.status,'running');
      if(record.status==='gate'&&record.mid)assert.ok(record.midCleared);
      if(relay){
        console.log(name,clockMode,'boss',record.bossTime,record.bossDamage,record.parries,record.perfect,record.breaches,record.fail);
        assert.ok(record.sameScene && record.sameState);
        assert.ok(['victory','defeat'].includes(record.status));
        assert.ok(Number.isFinite(record.damage) && record.damage>=0);
        if(record.entry){
          if(stage==='8')assert.equal(record.mission.route,playStyle.endsWith('-fast')?'fast':'safe');
          assert.ok(record.midCleared && record.mission.complete && record.events.bossAutoTransition===1 && record.events.bossIntro===1);
          assert.ok(record.bossTime>=0 && record.bossDamage>=0 && record.taken>=0);
        }
        if(record.status==='victory'){
          assert.ok(record.entry && record.events.win===1 && record.bossDead && record.remaining===0 && record.hp>0);
          assert.equal(record.bossDamage,record.entry.bossHp);
        }else assert.ok(record.events.loss && record.fail);
      }
      continue;
    }
    const entry=await page.evaluate(async()=>{
      const s=scene.state;
      let input;
      for(let frame=0;frame<36000 && s.status==='running' && !s.expedition.awaitingBossEntry;frame++){
        if(s.levelupPending)pilot.selectReward(s);
        if(frame%(plan.frames===20?20:8)===0)input=window.fieldInput(s,mem);
        engine.stepSwarm(s,input,1/60);engine.clearPressedInput(input);engine.drainSwarmEvents(s);
      }
      if(!s.expedition.awaitingBossEntry)throw Error('Field loss '+s.stats.defeatSource);
      await new Promise(resolve=>scene.prepareBossAssets(resolve));
      if(!engine.enterBossRoom(s))throw Error('Could not enter');
      scene.consumeEvents();scene.refreshHud();scene.view.syncCamera(s);scene.view.render(s,scene.governor.preset);
      window.clock=0;
      return {time:s.time,hp:s.player.hp,damage:s.stats.damageTaken,fieldDodges:s.stats.perfectDodges};
    });
    await page.waitForTimeout(540);
    console.log(name,'entry',entry.hp.toFixed(1));
    if(live)await page.evaluate(()=>window.stepClock=true);
    const wallStart=Date.now();
    let prev=[], record, lastMouse={},shots=new Set(),casts=new Set(),secured=new Set();
    let keys=0, clicks=0;
    for(let i=0;i<2500;i++){
      if(live&&i)await page.waitForTimeout(frames*1000/60);
      record=await page.evaluate(first=>{
        const s=scene.state,b=s.boss,p=s.player;
        if(!plan.live && !first && !scene.narrativePaused){
          window.stepClock=true;
          for(let f=plan.frames;f>0 && s.status==='running';f-=3){
            const dt=Math.min(f,3)*1000/60;
            scene.update(window.clock+=dt,dt);
          }
          window.stepClock=false;
        }
        const pat=b.activePattern, seq=b.bombSequence, c=pat?.counter;
        const report={status:s.status,hp:p.hp,max:p.maxHp,time:s.time,stage:b.stage,remaining:b.hp/b.maxHp,
          damage:s.stats.damageTaken,parries:s.stats.bossParries,perfect:s.stats.perfectParries,rage:s.stats.rageCounters,
          dodges:s.stats.perfectDodges,defused:s.stats.bossBombsDefused,fail:s.stats.defeatSource,
          cast:pat?.type,breaches:s.stats.bossBreaches,secured:c?.secured?b.patternIndex:0,paused:scene.narrativePaused};
        if(s.status!=='running'||report.paused)return {report};
        if(s.levelupPending)return {report,level:true};
        const tap=[],move=[];
        const a=pilot.steer({...s,aim:{...s.aim}},plan,mem);
        let x=a.moveX||0,y=a.moveY||0,dash=a.dashPressed;
        const aimAt=(tx,ty,slack)=>{
          const dx=tx-p.x,dy=ty-p.y;
          x=Math.abs(dx)>slack?Math.sign(dx):0;y=Math.abs(dy)>slack?Math.sign(dy):0;
        };
        if(pat?.railExit){
          // Follow the marked side, then return to the teal lane.
          const {y:line,away,returned}=pat.railExit;
          const targetY=returned?line:line+away*178;
          y=Math.abs(targetY-p.y)>45?Math.sign(targetY-p.y):0;
          x=Math.abs(p.x-(b.x-250))>65?Math.sign(b.x-250-p.x):0;
          dash=false;
        }else if(c && plan.hero==='sword'){
          aimAt(c.x,c.y,plan.frames>12?48:30);
          dash=false;
        }else if(pat?.phase==='warning'&&pat.chargeIndex){
          x=-pat.directionY;y=pat.directionX;
          if(p.y<320&&y<0||p.y>760&&y>0){x=-x;y=-y}
          dash=pat.life<.38;
        }else if(pat?.phase==='warning'&&pat.geometry?.gapHalfAngle){
          const g=pat.geometry;
          const d=Math.max(265,Math.hypot(p.x-b.x,p.y-b.y));
          aimAt(b.x+d*Math.cos(g.gapAngle),b.y+d*Math.sin(g.gapAngle),30);
          dash=false;
        }
        if(plan.frames===20){
          if(s.time%5<.75)x=y=0;
          if(a.empPulsePressed||a.aegisWardPressed||a.stratosRunPressed||a.helixTempestPressed)mem.nextSkill=s.time+1.25;
        }
        // Respect the newly visible collision boundary. Keep a full step of
        // distance when the approach would end inside the boss.
        if(plan.hero!=='sword' && Math.hypot(b.x-p.x,b.y-p.y)<b.radius+p.radius+95){
          x=Math.sign(p.x-b.x); y=Math.sign(p.y-b.y); dash=true;
        }
        const counter=b.parryWindow||b.rageWarning;
        if(counter){
          if(counter.life<=(plan.frames>12?.5:.22))tap.push('Shift');
          dash=false;
          if(b.parryWindow)x=y=0;
        }
        if(dash&&p.dashCooldown<=0)tap.push('Space');
        for(const [action,key] of [['empPulse','q'],['aegisWard','e'],['stratosRun','f'],['helixTempest','r']]){
          if(a[action+'Pressed']&&!counter&&!seq)tap.push(key);
        }
        if(Math.abs(x)>.36)move.push(x>0?'d':'a');
        if(Math.abs(y)>.36)move.push(y>0?'s':'w');
        const target=seq?.phase==='armed'&&seq.bombs.find(z=>z.order===seq.expectedOrder);
        const cam=scene.cameras.main,rect=scene.game.canvas.getBoundingClientRect();
        const screen=cam.getWorldPoint(0,0), pt=target||b;
        const mouse={x:rect.left+(pt.x-screen.x)*cam.zoom*rect.width/scene.scale.width,
          y:rect.top+(pt.y-screen.y)*cam.zoom*rect.height/scene.scale.height};
        const shot=seq?.phase==='armed'?'bomb':counter?.life<=.24?'perfect':b.parryWindow?'parry':b.rageWarning?'rage':
          pat?.railExit?.returned?'return':pat?.phase==='warning'&&pat.life<pat.maxLife-.3?pat.type:c?.secured?'breach':b.weakness>.4?'open':'';
        return {report,move,tap,mouse,click:!!target,shot};
      },i===0);
      const {report,move,tap,mouse,shot}=record;
      if(report.status!=='running')break;
      if(report.paused){await page.locator('.narrative-copy + button').click({timeout:3000}); continue;}
      if(record.level){await page.keyboard.press('1'); continue;}
      if(report.cast)casts.add(report.cast);
      if(report.secured)secured.add(report.secured);
      if(shot&&!shots.has(shot)&&(!live||!['perfect','parry','rage','bomb'].includes(shot))){
        shots.add(shot);
        if(!live)await page.waitForTimeout(105);
        await page.screenshot({path:fileURLToPath(new URL(name+'-'+shot+'.jpg',out)),quality:89});
      }
      for(const k of prev)if(!move.includes(k))await page.keyboard.up(k);
      for(const k of move)if(!prev.includes(k)){await page.keyboard.down(k);keys++}
      prev=move;
      if(record.click){await page.mouse.click(mouse.x,mouse.y);clicks++;lastMouse=mouse;}
      else if(!lastMouse.x||Math.hypot(mouse.x-lastMouse.x,mouse.y-lastMouse.y)>9){
        await page.mouse.move(mouse.x,mouse.y);lastMouse=mouse;
      }
      for(const k of tap){
        if(k==='Shift'&&layout!=='desktop')await page.locator('.boss-parry-prompt').tap({timeout:1800});
        else await page.keyboard.press(k);
        keys++;
      }
    }
    const result={name,frames,clockMode,wallSeconds:(Date.now()-wallStart)/1000,...record.report,casts:[...casts],captured:secured.size,keys,clicks,
      fieldTime:entry.time,fieldDodges:entry.fieldDodges,bossTime:record.report.time-entry.time,taken:record.report.damage-entry.damage};
    console.log(name,result.status,result.bossTime.toFixed(1),result.parries,result.perfect,result.breaches,result.hp.toFixed(1),result.fail);
    results.push(result);await writeFile(new URL('runs.json',out),JSON.stringify({results,errors},null,2));
    await page.close();
    assert.notEqual(result.status,'running');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
