// Shared by the batch runner and the browser test. Steering is sampled at 7.5 Hz.
// No writes to the battlefield except through the input, level and boss APIs.
import { setSwarmAim, chooseLevelReward, isManualAbilityUnlocked, createSwarmInput } from '../src/swarm/engine.js';
import { terminalQaInput, seededRandom } from './simulate-terminal-campaign.mjs';
import { getCampaignRegions } from '../src/game/content/campaign.js';
import { getCharacterSkillRanks } from '../src/game/content/characterSkills.js';
import { createCampaignSlot, createEmptyCampaign, getCampaignCombatBonuses, completeRegion, completeOuterSectorBriefing, purchaseCampaignUpgrade } from '../src/game/save/campaignSave.js';
import { SIGNAL_TEAMS, createSignalLaunch } from '../src/operations/signalRun.js';
import { incomingShot } from '../src/swarm/shotThreat.js';

export const builds = ['aegis','mika','vesper','nox','yuna','sword'];
export const regions = getCampaignRegions().map(r=>r.id);
const keys = ['empPulse','aegisWard','stratosRun','helixTempest'];
const distance = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const pilotId = id => id === 'sword' ? 'aegis' : id;
const campaigns = new Map();
function stockCampaign(sword) {
  if(campaigns.has(sword)) return campaigns.get(sword);
  let save = createCampaignSlot(createEmptyCampaign(),'slot-1');
  const levels = regions.map(regionId=>{
    const result = { combatBonuses:getCampaignCombatBonuses(save,'slot-1'), rank:getCharacterSkillRanks(save.slots[0].progression).aegis };
    save=completeRegion(save,'slot-1',regionId,{status:'victory',runId:regionId});
    if (!save.slots[0].completedRegionIds.includes(regionId)) throw new Error('Blocked campaign progression at '+regionId);
    if(regionId==='abyssal-archive') save=completeOuterSectorBriefing(save,'slot-1');
    for(let pass=0;pass<6;pass++){
      let bought=false;
      for(const line of ['aegis-skill-link','mika-skill-link','hana-combat-forecast','hana-adaptive-learning',
        'hana-threat-cartography',sword?'ilya-sword-resonator':'ilya-rifle-emitter','ilya-accelerator-coil',
        'ilya-reactive-plating','ilya-nanite-injector',sword?'ilya-rifle-emitter':'ilya-sword-resonator']){
        const purchase = purchaseCampaignUpgrade(save,'slot-1',line);
        if(purchase.ok){ save=purchase.campaign; bought=true; }
      }
      if(!bought)break;
    }
    return result;
  });
  campaigns.set(sword,levels);
  return levels;
}
export function launchFor({hero,stage,seed,swap,branch},history=[]){
  const characterId = pilotId(hero);
  let options;
  if(stage){
    // Identical skill access per stage isolates kit differences including pre-recruitment comparisons.
    const {rank,combatBonuses} = stockCampaign(hero==='sword')[stage-1];
    const reserve = swap || (characterId==='aegis'?'mika':'aegis');
    options={regionId:regions[stage-1],characterId,mainWeaponId:hero==='sword'?'beam-sword':'pulse-rifle',
      mikaUnlocked:true,vesperUnlocked:true,noxUnlocked:true,yunaUnlocked:true,
      characterSkillRanks:Object.fromEntries(builds.slice(0,5).map(name=>[name,rank])),
      partyCharacterIds:[characterId,reserve], combatBonuses};
  }else{
    const team = SIGNAL_TEAMS.findIndex(t=>t.party[0]===characterId && Boolean(t.sword)===(hero==='sword'));
    const hard=branch[history.length]==='H';
    if(team>=0) options=createSignalLaunch(history,hard,team);
    else if(hero==='nox') options={...createSignalLaunch(history,hard,1),characterId,partyCharacterIds:['nox','yuna'],vesperUnlocked:false,yunaUnlocked:true};
    else throw new Error(hero);
  }
  return {...options,random:seededRandom(seed + (stage || 10+history.length)*137),duration:600,expedition:true};
}
const priorities=['damage','haloMatrix','multishot','titanEdge','edgeReach','prismTempo','fireRate','rail','bladeStorm','crescentWave','rocket','scatter','drone','sentry','chain','orbit','nova','heartGuard','regen'];
export function selectReward(s){
  const pick=priorities.map(id=>s.rewardOptions.find(o=>o.id===id)).find(Boolean) || s.rewardOptions[0];
  if(!pick || !chooseLevelReward(s,pick.id))throw new Error('No legal upgrade');
}
// Read the same points, warnings and arcs shown on the field. Return a
// sampled movement instruction, never move the actor or change mission state.
function playObjective(s,input,plan) {
  const p=s.player,m=s.expedition.mission;
  if (!m || m.complete || s.phase!=='swarm' || (s.expedition.midBoss.spawned && !s.expedition.midBoss.defeated)) return;
  const around=(c,r,rate)=>({x:c.x+r*Math.cos(s.time*rate),y:c.y+r*Math.sin(s.time*rate)});
  const blast=m.hazards.some(h=>!h.fired&&!h.sync&&h.warning-h.elapsed<.98);
  let goal, dash=false, stop=19;
  if(m.relay){
    const a=m.relay;
    const n=m.nodes.find(n=>n.id===a.focusId)||m.hub;
    const t=n.tuning;
    if(blast)return;
    if(t.armed && a.inside && !p.dashCooldown && !(s.terrain.tactics.relayReady>s.time)) {
      dash=true; goal=n;
      if(distance(n,p)<28)goal={x:p.x+90,y:p.y};
    } else if ((a.inside && t.armed) || t.spent) goal=around(n,90,1.96);
    else if(t.mode==='rim')goal=around(n,106,1.87);
    else if(t.mode==='sweep')goal=t.spots[t.stage];
    else goal=t.spots.find(z=>!z.hit)||n;
    if(a.jammerIds.length) {
      const jam=s.enemies.find(e=>a.jammerIds.includes(e.id));
      if(jam)setSwarmAim(s,jam.x,jam.y);
    }
    if (!plan.legacy && !plan.legacyBoss && !dash && (a.inside || distance(n,p)<240)) {
      const danger=incomingShot(s.enemyProjectiles,p);
      const sight=s.enemies.find(e=>!e.dead && e.combatRole==='sniper' && e.aimTimer>0 && e.aimTimer<.65);
      if (danger || sight) {
        const dx=danger?danger.vx:sight.lockedAimX-sight.lockedStartX;
        const dy=danger?danger.vy:sight.lockedAimY-sight.lockedStartY;
        const span=Math.max(1,Math.hypot(dx,dy));
        const left={x:p.x-130*dy/span,y:p.y+130*dx/span};
        const right={x:p.x+130*dy/span,y:p.y-130*dx/span};
        goal=distance(n,left)<distance(n,right)?left:right;
        dash=!!danger && p.hp<p.maxHp*.6 && !p.dashCooldown;
      }
    }
  } else if(m.kind==='escort'){
    if(m.checkpoint===1 && !m.route) goal=m.routeChoices.find(n=>n.id===(plan.fast?'fast':'safe'));
    else if(m.vanguard?.active){
      const v=m.vanguard;
      const service=s.terrain.tactics.marker;
      if(!plan.arkLegacy && m.route==='safe' && v.linkTime>0) goal=v;
      else if(!plan.arkLegacy && m.route==='safe' && service && (v.shield || !v.incoming || v.incoming.warning-v.incoming.elapsed>1.6)) goal=service;
      else if(!plan.arkLegacy && m.route==='fast' && v.preview) goal=v.preview;
      else if (service && m.route==='safe' && !v.shield && (!v.incoming || v.incoming.warning-v.incoming.elapsed>1.5)) goal=service;
      else if (v.shield && m.route==='safe' && v.incoming) goal={x:m.ark.x-152,y:m.ark.y+78};
      else if(v.incoming)goal=v;
      else if (!blast)goal=v;
      if(goal===v && v.incoming && !p.dashCooldown && distance(v,p)>120 && distance(v,p)<255)dash=true;
      if (!plan.arkLegacy && m.route==='fast' && v.incoming && !p.dashCooldown && m.ark.charges<3) {
        const left=v.incoming.warning-v.incoming.elapsed;
        if(left>.52){
          goal={x:m.ark.x+Math.cos(v.angle)*53,y:m.ark.y+Math.sin(v.angle)*53};
          dash=false;
        }else if(distance(v,p)>50 && distance(v,p)<235){goal=v;dash=true;}
      }
      // Leave the moving pad instead of tanking a walker. Strafe toward
      // the hull so returning to the escort is still possible after dodging.
      const walker=!plan.arkLegacy && s.enemies.find(e=>!e.dead && !(e.spawnDelay>0) &&
        e.combatRole==='siegeWalker' && (distance(p,e)<202 || e.fieldAim?.life<.58));
      if(walker){
        const angle=walker.fieldAim?.angle??Math.atan2(p.y-walker.y,p.x-walker.x);
        const x=Math.cos(angle),y=Math.sin(angle);
        const side=-(m.ark.x-p.x)*y+(m.ark.y-p.y)*x>0?1:-1;
        goal={x:p.x+150*(x*.65-side*y),y:p.y+150*(y*.65+side*x)};
        dash=!p.dashCooldown && (walker.fieldAim?.life<.32 || distance(p,walker)<126);
      } else if(!plan.arkLegacy && v.rifleAngle!=null && m.route==='fast' &&
          (!v.incoming || p.hp<p.maxHp*.65 || m.ark.charges===3)){
        // Follow the lateral chevrons. Prefer the exit closer to the ship.
        const x=-Math.sin(v.rifleAngle),y=Math.cos(v.rifleAngle);
        const sign=(m.ark.x-p.x)*x+(m.ark.y-p.y)*y>=0?1:-1;
        goal={x:p.x+sign*x*125,y:p.y+sign*y*125};
        dash=!p.dashCooldown && p.hp<p.maxHp*.45;
      }
      stop=35;
    }
  } else if(m.keyOps){
    const k=m.keyOps, pad=k.socket;
    if(k.phase==='sync'){
      if (!pad || pad.done || pad.life<=0) goal=around(m.hub,104,2.02);
      else if(pad.open || plan.early) goal=pad;
      else {
        // Approach beside the contracting ring. Cross its edge on the cue.
        const dx=pad.x-m.hub.x, dy=pad.y-m.hub.y;
        goal={x:m.hub.x+.64*dx-.76*dy,y:m.hub.y+.64*dy+.76*dx};
      }
      stop=27;
    } else if (blast) return;
    else if(k.phase==='carry')goal=pad.done?m.hub:pad;
    else if(pad&&!pad.done)goal=pad;
    else {
      const node=m.nodes.find(n=>n.id===k.focus);
      if(node)goal=around(node,84,1.98);
    }
  }
  if (!goal) return;
  const d=distance(p,goal);
  input.moveX=d>stop?(goal.x-p.x)/d:0;
  input.moveY=d>stop?(goal.y-p.y)/d:0;
  input.dashPressed=dash;
}

