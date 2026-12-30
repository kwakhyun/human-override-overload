import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { BattleLoadFailure, watchBattleLoad } from "../combat/BattleLoadFailure.jsx";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  Coins,
  Crosshair,
  FastForward,
  HouseLine,
  Pause,
  Play,
  Pulse,
  ShieldStar,
  Sparkle,
  Target,
  Trash,
} from "@phosphor-icons/react";
import { BOOST_COST, DEFENSE_TOWER_DEFINITIONS, getDefenseStage } from "../../defense/content.js";
import { protocolOptions } from "../../defense/operations.js";
import "./garrison.css";
import { useDialogFocusTrap } from "../useDialogFocusTrap.js";

const DEFENSE_GUIDE_STEPS = Object.freeze([
  Object.freeze({ target: "core", kicker: "01 · 방어 목표", title: "헤이븐 방벽을 지키세요", description: "세 갈래 길로 들어온 적이 중앙에 도달하면 방벽이 손상됩니다. 내구도가 0이 되면 방어에 실패합니다." }),
  Object.freeze({ target: "field", kicker: "02 · 포탑 배치", title: "04번과 06번부터 지키세요", description: "04번에 펄스 포탑을 짓고 06번에도 하나 더 지으세요. 첫 공세 전에 철거하면 건설 비용을 전부 돌려받습니다." }),
  Object.freeze({ target: "palette", kicker: "03 · 포탑 강화", title: "2단계에서 특성을 고르세요", description: "포탑 버튼을 길게 누르거나 마우스를 올리면 사거리가 보입니다. 포탑을 2단계로 강화하면 두 가지 특성 중 하나를 고를 수 있습니다." }),
  Object.freeze({ target: "wave", kicker: "04 · 집중 사격", title: "적을 눌러 집중 사격하세요", description: "조준선이 보이면 해당 적을 눌러 충전을 끊으세요. 저격은 EMP로도 막을 수 있습니다. 궤도 포격은 명령을 내린 뒤 목표 지점을 누르세요." }),
]);

