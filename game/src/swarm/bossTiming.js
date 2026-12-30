// All countdowns are in seconds. Standard parries run on the input clock,
// optional rage counters on the simulation clock with normal movement.
export const PERFECT_PARRY = 0.24;
export const PARRY_BUFFER = 0.1;
export const CONTACT_GRACE = .42;
export const CONTACT_WARNING_RANGE = 165;
const TAU = Math.PI * 2;

// Warn while there is still time to leave the rim after a counter or a phase change.
export function contactImminent(boss, player, distance = Math.hypot(player.x - boss.x, player.y - boss.y)) {
  const attack = boss.activePattern;
  const charging = attack?.phase === 'active' && (attack.type === 'charge' || attack.type === 'multiCharge');
  return player.mainWeaponId !== 'beam-sword' && boss.contactCooldown <= CONTACT_GRACE
    && !boss.bombSequence && !boss.parryWindow && !charging
    && !(boss.transformTimer > 0 || boss.weakness > 0 || boss.groggy > 0)
    && distance < player.radius + boss.radius + CONTACT_WARNING_RANGE;
}

export function planRage(boss, player, arena) {
  const late = boss.stage === 3;
  const duration = late ? 1.2 : 1.35;
  const offset = Math.atan2(player.y - boss.y, player.x - boss.x);
  // Alternate the exit relative to the locked aim. Near a wall, favour the
  // exit toward the arena centre.
  const turn = late ? 0.79 : 0.91;
  const direction = boss.rageVolley % 2 ? 1 : -1;
  let gapAngle = offset + turn * direction;
  if (arena) {
    const x = boss.x + Math.cos(gapAngle) * 250;
    const y = boss.y + Math.sin(gapAngle) * 250;
    if (x < arena.left + 50 || x > arena.right - 50 || y < arena.top + 50 || y > arena.bottom - 50) {
      gapAngle = offset - turn * direction;
    }
  }
  return {
    x: boss.x, y: boss.y, count: late ? 20 : 12, offset, gapAngle,
    gapWidth: late ? 0.41 : 0.49, duration, life: duration,
    // Include actual projectile and player radii at the closest legal distance.
    clearance: Math.asin(Math.min(1, (8 + player.radius) / (boss.radius + player.radius))),
    parryStart: 0.52, perfectStart: PERFECT_PARRY,
  };
}

export function rageAngles(warning) {
  const { count, offset, gapAngle, gapWidth } = warning;
  return Array.from({ length: count }, (_, index) => offset + index * TAU / count)
    .filter(angle => Math.cos(angle - gapAngle) < Math.cos(gapWidth + (warning.clearance || 0)));
}

function helioCue(p, player) {
  const h=p.helio;
  const {order, remaining:life, duration}=h;
  const open=h.phase==='warning' && !h.spent && !h.queued;
  const ready=open && life<=h.parryStart+1e-6;
  const precise=ready && life<=h.perfectStart+1e-6;
  const guard=h.guardOrder===order && p.elapsed<h.guardUntil;
  const committed=h.queued || h.committed===order;
  const c=p.counter;
  const close=Math.hypot(player.x-c.x,player.y-c.y)+(player.radius||0)<=c.radius;
  const shape=p.zones.find(z=>z.order===order).shape;
  let advice;
  if (p.type==='eclipseShelter') {
    const sheltered=close || Math.hypot(player.x-shape.x,player.y-shape.y)+(player.radius||0)<=shape.radius;
    advice=c.secured || p.hit ? (sheltered?'피난 중 · 발사 종료까지 유지':'가까운 피난 원으로 이동') : '큰 원은 피난 · 작은 원은 돌파';
  }
  else if (p.type==='relayCrossfire') advice=shape.x===shape.x2?'세로 포격 · 좌우 이동':'가로 포격 · 상하 이동';
  else advice=(shape.sweep>0?'시계':'반시계')+' 회전 · 광선 안쪽으로';
  if (guard) advice=h.perfect?'정밀 반사 · 대시 회복':'이번 공격 반사';
  else if (committed) advice='패링 예약 · 돌파 원으로 이동';
  else if (h.phase==='rest') advice='다음 위치로 이동';
  else if (precise) advice='지금 패링 · 대시 회복';
  else if (ready) advice='패링 가능 · 금색에 정밀 반격';
  else if (h.earlyUntil>p.elapsed) advice='파란 신호가 뜨면 다시 패링';
  else if (h.evadeOrder===order && h.evadeSuccess) advice='정밀 회피 · 남은 공격 피하기';
  else if (close && !p.hit && !c.secured) advice='발사 중 원 안에서 0.4초';
  else if (p.hit) advice+=' · 돌파 종료';
  return {
    name:p.label, advice, life, duration, helio:true, optional:open,
    phase:precise?'perfect':ready?'parry':guard||committed?'reflected':h.phase,
    parryStart:open?h.parryStart:0, perfectStart:open?h.perfectStart:0,
    step:p.steps>1?[order,p.steps]:null, hold:!p.hit && !c.secured ? c.hold/c.required : 0,
    nextPocket:p.pockets?.[order] && (h.phase==='active'||life<=1.1)
      ? (p.pockets[order].y>c.y?'다음 돌파 ↓':'다음 돌파 ↑') : '',
    secured:c.secured, spent:h.spent, guarded:guard, active:h.phase==='active',
  };
}

