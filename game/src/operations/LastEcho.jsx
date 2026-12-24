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
  aegis: "정지 펄스로 회로를 멈추고 3.6초 안에 소총이나 기총 소사로 추가 방전을 일으키세요.",
  sword: "환검진이나 유령 참격을 맞힌 뒤 월광 참격이 적중하면 잠시 무적이 됩니다.",
  mika: "스킬을 맞히면 4초 동안 헤일로가 반사됩니다. 리본 와류로 적을 모아 보세요.",
  vesper: "제로 마크 안에 레일 버스트를 쏘면 피해가 75% 증가합니다.",
  nox: "검열 격자나 적색 영장을 맞히고 5초 안에 영장 세 개를 연결하세요.",
  yuna: "탐색 부표 안에서 견인 파도를 쓰면 피해가 50% 늘고 작살 메아리도 한 칸 돌아옵니다.",
};

const leadTips = {
  aegis: "Q로 회로를 정지시키고 3.6초 안에 소총탄이나 F로 추가 방전을 일으키세요.",
  sword: "Q나 E를 맞힌 뒤 이어지는 월광 참격이 적중하면 잠시 무적이 됩니다.",
  mika: "스킬을 맞히면 4초 동안 헤일로가 반사됩니다. E로 적을 모아 반사 경로를 만드세요.",
  vesper: "E 표식 안에 F를 쏘면 피해가 75% 증가합니다. Q로 적을 뚫으면 다음 사격이 락 랜스가 됩니다.",
  nox: "Q나 F가 적중한 대상에 5초 안에 영장 세 개를 연결해 연쇄 판결을 터뜨리세요.",
  yuna: "Q 탐색 부표 안에 F 견인 파도를 쓰면 피해가 50% 증가합니다. 작살 메아리도 한 칸 돌려받습니다.",
};

const endings = [
  {
    title: "세 번의 노크", threshold: "신호 3~4개",
    line: "캡슐을 끌어올렸어요. 제가 창을 세 번 두드렸더니 안에서 똑같이 답하네요. 저 소리를 평생 기억할 것 같아요.",
  },
  {
    title: "이름을 부르는 밤", threshold: "신호 5개",
    line: "전원 구조했어요. 복원한 명단을 한 줄씩 읽었더니, 자기 이름을 들은 사람들이 차례로 손을 드네요. 저기, 맨 뒤의 아이까지요.",
  },
  {
    title: "고래의 노래", threshold: "신호 6개",
    line: "다들 무사해요. 녹음 끝에 선장님이 노크를 가르쳐 주는 소리가 남았어요. 저 자장가… 언니가 어릴 때 제게 불러 주던 노래예요.",
  },
];

function transmission(history, result, highRisk) {
  if (result.success) return endings[result.ending];
  const last = history.at(-1);
  if (result.defeated && last?.route.id === 6 && last.kills < last.route.enemies) return {
    title: "끊어진 교신 · 합사 기록",
    line: "분홍색 사선이 멈춘 뒤에도 탄이 날아올 시간이 있어요. 탄이 닿기 직전에 옆으로 대시하면 함께 쏜 사수들까지 멈춰요.",
  };
  if (result.defeated) return {
    title: "끊어진 교신",
    line: "수신기가 꺼졌어요. 잠깐, 잡음 사이에 아직 노크 소리가 들려요. 첫 중계기부터 다시 연결해 볼게요.",
  };
  if (history.length === 2 && highRisk) return {
    title: "마지막 봉쇄선",
    line: "피난 캡슐 바로 앞에 사격조가 있어요. 분홍색 사선이 뜨면 옆으로 빠져요. 탄에 맞춰 대시하면 합사도 끊을 수 있어요.",
  };
  if (history.length === 2) return {
    title: "마지막 봉쇄선",
    line: result.signals === 4
      ? "해저 피난 캡슐을 찾았어요. 선장의 음성 기록도 복원할 수 있어요. 딱 두 조각만 더 있으면 돼요."
      : "폐쇄된 부두 아래에 피난 캡슐이 있어요. 안에서 창을 두드리고 있어요. 봉쇄선을 열면 제가 직접 데리러 갈게요.",
  };
  if (history.length === 1) return {
    title: "물속의 발신자",
    line: result.signals === 2
      ? "두 신호를 포개니 사람 목소리가 들려요. ‘선장님이 하신 대로, 세 번씩.’ 다음 중계기를 열면 위치를 잡을 수 있어요."
      : "한 번, 두 번, 세 번. 노크 소리예요. 제가 답신을 보내는 동안 다음 중계기를 지키는 적을 처리해 주세요.",
  };
  return {
    title: "잔향 구조전",
    line: "고래 울음에 낯선 소리가 섞여요. 아홉 해 전 침수된 도시 쪽이에요. 세 구간을 돌파해 발신자를 찾아 주세요.",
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
          <p>이번 작전에서 얻은 신호와 강화가 사라집니다. 다음 출격은 첫 구간에서 시작합니다.</p>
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
          <p>세 보스를 모두 쓰러뜨리면 기록이 남습니다. 남은 체력이 많고 전투 시간이 짧을수록 점수가 오릅니다. 일반 항로의 최대 체력 +50과 고위험 항로의 점수 1.6배는 해당 구간에만 적용됩니다. 항로 강화는 분대를 바꿔도 마지막 구간까지 유지됩니다.</p>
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
            ? "게스트 기록은 이 브라우저에만 저장됩니다. 유나를 영입하려면 캠페인 기지에서 출격해 세 구간을 완수하세요."
            : "첫 구조에 성공하면 유나가 합류합니다. 새 결말마다 공명 대시를 지원하는 소나 펄스가 강해집니다. 유나의 음파 링크는 결말 수와 완료한 지역 수 중 더 높은 단계까지 코어로 강화할 수 있습니다."}</p>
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
        <span>회수 신호 <b>{summary.signals} / 6</b></span>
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
  const note = saveError ? "브라우저에서 기록을 저장할 수 없습니다."
    : summary.defeated ? "보스의 패링 신호에 맞춰 반격하세요. 일반 항로에서는 최대 체력이 50 늘어납니다."
    : forecast && (record.clears || stage > 1)
      ? "예상 신호 " + signalRange + "개 · " + (forecast.missing
        ? "새 결말 " + forecast.missing + "종에 도달할 수 있습니다."
        : "이 항로에서 들을 수 있는 교신을 모두 모았습니다.")
    : !campaignMode ? "게스트 체험 · 기지에서 세 구간을 완수하면 유나가 정식 합류합니다."
    : summary.success && record.clears === 1 ? "유나 합류 · 기지로 복귀해 유나를 선두 전투원으로 선택하세요."
    : summary.success ? "유나의 소나 펄스가 전투를 지원합니다. 기지에서 작전 기록을 확인하세요."
    : "첫 구조 성공 시 유나가 합류하고 소나 펄스 지원이 열립니다.";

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
          {summary.score > 0 && !finished && <b>{scoreText(summary.score)} 점</b>}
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
              <span>{history.length ? "보유 강화 · " + history.map(leg => leg.route.perk).join(" / ") : "강화는 마지막 구간까지 유지됩니다"}</span>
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
