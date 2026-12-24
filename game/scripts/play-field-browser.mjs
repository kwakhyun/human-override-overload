import { fileURLToPath } from 'node:url';
import { installRelayReader } from './play-relay-record.mjs';

// Use the live React combat screen, scene input adapter and fixed simulation.
// "field" accelerates the clock between renders. "field-keys" uses Edge input
// with a controlled clock. "field-live" leaves the normal Phaser RAF running.
export async function playField(page, out, name, mode) {
  const relay = mode==='relay-run'||mode==='relay-live';
  const native = mode!=='field', live = mode==='field-live'||mode==='relay-live';
  if(relay)await page.evaluate(installRelayReader);
  const wallStart=Date.now();
  const shots=new Set();
  await page.evaluate(({native,live,relay})=>{
    const {scene,plan,mem,engine}=window;
    const s=scene.state;
    const run=window.run={frame:0,clock:0,events:{},min:s.player.hp,midStart:null,midTime:null,
      waves:[],techniques:new Set(),shots:new Set(),signals:{},checkpoints:[],beginChannel:null};
    const record=e=>{
      if(relay)window.relayQA.record(e);
      run.events[e.type]=(run.events[e.type]||0)+1;
      if(e.type==='loss')run.reason=e.reason||e.source;
      if(e.type==='missionSignal')run.signals[e.kind]=(run.signals[e.kind]||0)+1;
      if(e.type==='missionSignal' && e.rend)run.signals.rend=(run.signals.rend||0)+1;
      if(e.type==='objectiveCheckpoint')run.checkpoints.push([Math.round(s.time*10)/10,e.text]);
      if(e.type==='midBossEncounter')run.midStart=s.time;
      if(e.type==='midBossDefeated')run.midTime=s.time-run.midStart;
      if(e.type==='surgeStart')run.waves.push([e.wave,e.label,e.count]);
      if(e.type==='terrainTactic')run.techniques.add(e.kind);
    };
    const callbacks=scene.bridge.callbacks, original=callbacks.onEvent;
    callbacks.onEvent=e=>{record(e);original(e)};
    window.fieldStep=()=>{
      if(relay && s.phase==='boss'){
        // The pilot writes its suggested aim on a copy. Only the Edge
        // keyboard and pointer below can act on the real scene.
        const view={...s,aim:{...s.aim}};
        const a=window.pilot.steer(view,plan.legacyBoss?{...plan,tactics:false}:plan,mem);
        const click=Number.isFinite(a.bossMechanicClickX)&&Number.isFinite(a.bossMechanicClickY);
        return {...a,click,aimContact:click?{x:a.bossMechanicClickX,y:a.bossMechanicClickY}:a.aimContact||view.aim};
      }
      const mid=s.enemies.find(e=>e.isMidBoss&&!e.dead);
      const controls=window.fieldInput(native?{...s,aim:{...s.aim}}:s,mem);
      if(mid?.specialState==='windup' && mid.specialTimer<.34 && !s.player.dashCooldown)controls.dashPressed=true;
      return controls;
    };
    window.fieldReport=()=>{
      const m=s.expedition.midBoss, obj=s.expedition.mission;
      const op=obj?.keyOps, guard=obj?.vanguard, signal=obj?.relay;
      if(obj?.channel && run.beginChannel===null)run.beginChannel=s.time;
      const actionShot=guard?.rifleAngle!=null && !run.shots.has('crossfire')?'crossfire':
        op?.flash?.kind==='sync'?'discharge':op?.phase==='sync' && op.socket?.open && !op.socket.done?'opening':
        op?.phase==='sync' && op.socket?.life>1.1?'align':op?.phase==='carry'?'carry':
        op?.phase==='vault'&&op.socket && Math.hypot(op.socket.x-s.player.x,op.socket.y-s.player.y)<190?'vault':
        guard?.burst?.precise?'precision-intercept':guard?.burst?'intercept':guard?.linkTime>0?'handoff':
        guard?.incoming?'incoming':guard?.preview?'preview':guard?.choice?'route-choice':
        obj?.checkpoint===1 && !obj.route?'fork':
        signal?.shield>1.3?'isolate':signal?.inside?(obj.nodes.every(n=>n.complete)?'transmit':signal.blocked?'jam':'capture'):'';

      const g=s.enemies.find(e=>e.isMidBoss&&!e.dead);
      const status=!relay&&(s.expedition.awaitingBossEntry||s.phase==='boss')?'gate':s.status;
      const shot=relay&&(s.phase!=='swarm'||s.expedition.awaitingBossEntry)?window.relayQA.shot():
        g?.specialState==='windup'?'windup':g?.specialState==='stagger'?'stagger':
        g&&g.spawnDelay<=0?'guardian':actionShot|| (s.enemies.some(e=>e.fieldAim?.linked)?'volley':
        s.fieldReversal>0?'counter':s.terrain?.tactics?.notice?'terrain':
        s.surgeWarning?.startsIn>.38?'arrival':s.expedition.mission?.deposited===3?'channel':
        s.time>8 && s.enemies.length>5?'pack':'');
      if(shot)run.shots.add(shot);
      run.min=Math.min(run.min,s.player.hp);
      return {status,shot,region:s.regionId,time:s.time,mid:m?.definition.id,midCleared:m?.defeated,
        mission:obj?{signals:run.signals,checkpoints:run.checkpoints,route:obj.route,ark:obj.ark?.hp,charges:obj.ark?.charges,channel:obj.channel,at:run.beginChannel,
        progress:obj.progress,complete:obj.complete,order:op?.order,parries:op?.parries,precise:op?.precise}:undefined,
        at:run.midStart,midTime:run.midTime,hp:s.player.hp,max:s.player.maxHp,low:run.min,damage:s.stats.damageTaken,
        reason:run.reason,abilities:{...s.stats.activeAbilityCasts},level:s.player.level,kills:s.killedEnemies,dodges:s.stats.perfectDodges,
        reversals:s.stats.fieldReversals,counters:run.events.midBossCounter||0,breaks:run.events.midBossBroken||0,waves:run.waves,terrain:[...run.techniques],
        casts:run.events.midBossAttack||0,controls:run.frame};
    };
    window.stepClock=live;
    if(!native){
      scene.continueNarrative();
      window.chunk=()=>{
        for (let i=0;i<160 && s.status==='running' && !s.expedition.awaitingBossEntry;i++){
          if(s.levelupPending)window.pilot.selectReward(s);
          if(run.frame%plan.frames===0){
            const a=window.fieldStep();
            scene.setVirtualMovement(a.moveX||0,a.moveY||0);
            if(a.dashPressed)scene.queueDash();
            for(const id of ['empPulse','aegisWard','stratosRun','helixTempest'])if(a[id+'Pressed'])scene.queueActiveAbility(id);
            scene.captureInput();
          }
          engine.stepSwarm(s,scene.gameInput,1/60);engine.clearPressedInput(scene.gameInput);
          run.frame++;
          if(run.frame%8===0||s.expedition.awaitingBossEntry){
            for (const e of engine.drainSwarmEvents(s))record(e);
            const prev=run.shots.size;
            window.fieldReport();
            if(prev!==run.shots.size)break;
          }
        }
        scene.refreshHud();scene.view.syncCamera(s);scene.view.render(s,scene.governor.preset);
        return window.fieldReport();
      };
    }
  },{native,live,relay});
  let result,previous=[],lastMouse;
  let keys=0,clicks=0,dialogues=0,resuming=false;
  const interval=live?await page.evaluate(()=>plan.frames*1000/60):0;
  let nextInput=Date.now();
  const capture=async shot=>{
    if(!shot||shots.has(shot))return;
    shots.add(shot);
    if(relay)await page.evaluate(shot=>window.relayQA.capture(shot),shot);
    if(!live)await page.evaluate(()=>new Promise(resolve=>{
      scene.refreshHud();
      scene.game.events.once('postrender',()=>requestAnimationFrame(()=>resolve()));
    }));
    await page.screenshot({path:fileURLToPath(new URL(name+'-'+shot+'.jpg',out)),quality:86});
  };
  for(let i=0;i<(relay?5200:3300);i++){
    if(native&&live)await page.waitForTimeout(relay?Math.max(0,nextInput-Date.now()):interval);
    nextInput=Date.now()+interval;
    const {report,action}=await page.evaluate(({native,live,first,relay})=>{
      if(!native)return {report:window.chunk()};
      const s=scene.state;
      if(!live&&!first&&!scene.narrativePaused){
        window.stepClock=true;
        for(let f=plan.frames;f>0&&s.status==='running'&&!s.expedition.awaitingBossEntry&&(!relay||!scene.narrativePaused);f-=3){
          const dt=Math.min(f,3)*1000/60;
          scene.update(run.clock+=dt,dt);
        }
        window.stepClock=false;
      }
      const report=window.fieldReport();
      if(relay&&scene.narrativePaused)return {report,action:'dialogue'};
      if(report.status!=='running')return {report};
      if(relay&&s.expedition.awaitingBossEntry)return {report,action:'transition'};
      if(scene.narrativePaused)return {report,action:'dialogue'};
      if(s.levelupPending)return {report,action:'reward'};
      const a=window.fieldStep(),move=[],tap=[];
      if(relay&&s.phase==='boss'&&a.parryPressed)tap.push('Shift');
      if(Math.abs(a.moveX)>.36)move.push(a.moveX>0?'d':'a');
      if(Math.abs(a.moveY)>.36)move.push(a.moveY>0?'s':'w');
      for(const [id,key] of [['dash','Space'],['empPulse','q'],['aegisWard','e'],['stratosRun','f'],['helixTempest','r']]){
        if(a[id+'Pressed'])tap.push(key);
      }
      const p=s.player,enemy=a.aimContact||s.enemies.filter(e=>!e.dead&&e.spawnDelay<=0)
        .sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
      const cam=scene.cameras.main,rect=scene.game.canvas.getBoundingClientRect(),origin=cam.getWorldPoint(0,0);
      let mouse=null;
      if(enemy)mouse={x:Math.min(rect.right-3,Math.max(rect.x+3,rect.x+(enemy.x-origin.x)*cam.zoom*rect.width/scene.scale.width)),
        y:Math.min(rect.bottom-3,Math.max(rect.y+3,rect.y+(enemy.y-origin.y)*cam.zoom*rect.height/scene.scale.height))};
      run.frame++;
      return {report,action:{move,tap,mouse,click:a.click}};
    },{native,live,first:i===0||resuming,relay});
    result=report;
    resuming=false;
    if(relay&&(!live||typeof action!=='object'))await capture(report.shot);
    if(relay&&(action==='dialogue'||action==='transition'||report.status!=='running')){
      for(const k of previous)await page.keyboard.up(k);
      previous=[];lastMouse=null;
      if(action==='transition'){
        // React's bossAutoTransition handler owns asset loading and entry.
        await page.waitForFunction(()=>!scene.state.expedition.awaitingBossEntry||scene.narrativePaused,null,{timeout:45000});
        resuming=true;continue;
      }
    }
    if(report.status!=='running'&&action!=='dialogue')break;
    if(action==='dialogue'){
      // The first transmission may auto-close while React mounts the arena.
      await page.waitForFunction(()=>!scene.narrativePaused||document.querySelector('.narrative-copy + button'),null,{timeout:7500});
      const next=page.locator('.narrative-copy + button');
      if(await next.isVisible()){await next.click({timeout:5000});dialogues++;}
      resuming=relay;
      continue;
    }
    if(action==='reward'){await page.keyboard.press('1'); continue}
    if(!relay)await capture(report.shot);
    if(!native)continue;
    const {move,tap,mouse}=action;
    for(const k of previous)if(!move.includes(k))await page.keyboard.up(k);
    for(const k of move)if(!previous.includes(k)){await page.keyboard.down(k);keys++;}
    previous=move;
    if(mouse&&action.click){
      await page.mouse.click(mouse.x,mouse.y);lastMouse=mouse;clicks++;
    }else if(mouse&&(!lastMouse||Math.hypot(mouse.x-lastMouse.x,mouse.y-lastMouse.y)>12)){
      await page.mouse.move(mouse.x,mouse.y);lastMouse=mouse;
    }
    for(const k of tap){
      if(k==='Shift'&&relay&&!live&&await page.evaluate(()=>plan.touch)){
        const prompt=page.locator('.boss-parry-prompt');
        if(await prompt.isVisible()){await prompt.tap({timeout:2000});keys++;}
      }else {await page.keyboard.press(k);keys++;}
    }
    if(relay&&live)await capture(report.shot);
  }
  if(relay)return {name,mode,clockMode:mode,...result,shots:[...shots],keys,clicks,dialogues,
    wallSeconds:(Date.now()-wallStart)/1000,...await page.evaluate(()=>window.relayQA.result())};
  return {name,mode,...result,shots:[...shots]};
}
