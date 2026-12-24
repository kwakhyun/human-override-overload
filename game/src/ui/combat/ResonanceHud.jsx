import { Waveform } from '@phosphor-icons/react';
import { formatCooldown } from './cooldownPresentation.js';
import './resonance.css';

export function ResonanceHud({ hud }) {
  const meter = hud?.resonance;
  if (!meter || hud.expedition?.clearTransition) return null;

  const { charge, chain, color, active, effect, duration, perfect } = meter;
  const yuna = hud.player?.characterId === 'yuna' ? hud.player : null;
  const ready = charge === 100;
  const mode = active > 0 ? 'active' : ready ? 'ready' : 'charging';
  const amount = active > 0 ? `${formatCooldown(active)}초` : `${Math.floor(charge)}%`;
  const detail = meter.pulseTime > 0 ? '유나 · 소나 펄스'
    : active > 0 ? effect
    : ready ? '대시로 발동'
    : perfect > 0 ? '완벽 회피'
    : chain >= 2 ? `${chain}연속 처치`
    : hud.boss ? '보스 타격 · 회피' : '처치 · 완벽 회피';
  const status = active > 0 ? `공명 발동. 피해량 30% 증가. ${effect}${meter.yunaLink ? '. 유나 소나 펄스 지원' : ''}`
    : ready ? '공명 충전 완료. 다음 대시로 발동합니다.' : '';

  return (
    <div className={`resonance-strip is-${mode}`} style={{ '--res-color': color }}>
      <Waveform weight="bold" aria-hidden="true" />
      <strong>공명 {amount}</strong>
      {yuna && <div className="harpoon-gauge" aria-label={`해류 메아리 ${yuna.yunaEcho} / 4`}>
        <b>메아리</b>
        {[0,1,2,3].map(i => <i key={i} className={i < yuna.yunaEcho ? 'is-lit' : ''} />)}
      </div>}
      {hud.player?.yunaShield > 0
        ? <span className="harpoon-shield">보호 {Math.ceil(hud.player.yunaShield)}<span> · {Math.ceil(hud.player.yunaShieldTimer)}초</span></span>
        : <span className={yuna ? 'harpoon-hint' : ''}>{detail}</span>}
      {!yuna && meter.yunaLink > 0 && meter.pulseTime <= 0 && <b className="resonance-link">유나 {meter.yunaLink}단계</b>}
      <div className="resonance-track" aria-hidden="true">
        <i style={{ transform: `scaleX(${active > 0 ? active / duration : charge / 100})` }} />
      </div>
      <div className="visually-hidden" role="status" aria-live="polite">{status}</div>
    </div>
  );
}