// Only react to the current painted pocket, fan and input cue. Holding a
// direction for 20 frames on a keyboard is coarser than analog steering.
function playHelio(s,plan,memory,input) {
  const b=s.boss,p=s.player,pat=b.activePattern,h=pat?.helio,fan=b.rageWarning;
  const slow=plan.delayed || plan.frames===20;
  const blade=p.mainWeaponId==='beam-sword';
  const wait=slow?.48:.22;
  let goal={x:b.x-(blade?188:392),y:b.y},dash=false;
  if (fan) {
    const r=blade?246:395;
    goal={x:b.x+r*Math.cos(fan.gapAngle),y:b.y+r*Math.sin(fan.gapAngle)};
    input.parryPressed=!plan.noParry && fan.life<=wait;
  } else if (h) {
    const c=pat.counter;
    const zone=pat.zones.find(z=>z.order===h.order).shape;
    const near=distance(c,p)<360;
    const shelter=zone.kind==='outside' && !blade && !near;
    goal=shelter?zone:c;
    const commit=h.phase==='warning' && !h.spent && !h.queued && h.remaining<=wait;
    input.parryPressed=!plan.noParry && commit;
    if (h.phase==='warning' && distance(p,goal)>390 && h.remaining>.8 && p.dashCooldown<=0) dash=true;
    // Keyboard drill: wait just outside the small circle, then dash in on the cue.
    if (plan.testEvade && pat.type==='eclipseShelter' && h.phase==='warning' && h.order===1 && p.dashCooldown<.1) {
      if (h.remaining>.52) goal={x:c.x-138,y:c.y};
      else {goal=c;dash=distance(p,c)>80;}
    }
  }
  const slack=slow?54:26;
  const dx=goal.x-p.x,dy=goal.y-p.y;
  const d=Math.max(1,Math.hypot(dx,dy));
  input.moveX=Math.abs(dx)>slack?dx/d:0;
  input.moveY=Math.abs(dy)>slack?dy/d:0;
  input.dashPressed=dash;
  if (slow && s.time%5<.75) input.moveX=input.moveY=0;
  if (b.weakness>0 && ((blade && input.aegisWardPressed)
    || (p.characterId==='mika' && input.stratosRunPressed) || (p.characterId==='vesper' && input.empPulsePressed))) {
    const distanceToCore=Math.max(1,distance(p,b));
    input.moveX=(p.x-b.x)/distanceToCore;
    input.moveY=(p.y-b.y)/distanceToCore;
  }
  if (slow && keys.some(k=>input[k+'Pressed'])) memory.nextSkill=s.time+1.25;
}

