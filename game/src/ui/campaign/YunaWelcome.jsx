import { useRef } from 'react';
import { Broadcast, ArrowRight, Waves } from '@phosphor-icons/react';
import { useDialogFocusTrap } from '../useDialogFocusTrap.js';
import { AbilityIcon } from '../abilities/AbilityIcon.jsx';
import './yuna.css';

export const YUNA_KIT = Object.freeze([
  { key: 'Q', id: 'sonarBeacon', name: '탐색 부표', detail: '부표 설치 · 감속', description: '메아리를 2칸 채웁니다. 부표는 4초 동안 음파를 내보내 주변 적을 느리게 합니다.' },
  { key: 'E', id: 'rescueBuoy', name: '구조 부표', detail: '탄막 제거 · 보호', description: '주변의 적 탄환을 없애고 5초 동안 최대 100의 피해를 막는 보호막을 펼칩니다.' },
  { key: 'F', id: 'tidalTow', name: '견인 파도', detail: '끌어당김 · 폭발', description: '적을 한곳에 끌어모아 메아리를 터뜨립니다. 탐색 부표 범위 안에 쓰면 피해가 50% 늘어납니다.' },
  { key: 'R', id: 'whaleSong', name: '고래의 노래', detail: '광역 파동 · 회복', description: '최대 체력의 8%를 즉시 회복하고, 음파로 주변 적을 세 번 공격합니다.' },
]);

export function YunaWelcome({ portrait, deck, onContinue }) {
  const root = useRef(null);
  useDialogFocusTrap(root);
  return (
    <main className="yuna-welcome" ref={root} tabIndex={-1} aria-labelledby="yuna-name">
      <img className="yuna-deck" alt="" src={deck} />
      <img className="yuna-figure" alt="공명 작살총을 든 유나" src={portrait} />
      <section>
        <small><Broadcast weight="bold" /> 새 전투원 합류</small>
        <h1 id="yuna-name">유나 <em>YUNA</em></h1>
        <p className="yuna-role">해저 구조 엔지니어　/　제어 · 회복</p>
        <h2><Waves weight="bold" /> 공명 작살총</h2>
        <p>작살을 네 번 맞히면 <strong>해류 메아리</strong>가 터져 주변 적도 피해를 받습니다. 탐색 부표로 메아리 두 칸을 먼저 채워 보세요.</p>
        <ul>{YUNA_KIT.map(skill =>
          <li key={skill.id}><AbilityIcon abilityId={skill.id} /><span><b>{skill.key}</b> {skill.name}</span></li>
        )}</ul>
        <p className="yuna-growth">탐색 부표는 바로 쓸 수 있습니다. 기지에서 동기화 코어로 음파 링크를 강화해 다음 스킬을 여세요.</p>
        <footer>
          <button type="button" className="yuna-keep" onClick={() => onContinue(false)}>현재 선봉 유지</button>
          <button type="button" className="yuna-lead" data-dialog-initial-focus onClick={() => onContinue(true)}>유나를 선봉으로 <ArrowRight weight="bold" /></button>
        </footer>
      </section>
    </main>
  );
}
