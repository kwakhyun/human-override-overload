import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Broadcast, CaretLeft, CaretRight, Check,
  Headset, LockSimple, Trophy, Waveform, X,
} from "@phosphor-icons/react";
import { DOM_PREVIEW_ASSET_PATHS, getBossGameAssetsForRegion } from "../game/assets/manifest.ts";
import { getRegion } from "../game/content/campaign.js";
import { getPlayableCharacter } from "../game/content/characters.js";
import { useDialogFocusTrap } from "../ui/useDialogFocusTrap.js";
import {
  createSignalLaunch, forecastSignals, recordSignals, resolveSignalLeg, sanitizeEchoRecord,
  DEFAULT_SIGNAL_TEAM, SIGNAL_ROUTES, SIGNAL_TEAMS, summarizeSignals,
} from "./signalRun.js";
import "./lastEcho.css";
import "./LastEchoTouch.css";
import { detectMobileRuntime } from "../platform/mobileRuntime.ts";

const touchLeadTips = {
  aegis: "EMP 펄스를 맞힌 뒤 3.6초 안에 같은 적을 소총이나 항공 지원으로 공격하면 추가 피해를 줍니다.",
  sword: "환검진이나 유령 참격에 이어 월광 참격까지 맞히면 0.42초 동안 무적이 됩니다.",
  mika: "리본 와류로 적을 모으세요. 스킬을 맞히면 4초 동안 헤일로가 적 사이를 튕겨 다닙니다.",
  vesper: "제로 마크 범위 안의 적에게는 레일 버스트가 75% 더 큰 피해를 줍니다.",
  nox: "검열 격자나 적색 영장을 맞힌 뒤 5초 안에 영장 3개를 연결하면 판결이 강화됩니다.",
  yuna: "탐색 부표 안에서는 견인 파도 피해가 50% 늘고, 작살로 메아리를 처음 터뜨릴 때 한 칸을 돌려받습니다.",
};

const leadTips = {
  aegis: "EMP 펄스(Q)를 맞힌 뒤 3.6초 안에 같은 적을 소총이나 항공 지원(F)으로 공격하면 추가 피해를 줍니다.",
  sword: "환검진(Q)이나 유령 참격(E)에 이어 월광 참격까지 맞히면 0.42초 동안 무적이 됩니다.",
  mika: "리본 와류(E)로 적을 모으세요. 스킬을 맞히면 4초 동안 헤일로가 적 사이를 튕겨 다닙니다.",
  vesper: "제로 마크(E) 안에서는 레일 버스트(F)의 피해가 75% 늘어납니다. 벡터 스텝(Q)으로 적을 통과하면 다음 사격이 락 랜스로 바뀝니다.",
  nox: "검열 격자(Q)나 적색 영장(F)을 맞힌 뒤 5초 안에 영장 3개를 연결하면 판결이 강화됩니다.",
  yuna: "탐색 부표(Q) 안에서는 견인 파도(F) 피해가 50% 늘고, 작살로 메아리를 처음 터뜨릴 때 한 칸을 돌려받습니다.",
};

const endings = [
  {
    title: "세 번의 노크", threshold: "신호 3~4개",
    line: "캡슐을 끌어올렸어요. 똑, 똑… 똑. 들으셨어요? 제가 한 박자 쉰 것까지 똑같이 따라 하셨어요.",
  },
  {
    title: "이름을 부르는 밤", threshold: "신호 5개",
    line: "다들 무사해요. 이름을 부를 때마다 손이 하나씩 올라와요. 맨 뒤에, 담요 밖으로 손가락 두 개 보이세요?",
  },
  {
    title: "고래의 노래", threshold: "신호 6개",
    line: "모두 구했어요! 잠깐, 녹음 끝에 그 자장가… 어릴 때 언니가 불러 주던 노래예요.",
  },
];