function DefenseSpotlightGuide({ stepIndex, onNext, onBack, onSkip }) {
  const modalRef = useRef(null);
  const step = DEFENSE_GUIDE_STEPS[stepIndex];
  const [targetBounds, setTargetBounds] = useState(null);
  useLayoutEffect(() => {
    const root = modalRef.current?.closest('.defense-runtime-screen');
    const selectors = { core: '.hd-core', field: '.hd-board', palette: '[data-defense-tower-palette],.hd-management', wave: '.defense-command-actions' };
    const target = root?.querySelector(selectors[step?.target]);
    if (!target) return;
    const measure = () => {
      const r = target.getBoundingClientRect();
      setTargetBounds({ left: r.left + 2, top: r.top + 2, width: Math.max(0, r.width - 4), height: Math.max(0, r.height - 4), right: 'auto', bottom: 'auto' });
    };
    measure(); const observer = new ResizeObserver(measure); observer.observe(target);
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, [step?.target]);
  useDialogFocusTrap(modalRef, Boolean(step));
  if (!step) return null;
  const final = stepIndex === DEFENSE_GUIDE_STEPS.length - 1;
  return (
    <section className={`defense-guide-overlay is-${step.target}`} data-defense-guide-step={stepIndex + 1} aria-label={`방어전 도움말 ${stepIndex + 1}단계`}>
      <div className={`defense-guide-spotlight is-${step.target}`} style={targetBounds || { display: "none" }} aria-hidden="true" />
      <article className="defense-guide-card" role="dialog" aria-modal="true" aria-labelledby="defense-guide-title" ref={modalRef} tabIndex={-1}>
        <div className="defense-guide-copy">
          <small>{step.kicker} · 레아</small>
          <h2 id="defense-guide-title">{step.title}</h2>
          <p>{step.description}</p>
          <div className="defense-guide-progress" aria-label={`${DEFENSE_GUIDE_STEPS.length}단계 중 ${stepIndex + 1}단계`}>
            {DEFENSE_GUIDE_STEPS.map((item, index) => <i className={index <= stepIndex ? "is-active" : ""} key={item.target} />)}
          </div>
          <footer>
            <button type="button" className="defense-guide-skip" onClick={onSkip}>가이드 건너뛰기 <kbd>ESC</kbd></button>
            <span>
              <button type="button" disabled={stepIndex === 0} onClick={onBack}><ArrowLeft weight="bold" /> 이전</button>
              <button type="button" className="defense-guide-next" onClick={onNext}>{final ? "배치 시작" : "다음"}<ArrowRight weight="bold" /></button>
            </span>
          </footer>
        </div>
      </article>
    </section>
  );
}


export function DefenseArenaScreen({ stageId, doctrineId, assets, sfx, showTutorial = false, onTutorialComplete, onFinish, onBase }) {
  const [loadFailure, setLoadFailure] = useState(null);
  const hostRef = useRef(null);
  const controllerRef = useRef(null);
  const finishRef = useRef(onFinish);
  finishRef.current=onFinish;
  const [hud, setHud] = useState(null);
  const [loadProgress, setLoadProgress] = useState(0);
  const [tutorialStep, setTutorialStep] = useState(showTutorial ? 0 : -1);
  const [leaving,setLeaving]=useState(false);
  const [padsOpen,setPadsOpen]=useState(false);
  const [peek,setPeek]=useState(null);
  const hold=useRef(null);
  const [flash,setFlash]=useState("");
  const timer=useRef(0);
  const ready=useRef(false);
  const stage = getDefenseStage(stageId);
  const tutorialActive = tutorialStep>=0;
  const choosing=Boolean(hud?.choices?.length);
  const modal=tutorialActive||leaving||choosing||padsOpen;
  const modalRef=useRef(modal);
  modalRef.current=modal;

  useEffect(() => setTutorialStep(showTutorial ? 0 : -1), [showTutorial, stageId]);
  const notice=useCallback((text)=>{
    window.clearTimeout(timer.current);
    setFlash(text);
    timer.current=window.setTimeout(()=>setFlash(""),1900);
  },[]);

  const stopHold=useCallback(()=>{
    if(!hold.current)return;
    window.clearTimeout(hold.current.timer);
    hold.current=null;
    setPeek(null);
    controllerRef.current?.previewTower(null);
  },[]);

  useEffect(()=>{
    const interrupt=()=>{
      stopHold();
      controllerRef.current?.interrupt();
    };
    const visibility=()=>{if(document.hidden)interrupt();};
    document.addEventListener("visibilitychange",visibility);
    window.addEventListener("blur",interrupt);
    window.addEventListener("pagehide",interrupt);
    return ()=>{
      window.clearTimeout(hold.current?.timer);
      document.removeEventListener("visibilitychange",visibility);
      window.removeEventListener("blur",interrupt);
      window.removeEventListener("pagehide",interrupt);
    };
  },[stopHold]);

  useEffect(()=>{stopHold();},[hud?.selectedNodeId,modal,hud?.aiming,stopHold]);

  const closePads=(id)=>{
    setPadsOpen(false);
    if(!id)return;
    controllerRef.current?.setSuspended(false);
    controllerRef.current?.selectNode(id);
  };

  const finishTutorial = useCallback(() => {
    controllerRef.current?.setSuspended(false);
    setTutorialStep(-1);
    if(showTutorial)onTutorialComplete?.();
  }, [onTutorialComplete,showTutorial]);

  const advanceTutorial = useCallback(() => {
    if (tutorialStep >= DEFENSE_GUIDE_STEPS.length - 1) finishTutorial();
    else setTutorialStep((step) => Math.min(DEFENSE_GUIDE_STEPS.length - 1, step + 1));
  }, [finishTutorial, tutorialStep]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    let cancelled = false;
    let controller = null;
    const load = watchBattleLoad(setLoadFailure);
    void import("../../phaser/createDefenseGame.ts").then(({ createDefenseGame }) => {
      if (cancelled) return;
      controller = createDefenseGame(host, {
        onHud: (nextHud) => !cancelled && setHud(nextHud),
        onEvent: (event) => {
          if (cancelled) return;
          if(event.type==="defenseEmptyStrike")notice("범위 안에 적이 없습니다.");
          if(event.type==="defenseWaveCleared")notice(event.wave+"차 방어 성공 · 다음 공세를 준비하세요.");
          if(event.type==="defenseCastBroken")notice("충전 차단 · 지휘 에너지 +4");
          if(event.type==="defenseProtocolInstalled")notice(event.name+" 적용");
          if(event.type==="defenseTowerJammed")notice("포탑 교란 · 3초간 사격 불가");
          if(event.type==="defenseTowerBoosted")notice("과급 · 8초 동안 공격 속도 +75%");
          if (event.type === "defenseNodeSelected" || event.type==="defenseFocusChanged" || event.type === "defenseTargetPriorityChanged") sfx.play("defenseSelect");
          else if (event.type === "defenseTowerBuilt") sfx.play("defenseBuild");
          else if (event.type === "defenseTowerUpgraded" || event.type === "defenseTowerSpecialized" || event.type==="defenseTowerBoosted" || event.type==="defenseProtocolInstalled") sfx.play("defenseUpgrade");
          else if (event.type === "defenseTowerSold") sfx.play("defenseSell");
          else if (event.type === "defenseEarlyWaveCalled" || event.type === "defenseWaveStarted") sfx.play("defenseWave");
          else if (event.type === "defenseWaveCleared") sfx.play("defenseClear");
          else if (event.type === "defenseAbilityActivated") sfx.play("defenseAbility");
          else if (event.type === "defenseCoreHit") sfx.play("defenseBreach");
          else if (event.type === "defenseCoreRepaired") sfx.play("defenseRepair");
          else if (event.type === "defenseEnemyDestroyed" && event.elite) sfx.play("defenseEliteDown");
          else if (event.type === "defenseTowerFired") sfx.play("towerShot");
          else if (event.type === "defenseEnemyHit") sfx.play("enemyHit");
          else if (event.type === "defenseVictory") sfx.play("victory");
          else if (event.type === "defenseDefeat") sfx.play("defenseDefeat");
        },
        onFinish: (result) => !cancelled && finishRef.current(result),
        onLoadProgress: (progress) => {
          load.progress();
          if (!cancelled) setLoadProgress(progress);
        },
        onLoadError: () => load.fail("assets"),
        onReady: () => {
          load.stop();
          if (cancelled) return;
          ready.current = true;
          controller?.setSuspended(modalRef.current);
          setLoadProgress(1);
        },
      }, stageId, doctrineId);
      controllerRef.current = controller;
    }, () => load.fail("module")).catch(() => load.fail("runtime"));
    return () => {
      cancelled = true;
      load.stop();
      ready.current=false;
      window.clearTimeout(timer.current);
      controllerRef.current = null;
      controller?.destroy();
    };
  }, [doctrineId, notice, sfx, stageId, loadFailure]);

  useEffect(() => {
    if(!ready.current)return;
    if(leaving||choosing||padsOpen)controllerRef.current?.setSuspended(true);
    else controllerRef.current?.setSuspended(tutorialActive);
  }, [loadProgress,tutorialActive,leaving,choosing,padsOpen]);

  const pick = useCallback(id=>controllerRef.current?.chooseProtocol(id),[]);
  useEffect(() => {
    if (loadFailure) return undefined;
    const escape = (event) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (tutorialActive && ["Escape", "Enter", " ", "ArrowRight", "ArrowLeft"].includes(event.key)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.key === "Escape") finishTutorial();
        else if (event.key === "ArrowLeft") setTutorialStep((step) => Math.max(0, step - 1));
        else advanceTutorial();
        return;
      }
      if(choosing && ["1","2","3"].includes(event.key)){
        event.preventDefault();event.stopImmediatePropagation();
        pick(hud.choices[Number(event.key)-1].id);
        return;
      }
      // Phaser buffers keydown until its next frame. Never queue a build
      // or wave launch while a dialog is open, even if it closes this frame.
      if(modal && event.key!=="Escape" && event.key!=="Tab"){
        event.stopImmediatePropagation();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        if(padsOpen)setPadsOpen(false);
        else if(leaving)setLeaving(false);
        else if(hud?.aiming||hud?.selling)controllerRef.current?.cancelAim();
        else if(!choosing)controllerRef.current?.setSpeed(hud?.simulationSpeed === 0 ? 1 : 0);
      }
      if(event.key===" " && !modal)event.preventDefault();
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [advanceTutorial, finishTutorial, hud?.simulationSpeed, hud?.aiming,hud?.selling,hud?.choices,tutorialActive,leaving,modal,pick,choosing,padsOpen,loadFailure]);

  const tower=hud?.selectedTower;
  const def=tower && DEFENSE_TOWER_DEFINITIONS[tower.type];
  const cost=tower && tower.rank<3 ? Math.round(def.cost*(.7+tower.rank*.45)) : 0;
  const pad=hud?.selectedNodeId?.slice(-2)||"—";
  const priorityLabels = { first: "선두", strong: "강적", cluster: "밀집" };
  const enemyLabels = { hunter: "드론", rifleman: "장갑", sniper: "저격", siegeWalker: "공성", elite: "정예" };
  const abilityIcons = { empSweep: Pulse, orbitalStrike: Crosshair, emergencyRepair: ShieldStar };
  const combat=hud?.phase==="wave";
  const firstWave=hud?.wave===1&&!combat;
  const finalWave=combat&&hud.wave===hud.totalWaves;
  const threat=hud?.threat;
  const canCall=hud?.towerCount && hud?.readyToStart;
  const title=threat?.role==="siegeWalker"?"주포 충전":"포탑 교란";
  const slots=hud?.protocols||[];
  const message=peek?peek.role+" · 손을 떼면 미리보기 종료"
    :hud?.aiming?"적 무리를 누르면 발사합니다."
    :hud?.selling?"한 번 더 누르면 철거합니다."
    :flash || (hud?.simulationSpeed===0 ? "일시 정지 중에도 포탑을 짓고 강화할 수 있습니다."
    :firstWave && !hud?.towerCount ? (stage.order===1?"04·06번에 펄스 포탑을 세워 세 길을 지키세요.":stage.order===2?"09·12번에서 양쪽 길과 중앙을 함께 막으세요.":"09·10번 길목을 지키고 06번 포탑을 강화하세요.")
    : firstWave?"첫 공세 전 철거 시 전액 환급"
    :hud?.focusName?"집중 사격 · "+hud.focusName+"  /  다시 누르면 해제"
    :hud?.tip);
  const core=hud?.baseHp??stage.baseHp;
  const max=hud?.maxBaseHp??stage.baseHp;
  if (loadFailure) return <BattleLoadFailure reason={loadFailure} onBack={onBase}
    onRetry={() => { setLoadProgress(0); setLoadFailure(null); }} />;
  return (
    <main className="defense-runtime-screen haven-defense" style={{"--hd-art":'url("'+stage.previewPath+'")'}}>
      <header className="hd-top" inert={modal}>
        <div className="hd-core" data-low={core/max<.35}>
          <ShieldStar weight="duotone"/><div><small>방벽 내구도</small><b>{core} <em>/ {max}</em></b></div>
          <i><span style={{width:Math.max(0,core/max*100)+"%"}}/></i>
        </div>
        <div className="hd-wave">
          <div><small>WAVE {String(hud?.wave || 1).padStart(2,"0")} / {stage.waveCounts.length}</small><b>{hud?.currentName || stage.name}</b></div>
          <strong>{hud?.aiming?"포격 조준":hud?.simulationSpeed===0?"일시정지":combat?`남은 적 ${hud?.liveEnemies}`:hud?.intermission>0?Math.ceil(hud.intermission)+"초 후 시작":"배치 중"}</strong>
          <i><span style={{width:(hud?.waveProgress||0)*100+"%"}}/></i>
        </div>
        <div className="hd-stock"><Target weight="duotone"/><span><small>격파</small><b>{hud?.kills||0}</b></span></div>
        <div className="hd-stock hd-credit"><Coins weight="duotone"/><span><small>전술 자원</small><b>{hud?.credits||0}</b></span></div>
        <div className="hd-speed" aria-label="전투 속도">
          <button aria-pressed={hud?.simulationSpeed===0} onClick={()=>controllerRef.current?.setSpeed(0)} aria-label="일시정지" title="일시정지 · ESC"><Pause weight="fill" /></button>
          <button aria-pressed={hud?.simulationSpeed===1} onClick={()=>controllerRef.current?.setSpeed(1)} aria-label="기본 속도"><Play weight="fill" />1×</button>
          <button aria-pressed={hud?.simulationSpeed===2} onClick={()=>controllerRef.current?.setSpeed(2)} aria-label="2배속" title="2배속 · F"><FastForward weight="fill" />2×</button>
        </div>
        <button className="hd-help" aria-label="방어전 도움말" onClick={()=>setTutorialStep(0)}>?</button>
        <button className="hd-back" aria-label="기지로" onClick={()=>firstWave?onBase():setLeaving(true)}><HouseLine weight="bold"/></button>
      </header>
      <div className="hd-map">
        <div className="hd-board" ref={hostRef} inert={modal}/>
        {loadProgress<1 && <span className="hd-load">방어선 준비 중 {Math.round(loadProgress*100)}%</span>}
        <aside className="hd-tally" aria-label="전선 정보">
          <small>{combat?"LIVE / 방어 중":"RECON / 침투 예상"}</small>
          <b>{stage.name}</b>
          {hud?.lanes?.map((n,i)=><div key={i}><span>{"ABC"[i]}</span><i><em style={{width:(n/Math.max(1,...hud.lanes)*100)+"%"}}/></i><strong>{n}</strong></div>)}
        </aside>
        <aside className="hd-tally hd-links" aria-label="지휘 체계">
          <small>RHEA / 지휘 교리</small><b>{hud?.doctrineName}</b>
          {slots.length===0?<p>공세를 두 번 막을 때마다 지휘 기술을 얻습니다.</p>:slots.map((id,index)=><p key={id}>{protocolOptions((index+1)*2).find(item=>item.id===id)?.name}</p>)}
        </aside>
      </div>
      <aside className={`hd-dock ${tower?"has-selected-tower":"is-deployment"} ${combat?"is-combat":"is-preparation"}`} inert={modal}
        aria-label={hud?.phase === "wave" ? "방어전 전술 명령" : "방어전 출격 준비"}>
        <div className="hd-info">
          {peek?<div className="hd-intel"><b>{peek.name}</b></div>
          :hud?.aiming?<button className="hd-order" onClick={()=>controllerRef.current?.cancelAim()}>{flash==="범위 안에 적이 없습니다."?"범위 내 적 없음":"적을 눌러 발사"} · 포격 취소 <kbd>ESC</kbd></button>
          :threat?<button className="hd-order" data-highlight={!threat.focused} onClick={()=>controllerRef.current?.focusEnemy(threat.id)}><Crosshair weight="bold"/>{title} {threat.remaining.toFixed(1)}초 · {threat.focused?"지정 해제":"집중 사격"}</button>
          :<div className="hd-intel"><small>{combat&&!finalWave?"다음 공세":"적 구성"}</small>
            {Object.entries(hud?.nextWave||{}).filter(([,n])=>n>0).map(([id,n])=><span key={id} data-heavy={id==="siegeWalker"||id==="elite"}>{enemyLabels[id]} <b>{n}</b></span>)}
          </div>}
          <span className="hd-message" role="status">{message}</span>
        </div>
        <div className="hd-select">
          <small>PAD {pad}</small>
          <button className="hd-pad-index" aria-haspopup="dialog" aria-label={pad+"번 선택 중 · 배치판 열기"} disabled={!hud || hud.aiming} onClick={()=>{controllerRef.current?.setSuspended(true);setPadsOpen(true);}}><b>{pad}</b><span>배치판</span></button>
          <div className="defense-pad-stepper">
            <button disabled={hud?.aiming} onClick={() => controllerRef.current?.cycleNode(-1)} aria-label="이전 건설 패드"><ArrowLeft weight="bold"/></button>
            <button disabled={hud?.aiming} onClick={() => controllerRef.current?.cycleNode(1)} aria-label="다음 건설 패드"><ArrowRight weight="bold"/></button>
          </div>
        </div>
        {!tower?<div className="hd-towers" data-defense-tower-palette>
          {Object.values(DEFENSE_TOWER_DEFINITIONS).map((tower, index)=>{
            const disabled=!hud?.selectedNodeId||Boolean(hud?.selectedTower)||hud.credits<tower.cost||hud?.aiming;
            const preview=()=>controllerRef.current?.previewTower(tower.id);
            const clear=()=>controllerRef.current?.previewTower(null);
            return <button key={tower.id} data-defense-tower={tower.id} aria-label={tower.name+" "+tower.cost} disabled={disabled}
                style={{"--accent":tower.color}} title={tower.description}
                onFocus={e=>{if(e.currentTarget.matches(":focus-visible"))preview();}} onBlur={clear}
                onPointerEnter={e=>{if(e.pointerType==="mouse")preview();}} onPointerLeave={clear}
                onContextMenu={e=>e.preventDefault()}
                onPointerDown={e=>{
                  if(disabled || e.pointerType==="mouse" || !e.isPrimary)return;
                  stopHold();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const button=e.currentTarget;
                  delete button.dataset.inspected;
                  hold.current={timer:window.setTimeout(()=>{
                    button.dataset.inspected="true";
                    preview();setPeek(tower);
                  },350)};
                }}
                onPointerUp={e=>{
                  if(!e.isPrimary || e.pointerType==="mouse")return;
                  const r=e.currentTarget.getBoundingClientRect();
                  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){
                    e.currentTarget.dataset.inspected="true";
                  }
                  stopHold();
                }} onPointerCancel={stopHold} onLostPointerCapture={stopHold}
                onClick={e=>{
                  const held=e.currentTarget.dataset.inspected;
                  delete e.currentTarget.dataset.inspected;
                  if(held&&e.detail)return;
                  clear();controllerRef.current?.buildTower(tower.id);
                }}>
              <kbd>{index+1}</kbd><TowerArt type={tower.id}/><span><b>{["펄스 포탑","연쇄 전격","광역 포격","감속 방벽"][index]}</b><em>{tower.cost}</em></span>
            </button>
          })}
        </div>:<div className="hd-management" inert={hud?.aiming}>
          <div className="hd-stats"><b>{def.name} Lv.{tower.rank}</b>
            <span>{tower.jammed>0?"교란 "+tower.jammed.toFixed(1)+"초":tower.specialization?def.branches[tower.specialization].name:"공격 "+tower.damage+" · 사거리 "+tower.range}</span>
            <em>{tower.kills}기 격파 · 피해 {tower.totalDamage.toLocaleString()}</em>
          </div>
          {tower.rank>=2&&!tower.specialization?
            <div className="hd-branches">{tower.branches.map((branch,index)=>
              <button key={branch.id} onClick={()=>controllerRef.current?.specializeTower(index)} style={{"--accent":branch.accent}}><b>{branch.name} <kbd>{index?"X":"Z"}</kbd></b><small>{branch.detail}</small></button>)}</div>
            :<div className="hd-upgrades">
              <button onClick={()=>controllerRef.current?.cycleTargetPriority()}><ArrowsClockwise/><b>{priorityLabels[tower.targetPriority]}</b><small>표적 <kbd>T</kbd></small></button>
              {tower.rank===3?
                <button data-hd-upgrade disabled={!tower.canBoost} onClick={()=>controllerRef.current?.boostTower()} title="8초 동안 공격 속도 +75%"><Sparkle/><b>{tower.boost>0?"과급 "+Math.ceil(tower.boost)+"초":tower.boostDelay>0?Math.ceil(tower.boostDelay)+"초":"과급 "+BOOST_COST}</b><small>속도 +75% <kbd>B</kbd></small></button>
                :<button data-hd-upgrade disabled={cost>hud.credits} onClick={()=>controllerRef.current?.upgradeTower()}><Sparkle/><b>강화 {cost}</b><small>강화 <kbd>U</kbd></small></button>}
              <button data-hd-sell onClick={()=>controllerRef.current?.sellTower()}><Trash/><b>{hud.selling?"확인":"+"+tower.sellRefund}</b><small>철거 <kbd>S</kbd></small></button>
            </div>}
        </div>}
        <section className="hd-commands">
          <header><small>지휘</small><b>{Math.floor(hud?.commandPoints??0)}</b><i><span style={{width:(hud?.commandPoints||0)+"%"}}/></i></header>
          {(hud?.abilities||[]).map((ability,index)=>{
            const Icon=abilityIcons[ability.id];
            return <button key={ability.id} data-order={ability.id} disabled={!ability.ready || (hud.aiming&&index!==1)} aria-label={ability.name} title={ability.detail}
              onClick={()=>controllerRef.current?.activateAbility(ability.id)}><kbd>{"QWE"[index]}</kbd><Icon weight="duotone"/>
              <b>{hud.aiming&&index===1?"취소":["EMP","포격","수리"][index]}</b>{!(hud.aiming&&index===1)&&<em>{ability.cooldownRemaining>0?Math.ceil(ability.cooldownRemaining)+"초":ability.cost}</em>}
            </button>
          })}
        </section>
        <div className="defense-command-actions">
          <button data-defense-wave disabled={!!hud?.aiming||(!combat&&!canCall)} aria-label={combat?"방어전 일시 정지 또는 재개":"웨이브 시작"}
            onClick={()=>combat?controllerRef.current?.setSpeed(hud.simulationSpeed===0?1:0):controllerRef.current?.startWave()}>
            <small>{combat?"남은 적 "+hud?.liveEnemies:hud?.intermission>0?Math.ceil(hud.intermission)+"초 · +"+hud.earlyCallBonus:"공세 "+(hud?.wave||1)}</small>
            <b>{combat?(hud?.simulationSpeed===0?"계속 진행":"일시 정지"):hud?.earlyCallBonus>0?"공세 즉시 호출":canCall?"웨이브 시작":"포탑 배치"}</b>
          </button>
        </div>
      </aside>
      {tutorialActive && <DefenseSpotlightGuide stepIndex={tutorialStep} onNext={advanceTutorial} onBack={() => setTutorialStep((step) => Math.max(0, step - 1))} onSkip={finishTutorial} />}
      {choosing && <OrderDialog options={hud.choices} systems={hud.systems} wave={hud.wave-1} onPick={pick}/>}
      {leaving && <OrderDialog onClose={()=>setLeaving(false)} onExit={onBase}/>}
      {padsOpen && <PadPicker hud={hud} onClose={closePads}/>}
    </main>
  );
}

