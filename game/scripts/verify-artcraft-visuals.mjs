// Focused rendering evidence: real casts and isolated route/boss views. No production QA hooks.
import assert from 'node:assert/strict';
import { launchQaBrowser } from './qa-browser.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const base = process.env.ARTCRAFT_QA_URL || 'http://127.0.0.1:4174';
const out = new URL('../qa/artcraft-visuals/', import.meta.url);
await mkdir(out, {recursive:true});
const regions = ['wrong-engine-core','glass-dune','abyssal-archive','neon-foundry','storm-spire','gene-vault','eclipse-relay','ark-transit','sovereign-throne'];
const browser = await launchQaBrowser();
const errors=[], evidence=[];
const shot = (page,name) => page.screenshot({path:fileURLToPath(new URL(name+'.png',out))});
async function pageFor(mobile=false) {
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400&&r.url().includes('/assets/'))errors.push(r.status()+' '+r.url());});
  return page;
}
async function mount(page,regionId,characterId='aegis',weapon='pulse-rifle',performance=false, expectedLoaded=2) {
  await page.goto(base+'/');
  await page.evaluate(async options=>{
    document.querySelector('#root')?.remove(); document.querySelectorAll('style,link[rel=stylesheet]').forEach(e=>e.remove());
    document.body.style.cssText='margin:0;width:100vw;height:100vh;overflow:hidden;background:#091018';
    const host=document.createElement('div'); host.style.cssText='width:100vw;height:100vh';document.body.append(host);
    const {createOverloadGame}=await import('/src/phaser/createOverloadGame.ts'); window.ready=false;
    window.audit=createOverloadGame(host,{onHud(){},onFinish(){},onReady(){window.ready=true},onEvent(e){if(e.type==='scenario')setTimeout(()=>window.audit?.continueStory(),0)}},
      {...options,partyCharacterIds:[options.characterId],mikaUnlocked:true,vesperUnlocked:true,noxUnlocked:true,characterSkillRanks:{aegis:3,mika:3,vesper:3,nox:3},screenShakeEnabled:false,qualityPreference:options.performance?'performance':'balanced'});
  },{regionId,characterId,mainWeaponId:weapon,performance});
  await page.waitForFunction(()=>window.ready,{timeout:60000});
  await page.evaluate(()=>{for(let i=0;i<14;i++)window.audit.continueStory();});
  await page.waitForFunction(expected=>{const t=window.audit.game.scene.getScene('OverloadBattle').view?.terrain3D;return t?.snapshot().active&&t.snapshot().artcraft?.loaded===expected;},expectedLoaded,{timeout:20000});
}
async function sample(page) {
  return page.evaluate(()=>{const s=window.audit.game.scene.getScene('OverloadBattle');return {region:s.regionId,phase:s.state.phase,profile:s.assetProfile,terrain:s.view.terrain3D?.snapshot(),textures:s.textures.getTextureKeys().filter(k=>k.includes('artcraft')),retiredTextures:s.textures.getTextureKeys().filter(k=>/manual-ability-pixel|aegis-ward-hd|emp-pulse-hd|sword-skill-pixel|sword-manual|mika-ability-pixel|vesper-ability-hd|nox-ability-hd/.test(k))};});
}
try {
 const page=await pageFor();
 await page.goto(base+'/tools/artcraft-visual-review.html');
 await page.waitForFunction(()=>document.querySelectorAll('.materials img').length===9&&[...document.querySelectorAll('img')].every(img=>img.naturalWidth>0));
 assert.equal(await page.locator('.effects article').count(),7);await page.getByRole('button',{name:'애니메이션 멈춤'}).click();await shot(page,'visual-gallery');
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await shot(page,'visual-gallery-portrait');await page.setViewportSize({width:1440,height:900});
 evidence.push({gallery:{sheets:7,materials:9,plates:3,portraitOverflow:false}});
 for(const region of regions) {
  await mount(page,region);
  await page.waitForTimeout(250);const route=await sample(page);assert.equal(route.retiredTextures.length,0);await shot(page,'route-'+region);
  await page.evaluate(()=>{const s=window.audit.game.scene.getScene('OverloadBattle');// Posed scene transition for visual QA only; no campaign completion claim.
const state=s.state;state.enemies.length=0;state.spawnedEnemies=state.enemyBudget;state.killedEnemies=state.enemyBudget;Object.assign(state.expedition,{reachedGate:true,awaitingBossEntry:true,progress:1});if(state.expedition.midBoss)state.expedition.midBoss.defeated=true;if(state.expedition.mission)Object.assign(state.expedition.mission,{complete:true,failed:false});window.audit.enterBossRoom();for(let i=0;i<14;i++)window.audit.continueStory();});
  await page.waitForFunction(()=>window.audit.game.scene.getScene('OverloadBattle').state.phase==='boss',{timeout:30000});
  await page.waitForTimeout(250);const boss=await sample(page);assert.match(boss.terrain.kind,/-boss$/);await shot(page,'boss-'+region);
  evidence.push({region,route,boss});console.log('route + boss '+region+' loaded ArtCraft floor and metal');
 }
 for(const [character,weapon] of [['aegis','pulse-rifle'],['aegis','beam-sword'],['mika','pulse-rifle'],['vesper','pulse-rifle'],['nox','pulse-rifle']]) {
  await mount(page,'neon-foundry',character,weapon);
  const cast=await page.evaluate(()=>['empPulse','aegisWard','stratosRun','helixTempest'].map(key=>({key,queued:window.audit.activateAbility(key)})));
  await page.waitForTimeout(260);
  const effects=await page.evaluate(()=>{const s=window.audit.game.scene.getScene('OverloadBattle');window.audit.setSuspended(true);const visible=[];const visit=x=>{if(!x.visible)return;if(x.texture?.key?.includes('artcraft'))visible.push({texture:x.texture.key,frame:x.frame.name,alpha:x.alpha,width:x.displayWidth,height:x.displayHeight});if(Array.isArray(x.list))x.list.forEach(visit)};s.children.list.forEach(visit);return {cooldowns:s.state.manualAbilities,visible};});
  assert.ok(Object.values(effects.cooldowns).every(v=>v.cooldown>0),character+' all four real skills cast');
  assert.ok(effects.visible.length>0,character+' ArtCraft effect visible');
  const runtime=await sample(page);assert.equal(runtime.retiredTextures.length,0);
  await shot(page,'skills-'+character+'-'+weapon);evidence.push({character,weapon,cast,effects,runtime});
  if(character==='aegis'&&weapon==='pulse-rifle'){await page.evaluate(()=>window.audit.setSuspended(false));await page.waitForTimeout(1300);const sustain=await page.evaluate(()=>{const s=window.audit.game.scene.getScene('OverloadBattle');window.audit.setSuspended(true);return s.view.manualAbilitySprites.filter(x=>x.visible).map(x=>({frame:String(x.frame.name),texture:x.texture.key}));});assert.ok(sustain.length>0);await shot(page,'aegis-sustained');evidence.push({sustain});}console.log('actual cast '+character+' '+weapon+' '+effects.visible.length+' ArtCraft sprites');
 }
 const fallback=await pageFor();await fallback.route('**/artcraft/environments/transit-deck.png',route=>route.abort('failed'));await mount(fallback,'wrong-engine-core','aegis','pulse-rifle',false,1);const failedMaterial=await sample(fallback);assert.equal(failedMaterial.terrain.artcraft.failed,1);assert.equal(failedMaterial.terrain.active,true);await shot(fallback,'procedural-fallback');evidence.push({failedMaterial});await fallback.close();
 const mobile=await pageFor(true);await mount(mobile,'gene-vault','mika','pulse-rifle',true);await shot(mobile,'portrait-performance');
 const low=await sample(mobile);assert.equal(low.profile,'performance');evidence.push({mobile:low});
 const textureSizes=await mobile.evaluate(()=>{const s=window.audit.game.scene.getScene('OverloadBattle');return s.textures.getTextureKeys().filter(k=>k.includes('artcraft')).map(k=>{const img=s.textures.get(k).getSourceImage();return {key:k,width:img.width,height:img.height,src:img.src.startsWith('blob:')?'blob:decoded-image':img.src};})});
 assert.ok(textureSizes.every(t=>t.width===(t.key.includes('impact')?512:1024)&&t.height===(t.key.includes('impact')?128:512)));const combatRequests=await mobile.evaluate(()=>performance.getEntriesByType('resource').map(r=>r.name).filter(name=>name.includes('/artcraft/combat/')));assert.ok(combatRequests.length>=2&&combatRequests.every(url=>url.includes('/performance/')));evidence.push({textureSizes,combatRequests});
 await mobile.setViewportSize({width:844,height:390});await mobile.waitForTimeout(250);await shot(mobile,'landscape-performance');
 // WEBGL_lose_context exercises the existing background-only restore path.
 const restoration=await page.evaluate(async()=>{const s=window.audit.game.scene.getScene('OverloadBattle');window.audit.setSuspended(false);const t=s.view.terrain3D;const ext=t.renderer.getContext().getExtension('WEBGL_lose_context');if(!ext)return {supported:false};ext.loseContext();await new Promise(r=>setTimeout(r,120));const lost=!t.available;ext.restoreContext();return {supported:true,lost};});
 if(restoration.supported){assert.equal(restoration.lost,true);await page.waitForFunction(()=>window.audit.game.scene.getScene('OverloadBattle').view.terrain3D.available);await page.waitForTimeout(150);assert.equal((await sample(page)).terrain.artcraft.loaded,2);}evidence.push({restoration});
 await page.evaluate(()=>window.audit.destroy());await page.waitForTimeout(100);assert.equal(await page.locator('canvas').count(),0,'renderer canvases disposed');
 assert.deepEqual(errors,[]);await writeFile(new URL('evidence.json',out),JSON.stringify({errors,evidence},null,2));console.log('ArtCraft scenes, casts, profiles, restore and disposal passed');
} catch(error) {
 for(const [i,page] of browser.contexts().flatMap(c=>c.pages()).entries())await shot(page,'failure-'+i).catch(()=>{});
 await writeFile(new URL('failure.json',out),JSON.stringify({error:String(error),stack:error.stack,errors,evidence},null,2));throw error;
} finally {await browser.close();}