function transmission(history, result, highRisk) {
  if (result.success) return endings[result.ending];
  const last = history.at(-1);
  if (result.defeated && last?.route.id === 6 && last.kills < last.route.enemies) return {
    title: "교신 두절 · 집중 사격",
    line: "분홍색 선이 멈춰도 아직 피할 시간이 있어요. 탄이 닿기 직전에 옆으로 대시하면 사격조 전체가 잠시 멈춰요.",
  };
  if (result.defeated) return {
    title: "끊어진 교신",
    line: "신호가 끊겼어요. …아뇨, 아직 들려요. 똑, 똑… 똑. 첫 중계기부터 다시 연결해 볼게요.",
  };
  if (history.length === 2 && highRisk) return {
    title: "마지막 봉쇄선",
    line: "캡슐 앞에 사격조가 있어요! 분홍색 선을 보고 옆으로 대시해 집중 사격을 끊어요.",
  };
  if (history.length === 2) return {
    title: "마지막 봉쇄선",
    line: result.signals === 4
      ? "피난 캡슐을 찾았어요! 신호 두 개만 더 모으면 선장실 녹음도 복원할 수 있어요."
      : "저기, 옛 부두 아래예요! 캡슐 안에서 누가 창을 두드려요. 길을 열어 주시면 제가 데리러 갈게요.",
  };
  if (history.length === 1) return {
    title: "물속의 발신자",
    line: result.signals === 2
      ? "두 신호를 합치니 목소리가 들려요. ‘선장님이 하신 대로, 세 번씩.’ 다음 중계기에서 위치를 잡아 볼게요."
      : "똑, 똑… 똑. 노크 소리예요! 제가 답을 보낼게요. 다음 중계기까지 길을 열어 주세요.",
  };
  return {
    title: "잔향 구조전",
    line: "고래 울음 사이로 뭐가 들려요. 아홉 해 전 물에 잠긴 도시 쪽이에요. 신호를 따라가 봐요.",
  };
}

const scoreText = number => number.toLocaleString("ko-KR");
const duration = s => [Math.floor(s / 60), Math.floor(s % 60)].map(v => String(v).padStart(2, "0")).join(":");

function localRecord(key) {
  try { return sanitizeEchoRecord(JSON.parse(window.localStorage.getItem(key))); }
  catch { return sanitizeEchoRecord(); }
}

function RouteCard({ route, selected, onSelect }) {
  const region = getRegion(route.regionId);
  const boss = getBossGameAssetsForRegion(route.regionId, "performance").find(asset => asset.columns === 3 && asset.rows === 1);
  return (
    <button type="button" className="echo-route" data-risk={route.hard ? "high" : "normal"}
      aria-pressed={selected} onClick={onSelect} data-ui-sound="detectionTick">
      <img src={region.assets.dom.thumbnail.path} alt="" />
      {boss && <span className="echo-boss" aria-hidden="true" style={{ backgroundImage: 'url("' + boss.path + '")' }} />}
      <span className="echo-risk">{route.hard ? "고위험 · 점수 ×" + route.multiplier : "일반 · 체력 +" + route.maxHpFlat}</span>
      <span className="echo-tick">{selected && <Check weight="bold" />}</span>
      <strong>{region.koreanName}</strong>
      <span className="echo-threat">적 {route.enemies}기 + 보스 <b>신호 +{route.signals}</b></span>
      <span className="echo-perk"><Waveform weight="bold" /> {route.perk}</span>
    </button>
  );
}

function SignalTeam({ teamIndex, onTeam }) {
  const team = SIGNAL_TEAMS[teamIndex];
  const members = team.party.map(getPlayableCharacter);
  const cycle = offset => onTeam((teamIndex + offset + SIGNAL_TEAMS.length) % SIGNAL_TEAMS.length);
  return (
    <div className="echo-team" role="group" aria-label={"지원 분대 변경 " + (teamIndex + 1) + " / " + SIGNAL_TEAMS.length}>
      <button type="button" aria-label="이전 분대" onClick={() => cycle(-1)}><CaretLeft weight="bold" /></button>
      <span className="echo-faces" aria-hidden="true">
        {members.map(member => <i key={member.id}><img src={DOM_PREVIEW_ASSET_PATHS[member.portraitAssetKey]} alt="" /></i>)}
      </span>
      <span className="echo-members" aria-live="polite">
        <b>{members.map(member => member.koreanName).join(" · ")}</b>
        <small>{team.role}</small>
      </span>
      <button type="button" aria-label="다음 분대" onClick={() => cycle(1)}><CaretRight weight="bold" /></button>
    </div>
  );
}