function PadPicker({hud,onClose}){
  const ref=useRef(null);
  useDialogFocusTrap(ref,true);
  return <div className="hd-modal hd-pad-picker">
    <article role="dialog" aria-modal="true" aria-labelledby="hd-pad-title" ref={ref} tabIndex={-1}>
      <header>
        <h2 id="hd-pad-title">배치판</h2>
        <span>일시 정지 · {hud.towerCount}/{hud.pads.length} 배치</span>
        <button onClick={()=>onClose()}>닫기</button>
      </header>
      <section aria-label="건설 패드 바로 선택">
        {hud.pads.map(slot=>{
          const unit=DEFENSE_TOWER_DEFINITIONS[slot.type];
          const number=slot.id.slice(-2);
          const description=unit?unit.name+" "+slot.rank+"단계":"빈 패드";
          return <button key={slot.id} data-pad={slot.id} aria-pressed={slot.id===hud.selectedNodeId}
            aria-label={number+"번 "+description} onClick={()=>onClose(slot.id)}
            style={{"--accent":unit?.color||"#b8d2e4"}}>
            <b>{number}</b>{unit&&<TowerArt type={unit.id}/>}
            <small>{slot.jammed?"교란":unit?["펄스","전격","포격","감속"][unit.atlasRow]+" Lv."+slot.rank:"빈 패드"}</small>
          </button>;
        })}
      </section>
    </article>
  </div>;
}