// Aim only at the painted marks. The slow keyboard pilot holds one direction
// for a third of a second and sometimes misses the last input before impact.
function playChrono(s,plan,input) {
  const b=s.boss,p=s.player,pat=b.activePattern,h=pat?.chrono,fan=b.rageWarning;
  const slow=plan.delayed || plan.frames===20;
  const blade=p.mainWeaponId==='beam-sword';
  const wait=slow?.48:.22;
  const near=blade?206:365;
  let goal={x:b.x-near,y:b.y},dash=false;
  if(fan){
    goal={x:b.x+near*Math.cos(fan.gapAngle),y:b.y+near*Math.sin(fan.gapAngle)};
    input.parryPressed=!plan.arkDodge&&fan.life<=wait;
  }else if(h){
    const wave=pat.zones[h.order-1].shape;
    const canParry=h.phase==='warning' && h.threatened && !h.spent && !h.queued && !plan.arkDodge;
    input.parryPressed=canParry && h.remaining<=wait;
    if(pat.railExit){
      const r=pat.railExit;
      const side=r.y+145*r.away;
      const sidestep=plan.arkDodge || input.parryPressed || h.queued || h.spent || pat.zones[0].fired;
      goal.y=r.returned?r.y:sidestep?side:r.y;
      if(plan.arkDodge && !r.returned && h.remaining>.49 && !pat.zones[0].fired)goal.y=r.y;
      dash=!r.returned && Math.abs(goal.y-p.y)>110 && h.remaining<=.52;
    }else if(pat.type==='wakeMines'){
      if(h.blocker){
        const s=pat.zones[h.blocker.order-1].shape;
        const a=Math.atan2(p.y-s.y,p.x-s.x);
        const side=(p.y-s.y)*(h.plannedGoal.x-s.x)-(p.x-s.x)*(h.plannedGoal.y-s.y)>0?-1:1;
        const turn=a+side*.91;
        goal={x:s.x+211*Math.cos(turn),y:s.y+211*Math.sin(turn)};
        dash=h.danger;
      }else if(h.goal && !pat.hit)goal=h.goal;
      else {
        const nearest=pat.zones.filter(z=>!z.fired || z.start+z.warning+z.duration>pat.elapsed)
          .sort((a,b)=>distance(a.shape,p)-distance(b.shape,p))[0]?.shape;
        if(nearest && distance(p,nearest)<185){
          goal={x:Math.min(b.x-235,nearest.x-178),y:nearest.y+(nearest.y<540?142:-142)};
          dash=h.threatened && h.remaining<.46;
        }else if(h.plannedGoal && !pat.hit){
          const target=h.plannedGoal;
          const angle=Math.atan2(p.y-target.y,p.x-target.x);
          goal={x:target.x+174*Math.cos(angle),y:target.y+174*Math.sin(angle)};
        }else goal=p;
      }
    }else{
      // Stay on the near side of the hull and cross each expanding ring
      // through its current gap before turning toward the next one.
      const current=pat.zones.find(z=>z.inGap&&!z.crossed&&!z.clipped);
      const ring=current?.shape||wave;
      const radius=310;
      goal={x:ring.x+radius*Math.cos(ring.gap),y:ring.y+radius*Math.sin(ring.gap)};
      if(distance(goal,b)<b.radius+98)goal.x=b.x-b.radius-100;
    }
  }
  const slack=slow?46:22;
  const x=goal.x-p.x,y=goal.y-p.y,d=Math.max(1,Math.hypot(x,y));
  input.moveX=Math.abs(x)>slack?x/d:0;
  input.moveY=Math.abs(y)>slack?y/d:0;
  input.dashPressed=dash && !p.dashCooldown;
  if(b.weakness>0 && ((blade && input.aegisWardPressed)||(p.characterId==='mika' && input.stratosRunPressed)
    ||(p.characterId==='vesper' && input.empPulsePressed))){
    const range=Math.max(1,distance(p,b));
    input.moveX=(p.x-b.x)/range;input.moveY=(p.y-b.y)/range;
  }
}

