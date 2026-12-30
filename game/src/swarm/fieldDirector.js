import { ULTIMATE_BREAK } from './midBossCombat.js';

// The formation is read front to back within each portal. Letters represent
// actual units, so changing a flank does not roll the composition a second time.
const unit = { D:'hunter', R:'suppressor', S:'brute', C:'siegeWalker' };
const sectors = {
  'wrong-engine-core': {
    names:['외곽 추격대','측면 지원대','관문 공성대'], gates:[0,1,2,3,4,5,6,7],
    groups:['DDDDDDDD','DDDRDDRD','DDRDSRDR'], pace:[1,.94,.96], packet:12,
    advice:'자폭 범위가 고정되면 원 밖으로 대시',
  },
  'glass-dune': {
    // Slow, separated crossfire. Reserve the heaviest sniper teams for the last third.
    curve:[4,10,18,30,44,57,70,84,100], rest:[.34,.42,.36],
    names:['모래 척후대','대각 저격진','거울 십자포화'], gates:[1,5,7,3,0,4,2,6],
    groups:['DDDRDDRD','DRDSRRDS','RSDSRSSS'], pace:[1,.89,.87], packet:10,
    advice:'레이저를 가로질러 이동 · 저격수 우선',
  },
  'abyssal-archive': {
    // Three swells with small follow-ups. Two sustained rushes after the guardian.
    curve:[5,9,22,28,46,55,74,82,100], rest:[.24,.29,.25],
    names:['잠항 편대','양면 추격대','심해 포위망'], gates:[0,4,1,5,2,6,3,7],
    groups:['DDDDDDDR','DDRDDDDR','DDDSDRRD'], pace:[1.06,1.16,1.17], packet:18,
    advice:'양쪽에서 오는 적을 한곳으로 유인',
  },
  'neon-foundry': {
    curve:[3,11,16,29,36,50,68,79,100], rest:[.29,.39,.42],
    names:['주조 호위대','작업장 진압대','이중 포격대'], gates:[0,0,4,4,2,2,6,6],
    groups:['DDRDDRRD','RDRSRRDR','SRRRDSRR'], pace:[.96,1.02,.92], packet:16,
    advice:'사선 밖으로 이동한 뒤 포격병 측면 공격',
  },
  'storm-spire': {
    curve:[4,9,15,23,33,46,61,79,100], rest:[.37,.32,.27],
    names:['선회 편대','회전 저격진','역풍 포위망'], gates:[0,3,6,1,4,7,2,5],
    groups:['DDDRDDDR','SDDRDDRS','DSDRSSDR'], pace:[1.08,1.07,1.1], packet:12,
    advice:'조준선이 멈추면 반대 방향으로 돌기',
  },
  'gene-vault': {
    curve:[3,8,18,25,40,53,67,82,100], rest:[.24,.44,.32],
    names:['배양체 떼','엄호 분대','키메라 교차사격'], gates:[1,7,5,3,2,6,4,0],
    groups:['DDDDRDDR','DRRDDRRS','DRSRDRSR'], pace:[1,.96,1.05], packet:13,
    advice:'소총 사격을 옆으로 피한 뒤 반격',
  },
  'eclipse-relay': {
    names:['중계기 교란대','접속 차단대','송신대 포위망'], gates:[0,4,2,6,1,5,3,7],
    groups:['DDRRDRDS','DRDSRDDR','DRRSRDSR'], advice:'점령 원에 들어오는 추격기부터 제거',
  },
  'ark-transit': {
    names:['방주 추격대','측면 차단대','도킹 저지대'], gates:[4,3,5,0,7,2,6,1],
    groups:['DDDRDDRR','RRDDRDRS','DDRSRDSR'], advice:'방주를 따라 움직이며 선두의 적 제거',
  },
  'sovereign-throne': {
    names:['인증고 수비대','귀환로 매복대','왕좌 저격진'], gates:[5,1,3,7,2,0,6,4],
    groups:['RDRDSRDR','DRSRDRDS','SRSDRSRD'], advice:'인증 키 운반 중 저격선 밖으로 이동',
  },
};

export function fieldBand(state, index = state.killedEnemies) {
  const m = state.expedition.mission;
  const progress = m ? m.progress : index / state.enemyBudget;
  return progress < .28 ? 0 : progress < .71 ? 1 : 2;
}

export function fieldGate(state, index) {
  const gates = sectors[state.regionId].gates;
  const stride = state.expedition.mission ? 4 : 8;
  return gates[Math.floor(index / stride) % gates.length];
}

