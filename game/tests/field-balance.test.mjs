import test from 'node:test';
import assert from 'node:assert/strict';
import { createSwarmState, chooseLevelReward, getSwarmHud, stepSwarm, drainSwarmEvents, REGION_COMBAT_CONFIGS } from '../src/swarm/engine.js';
import { getCampaignRegions } from '../src/game/content/campaign.js';

const dt = 1 / 60;
const roster = ['aegis','mika','vesper','nox','yuna'];
function start(lead='aegis',reserve='mika',combatBonuses={}){
  return createSwarmState({random:()=>.5,expedition:true,characterId:lead,partyCharacterIds:[lead,reserve],
    yunaUnlocked:true,characterSkillRanks:Object.fromEntries(roster.map(id=>[id,3])),combatBonuses});
}
function tick(s,count){
  for(let i=0;i<count;i++)stepSwarm(s,{},dt);
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
function pick(s,id,rankGain){
  s.levelupPending=true;
  s.rewardOptions=[{id,rankGain}];
  s.levelFlow.batchLevels=rankGain;
  assert.ok(chooseLevelReward(s,id));
}
test('the nine map briefings and actual combat share objective strength',()=>{
  for(const region of getCampaignRegions()){
    assert.equal(REGION_COMBAT_CONFIGS[region.id].bossHp,region.boss.maxHp);
    if(!region.missionKind) assert.equal(REGION_COMBAT_CONFIGS[region.id].enemyBudget,region.enemyBudget);
  }
});
test('the last 150 ms accept a single early cast, dash or tag without shortening its recovery',()=>{
  for(const action of ['skill','dash','tag']){
    const s=start();
    const p=s.player;
    const key={skill:'empPulsePressed',dash:'dashPressed',tag:'tagPressed'}[action];
    const clock=action==='skill'?s.manualAbilities.empPulse:p;
    const timer={skill:'cooldown',dash:'dashCooldown',tag:'tagCooldown'}[action];
    clock[timer]=.12;
    stepSwarm(s,{[key]:true},dt);
    assert.ok(clock[timer]<.12);
    tick(s,5);
    assert.ok(clock[timer]<.04);
    tick(s,6);
    assert.ok(clock[timer]>1);
    assert.deepEqual(s.bufferedActions,{});
    if(action==='skill')assert.equal(s.stats.activeAbilityCasts.empPulse,1);
    if(action==='tag')assert.equal(s.stats.tags,1);
  }
});
test('buffered Q cannot migrate to another operative and early inputs outside the grace window expire',()=>{
  const s=start();
  s.manualAbilities.empPulse.cooldown=.12;
  stepSwarm(s,{empPulsePressed:true},dt);
  stepSwarm(s,{tagPressed:true},dt);
  tick(s,16);
  assert.equal(s.player.characterId,'mika');
  assert.equal(s.stats.activeAbilityCasts.prismRicochet||0,0);
  s.manualAbilities.empPulse.cooldown=.21;
  stepSwarm(s,{empPulsePressed:true},dt);
  tick(s,16);
  assert.equal(s.stats.activeAbilityCasts.prismRicochet||0,0);
});
test('all twenty relay directions spend exactly one window, preserve cooldown ownership and expire',()=>{
  for(const from of roster)for(const into of roster){
    if(from===into)continue;
    const s=start(from,into);
    stepSwarm(s,{empPulsePressed:true},dt);
    stepSwarm(s,{tagPressed:true},dt);
    const hud=getSwarmHud(s);
    assert.equal(hud.player.characterId,into);
    assert.equal(hud.relay.characterId,from);
    assert.equal(hud.relay.window,0);
    assert.equal(hud.relay.active,5);
    assert.ok(s.manualAbilityBanks[from].empPulse.cooldown>0);
    assert.equal(s.manualAbilityBanks[into].empPulse.cooldown,0);
    if(from==='yuna')s.player.hp-=100;
    const startHp=s.player.hp;
    s.player.invulnerability=8;
    tick(s,305);
    assert.equal(s.stats.relayBursts,1);
    assert.equal(s.relay.active,0);
    assert.equal(s.relay.characterId,into);
    assert.equal(drainSwarmEvents(s).filter(e=>e.type==='relayBurst').length,1);
    if(from==='yuna')close(s.player.hp,startHp+s.player.maxHp*.1);
  }
});
test('plain switch after expiration grants no support, and Nox support shortens the displayed wait',()=>{
  const s=start('nox','yuna');
  stepSwarm(s,{empPulsePressed:true},dt);
  stepSwarm(s,{tagPressed:true},dt);
  stepSwarm(s,{empPulsePressed:true},dt);
  close(getSwarmHud(s).abilities.empPulse.cooldown,12-s.relay.active);
  tick(s,60);
  close(s.manualAbilities.empPulse.cooldown,10);
  const late=start();
  stepSwarm(late,{empPulsePressed:true},dt);
  tick(late,185);
  stepSwarm(late,{tagPressed:true},dt);
  assert.equal(late.stats.tags,1);
  assert.equal(late.stats.relayBursts,0);
});
test('permanent rate upgrades increase real shots and third rifle bursts pierce',()=>{
  const plain=start(), boosted=start('aegis','mika',{fireRateMultiplier:1.35});
  for(const s of [plain,boosted])tick(s,120);
  assert.ok(boosted.stats.projectileShots>plain.stats.projectileShots);
  const s=start();
  tick(s,20);
  assert.deepEqual(s.projectiles.filter(x=>x.kind==='pulse').slice(0,3).map(b=>b.pierce),[0,0,1]);
});
test('damage ranks add linearly and Mika receives the same equipment bonus before and after switching',()=>{
  const s=start('mika','aegis',{rifleDamageMultiplier:1.1,swordDamageMultiplier:1.35,damageMultiplier:1.13});
  close(s.player.weaponDamageMultiplier,1.35);
  pick(s,'damage',3);pick(s,'damage',2);
  close(s.player.damageMultiplier,1.13*2.25);
  stepSwarm(s,{tagPressed:true},dt);
  close(s.player.weaponDamageMultiplier,1.1);
  s.player.tagCooldown=0;
  stepSwarm(s,{tagPressed:true},dt);
  close(s.player.weaponDamageMultiplier,1.35);
});
