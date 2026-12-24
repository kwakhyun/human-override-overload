// Exercise real pointer, key and touch handlers. In the deterministic run
// only the browser clock is stepped. All combat commands use public controls.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launchQaBrowser } from "./qa-browser.mjs";
import { DEFENSE_STAGES } from "../src/defense/content.js";
import { defenseCommand } from "./defense-readiness.mjs";
const out=new URL("../qa/defense-fronts/",import.meta.url);
await mkdir(out,{recursive:true});
const browser=await launchQaBrowser();
const selected=process.argv.slice(2);
const errors=[],results=[];
try{
 for(const [layout,width,height,slot] of [
   ["desktop",1366,768,0],["phone",375,667,0],["portrait",390,844,1],["landscape",844,390,2],
   ["small",360,640,0],["wide",1920,1080,0],["tiny",320,568,0],["flat",568,320,2],["short",640,360,1],
 ]){
  if(selected.length && !selected.includes(layout))continue;
  const touch=height>width||height<480;
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch});
  if(ctx.routeWebSocket)await ctx.routeWebSocket(/.*/,()=>{});
  for(const [path,patch] of [
    ["main.jsx",src=>src.split("applyArtcraftTheme();")[0]+
      'applyArtcraftTheme(); const app=createRoot(document.getElementById("root")); window.mount=(component,props)=>app.render(React.createElement(component,props));'],
    ["App.jsx",src=>src+'\nwindow.views={DefenseArenaScreen, DefenseResultScreen, DefenseStageSelectScreen};'],
    ["phaser/scenes/DefenseScene.ts",src=>src.replace("this.state = createDefenseState(","window.battle=this; this.state = createDefenseState(").replace("update(_time, deltaMs) {","update(_time, deltaMs) { if (!window.tick)deltaMs=0;")],
  ])await ctx.route("**/src/"+path+"*",async route=>{
    const res=await route.fetch();
    await route.fulfill({response:res,body:patch(await res.text())});
  });
  const page=await ctx.newPage();
  page.on("pageerror",error=>{errors.push(error.message);console.error(error.message.slice(0,140))});
  page.on("response",r=>{if(r.status()>=400){errors.push(r.status()+" "+r.url());console.error(errors.at(-1));}});
  page.setDefaultTimeout(45000);
  await page.goto(process.env.BALANCE_URL||"http://127.0.0.1:4181");
  await page.waitForFunction(()=>window.views && window.mount);
  const stage=DEFENSE_STAGES[slot];
  const shot=async id=>{
    await page.waitForTimeout(120);
    await page.screenshot({path:fileURLToPath(new URL(layout+"-"+id+".jpg",out)),quality:86});
  };
  const tap=async selector=>touch?page.locator(selector).tap():page.locator(selector).click();
  await page.evaluate(({stages,stage})=>{
    const noop=()=>{};
    window.stage=stage;
    window.mount(window.views.DefenseStageSelectScreen,{stages,campaign:{completedDefenseStageIds:stages.slice(0,stage.order-1).map(s=>s.id),unlockedDefenseStageIds:stages.slice(0,stage.order).map(s=>s.id)},assets:{},onBack:noop,
      onSelect:(stageId,doctrineId)=>window.mount(window.views.DefenseArenaScreen,{stageId,doctrineId,sfx:{play:noop},showTutorial:true,onTutorialComplete:noop,onBase:noop,onFinish:result=>{window.outcome=result;window.mount(window.views.DefenseResultScreen,{result,stage,rewards:stage.rewards.firstClear,onRetry:noop,onBase:noop});}})});
  },{stages:DEFENSE_STAGES,stage});
  await shot("stages");
  if(touch)await page.locator(".defense-stage-card").nth(slot).tap();
  else await page.locator(".defense-stage-card").nth(slot).click();
  await page.waitForFunction(()=>window.battle?.view);
  await shot("guide");
  await page.keyboard.press("1");
  assert.equal(await page.evaluate(()=>battle.state.towers.length),0);
  if(touch)await tap(".defense-guide-skip");
  else await page.keyboard.press("Escape");
  await page.waitForSelector(".defense-guide-overlay",{state:"hidden"});
  await shot("ready");
  if(touch){
    const button=page.locator("[data-defense-tower=skyfireBattery]");
    const b=await button.boundingBox();
    const cd=await ctx.newCDPSession(page);
    await cd.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
    await page.waitForFunction(()=>battle.view.preview==="skyfireBattery",null,{timeout:3500});
    await shot("range");
    await cd.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await page.waitForTimeout(100);
    assert.deepEqual(await page.evaluate(()=>[battle.view.preview,battle.state.towers.length]),[null,0]);
    await cd.detach();
  }
  const clickPoint=async (x,y)=>{
    const spot=await page.evaluate(({x,y})=>{
      const rectangle=battle.game.canvas.getBoundingClientRect();
      const pos=battle.view.toDisplay(x,y);
      return {x:rectangle.x+rectangle.width*pos.x/battle.scale.width,y:rectangle.y+rectangle.height*pos.y/battle.scale.height};
    },{x,y});
    if(touch)await page.touchscreen.tap(spot.x,spot.y);else await page.mouse.click(spot.x,spot.y);
  };
  const pad=async id=>{
    const n=await page.evaluate(id=>battle.state.nodes.find(n=>n.id===id),id);
    if(await page.evaluate(()=>battle.state.selectedNodeId)!==id)await clickPoint(n.x,n.y);
    assert.equal(await page.evaluate(()=>battle.state.selectedNodeId),id);
  };
  await tap("[data-defense-tower=pulseSentry]");
  const first=await page.evaluate(()=>battle.state.towers[0]?.nodeId);
  assert.ok(first);
  if(touch){
    await tap(".hd-pad-index");
    await shot("pads");
    const targets=await page.locator("[data-pad]").evaluateAll(all=>all.map(el=>{
      const b=el.getBoundingClientRect();
      return b.height>=44&&b.width>=44&&b.bottom<=innerHeight&&b.top>=0&&b.left>=0&&b.right<=innerWidth;
    }));
    assert.equal(targets.length,12);
    assert.ok(targets.every(Boolean));
    await tap("[data-pad="+first+"]");
    assert.equal(await page.evaluate(()=>battle.state.selectedNodeId),first);
    await tap(".hd-upgrades button:first-child");
    assert.equal(await page.evaluate(()=>battle.state.towers[0].targetPriority),"strong");
  }
  if(layout==="portrait"){
    await page.evaluate(()=>{window.previousState=battle.state;});
    await page.setViewportSize({width:height,height:width});
    await page.waitForFunction(()=>battle.scale.width===1280);
    await shot("rotated");
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>battle.scale.width===720);
    await page.waitForTimeout(250);
    assert.ok(await page.evaluate(()=>battle.state===window.previousState && battle.state.towers.length===1));
  }
  const clipped=await page.evaluate(()=>[...document.querySelectorAll(".hd-dock button, .hd-top button")]
    .filter(el=>{const b=el.getBoundingClientRect();return b.right>innerWidth+1||b.bottom>innerHeight+1||b.left<-1||b.top<-1;}).map(b=>b.textContent));
  assert.deepEqual(clipped,[]);
  await pad(first);await shot("management");
  await tap("[data-hd-upgrade]");await shot("specialization");
  await tap(".hd-branches button:first-child");await tap("[data-hd-sell]");await tap("[data-hd-sell]");
  assert.equal(await page.evaluate(()=>battle.state.towers.length),0);
  if(selected.includes("screens")||["small","wide","tiny","flat","short"].includes(layout)){
    if(touch){
      await tap("[data-defense-tower=pulseSentry]");
      await tap("[data-defense-wave]");
      await tap(".hd-pad-index");
      await page.evaluate(()=>window.dispatchEvent(new Event("blur")));
      await tap(".hd-pad-picker header button");
      await page.waitForTimeout(100);
      assert.equal(await page.evaluate(()=>battle.simulationSpeed),0);
      await shot("paused");
      await tap("[data-defense-wave]");
      assert.equal(await page.evaluate(()=>battle.simulationSpeed),1);
    }
    await page.evaluate(()=>window.mount(window.views.DefenseResultScreen,{
      result:{status:"victory",rank:"A",score:92440,kills:125,waves:stage.waveCounts.length,interrupts:3,earlyCallCredits:144,coreHp:stage.baseHp,maxCoreHp:stage.baseHp,laneLeaks:[0,0,2],ace:{name:"펄스 포탑",pad:"03",kills:62}},
      stage,rewards:stage.rewards.firstClear,onRetry:()=>{},onBase:()=>{}
    }));
    await shot("sample-result");await ctx.close();continue;
  }
  const snaps=new Set();
  const snap=async id=>{if(!snaps.has(id)){snaps.add(id);await shot(id)}};
  let actions=0;
  for(let iter=0;iter<1050;iter++){
    const s=await page.evaluate(()=>window.outcome?null:battle.state);
    if(!s)break;
    if(s.phase==="wave" && s.enemies.length>=5)await snap("field");
    if(s.choices.length)await snap("choices");
    if(s.enemies.some(e=>e.cast))await snap("lock");
    if(s.enemies.some(e=>e.role==="siegeWalker"&&e.pathProgress>.2))await snap("siege");
    const action=defenseCommand(s,{style:1});
    if(action){
      actions++;
      if(action.pad)await pad(action.pad);
      if(action.key==="start")await tap("[data-defense-wave]");
      if(action.key==="protocol"){
        if(touch)await page.evaluate(()=>window.dispatchEvent(new Event("blur")));
        await tap("[data-protocol="+action.id+"]");
        if(touch){
          assert.equal(await page.evaluate(()=>battle.simulationSpeed),0);
          await tap(".hd-speed button:nth-child(2)");
        }
      }
      if(action.key==="build")await tap("[data-defense-tower="+action.id+"]");
      if(action.key==="upgrade")await tap("[data-hd-upgrade]");
      if(action.key==="spec"){
        const option=page.locator(".hd-branches button").nth(action.index);
        if(touch)await option.tap();else await option.click();
      }
      if(action.key==="focus")await clickPoint(action.x,action.y);
      if(["empSweep","orbitalStrike","emergencyRepair"].includes(action.key)){
        await tap("[data-order="+action.key+"]");
        if(action.key==="orbitalStrike"){
          await snap("strike");
          await clickPoint(action.x,action.y);
          assert.ok(!await page.evaluate(()=>battle.aiming));
        }
      }
    }
    await page.evaluate(ms=>{
      window.tick=true;
      for(let i=0;i<ms && !battle.state.finished;i+=50)battle.update(0,50);
      battle.publishHud();
      window.tick=false;
    },!s.waveIndex && s.readyToStart?0:550);
  }
  await shot("result");
  const result=await page.evaluate(()=>window.outcome);
  results.push({layout,actions,result});
  console.log(layout,actions,result?.status,result?.rank,result?.kills,result?.interrupts);
  await writeFile(new URL("results-"+layout+".json",out),JSON.stringify({errors,results},null,2));
  assert.equal(result?.status,"victory");
  await ctx.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
