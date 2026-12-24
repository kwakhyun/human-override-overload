// Verify the shipped Phaser scene. Advance the scene clock in short batches
// to capture authored poses without assigning frames or mutating actor state.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { launchQaBrowser } from './qa-browser.mjs';

const root=process.env.BALANCE_URL || 'http://127.0.0.1:4181/';
const out=new URL('../qa/action-crew/',import.meta.url);
await mkdir(out,{recursive:true});
const browser=await launchQaBrowser();
const errors=[],results=[];
const kits=['aegis','sword','mika','vesper','nox'];
const roster=process.argv.length>2 ? process.argv.slice(2) : [...kits,...kits.map(k=>k+'-low')];
try {
  for (const label of roster) {
    const [name,device] = label.split('-');
    const sword=name==='sword', low=device==='low';
    const context=await browser.newContext({viewport:low ? {width:390,height:844}:{width:1280,height:720},hasTouch:low});
    if(context.routeWebSocket)await context.routeWebSocket(/.*/,()=>{});
    const page=await context.newPage();
    page.on('pageerror',e=>{errors.push(String(e));console.error(e.message)});
    page.on('response',r=>{if (r.status()>=400&&r.url().includes('/assets/'))errors.push(r.url())});
    await page.goto(root);
    await page.evaluate(async ({name,sword,low})=>{
      document.getElementById('root')?.remove();
      document.querySelectorAll('style,link[rel=stylesheet]').forEach(el=>el.remove());
      document.body.style.cssText='margin:0;width:100vw;height:100vh;overflow:hidden';
      const box=document.createElement('div');
      box.style.cssText='width:100vw;height:100vh';
      document.body.append(box);
      const mod=await import('/src/phaser/createOverloadGame.ts');
      const lead=sword?'aegis':name;
      window.events=[];
      window.ctrl=mod.createOverloadGame(box,{
        onHud(){},onFinish(){},onEvent(e){window.events.push(e.type)},
        onReady(){
          const scene=window.scene=window.ctrl.game.scene.getScene('OverloadBattle');
          window.tick=scene.update.bind(scene);
          scene.sys.sceneUpdate=()=>{};
          window.clock=0;
        }
      },{regionId:'ark-transit',characterId:lead,mainWeaponId:sword?'beam-sword':'pulse-rifle',
        partyCharacterIds:[lead,'yuna'],yunaUnlocked:true,mikaUnlocked:true,noxUnlocked:true,vesperUnlocked:true,
        characterSkillRanks:{aegis:3,yuna:3,mika:3,vesper:3,nox:3},screenShakeEnabled:false,
        qualityPreference:low?'performance':'balanced'});
    },{name,sword,low});
    await page.waitForFunction(()=>!!window.tick,null,{timeout:30000});
    const capture=async (mode)=>{
      const result=await page.evaluate(async mode=>{
        const {ctrl,scene,tick}=window;
        const s=scene.state, v=scene.view;
        if(mode==='dash'){ctrl.setMovement(-1,0); ctrl.dash()}
        if(mode==='cast'){ctrl.setMovement(0,0); ctrl.activateAbility('empPulse')}
        if(mode==='tag')ctrl.tag();
        let pose,ok=false;
        for(let n=0;n<360;n++){
          if(scene.narrativePaused)ctrl.continueStory();
          if(s.levelupPending)ctrl.chooseReward(s.rewardOptions[0].id);
          tick(window.clock+=1000/60,1000/60);
          pose=v.crewPose;
          ok=mode==='attack'?s.time>.50 && pose?.firing && pose.column===2:
            mode==='dash'?pose?.dash && v.playerGhosts.some(g=>g.visible):
            mode==='cast'?pose?.casting && pose.column===2:
            s.player.characterId==='yuna' && !pose;
          if(ok)break;
        }
        // Present the final state after Phaser's initial camera fade, including
        // the portrait WebGL compositor which can lag a canvas frame.
        await new Promise(resolve=>scene.game.events.once('postrender',()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const player=v.player;
        if(mode!=='tag' && pose && !String(player.frame.name).endsWith(':'+pose.row+':'+pose.column)) {
          throw Error('Renderer advanced during capture');
        }
        const raw=player.texture.getSourceImage();
        const pixel=scene.cameras.main;
        const point=scene.cameras.main.getWorldPoint(0,0);
        return {mode,ok:!!ok,kit:pose?.kit,texture:player.texture.key,frame:player.frame.name,
          dims:[raw.width,raw.height],flip:player.flipX,rotation:player.rotation,
          origin:pose?.muzzle,ghosts:v.playerGhosts.filter(g=>g.visible).length,
          x:(player.x-point.x)*pixel.zoom,y:(player.y-point.y)*pixel.zoom,
          events:[...new Set(window.events)]};
      },mode);
      const file=fileURLToPath(new URL(label+'-'+mode+'.png',out));
      await page.waitForTimeout(100);
      await page.screenshot({path:file});
      console.log(label,mode,result.ok,result.frame,result.dims.join('x'));
      if(!result.ok) console.error(result);
      assert.ok(result.ok,label+' '+mode);
      assert.equal(result.rotation,0);
      assert.equal(result.dims[0]*6,result.dims[1]*4);
      if(low)assert.equal(result.dims[0],384);
      if(mode==='tag')assert.ok(result.texture.includes('yuna'));
      else assert.equal(result.kit,name);
      if(mode==='cast')assert.ok(result.events.includes('manualAbilityActivated'));
      if(mode==='dash')assert.ok(result.ghosts>0 && (!low||result.ghosts===1));
      results.push({label,...result});
    };
    await page.mouse.move(low?360:1000,low?430:360);
    for(const mode of ['attack','dash','cast','tag'])await capture(mode);
    await context.close();
  }
  assert.deepEqual(errors,[]);
}finally {
  await writeFile(new URL('captures.json',out),JSON.stringify({results,errors},null,2));
  await browser.close();
}