function chronoCue(p) {
  const h=p.chrono;
  const open=h.threatened && h.phase==='warning' && !h.spent && !h.queued;
  const ready=open && h.remaining<=h.parryStart+1e-6;
  const perfect=ready && h.remaining<=h.perfectStart+1e-6;
  const crossing=p.zones.some(z=>z.inGap&&!z.crossed&&!z.clipped);
  const rail=p.railExit;
  let advice=rail
    ? rail.returned ? !p.hit && !h.secured && h.departed ? '1번 선로 복귀 · 0.4초' : '청록색 선로에서 대기'
      : (rail.away>0?'아래':'위')+'로 회피 · 청록색이 되면 복귀'
    : p.type==='wakeMines'
      ? h.goal && !p.hit && !h.secured ? '잔향 회수 · 0.4초 유지' : p.reversed?'경로 역순 · 1번부터 폭발':'번호 순서대로 폭발 · 원 밖으로'
      : crossing?'통과 중 · 틈에서 대기':h.phase==='active'?'파문 안쪽에 머물기':'밝은 틈으로 이동';
  if(h.queued)advice=h.perfect?'정밀 반격 준비':'이번 공격 패링 예약';
  else if(perfect)advice='지금 패링 · 대시 회복';
  else if(ready)advice='패링 또는 대시로 회피';
  else if(open && h.earlyUntil>p.elapsed)advice='파란 신호가 뜨면 다시 패링';
  else if(h.danger)advice='위험 범위 밖으로';
  else if(h.blocker)advice=h.blocker.order+'번 우회 · 폭발 후 회수';
  else if(p.type==='wakeMines' && !h.active && h.phase==='active' && (p.hit || h.secured))advice='폭발 종료 · 반격 준비';
  let status=p.hit?'역전 실패 · 후속타 회피':h.secured?'역전 준비 · 남은 공격 피하기':
    h.hold>0?'역전 '+Math.floor(h.hold/h.required*100)+'%':
    p.type==='gravityWake'?'틈 통과 '+h.passes+'/2 · 끝까지 통과':
    rail?.returned && !h.departed?'이탈 실패 · 다음 기회':
    h.spent?'패링 사용 · 후속타 회피':h.queued?'패링 예약':h.active?'이전 공격 주의':'패링 1회 가능';
  if(h.active && h.phase==='warning' && h.danger)status='연속 공격 · 다음 '+h.order+'번';
  if(h.goal && !h.secured && !p.hit && h.hold===0){
    const left=p.duration-p.elapsed;
    status=left<h.required?'회수 종료 · 반격 준비':'회수 시간 '+(Math.ceil(left*10)/10).toFixed(1)+'초';
  }
  return {chrono:true,name:p.label,advice,status,phase:perfect?'perfect':ready?'parry':h.queued?'reflected':h.phase,
    step:[h.order,p.steps],life:h.remaining,duration:Math.max(h.duration,h.remaining),
    parryStart:open?h.parryStart:0,perfectStart:open?h.perfectStart:0,optional:open};
}