export function steer(s,plan,memory){
  const p=s.player, boss=s.phase==='boss'?s.boss:null,mission=s.expedition.mission;
  const input=mission?terminalQaInput(s,plan.fast?'fast':'safe',plan.orbit):createSwarmInput();
  const sword=p.mainWeaponId==='beam-sword';
  let nearest=boss,range=boss?distance(p,boss):Infinity,nearby=0;
  for(const e of s.enemies){
    if(e.dead||e.spawnDelay>0)continue;
    const d=distance(p,e);
    if(d<580)nearby++;
    if(!boss && d<range){range=d;nearest=e;}
  }
  const intercept=s.expedition.midBoss?.spawned && !s.expedition.midBoss.defeated;
  if(intercept && nearest){
    // Objective progress is held during a guardian encounter. Stay in
    // weapon range and sidestep the locked attack before resuming the route.
    const a=Math.atan2(nearest.y-p.y,nearest.x-p.x);
    const reach=sword?162:322;
    const advance=Math.max(-1,Math.min(1,(range-reach)/100));
    const side=nearest.specialState==='windup'?1:.46;
    const n=Math.max(1,Math.hypot(advance,side));
    input.moveX=(Math.cos(a)*advance-Math.sin(a)*side)/n;
    input.moveY=(Math.sin(a)*advance+Math.cos(a)*side)/n;
    input.dashPressed=nearest.specialState==='windup'&&nearest.specialTimer<.27&&p.dashCooldown<=0;
  }else if(!mission || (boss&&sword&&!boss.activePattern)){
    const focus=nearest || {x:2048,y:2048};
    const a=Math.atan2(focus.y-p.y,focus.x-p.x);
    const reach=sword?158:boss?355:p.characterId==='vesper'?380:240;
    let x=0,y=0;
    if(boss){
      const tx=Math.max(490,boss.x-reach),ty=sword?boss.y:540+Math.sin(s.time*1.32)*260;
      x=tx-p.x;y=ty-p.y;
      if(!sword&&range<236){x=-Math.cos(a)*300;y=-Math.sin(a)*300;}
    }else{
      const kit=p.hp<p.maxHp*.57 && s.healthKits.filter(k=>!k.collected).sort((a,b)=>distance(p,a)-distance(p,b))[0];
      const orbit=s.time*.68, correction=nearest?Math.max(-.95,Math.min(1.6,(range-reach)/155)):0;
      x=Math.cos(orbit)+Math.cos(a)*correction+(2048-p.x)/1050;
      y=Math.sin(orbit)+Math.sin(a)*correction+(2048-p.y)/1050;
      if(kit&&distance(p,kit)<570){x=kit.x-p.x;y=kit.y-p.y;}
      if(!sword && range<100){x=-Math.cos(a);y=-Math.sin(a);}
    }
    const d=Math.hypot(x,y);
    input.moveX=d>.01?x/d:0;input.moveY=d>.01?y/d:0;
  }
  if(nearest)setSwarmAim(s,nearest.x,nearest.y);
  const seq=s.boss.bombSequence;
  const bomb=seq?.phase==='armed' && seq.bombs.find(b=>!b.defused&&b.order===seq.expectedOrder);
  if(bomb){input.bossMechanicClickX=bomb.x;input.bossMechanicClickY=bomb.y;}
  input.parryPressed=!!s.boss.parryWindow;
  input.dashPressed ||= p.dashCooldown<=0 && (s.resonance.charge>=100||(!sword && range<95));
  for(const k of keys)input[k+'Pressed']=false;
  const reserveRend=plan.tactics && !plan.freeRend && sword && !boss && mission?.deposited===3;
  const contact=reserveRend && mission.keyOps.socket;
  if(plan.swap && p.tagCooldown<=0 && memory.tagBy>=s.time && nearest){
    input.tagPressed=true;memory.tagBy=-1;
  }else if(nearest && !boss?.transformTimer && s.time>=memory.nextSkill && !p.stunTimer){
    const counter=plan.reserveBurst && intercept && nearest.isMidBoss && nearest.specialState==='windup';
    const saveForDock=plan.dockBurst && !boss && mission?.kind==='escort';
    const dockBurst=saveForDock && mission.route && mission.checkpoint===mission.waypoints.length-1 &&
      (nearby>=5 || s.enemies.some(e=>!e.dead && e.spawnDelay<=0 && e.combatRole==='siegeWalker' && distance(p,e)<530));
    const order=reserveRend?[1,0,2,3]:counter||dockBurst?[3,2,0,1]:p.characterId==='vesper'?[1,2,0,3]:p.characterId==='yuna'?[0,2,1,3]:[0,1,2,3];
    for(const i of order){
      const k=keys[i];
      if(!isManualAbilityUnlocked(s,k)||s.manualAbilities[k].cooldown>0)continue;
      if (boss && plan.tactics && !plan.legacy && (s.regionId==='eclipse-relay'||(s.regionId==='ark-transit'&&!plan.arkLegacy))) {
        const lunge=(sword&&i===1)||(p.characterId==='vesper'&&i===0)||(p.characterId==='mika'&&i===2);
        if (i===3 && !boss.weakness) continue;
        if (lunge && (boss.weakness<.3 || p.helioReturn || ((plan.delayed||plan.frames===20) && s.time%5<.75))) continue;
      }
      // Optional keyboard comparison: bank the fourth skill for a telegraphed strike.
      if(!boss && (range>720 || (i===3 && (saveForDock ? !dockBurst : plan.reserveBurst ? !counter : nearby<5))))continue;
      if(i===1 && (p.characterId==='yuna'||p.mainWeaponId==='pulse-rifle') && !boss && nearby<3 && p.hp>.85*p.maxHp)continue;
      if(i===1 && reserveRend){
        if(!contact?.open || contact.done || distance(contact,p)>290)continue;
        input.aimContact={x:contact.x,y:contact.y};
        setSwarmAim(s,contact.x,contact.y);
      }
      input[k+'Pressed']=true;memory.nextSkill=s.time+.32;
      if(!p.tagCooldown && (i>0||!isManualAbilityUnlocked(s,'aegisWard')))memory.tagBy=s.time+2;
      break;
    }
  }
  if(plan.tactics)playObjective(s,input,plan);
  if(boss && plan.tactics && !plan.legacy && s.regionId==='eclipse-relay') playHelio(s,plan,memory,input);
  if(boss && plan.tactics && !plan.arkLegacy && s.regionId==='ark-transit')playChrono(s,plan,input);
  return input;
}
export function newPilot(){return {nextSkill:0,tagBy:-1};}
