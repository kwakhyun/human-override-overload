import { SIGNATURE_PATTERN_BANNERS } from './combatPresentation.js';

const names = {
  radial: '방사 탄막', sweep: '회전 광선', bombs: '연쇄 폭격', rings: '충격파',
  charge: '직선 돌진', multiCharge: '연속 돌진',
};
const percent = ratio => Math.min(100, Math.max(0, ratio * 100)) + '%';

export function BossCue({ boss }) {
  const cue = boss.cue;
  if (!cue) return null;
  const { phase, life, duration, step, hold, secured } = cue;
  const label = cue.name || names[boss.pattern] || SIGNATURE_PATTERN_BANNERS[boss.pattern]?.[0]?.replace(/^⚠\s*/, '') || '공격 예고';
  const advice = cue.helio ? cue.advice : secured ? '돌파 성공 · 남은 공격 피하기' : hold > 0 ? '돌파 중 · 원 안에 머무르세요' : cue.advice;
  const ratio = duration > 0 ? life / duration : 0;
  const decimals = cue.parryStart ? 2 : 1;
  const scale = 10 ** decimals;
  return <section className={'duel-cue is-' + phase} aria-label="보스 대응">
    <header>{label}{step && <sup>{step.join(' / ')}</sup>}</header>
    <p>{advice}</p>
    {duration > 0 && <time>{(Math.ceil(life * scale - 1e-6) / scale).toFixed(decimals)}초</time>}
    {duration > 0 && <footer aria-hidden="true" style={{
      '--beat': percent(ratio), '--reflect': percent((cue.parryStart || 0) / duration),
      '--perfect': percent((cue.perfectStart || 0) / duration),
    }}><i /></footer>}
    {boss.arkCharges!=null && <div className="helio-status">
      <b aria-label={`호송 충전 ${boss.arkCharges}개`}>{boss.arkRoute==='fast'?'추진':'정비'} {Array.from({length:3},(_,i)=>
        <i data-lit={i<boss.arkCharges} key={i}/>)}</b>
      <span>{cue.status || (cue.optional ? '분노 탄막 · 이동 또는 패링' :
        phase==='shift' ? '다음 공격 준비' : cue.returnHint || (duration>0?'코어 집중 공격':'1번 선로 이탈 후 복귀'))}</span>
    </div>}
    {boss.relayCharges!=null && <div className="helio-status">
      <b aria-label={`중계 충전 ${boss.relayCharges}개`}>중계 {Array.from({length:3},(_,i)=>
        <i data-lit={i<boss.relayCharges} key={i}/>)}</b>
      <span>{cue.helio ? cue.nextPocket ? cue.nextPocket : secured ? '돌파 성공 · 후속타 주의' : hold>0 ? '돌파 '+Math.floor(hold*100)+'%'
        : cue.guarded ? '이번 공격 차단' : cue.active ? '공격 지속 중' : cue.spent ? '패링 사용 · 이동해 회피' : '패링 1회 가능'
        : phase==='open' && duration>0 ? cue.returnHint || '코어 집중 공격' : cue.optional ? '분노 탄막 · 이동 또는 패링' : '방전 2회당 1개'}</span>
    </div>}
  </section>;
}