function TowerArt({type}){
  const row=DEFENSE_TOWER_DEFINITIONS[type]?.atlasRow;
  if (row==null)return type==="supply"?<Coins weight="duotone"/>:<Crosshair weight="duotone"/>;
  return <span aria-hidden="true" className="hd-miniature" style={{backgroundImage:'url("./assets/overload/quality-v3/performance/defense-towers.png")',backgroundPosition:"0 "+(row/3*100)+"%"}}/>;
}

function OrderDialog({options,systems,wave,onPick,onClose,onExit}){
  const ref=useRef(null);
  useDialogFocusTrap(ref,true);
  return <div className="hd-modal">
    <article role="dialog" aria-modal="true" aria-labelledby="hd-dialog-title" ref={ref} tabIndex={-1}>
      <small>{options?"WAVE "+wave+" CLEAR   /   전술 보급":"RETURN TO HAVEN"}</small>
      <h2 id="hd-dialog-title">{options?"지휘 기술을 선택하세요":"기지로 돌아갈까요?"}</h2>
      <p>{options?"천천히 고르세요. 선택한 기술은 이번 방어전이 끝날 때까지 유지됩니다.":"이번 방어전의 배치와 진행 상황은 사라집니다."}</p>
      {options?<div>{options.map((item,index)=>{
        const needs={ricochet:"pulseSentry",conduction:"arcRelay",aftershock:"skyfireBattery"}[item.id];
        const count=needs ? systems[DEFENSE_TOWER_DEFINITIONS[needs].atlasRow] : 0;
        return (
        <button key={item.id} data-protocol={item.id} style={{"--accent":DEFENSE_TOWER_DEFINITIONS[item.art]?.color || (item.art==="supply"?"#ffcf75":"#82f1bd")}} onClick={()=>onPick(item.id)}>
          <kbd>{index+1}</kbd><TowerArt type={item.art}/><b>{item.name}</b><span>{item.detail}</span>
          <small data-ready={!needs||count>0}>{!needs?"즉시 적용":count?count+"기 배치 중":"해당 포탑 없음"}</small>
        </button>);})}</div>:<footer><button onClick={onClose}>방어 계속</button><button onClick={onExit}>기지로</button></footer>}
    </article>
  </div>;
}

