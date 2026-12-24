import { getPlayableCharacter } from '../../game/content/characters.js';
import { formatCooldown } from './cooldownPresentation.js';

const accents = { aegis: '#82efff', mika: '#ff95da', vesper: '#ffd789', nox: '#ff8590', yuna: '#75ffdf' };
const fraction = (remaining, total) => Math.max(0, Math.min(1, remaining / total));

// The effect belongs to the outgoing fighter. The button always names the
// incoming fighter, including during the ordinary switch cooldown.
export function relayPresentation({ player = {}, relay, expedition } = {}) {
  const reserve = player.reserveCharacterId && getPlayableCharacter(player.reserveCharacterId);
  const blocked = player.stunned || player.hp <= 0;
  const enabled = Boolean(reserve && !blocked && player.tagReady);
  const available = enabled && relay?.window > 0 && !expedition?.clearTransition;
  const active = reserve && relay?.active > 0 && !expedition?.clearTransition;
  const phase = active ? 'active' : available ? 'window' : 'idle';
  const provider = getPlayableCharacter(relay?.characterId || player.characterId);
  const effect = relay?.effect || '';
  const seconds = active ? relay.active : available ? relay.window : 0;
  const duration = active ? 5 : 3;
  const timer = seconds ? formatCooldown(seconds) + '초' : '';
  const status = blocked ? '행동 불가' : available ? '연계 교대' : enabled ? '교대 가능'
    : player.tagCooldown > 0 ? formatCooldown(player.tagCooldown) + '초' : '대기';
  const tip = available ? '지금 교대하면 ' + effect + ' · 기회 ' + timer + ' 남음'
    : active ? provider.koreanName + ' 지원 · ' + effect + ' · ' + timer
    : effect ? '스킬 사용 후 3초 안에 교대하면 ' + effect : '';
  const label = reserve ? ['T · ' + reserve.koreanName + ' 교대', !enabled && status, tip].filter(Boolean).join('. ') : '';
  const combo = !expedition?.clearTransition && relay?.comboTime > 0 ? relay.combo : '';
  return {
    phase, timer, status, label, effect, enabled, combo,
    target: reserve?.koreanName, provider: provider.koreanName,
    accent: accents[reserve?.id], color: relay?.color || accents[provider.id],
    progress: fraction(seconds, duration),
    cooldown: 1 - fraction(player.tagCooldown || 0, player.tagCooldownMax || 10),
  };
}
