// Run legal commands at deliberately limited intervals. No direct economy,
// enemy, stat or wave mutation. The browser driver also uses these decisions.
import { createDefenseState, selectDefenseNode, buildDefenseTower, startDefenseWave, stepDefense, activateDefenseAbility, upgradeDefenseTower, specializeDefenseTower, focusDefenseEnemy, drainDefenseEvents, getDefenseResult } from "../src/defense/engine.js";
import { DEFENSE_TOWER_IDS, DEFENSE_STAGES, DEFENSE_DOCTRINES, DEFENSE_TOWER_DEFINITIONS } from "../src/defense/content.js";
import { applyDefenseProtocol } from "../src/defense/operations.js";

const placements = [
  [[4,0],[6,0],[2,1],[8,1],[11,2],[12,3],[3,2],[5,2],[9,3],[10,0],[1,0],[7,0]],
  [[9,2],[12,2],[2,0],[7,0],[4,2],[10,3],[5,1],[11,3],[1,0],[6,1],[3,1],[8,0]],
  [[9,0],[10,0],[6,0],[2,0],[7,0],[4,2],[11,3],[12,3],[1,1],[5,2],[3,2],[8,2]],
];
const pad = id=>"node-"+String(id).padStart(2,"0");
const styles = [["ricochet","overclock","dismantle","focus"],["supply","aftershock","bulkhead","terminal"],["conduction","uplink","deepFreeze","link"]];
export function defenseCommand(state,{style=0,passive=false}={}) {
  if(state.choices.length)return {key:"protocol",id:styles[style][state.protocols.length]};
  if(!passive){
    const priority=state.enemies.find(e=>e.cast && e.role==="siegeWalker") || state.enemies.find(e=>e.cast);
    if(priority && state.focusId!==priority.id)return {key:"focus",id:priority.id,x:priority.x,y:priority.y};
    const critical = state.enemies.find(e=>e.pathProgress>=.7 && e.hp>0);
    if(state.commandPoints>=60 && !state.abilityCooldowns.emergencyRepair && state.maxBaseHp-state.baseHp>=5)return {key:"emergencyRepair"};
    const target = priority || critical || (state.enemies.length>12?state.enemies.find(e=>e.pathProgress>=.35):null);
    if(target && !state.abilityCooldowns.orbitalStrike && state.commandPoints>=(state.protocols.includes("uplink")?30:50))
      return {key:"orbitalStrike",x:target.x,y:target.y};
    if((priority?.role==="sniper" || critical || state.enemies.length>14) && state.commandPoints>=35 && !state.abilityCooldowns.empSweep)return {key:"empSweep"};
  }
  // Pair the conduction route with an early relay. The bastion doctrine
  // needs inexpensive sentries at both southern pads before the relay.
  const plan = state.stage.order===3 && style===2
    ? placements[2].map(([node,type])=>[node,node===(state.doctrineId==="lastBastion"?6:9)?1:type])
    : placements[state.stage.order-1];
  const count = state.towers.length;
  const upgrades=plan.map(([n])=>state.towers.find(t=>t.nodeId===pad(n))).filter(Boolean);
  for(const tower of upgrades){
    if(tower.rank>=2 && !tower.specialization){
      const branches=Object.keys(DEFENSE_TOWER_DEFINITIONS[tower.type].branches);
      const i=tower.type==="skyfireBattery"?(style===1?0:1):tower.type==="arcRelay"?1:tower.type==="aegisBastion"?0:style===2?1:0;
      return {key:"spec",pad:tower.nodeId,id:branches[i],index:i};
    }
  }
  const [number,type] = plan[count] || [];
  const minRank = Math.min(...upgrades.map(t=>t.rank));
  const ready = upgrades.find(t=>t.rank<3 && t.rank===minRank);
  const improve = () => ready && state.credits>=Math.round(DEFENSE_TOWER_DEFINITIONS[ready.type].cost*(.7+ready.rank*.45))?{key:"upgrade",pad:ready.nodeId}:null;
  if(count>=4 && count<7 && minRank===1 && improve())return improve();
  if(number && state.credits>=DEFENSE_TOWER_DEFINITIONS[DEFENSE_TOWER_IDS[type]].cost)return {key:"build",pad:pad(number),id:DEFENSE_TOWER_IDS[type],index:type};
  if(improve())return improve();
  if(state.readyToStart)return {key:"start"};
  return null;
}
export function simulateDefense(stageId,doctrineId,style=0,passive=false,delay=32) {
  const s=createDefenseState({stageId,doctrineId});
  let actions=0;
  const lost=[];
  for(let frame=0;frame<60*900 && !s.finished;frame++){
    if(frame%delay===0 || s.choices.length || (!s.waveIndex && s.readyToStart)){
      const a=defenseCommand(s,{style,passive});
      if(a)actions++;
      if(a?.pad)selectDefenseNode(s,a.pad);
      if(a?.key==="protocol")applyDefenseProtocol(s,a.id);
      else if(a?.key==="focus")focusDefenseEnemy(s,a.id);
      else if(a?.key==="build")buildDefenseTower(s,a.id);
      else if(a?.key==="spec")specializeDefenseTower(s,a.id);
      else if(a?.key==="upgrade")upgradeDefenseTower(s);
      else if(a?.key==="start")startDefenseWave(s);
      else if(a)activateDefenseAbility(s,a.key,a);
    }
    stepDefense(s);
    for(const e of drainDefenseEvents(s))if(e.type==="defenseCoreHit")lost.push([s.waveIndex+1,e.role,e.damage]);
  }
  return {...getDefenseResult(s),actions,lost};
}
if(typeof process!=="undefined" && process.argv[1]?.endsWith("defense-readiness.mjs")) {
  for(const stage of DEFENSE_STAGES){
    for(const style of [0,1,2,3]){
      const batch=Object.keys(DEFENSE_DOCTRINES).map(id=>simulateDefense(stage.id,id,style%3,style===3));
      console.log(stage.id,style===3?"passive":style,batch.map(r=>r.rank+" "+r.coreHp+"hp "+r.kills+" kills "+r.interrupts+" breaks w"+r.waves).join(" / "));
    }
  }
}