export function DefenseResultScreen({ result, stage, rewards, onRetry, onBase }) {
  const victory = result?.status === "victory";
  return (
    <main style={{"--hd-art":'url("'+stage?.previewPath+'")'}} className={`defense-result-screen hd-debrief${victory ? " is-victory" : " is-defeat"}`}>
      <section>
        <small>RHEA DEFENSE CONTROL · {stage?.subtitle}</small>
        <div className="defense-result-rank" aria-label={`작전 평가 ${result?.rank || "D"}`}>{result?.rank || "D"}</div>
        <h1>{victory ? "방어 작전 성공" : "방어 작전 실패"}</h1>
        <p>{victory ? "방벽을 지켜 냈습니다. 작전 기록을 저장하고 회수한 자원을 기지로 보냈습니다." : "적이 많이 통과한 길에 포탑을 더 배치하고 다시 도전하세요."}</p>
        <div className="defense-result-stats">
          <span><small>작전 점수</small><b>{(result?.score || 0).toLocaleString()}</b></span>
          <span><small>방어 성공</small><b>{result?.waves || 0} / {result?.totalWaves || stage?.waveCounts.length}</b></span>
          <span><small>격파</small><b>{result?.kills || 0}</b></span>
          <span><small>남은 내구도</small><b>{result?.coreHp ?? 0} / {result?.maxCoreHp ?? stage?.baseHp}</b></span>
          <span><small>조기 호출 보상</small><b>+{result?.earlyCallCredits || 0}</b></span>
          <span><small>충전 차단</small><b>{result?.interrupts||0}</b></span>
        </div>
        <div className="hd-recap">
          {result?.ace && <span>최우수 포탑 <b>{result.ace.pad} · {result.ace.name}</b> {result.ace.kills}기 격파</span>}
          <span>침투 <b>{result?.laneLeaks?.map((n,i)=>"ABC"[i]+" "+n).join(" · ")}</b></span>
        </div>
        {victory && rewards && <div className="defense-result-rewards"><span>획득 자원</span><b>연구 자료 +{rewards.researchData}</b><b>장비 부품 +{rewards.equipmentParts}</b><b>동기화 코어 +{rewards.augmentationCores}</b></div>}
        <footer><button type="button" className="primary-cta" onClick={onRetry}><ArrowCounterClockwise weight="bold" /> 같은 방어선 재도전</button><button type="button" className="result-base-return" onClick={onBase}><HouseLine weight="bold" /> 헤이븐-09로 복귀</button></footer>
      </section>
    </main>
  );
}