function EchoDialog({ exit, record, guest, close, onBase }) {
  const ref = useRef(null);
  useDialogFocusTrap(ref);
  return (
    <div className="echo-shade" onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <section className="echo-dialog" role="dialog" aria-modal="true" aria-labelledby="echo-caption" ref={ref}>
        <header className="echo-dialog-heading">
          <h2 id="echo-caption">{exit ? "구조를 중단할까요?" : "교신 기록"}</h2>
          <button type="button" className="echo-close" aria-label="닫기" onClick={close}><X weight="bold" /></button>
        </header>
        {exit ? <>
          <p>이번에 모은 신호와 강화 효과가 사라집니다. 다시 출격하면 1구간부터 시작합니다.</p>
          <div className="echo-actions">
            <button type="button" className="echo-secondary" onClick={onBase}>작전 중단</button>
            <button type="button" className="echo-launch" data-dialog-initial-focus onClick={close}>계속하기</button>
          </div>
        </> : <>
          <div className="echo-numbers">
            <span>최고 점수 <b>{scoreText(record.bestScore)}</b></span>
            <span>최단 시간 <b>{record.bestTime ? duration(record.bestTime) : "—"}</b></span>
            <span>구조 성공 <b>{record.clears}회</b></span>
          </div>
          <p>세 구간의 보스를 모두 쓰러뜨리면 기록이 저장됩니다. 적을 많이 처치하고, 체력을 아끼며 빠르게 돌파할수록 점수가 높아집니다.</p>
          <p>일반 항로에서는 최대 체력이 50 늘고, 고위험 항로에서는 점수를 1.6배로 받습니다. 두 효과는 해당 구간에만 적용됩니다. 항로마다 얻는 강화 효과는 분대를 바꿔도 마지막까지 유지됩니다.</p>
          {endings.map((ending, index) => {
            const unlocked = Boolean(record.endingMask & (1 << index));
            return (
              <section key={ending.title} className="echo-entry-log">
                <h3>{unlocked ? <Broadcast /> : <LockSimple />}{unlocked ? ending.title : "미수신"}<small>{ending.threshold}</small></h3>
                {unlocked && <p>{ending.line}</p>}
              </section>
            );
          })}
          <p>{guest
            ? "게스트 기록은 이 브라우저에만 저장됩니다. 유나를 영입하려면 캠페인 기지에서 잔향 구조전에 출격해 세 구간을 모두 돌파하세요."
            : "처음 구조에 성공하면 유나가 합류합니다. 새 결말을 볼 때마다 공명 대시 직후 발동하는 소나 펄스가 강해집니다. 동기화 코어로 유나의 음파 링크도 강화할 수 있습니다. 강화 한도는 해방한 구역 수와 확인한 결말 수 중 더 큰 값으로 정해집니다."}</p>
        </>}
      </section>
    </div>
  );
}

function EchoResult({ summary, history, personalBest, onReset, onBase, guest }) {
  return (
    <div className="echo-result">
      <div className="echo-final-score">
        <div><small>{summary.success ? "최종 점수" : "이번 점수"}</small><strong>{scoreText(summary.score)}</strong></div>
        {personalBest && <b><Trophy weight="fill" /> 최고 기록</b>}
      </div>
      <div className="echo-numbers">
        <span>모은 신호 <b>{summary.signals} / 6</b></span>
        <span>전투 시간 <b>{duration(summary.time)}</b></span>
        <span>처치 <b>{summary.kills}기</b></span>
      </div>
      {history.map(leg => (
        <div key={leg.route.id} className="echo-leg">
          {leg.won ? <Check /> : <X />}
          <b>{getRegion(leg.route.regionId).koreanName}</b>
          <span>{leg.route.hard ? "고위험" : "일반"}</span>
          <span>{duration(leg.time)}</span>
          <strong>{scoreText(leg.score)}</strong>
        </div>
      ))}
      <div className="echo-actions">
        <button type="button" className="echo-secondary" onClick={onBase}>{guest ? "타이틀로" : "기지로 복귀"}</button>
        <button type="button" className="echo-launch" onClick={onReset}>{summary.success ? "다시 도전" : "재도전"}<ArrowRight weight="bold" /></button>
      </div>
    </div>
  );
}

