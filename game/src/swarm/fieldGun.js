// Suppressors fix a lane before firing. Rifle groups can still pin a player
// who stops moving but never track a dash during a burst.
const firing = {
  'wrong-engine-core': [.48, .045, 0],
  'glass-dune': [.49, .13, .18],
  'abyssal-archive': [.45, .035, .14],
  'neon-foundry': [.44, .078, 0],
  'storm-spire': [.48, .15, .24],
  'gene-vault': [.48, .09, .14],
  'eclipse-relay': [.58, .10, 0],
  'ark-transit': [.52, .08, .21],
  'sovereign-throne': [.53, .13, .18],
};

function prepare(state, enemy, siege, emit) {
  const linked = state.signalRun === 6 && !siege;
  const [delay, spacing, lead] = firing[state.regionId];
  // The lead rifle pins the current position. Supporting rifles can join
  // during the first 180 ms, aim ahead of a strafing pilot and fire on the
  // same beat. Each lane stays visible for at least 580 ms.
  const group = linked && state.volleyGroup;
  const joining = group && group.fireAt - state.time >= .58 && group.count < 3;
  const duration = siege ? .84 : joining ? group.fireAt - state.time : linked ? .76 : delay;
  const p = state.player, x = enemy.x, y = enemy.y;
  const prediction = joining ? (group.count === 1 ? .83 : .42) : linked ? 0 : lead;
  const angle = Math.atan2(p.y + p.vy * prediction - y, p.x + p.vx * prediction - x);
  if (linked) {
    if (joining) group.count++;
    else state.volleyGroup = { id: enemy.id + '/' + state.time, fireAt: state.time + duration, count: 1 };
  }
  const wide = state.regionId === 'neon-foundry' || state.regionId === 'storm-spire';
  const pattern = siege ? (wide ? [0,-.19,.19] : [0])
    : enemy.elite ? [0,-1,1,-2,2] : [0,-1,1];
  const angles = pattern.map(n=>angle + n*(siege ? 1 : spacing));
  enemy.fieldAim = { x, y, angle, angles, duration, life: duration, linked,
    groupId: linked ? state.volleyGroup.id : null,
    kind: siege ? 'siegeCannon' : 'rifleman', range: siege ? 900 : 630 };
  enemy.animationState='windup';
  enemy.attackState='fieldAim';
  enemy.animationTimer=enemy.attackTimer=duration;
  // Charge is part of the cycle, not additional reload time.
  enemy.shootCooldown = siege ? (enemy.elite ? 2.1 : 2.75) : enemy.elite ? 1.5 : 1.82;
  if(linked && !(state.nextVolleyCue > state.time)) {
    state.nextVolleyCue=state.time+1.2;
    emit(state,'fieldVolley',{x,y,duration});
  }
}

export function updateFieldGun(state,enemy,distance,dt,shoot,emit) {
  const siege = enemy.combatRole === 'siegeWalker';
  if (!enemy.fieldAim && !enemy.volley && enemy.shootCooldown <= 0 && distance < (siege ? 860 : 610)) {
    prepare(state,enemy,siege,emit);
    return;
  }
  const aim = enemy.fieldAim;
  if (aim) {
    enemy.angle=aim.angle;
    aim.life-=dt;
    if (aim.life>1e-6) return;
    enemy.fieldAim=null;
    enemy.volley=aim;
    enemy.lastGroupId=aim.groupId;
    enemy.burstShots=aim.angles.length;
    enemy.burstTimer=0;
  }
  const volley=enemy.volley;
  if (!volley || enemy.burstTimer>0) return;
  const kind=volley.kind;
  do {
    const index=volley.angles.length-enemy.burstShots;
    const fired=shoot(state,volley.x,volley.y,volley.angles[index],siege?640:enemy.elite?590:520,
      enemy.damage,kind,siege?11:4,siege?2.6:2.35);
    if (fired && volley.linked) {
      const shot = state.enemyProjectiles.at(-1);
      shot.volleyOwner = enemy.id;
      shot.groupId = volley.groupId;
    }
    enemy.burstShots--;
  } while (siege && enemy.burstShots);
  enemy.burstTimer=enemy.elite ? .075:.105;
  enemy.attackState=siege?'siegeCannon':'shoot';
  enemy.animationState='attack';
  enemy.attackTimer=enemy.animationTimer=siege ? .46:.16;
  enemy.recoil=siege?1.45:.72;
  if (!enemy.burstShots) enemy.volley=null;
  emit(state,'enemyShot',{role:enemy.combatRole,kind,x:volley.x,y:volley.y});
}

export function reverseVolley(state,projectile,emit,addText) {
  if (!projectile.volleyOwner || state.signalRun !== 6) return;
  const shooters=[];
  for (const enemy of state.enemies) {
    if(enemy.dead || enemy.spawnDelay>0 || enemy.combatRole!=='rifleman')continue;
    if (enemy.id !== projectile.volleyOwner && enemy.lastGroupId !== projectile.groupId
      && enemy.fieldAim?.groupId !== projectile.groupId) continue;
    shooters.push(enemy.id);
    enemy.fieldAim=enemy.volley=null;
    enemy.burstShots=0;
    enemy.disabledTimer=Math.max(enemy.disabledTimer || 0,1.65);
  }
  // Only disarm the salvo that was evaded. Other squads and snipers stay live.
  for (const shot of state.enemyProjectiles) {
    if (shot.groupId === projectile.groupId && shot.volleyOwner) shot.dead = true;
  }
  state.fieldReversal=1.65;
  state.stats.fieldReversals++;
  addText(state,'집중 사격 차단 · 탄환 제거',state.player.x,state.player.y-105,'#9cfff3',1.05);
  emit(state,'fieldReversal',{shooters,x:state.player.x,y:state.player.y});
}
