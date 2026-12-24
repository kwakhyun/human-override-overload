import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AbilityIcon } from '../src/ui/abilities/AbilityIcon.jsx';

// Development-only visual review. Images come directly from the runtime manifest.
const groups = [
  ['이지스 · 펄스 소총', [['empPulse','EMP 펄스'],['aegisWard','방벽 전개'],['stratosRun','항공 지원'],['helixTempest','섬멸 모드']]],
  ['이지스 · 빔 소드', [['spectralSwordArray','환검진'],['phantomRend','유령 참격'],['imperialSwordDomain','천검 영역'],['heavenfallExecution','천검 낙하']]],
  ['미카 · 프리즘 링블레이드', [['prismRicochet','프리즘 연무'],['ribbonVortex','리본 와류'],['cometDuet','쌍성 질주'],['heartbeatCarnival','심장박동 카니발']]],
  ['베스퍼 · 폴딩 레일 피스톨', [['vectorStep','벡터 스텝'],['zeroMark','제로 마크'],['railBurst','레일 버스트'],['deadline','데드라인']]],
  ['녹스 · 판결식 모노와이어', [['censorGrid','검열 격자'],['nullAppeal','항소 무효'],['redWarrant','적색 영장'],['finalDecree','최종 판결']]],
];
const sizes = [24,32,48,64];
function Review() {
  const [fallback, setFallback] = useState(false);
  const [revision, setRevision] = useState(0);
  function toggleFallback() {
    if (fallback) setRevision(value => value + 1);
    else document.querySelectorAll('.review-grid .ability-art-icon > img').forEach(img => img.dispatchEvent(new Event('error')));
    setFallback(value => !value);
  }
  return <main>
    <header><p>HUMAN OVERRIDE · OVERLOAD</p><h1>전투 능력 심볼</h1><p>20종을 실제 표시 크기로 비교합니다. 투명 이미지와 대체 아이콘 모두 게임의 AbilityIcon 컴포넌트를 사용합니다.</p>
      <button type="button" aria-pressed={fallback} onClick={toggleFallback}>{fallback ? '아트 다시 불러오기' : '이미지 오류 시 대체 아이콘 보기'}</button>
      <span role="status">{fallback ? 'Phosphor 대체 아이콘' : 'ArtCraft 런타임 아트'}</span>
    </header>
    <div className="review-grid" key={revision}>{groups.map(([name, abilities]) => <section key={name}><h2>{name}</h2>{abilities.map(([id,label],i)=><article key={id} data-review-ability={id}>
      <div className="ability-name"><kbd>{['Q','E','F','R'][i]}</kbd><strong>{label}</strong><small>{id}</small></div>
      {sizes.map(size=><figure key={size} data-review-size={size}><AbilityIcon abilityId={id} className={`review-size-${size}`}/><figcaption>{size}px</figcaption></figure>)}
    </article>)}</section>)}</div>
  </main>;
}
const css = document.createElement('style');
css.textContent = `*{box-sizing:border-box}body{margin:0;background:#080d15;color:#edf5ff;font:14px/1.5 system-ui,sans-serif}main{max-width:1300px;margin:auto;padding:32px 24px 64px}header{margin-bottom:28px}header p:first-child{color:#8abdd1;letter-spacing:.2em;font-size:12px}h1{font-size:32px;margin:6px 0}header p{color:#a5b8cb}button{color:#def7ff;background:#173648;border:1px solid #45839c;border-radius:6px;padding:10px 14px;cursor:pointer}button:focus-visible{outline:3px solid #a7efff;outline-offset:3px}[role=status]{margin-left:16px;color:#a5b8cb}.review-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}.review-grid section{background:#101925;border:1px solid #26384c;border-radius:10px;padding:16px}h2{font-size:18px;margin:0 0 12px}article{display:grid;grid-template-columns:minmax(110px,1fr) 40px 44px 60px 76px;gap:8px;align-items:center;border-top:1px solid #233145;min-height:100px}.ability-name{min-width:0}.ability-name strong{display:block;font-size:14px}.ability-name small{display:block;color:#8096ad;font-size:10px;overflow-wrap:anywhere}kbd{color:#8faac6;font:11px ui-monospace,monospace}figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:6px}figcaption{font-size:10px;color:#8da4bd}.review-size-24{--ability-icon-size:24px}.review-size-32{--ability-icon-size:32px}.review-size-48{--ability-icon-size:48px}.review-size-64{--ability-icon-size:64px}@media(max-width:850px){.review-grid{grid-template-columns:1fr}}@media(max-width:440px){main{padding:20px 12px}.review-grid section{padding:12px}article{grid-template-columns:minmax(78px,1fr) 28px 36px 52px 68px;gap:4px}.ability-name strong{font-size:12px}[role=status]{display:block;margin:10px 0 0}}`;
document.head.append(css);
createRoot(document.getElementById('root')).render(<Review/>);
