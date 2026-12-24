const profiles = Object.freeze({
  aegis: { color: '#8eeaff', effect: '피해 감소 35%' },
  mika: { color: '#ff94ce', effect: '연사 속도 +25%' },
  vesper: { color: '#ffcb71', effect: '공격 피해 +24%' },
  nox: { color: '#ff607b', effect: '스킬 충전 2배' },
  yuna: { color: '#6efadb', effect: '매초 체력 +2%' },
});

function profile(characterId) {
  return {characterId, ...profiles[characterId]};
}

export function createRelay(player) {
  return { ...profile(player.characterId), active: 0, window: 0, combo: '', comboTime: 0, comboColor: '', armed: 0 };
}

export function tickRelay(state, dt) {
  const { relay, player } = state;
  if (relay.active > 0 && relay.characterId === 'yuna' && !player.dead) {
    player.hp = Math.min(player.maxHp, player.hp + player.maxHp * .02 * Math.min(dt, relay.active));
  }
  relay.active = Math.max(0, relay.active - dt);
  relay.comboTime = Math.max(0, relay.comboTime - dt);
  relay.armed = Math.max(0, relay.armed - dt);
  if (!relay.active && relay.characterId !== player.characterId) Object.assign(relay, profile(player.characterId));
  relay.window = player.tagCooldown > 0 || player.stunTimer > 0 ? 0 : relay.armed;
}

export function armRelay(state) {
  if (!state.player.reserveCharacterId || state.player.tagCooldown >= 3) return;
  state.relay.armed = 3;
  state.relay.window = state.player.tagCooldown > 0 ? 0 : 3;
}

export function passRelay(state, outgoing, emit) {
  const { relay, player, stats } = state;
  const linked = relay.armed > 0;
  Object.assign(relay, profile(linked ? outgoing : player.characterId), { armed: 0, window: 0, active: linked ? 5 : 0 });
  stats.tags++;
  if (linked) {
    stats.relayBursts++;
    emit(state, 'relayBurst', { x: player.x, y: player.y, characterId: outgoing, color: relay.color, label: relay.effect });
  }
  return linked;
}

export function relayActive(state, id) {
  return state.relay.active > 0 && state.relay.characterId === id;
}

export function noxChargeTime(state) {
  return Math.max(state.resonance.profile === 'nox' ? state.resonance.active : 0,
    relayActive(state, 'nox') ? state.relay.active : 0);
}

export function comboColor(id) { return profiles[id].color; }