export function bossCue(boss, player) {
  if (!boss.active || boss.dead || boss.bombSequence) return null;
  const p = boss.activePattern;
  if (boss.transformTimer > 0) return { name: '장갑 전환', advice: '보스 무적 · 거리 확보', life: boss.transformTimer, duration: boss.transformDuration, phase: 'shift' };
  const timer = boss.parryWindow || boss.rageWarning;
  if (timer) {
    const { life, duration } = timer;
    const ready = life <= (timer.parryStart ?? duration) + 1e-6;
    const perfect = life <= PERFECT_PARRY + 1e-6;
    return {
      name: boss.rageWarning ? '분노 탄막' : '공격 반사',
      advice: !ready ? '탄막 사이로 이동 · 패링 준비' : perfect ? '지금 패링하면 대시 회복' : '패링 가능 · 금색에 정밀 반격',
      phase: !ready ? 'warning' : perfect ? 'perfect' : 'parry', life, duration,
      parryStart: timer.parryStart ?? duration, perfectStart: PERFECT_PARRY, optional: !!boss.rageWarning,
    };
  }
  if (boss.weakness > 0 || boss.groggy > 0) {
    const life = Math.max(boss.weakness, boss.groggy);
    const returnSkill = player.mainWeaponId==='beam-sword' ? '유령 참격' :
      player.characterId==='mika' ? '쌍성 질주' : player.characterId==='vesper' ? '벡터 스텝' : '';
    const returnHint = (boss.relayCharges!=null || boss.arkRoute) && returnSkill ? '후퇴 + '+returnSkill+' · 반격 복귀' : '';
    if (boss.chronoOpening && !boss.groggy) {
      const {linked,precise,rewind,route}=boss.chronoOpening;
      return {name:rewind?'시간 역전':precise?'정밀 반격':'코어 노출',phase:'open',life,duration:boss.exposureDuration,returnHint,
        advice:linked?(route==='fast'?'피해 ×2 · 노출 +0.7초':'피해 ×2 · 스킬 대기 −2초'):'집중 공격 · 피해 ×2'};
    }
    if (boss.helioOpening && !boss.groggy) {
      const {precise,linked}=boss.helioOpening;
      return {name:boss.breach?'근접 돌파':precise?'정밀 반격':'코어 노출', phase:'open',
        life, duration:boss.exposureDuration, returnHint, advice:linked?'피해 ×2 · 스킬 대기 −1.5초':'집중 공격 · 피해 ×2'};
    }
    return {
      name: boss.groggy > 0 ? '그로기' : boss.breach ? '근접 돌파 성공' : '코어 노출',
      advice: '집중 공격 ×' + Number(boss.damageMultiplier.toFixed(2)), returnHint,
      life, duration: Math.max(life, boss.exposureDuration || boss.groggyDuration || 1.8), phase: 'open',
    };
  }
  if (p?.helio) return helioCue(p,player);
  if (p?.chrono) return chronoCue(p);
  if (!p && boss.arkCharges!=null && boss.patternIndex===0) {
    return {name:'방주 도킹',advice:boss.arkRoute==='fast'?'역전 시 코어 노출 연장':'역전 시 스킬 대기시간 단축',life:0,duration:0,phase:'open'};
  }
  if (!p && boss.relayCharges!=null && boss.patternIndex===0) {
    return {name:'중계 동기화',advice:'조율 방전 2회당 반격 충전 1개',phase:'open',life:0,duration:0};
  }
  if (contactImminent(boss, player)) {
    return { phase: 'contact', name: '충돌 임박', advice: '붉은 경계 밖으로 이동',
      life: boss.contactCooldown, duration: boss.contactCooldown > 0 ? CONTACT_GRACE : 0 };
  }
  if (!p) return null;
  const c = p?.counter;
  const next = p?.nextFireIn > 0;
  const life = next ? p.nextFireIn : (p?.life ?? 0);
  const upcoming = next && p.zones.find(z => !z.fired && Math.abs(z.start + z.warning - p.elapsed - life) < 1e-6);
  const duration = next ? upcoming?.warning : p?.maxLife;
  return {
    phase: p.phase || 'warning', name: p.label || '',
    advice: c && p.hit ? '돌파 실패 · 남은 공격 회피' : p.advice,
    life, duration: Math.max(life, duration || 0),
    step: p?.steps > 1 ? [upcoming?.order ?? p.step, p.steps]
      : p?.chargeCount > 1 ? [p.chargeIndex, p.chargeCount] : null,
    hold: c && !p.hit ? Math.min(1, c.hold / c.required) : null, secured: !!c?.secured,
  };
}