export function fieldUnit(state, index) {
  const objective = !!state.expedition.mission;
  if (state.signalRun && index < 8) return 'hunter';
  const band = fieldBand(state, index);
  const group = sectors[state.regionId].groups[band];
  if (!objective && state.regionId === 'wrong-engine-core' && index < 36) return 'hunter';
  // Every siege walker has an escort. Keep them out of short opening legs.
  const siegeInterval = state.regionId === 'neon-foundry' ? 19 : 31;
  if (band === 2 && (index + state.enemyProfile.reinforcement.offset) % siegeInterval === 0) return unit.C;
  if (state.signalRun === 6 && index >= 22) {
    return unit[(band === 1 ? 'RDRDRDSR' : 'RRDSRRDS')[index % 8]];
  }
  return unit[group[index % group.length]];
}

export function fieldWave(state, base, last) {
  if (!base || !state.expedition) return base;
  const sector = sectors[state.regionId];
  const rescue = !!state.signalRun;
  const linked = state.signalRun === 6;
  const i = state.surgeIndex;
  const remaining = state.enemyBudget - state.spawnedEnemies;
  // Curves are cumulative percentages of the regional budget. Decide the
  // current formation from its midpoint, including waves spanning two bands.
  const target = sector.curve?.[i] ?? 100;
  const count = linked ? [14,18,22,28][i] ?? remaining
    : rescue || !sector.curve ? base.count
      : Math.round(state.enemyBudget * target / 100) - state.spawnedEnemies;
  const size = last ? remaining : Math.min(remaining, Math.max(1, count));
  const band = fieldBand(state, state.spawnedEnemies + size * .5);
  const pace = rescue ? 1 : sector.pace[band];
  return {
    ...base, label: linked && i >= 1 ? ['','선발 사격조','교차 사격조','배양실 최종 봉쇄'][i] : sector.names[band],
    count: size,
    rate: base.rate * pace, packet: !rescue && i === 0 ? count : rescue ? 8 : sector.packet,
    rest: linked ? .51 : rescue ? .32 : sector.rest?.[band] ?? .32,
    warningLead: rescue ? .88 : base.warningLead / pace,
  };
}

export function missionReinforcements(m) {
  const band = m.progress < .28 ? 0 : m.progress < .71 ? 1 : 2;
  if (m.kind === 'relays') return [[3,2.65],[4,2.8],[5,2.95]][band];
  if (m.kind === 'escort') return m.route === 'fast' ? [5,2.05] : [4,2.45];
  return m.carrying ? [3,1.8] : band === 2 ? [5,2.4] : [4,2.28];
}

export function fieldReadout(state) {
  const e = state.expedition;
  if (!e || state.phase !== 'swarm' || e.clearTransition || e.awaitingBossEntry) return null;
  const mid = e.midBoss;
  const guardian = mid?.spawned && !mid.defeated && state.enemies.find(x=>x.id===mid.enemyId && !x.dead);
  if (guardian) {
    const g=guardian, p=g.activePattern, stunned=g.specialState==='stagger', recovery=g.specialState==='recover';
    return {
      kind:'guardian', label:g.koreanName, hp:g.hp, maxHp:g.maxHp,
      move:p?.nameKo, phase:g.specialState, life:p?.life ?? g.specialTimer,
      countered: !!p?.countered, counterPercent: Math.round(ULTIMATE_BREAK * 100),
      duration:p?.maxLife ?? g.specialDuration, breakValue:g.breakValue||0,
      advice:stunned?'차단 성공 · 피해 2배':recovery?'공격 후 빈틈 · 피해 1.45배':p?.advice||'예고 중 집중 공격으로 차단',
    };
  }
  const wave = state.surgeWarning;
  const band = fieldBand(state);
  const sector = sectors[state.regionId];
  let joined;
  if (state.signalRun === 6) {
    for (const gun of state.enemies) {
      if (!gun.dead && gun.fieldAim?.linked && (!joined || gun.fieldAim.life < joined.fieldAim.life)) joined = gun;
    }
  }
  return {
    section: band + 1,
    kind: joined?'volley':wave?'incoming':'field',
    label: joined ? '집중 사격 경보' : wave?.label || state.activeSurge?.label || state.currentFormation || sector.names[band],
    advice: joined ? (state.player.invulnerability > 0 ? '분홍색 사선 밖으로 이동' : '옆으로 대시 · 완벽 회피로 사격 차단')
      : state.fieldReversal > 0 ? '역습 성공 · 집중 사격 차단'
      : state.terrain?.tactics?.notice || (wave ? sector.advice : state.terrain?.tactics?.hint || sector.advice),
    notice: state.terrain?.tactics?.notice || (e.mission && e.mission.elapsed < 8 ? state.terrain?.tactics?.hint : null),
    direction: wave?.direction,
    life: joined ? joined.fieldAim.life : wave?.startsIn,
  };
}