export function LastEcho({ slotId, records, onRecordsChange, artwork, onBase, renderCombat, onBattleChange }) {
  const storageKey = "human-override.last-echo.v1." + (slotId || "guest");
  const campaignMode = Boolean(slotId && onRecordsChange);
  const [local, setLocal] = useState(() => localRecord(storageKey));
  const record = campaignMode ? sanitizeEchoRecord(records) : local;
  const [saveError, setSaveError] = useState(false);
  const [history, setHistory] = useState([]);
  const [hard, setHard] = useState(false);
  const [teamIndex, setTeamIndex] = useState(DEFAULT_SIGNAL_TEAM);
  const [launch, setLaunch] = useState(null);
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [personalBest, setPersonalBest] = useState(false);
  const [dialog, setDialog] = useState(null);
  const pending = useRef(null);
  const summary = summarizeSignals(history);
  const finished = summary.success || summary.defeated;
  const story = transmission(history, summary, hard);
  const stage = history.length + 1;
  const choices = SIGNAL_ROUTES.filter(route => route.stage === stage);

  function goBack() {
    if (dialog) setDialog(null);
    else if (!finished && history.length) setDialog("exit");
    else onBase();
  }

  useEffect(() => {
    if (launch) return undefined;
    const handleKey = event => {
      if (event.repeat || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "Escape") {
        event.preventDefault();
        goBack();
      } else if (!dialog && !finished && ["1", "2"].includes(event.key)) {
        setHard(event.key === "2");
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  function deploy() {
    if (pending.current) return;
    const mission = createSignalLaunch(history, hard, teamIndex);
    if (!mission) return;
    pending.current = mission;
    setProgress(0);
    setReady(false);
    setLaunch(mission);
    onBattleChange?.(mission.regionId);
  }

  function leaveBattle() {
    pending.current = null;
    onBattleChange?.(null);
    onBase();
  }

  function finishBattle(snapshot) {
    if (pending.current !== launch) return;
    const leg = resolveSignalLeg(launch, snapshot);
    if (!leg) {
      leaveBattle();
      return;
    }
    pending.current = null;
    const next = [...history, leg];
    setHistory(next);
    setLaunch(null);
    onBattleChange?.(null);
    if (!summarizeSignals(next).success) return;
    const updated = recordSignals(record, next);
    setPersonalBest(updated.bestScore > record.bestScore);
    if (campaignMode) {
      setSaveError(onRecordsChange(updated) === false);
    } else {
      setLocal(updated);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(updated));
        setSaveError(false);
      } catch { setSaveError(true); }
    }
  }

  if (launch) {
    const tips = typeof window !== "undefined" && detectMobileRuntime(window).autoAim ? touchLeadTips : leadTips;
    return (
      <div className={"combat-runtime-shell " + (ready ? "is-live" : "is-preparing")}>
        {renderCombat({
          ...launch, preparing: !ready, onRuntimeProgress: setProgress, onRuntimeReady: () => setReady(true),
          echoReturnLabel: slotId ? "기지로 복귀" : "타이틀로 복귀", onBase: leaveBattle, onFinish: finishBattle,
          skipOpeningNarrative: true, showCombatTutorial: false,
        })}
        {!ready && <div className="echo-load" role="status">
          <img src={artwork} alt="" />
          <div>
            <small>LAST ECHO　/　0{stage}</small>
            <strong>{getRegion(launch.regionId).koreanName}</strong>
            <progress max={1} value={progress} />
            <span>중계기 연결 중　{Math.floor(progress * 100)}%</span>
            <p>{tips[launch.mainWeaponId === "beam-sword" ? "sword" : launch.characterId]}</p>
          </div>
        </div>}
      </div>
    );
  }

  const forecast = finished ? null : forecastSignals(history, choices[Number(hard)], record.endingMask);
  const signalRange = forecast && (forecast.min === forecast.max ? forecast.min : forecast.min + "~" + forecast.max);
  const note = saveError ? "이 브라우저에 기록을 저장하지 못했습니다."
    : summary.defeated ? "보스가 공격할 때 파란 신호에 맞춰 패링하세요. 일반 항로에서는 최대 체력이 50 늘어납니다."
    : forecast && (record.clears || stage > 1)
      ? "예상 신호 " + signalRange + "개 · " + (forecast.missing
        ? "볼 수 있는 새 결말 " + forecast.missing + "개"
        : "이 항로의 결말을 모두 확인했습니다.")
    : !campaignMode ? "게스트 체험 · 기지에서 출격해 세 구간을 마치면 유나가 합류합니다."
    : summary.success && record.clears === 1 ? "유나가 합류했습니다. 기지에서 선봉으로 선택할 수 있습니다."
    : summary.success ? "기지의 작전 기록에서 구조 후 이야기를 읽어 보세요."
    : "처음 구조에 성공하면 유나가 합류하고 소나 펄스로 전투를 돕습니다.";

  return (
    <main className="last-echo" key={history.length} data-phase={finished ? "result" : "briefing"}>
      <img className="echo-art" src={artwork} alt="" />
      <div className="echo-scrim" />
      <header className="echo-header">
        <button type="button" className="echo-back" onClick={goBack} data-ui-sound="uiClose">
          <ArrowLeft weight="bold" /> {slotId ? "헤이븐" : "타이틀"}
        </button>
        <span>LAST ECHO</span>
        <button type="button" className="echo-record" onClick={() => setDialog("records")}>
          <Trophy weight="fill" /> 교신 기록 {record.bestScore > 0 && <b>{scoreText(record.bestScore)}</b>}
        </button>
      </header>
      <section className="echo-console" aria-labelledby="echo-title">
        <div className="echo-chapter">
          <span>{finished ? (summary.success ? "구조 성공" : "구조 실패") : "구간 0" + stage + " / 03"}</span>
          <i />
          <span><Broadcast /> 신호 {summary.signals} / 6</span>
          {summary.score > 0 && !finished && <b>{scoreText(summary.score)}점</b>}
        </div>
        <h1 id="echo-title">{story.title}</h1>
        <div className="echo-transmission">
          <b><Headset weight="fill" /> 유나 <small>구조 엔지니어</small><Waveform weight="bold" /></b>
          <p>{story.line}</p>
        </div>
        {finished ? (
          <EchoResult summary={summary} history={history} personalBest={personalBest}
            onReset={() => { setHistory([]); setHard(false); setPersonalBest(false); }}
            onBase={onBase} guest={!slotId} />
        ) : (
          <>
            <div className="echo-choice-label">
              <strong>항로 선택</strong>
              <span>{history.length ? "적용 중 · " + history.map(leg => leg.route.perk).join(" / ") : "강화 효과는 마지막 구간까지 유지됩니다"}</span>
            </div>
            <div className="echo-choices" role="group" aria-label="항로 선택">
              {choices.map(route => <RouteCard route={route} key={route.id}
                selected={hard === route.hard} onSelect={() => setHard(route.hard)} />)}
            </div>
            <div className="echo-deploy">
              <SignalTeam teamIndex={teamIndex} onTeam={setTeamIndex} />
              <button type="button" className="echo-launch" onClick={deploy} data-ui-sound="uiConfirm"
                aria-label={stage + "구간 " + (hard ? "고위험" : "일반") + " 항로 출격, " + choices[Number(hard)].perk}>
                {stage}구간 출격 <ArrowRight weight="bold" />
              </button>
            </div>
          </>
        )}
        <p className="echo-note" aria-live="polite">{note}</p>
      </section>
      {dialog && <EchoDialog exit={dialog === "exit"} record={record} guest={!campaignMode} close={() => setDialog(null)} onBase={onBase} />}
    </main>
  );
}
