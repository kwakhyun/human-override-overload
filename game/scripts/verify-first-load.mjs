// Usage: node scripts/verify-first-load.mjs <baseline URL> <candidate URL>
import { launchQaBrowser } from './qa-browser.mjs';
import assert from 'node:assert/strict';
const browser=await launchQaBrowser();
const urls=process.argv.slice(2);
if (!urls.length) urls.push('http://127.0.0.1:4175/');
try {
 for (const mobile of [true,false]) {
  const samples=urls.map(()=>[]);
  for (let run=0;run<3;run++) for(let i=0;i<urls.length;i++){
   const index=(i+run)%urls.length;
   const ctx=await browser.newContext({isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1440,height:900}});
   const page=await ctx.newPage();
   const cdp=await ctx.newCDPSession(page);
   await cdp.send('Network.enable');
   await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
   await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:mobile?90:30,downloadThroughput:mobile?500000:2500000,uploadThroughput:500000});
   await page.goto(urls[index],{waitUntil:'commit'});
   const button=page.locator('.intro-start');
   await button.waitFor();
   await button.click({trial:true});
   const result=await page.evaluate(async()=>{
     const ready=Math.round(performance.now());
     const panel = document.querySelector('.intro-minimal-content');
     const art = document.querySelector('.intro-key-art').decode();
     await Promise.all(panel.getAnimations().map(animation => animation.finished));
     const visible = Math.round(performance.now());
     await art;
     await new Promise(requestAnimationFrame);
     const scripts=performance.getEntriesByType('resource').filter(x=>x.name.endsWith('.js'));
     return {ready,visible,painted:Math.round(performance.now()),jsKiB:Math.round(scripts.reduce((n,x)=>n+x.decodedBodySize,0)/1024),
      engine:scripts.some(x=>x.name.includes('phaser-vendor'))};
   });
   samples[index].push(result);
   console.log(mobile?'phone':'desktop',index,run,JSON.stringify(result));
   await ctx.close();
  }
  for(const group of samples)console.log('median ready/visible/painted/jsKiB',...['ready','visible','painted','jsKiB'].map(k=>group.map(s=>s[k]).sort((a,b)=>a-b)[1]));
  assert.ok(samples.at(-1).every(s=>!s.engine),'Title should not load Phaser');
 }
} finally {await browser.close()}
