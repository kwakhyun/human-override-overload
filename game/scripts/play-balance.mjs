import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { mkdirSync,writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { createSwarmState, stepSwarm, enterBossRoom, drainSwarmEvents, getSwarmHud, clearPressedInput } from '../src/swarm/engine.js';
import { resolveSignalLeg } from '../src/operations/signalRun.js';
import { steer, selectReward, builds, regions, launchFor, newPilot } from './balance-pilot.mjs';

const round=n=>Math.round(n*10)/10;
function play(plan){
  const history=[],rows=[];
  do {
    const launch=launchFor(plan,history);
    const s=createSwarmState(launch);
    if(s.player.characterId!==launch.characterId)throw new Error('Incorrect lead '+plan.hero);
    const mem=newPilot();
    let volleys=0,reversals=0,shots=0,interrupts=0,casts=0,midAt=null,midTime=null,fieldHP=null;
    const terrain=new Set(),missionSignals={},checkpoints=[];
    let input,bossAt=null,minHp=1,reason='',relays=0,tags=0,combos=0,frames=0,bossDamage=0;
    const rewards=[], beats=[];
    while(s.status==='running' && frames<60*850){
      if(s.levelupPending)selectReward(s);
      if(s.expedition.awaitingBossEntry){
        bossAt=s.time; bossDamage=s.stats.damageTaken;
        fieldHP=round(100*s.player.hp/s.player.maxHp);
        if(!enterBossRoom(s))throw new Error('Boss entry');
      }
      if(frames%(plan.delayed ? 20 : 8)===0){
        input=steer(s,plan,mem);
        if(plan.delayed){
          // Miss alternating parry windows, not merely the first press in each one.
          if(s.boss.parryWindow && mem.window!==s.boss.parryWindow){
            mem.window=s.boss.parryWindow;
            mem.skipParry=!mem.skipParry;
          }
          if(mem.skipParry)input.parryPressed=false;
          if(s.time % 5 < .75)input.moveX=input.moveY=0;
          if(input.empPulsePressed||input.aegisWardPressed||input.stratosRunPressed||input.helixTempestPressed)mem.nextSkill=s.time+1.25;
        }
      }
      stepSwarm(s,input,1/60); clearPressedInput(input);frames++;
      minHp=Math.min(minHp,s.player.hp/s.player.maxHp);
      for(const ev of drainSwarmEvents(s)){
        if((plan.helio||plan.chrono) && bossAt!=null && ['bossPatternTelegraph','bossPatternFire','bossParrySuccess','bossRageWarning','bossRageBurst','bossRageCounter','playerHit','objectiveCheckpoint','bossStage','loss','win','helioOpening','helioEvade','helioReturn','chronoOpening','chronoEvade','chronoRewind'].includes(ev.type)){
          beats.push({at:round(s.time-bossAt),event:ev.type,stage:s.boss.stage,pattern:ev.pattern||ev.source||ev.text,
            order:ev.order,perfect:ev.perfect,linked:ev.linked,hp:round(s.player.hp),remaining:round(s.boss.hp/s.boss.maxHp*100),
            x:round(s.player.x),y:round(s.player.y),dash:round(s.player.dashCooldown)});
        }
        if(ev.type==='loss')reason=ev.reason||ev.source;
        if(ev.type==='missionSignal')missionSignals[ev.kind]=(missionSignals[ev.kind]||0)+1;
        if(ev.type==='missionSignal' && ev.rend)missionSignals.rend=(missionSignals.rend||0)+1;
        if(ev.type==='objectiveCheckpoint')checkpoints.push([round(s.time),ev.text]);
        if(ev.type==='fieldVolley')volleys++;
        if(ev.type==='fieldReversal')reversals++;
        if(ev.type==='enemyShot'&&ev.kind==='rifleman'&&s.phase==='swarm')shots++;
        if(ev.type==='midBossEncounter')midAt=s.time;
        if(ev.type==='midBossDefeated')midTime=round(s.time-midAt);
        if(ev.type==='midBossBroken')interrupts++;
        if(ev.type==='midBossAttack')casts++;
        if(ev.type==='terrainTactic')terrain.add(ev.kind);
        if(ev.type==='relayBurst')relays++;
        if(ev.type==='characterTagged')tags++;
        if(ev.type==='skillCombo')combos++;
        if(ev.type==='rewardChosen')rewards.push(ev.id);
      }
    }
    const hud=getSwarmHud(s);
    const record={...plan,region:s.regionId,leg:plan.stage?0:history.length+1,status:s.status,reason:reason||'',time:round(s.time),
      mission:s.expedition.mission?{signals:missionSignals,checkpoints,route:s.expedition.mission.route,ark:s.expedition.mission.ark?.hp,
        precise:s.expedition.mission.keyOps?.precise,channel:round(s.expedition.mission.channel),progress:round(s.expedition.mission.progress*100)}:undefined,
      fieldHP,volleys,shots,reversals,midAt:midAt===null?null:round(midAt),midTime,interrupts,casts,terrain:[...terrain],
      field:round(bossAt??s.time),boss:bossAt===null?null:round(s.time-bossAt),remainingBoss:round(s.boss.hp/s.boss.maxHp*100),
      rank:launch.characterSkillRanks[launch.characterId],hp:round(100*s.player.hp/s.player.maxHp),low:round(minHp*100),
      damage:Math.round(s.stats.damageTaken),bossTaken:bossAt===null?null:Math.round(s.stats.damageTaken-bossDamage),kills:hud.kills,
      duel:plan.helio||plan.chrono?{beats,breaches:s.stats.bossBreaches,perfect:s.stats.perfectParries,rage:s.stats.rageCounters,charges:s.expedition.mission?.ark?.charges,
        hits:s.stats.bossPatternsHit,dodged:s.stats.bossPatternsDodged}:undefined,
      level:s.player.level,skills:s.stats.activeAbilityCasts,parries:s.stats.bossParries,bombs:s.stats.bossBombsDefused,rewards,relays,tags,combos};
    rows.push(record);
    if(!plan.stage)history.push(resolveSignalLeg(launch,hud));
    if(s.status!=='victory')break;
  }while(!plan.stage&&history.length<3);
  return rows;
}

if(!isMainThread){
  parentPort.on('message',plan=>parentPort.postMessage(play(plan)));
}else{
  const [name='sample',mode='all',seeds='37',roster=builds.join(',')]=process.argv.slice(2);
  if(!/^[a-z0-9-]+$/i.test(name))throw new Error('Invalid label');
  const out=new URL('../qa/balance/',import.meta.url);
  mkdirSync(out,{recursive:true});
  const plans=[],records=[];
  const heroes=roster.split(',');
  for(const seed of seeds.split(',').map(Number)){
    if(/^ark(-old|-dodge)?(-slow)?$/.test(mode)){
      for(const hero of heroes)for(const fast of [false,true])plans.push({stage:8,hero,seed,fast,chrono:true,tactics:true,
        arkLegacy:mode.includes('old'),arkDodge:mode.includes('dodge'),delayed:mode.endsWith('slow')});
      continue;
    }
    if(['helio','helio-slow','helio-legacy','helio-legacy-slow','helio-move','helio-move-slow'].includes(mode)){
      for(const hero of heroes)plans.push({stage:7,hero,seed,helio:true,tactics:true,legacy:mode.includes('legacy'),
        noParry:mode.includes('move'),delayed:mode.endsWith('slow')});
      continue;
    }
    if(['all','echo','paths','delayed','delayed-echo'].includes(mode))for(const branch of mode==='paths'?['NNN','NNH','NHN','NHH','HNN','HNH','HHN','HHH']:['NNN','HHH'])
      for(const hero of heroes)plans.push({hero,branch,seed});
    if(mode==='swap')for(const hero of builds.slice(0,5))for(const swap of builds.slice(0,5))if(hero!==swap)plans.push({hero,swap,stage:4,seed});
    if(mode==='fast')for(const hero of heroes)plans.push({hero,fast:true,stage:8,seed});
    if(mode==='circle')for(const hero of heroes)plans.push({hero,orbit:true,stage:9,seed,delayed:true});
    if(['missions','missions-slow','stationary','sync'].includes(mode)){
      for(const stage of (mode==='stationary'||mode==='sync'?[9]:[7,8,9])){
        for(const hero of heroes)for(const fast of (stage===8?[false,true]:[false])){
          plans.push({stage,hero,fast,seed,tactics:mode!=='stationary',delayed:mode!=='missions'});
        }
      }
      continue;
    }
    if(!['echo','delayed-echo','swap','paths','fast','circle'].includes(mode))for(const stage of ['all','campaign','delayed'].includes(mode)?regions.map((_,i)=>1+i):mode.split(',').map(Number))
      for(const hero of heroes)plans.push({hero,stage,seed});
  }
  if(mode==='delayed'||mode==='delayed-echo')for(const plan of plans)plan.delayed=true;
  const count=plans.length;
  let done=0;
  const workers=Math.max(1,Math.min(6,availableParallelism()-2,count));
  for(let i=0;i<workers;i++){
    const worker=new Worker(new URL(import.meta.url));
    worker.on('message',rows=>{
      records.push(...rows);done++;
      const row=rows[0];
      console.log(done+'/'+count,row.stage||row.branch,row.hero,rows.map(r=>[r.status[0],r.time,r.boss||'-',r.low,r.combos,r.tags].join('/')).join(' '));
      if(plans.length)worker.postMessage(plans.shift());
      else worker.terminate();
      if(done===count){
        const file=new URL(name+'.json',out);
        writeFileSync(file,JSON.stringify(records.sort((a,b)=>a.seed-b.seed||(a.stage||10)-(b.stage||10)||a.hero.localeCompare(b.hero)||a.leg-b.leg),null,2));
        console.log('Wins',records.filter(x=>x.status==='victory').length,'/',records.length,file.pathname);
      }
    });
    worker.postMessage(plans.shift());
  }
}
