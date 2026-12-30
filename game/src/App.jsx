import { YunaWelcome } from './ui/campaign/YunaWelcome.jsx';
import { LastEcho } from './operations/LastEcho.jsx';
import { HorizonWordmark } from './ui/HorizonWordmark.jsx';
import { resolveSortieRoster } from './game/content/sortieFormation.js';
import { getRegionalTerrain } from './game/content/regionalTerrain.js';
import { NpcPortraitImage } from './ui/portrait/NpcPortraitImage.jsx';
import { OperativePortraitImage } from './ui/portrait/InteractivePortrait.jsx';
import { StorySceneScreen, StoryArchiveScreen } from './ui/campaign/StoryScreens.jsx';
import { STORY_ART, STORY_EPISODES, isStoryAvailable } from './game/content/storyEpisodes.js';
import { ExpeditionCombatDock } from './ui/combat/ExpeditionCombatDock.jsx';
import { BattleLoadFailure, watchBattleLoad } from './ui/combat/BattleLoadFailure.jsx';
import { detectMobileRuntime } from './platform/mobileRuntime.ts';
import { readTouchControls, storeTouchControls, steerStick } from './ui/combat/touchControl.js';
import { ACTION_BUFFER_SECONDS } from './swarm/actionBuffer.js';
import { GuardianCue, FieldCue } from './ui/combat/FieldCue.jsx';
import { BossCue } from './ui/combat/BossCue.jsx';
import { MissionInset, TerminalMissionReadout } from './ui/combat/TerminalMissionReadout.jsx';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  CaretDoubleRight, GameController, Waveform, X,
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  Crosshair,
  GearSix,
  Lightning,
  MapPin,
  MapTrifold,
  HouseLine,
  NavigationArrow,
  Pause,
  Play,
  Pulse,
  ShieldChevron,
  SpeakerHigh,
  SpeakerSlash,
  Sparkle,
  Sword,
  Target,
  Timer,
  Trophy,
  Warning,
} from "@phosphor-icons/react";
import { createSfxEngine } from "./audio/sfx.js";
import { resolveMusicTrack, musicTrackGain } from "./audio/music.js";
import { createMusicPlayer } from "./audio/musicPlayer.js";
import { createAgentVoice } from "./audio/agentVoice.js";
import { DOM_PREVIEW_ASSET_PATHS, getRegionArenaAsset } from "./game/assets/manifest.ts";
import { waitForSurface, scheduleDomImagePreload } from "./game/assets/domPreloader.js";
import { useDialogFocusTrap } from "./ui/useDialogFocusTrap.js";
import { GameSettingsOverlay } from "./ui/settings/GameSettingsOverlay.jsx";
import {
  DEFAULT_GAME_SETTINGS,
  GAME_SETTINGS_STORAGE_KEY as SETTINGS_STORAGE_KEY,
  loadGameSettings,
  mergeGameSettings,
  persistGameSettings,
} from "./game/settings/gameSettings.js";
import {
  BASE_NPCS,
  DEFAULT_REGION_ID,
  getCampaignRegions,
  getRegionClusters,
  OUTER_SECTOR_BRIEFING_FLAG,
  getRegion,
} from "./game/content/campaign.js";
import {
  BASE_CURRENCIES,
  getBaseFacility,
  getBaseResourceExchanges,
  getBaseUpgrades,
} from "./game/content/baseUpgrades.js";
import { getMainWeapons, isMainWeaponUnlocked } from "./game/content/weapons.js";
import { getPlayableCharacters, isCharacterUnlocked } from "./game/content/characters.js";
import { getCharacterSkillLoadout, getCharacterSkillRanks } from "./game/content/characterSkills.js";
import { resolveCharacterDialogueLine } from "./game/content/characterDialogue.js";
import { getFlightPlans } from "./game/content/flightOperations.js";
import { getDefenseStage, getDefenseStages } from "./defense/content.js";
import {
  recordEchoVictory,
  canLaunchRegion,
  canLaunchDefenseStage,
  consumeCampaignPostVictoryStep,
  completeAbilityGuide,
  completeSwordAbilityGuide,
  completeCombatOverlay,
  completeDefenseGuide,
  completeOuterSectorBriefing,
  completeRegion,
  completeDefenseStage,
  createCampaignSlot,
  getCampaignCombatBonuses,
  getCampaignFlightPlan,
  getCampaignMainWeapon,
  getCampaignPostVictorySteps,
  getCampaignCharacter,
  getCampaignSlot,
  getCampaignResourceExchangeStatus,
  getCampaignUpgradeStatus,
  exchangeCampaignResources,
  loadCampaign,
  purchaseCampaignUpgrade,
  saveCampaign as writeCampaign,
  setCampaignMainWeapon,
  setCampaignCharacter,
  setCampaignFlightPlan,
} from "./game/save/campaignSave.js";
import { startCampaignCloudSync } from "./game/save/cloudCampaignSync.js";
import {
  AbilityGuideScreen,
  DefenseStageSelectScreen,
  HomeBaseScreen,
  LarkFlightOperationsScreen,
  MANUAL_ABILITY_GUIDE,
  SKILL_GUIDE_BY_ID,
  RegionSelectScreen,
  ReturnCinematicScreen,
  SaveSlotScreen,
  SortieCinematicScreen,
} from "./ui/campaign/CampaignScreens.jsx";
import { DefenseArenaScreen, DefenseResultScreen } from "./ui/defense/DefenseScreens.jsx";
import {
  EVENT_BANNERS,
  NARRATIVE_BOSS_REGION_IDS,
  SCENARIO_SCRIPT,
  SIGNATURE_PATTERN_BANNERS,
  ULTIMATE_WARNING_BANNERS,
  missionDebrief,
  finalSyncHint,
  localizeBossName,
  localizeObjective,
  localizeSpeakerName,
  mixedRegionName,
  resolveEventSound,
  resolveNarrativePortrait,
} from "./ui/combat/combatPresentation.js";
const ASSET_PATHS = DOM_PREVIEW_ASSET_PATHS;
// DOM screens consume URL refs while a small, screen-scoped warmup layer makes
// the next visible surface decode-ready. Phaser textures remain owned by its
// loader and are never mirrored through this DOM-only cache.
const DOM_ASSET_REFS = Object.freeze(Object.fromEntries(
  Object.entries(ASSET_PATHS).map(([key, source]) => [key, Object.freeze({ src: source })]),
));

const BASE_NPC_DOM_ASSET_KEYS = Object.freeze([
  "hanaPortrait",
  "ilyaPortrait",
  "nightjarPilot",
  "rheaControlOfficer",
]);
const REGION_MAP_DOM_ASSET_KEYS = Object.freeze(["airshipRegionMap", "innerNetworkRegionMap", "outerFrontierRegionMap", "terminalOrbitRegionMap"]);
const GUIDE_DOM_ASSET_KEYS = Object.freeze([
  "rheaControlOfficer",
  "tutorialEmpPulse",
  "tutorialAegisWard",
  "tutorialStratosRun",
  "tutorialHelixTempest",
]);
const COMBAT_REWARD_DOM_ASSET_KEYS = Object.freeze(Object.keys(ASSET_PATHS).filter((key) => key.startsWith("reward")));

function domAssetSources(keys) {
  return keys.map((key) => DOM_ASSET_REFS[key]?.src).filter(Boolean);
}

function characterPortraitAssetKey(characterId) {
  if (characterId === "mika") return "mikaPortrait";
  if (characterId === "vesper") return "vesperPortrait";
  if (characterId === "nox") return "noxPortrait";
  if (characterId === "yuna") return "yunaPortrait";
  return "player";
}

function baseSurfaceAssetKeys(characterId) {
  return ["dawn", characterPortraitAssetKey(characterId), ...BASE_NPC_DOM_ASSET_KEYS];
}

const BASE_BONUS_LABELS = Object.freeze({
  damageMultiplier: ["공격 피해", "percent"],
  xpGainMultiplier: ["경험치 획득", "percent"],
  moveSpeedMultiplier: ["이동 속도", "percent"],
  fireRateMultiplier: ["발사 속도", "percent"],
  rifleDamageMultiplier: ["소총 피해", "percent"],
  swordDamageMultiplier: ["검술 피해", "percent"],
  maxHpFlat: ["최대 내구도", "flat"],
  healingMultiplier: ["회복 효율", "percent"],
});

const FACILITY_COPY = Object.freeze({
  research: {
    kicker: "하나 · 전술 데이터 분석실",
    description: "연구 자료로 모든 전투원의 능력을 높입니다. 구역을 더 해방하면 다음 단계 연구가 열립니다.",
    currencyHint: "지역 추론핵을 파괴하면 획득",
  },
  equipment: {
    kicker: "일리야 · 병기 및 외골격 정비소",
    description: "회수한 부품으로 펄스 소총과 빔 소드를 개조하고, 장갑과 나나이트 수복기를 강화합니다.",
    currencyHint: "적과 보스의 잔해에서 회수",
  },
  augmentation: {
    kicker: "헤이븐-09 · 신경 동기화 챔버",
    description: "동기화 코어로 전투원을 강화합니다. 동기화 단계가 오르면 새 스킬을 쓸 수 있습니다.",
    currencyHint: "이미 해방한 구역에서도 추론핵을 파괴하면 획득",
  },
});

function formatBaseBonusEntries(entries = []) {
  const totals = new Map();
  for (const entry of entries) {
    for (const [key, value] of Object.entries(entry?.bonuses || {})) totals.set(key, (totals.get(key) || 0) + Number(value || 0));
  }
  if (!totals.size) return "효과 없음";
  return [...totals].map(([key, value]) => {
    const [label, type] = BASE_BONUS_LABELS[key] || [key, "flat"];
    return `${label} +${type === "percent" ? Math.round(value * 100) + "%" : Math.round(value)}`;
  }).join(" · ");
}

function formatCurrencyMap(values = {}) {
  return Object.entries(values).map(([currencyId, amount]) => {
    const label = BASE_CURRENCIES[currencyId]?.koreanName || currencyId;
    return `${label} ${Math.max(0, Number(amount) || 0)}`;
  }).join(" + ");
}

function primeCombatAim(host) {
  if (!host || typeof window === "undefined") return;
  // Three.js inserts the terrain behind the interactive Phaser canvas.
  const canvas = host.querySelector?.("canvas:not([data-regional-terrain])");
  if (!canvas) return;
  const bounds = canvas.getBoundingClientRect();
  if (!(bounds.width > 0 && bounds.height > 0)) return;
  const options = {
    bubbles: true,
    clientX: bounds.left + bounds.width * 0.78,
    clientY: bounds.top + bounds.height * 0.5,
    pointerId: 1,
    pointerType: "mouse",
    isPrimary: true,
  };
  const PointerEventClass = window.PointerEvent || window.MouseEvent;
  canvas.dispatchEvent(new PointerEventClass("pointermove", options));
}

const CATEGORY_META = Object.freeze({
  weapon: { label: "무기", color: "cyan" },
  skill: { label: "스킬", color: "amber" },
  ally: { label: "지원기", color: "violet" },
});

const PAUSED_GAMEPLAY_KEYS = new Set(["Space", "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyQ", "KeyE", "KeyF", "KeyR", "KeyT", "Digit1", "Digit2", "Digit3"]);

const REWARD_ART_KEYS = Object.freeze({
  haloMatrix: "rewardPulse",
  prismTempo: "rewardFireRate",
  heartGuard: "rewardShield",
  scatter: "rewardScatter",
  rail: "rewardRail",
  rocket: "rewardRocket",
  orbit: "rewardOrbit",
  damage: "rewardDamage",
  fireRate: "rewardFireRate",
  multishot: "rewardMultishot",
  shield: "rewardShield",
  dash: "rewardDash",
  regen: "rewardRegen",
  chain: "rewardChain",
  nova: "rewardNova",
  airstrike: "rewardAirstrike",
  omegaLaser: "rewardOmegaLaser",
  drone: "rewardDrone",
  sentry: "rewardSentry",
  suppressor: "rewardSuppressor",
});

function formatTime(seconds) {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function InitialAssetLoadingScreen({ progress = 0, label = "작전 자료 불러오는 중" }) {
  const percent = Math.round(Math.max(0, Math.min(1, Number(progress) || 0)) * 100);
  return (
    <main className="initial-asset-loading" role="status" aria-live="polite">
      <div className="initial-loader-emblem"><Pulse weight="fill" /></div>
      <small>HUMAN OVERRIDE // ASSET WARMUP</small>
      <strong>{label}</strong>
      <div className="initial-loader-track"><i style={{ width: `${percent}%` }} /></div>
      <b>{percent}%</b>
    </main>
  );
}

function triggerTouchFeedback(pattern = 12, enabled = true) {
  if (!enabled) return;
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  if (typeof window !== "undefined" && !window.matchMedia?.("(pointer: coarse)").matches) return;
  navigator.vibrate(pattern);
}

function IntroScreen({ assets, onStart, onEcho, musicPlaying, onToggleMusic, onOpenSettings }) {
  const [assetError, setAssetError] = useState(false);
  const [manual, setManual] = useState(false);
  const manualRef = useRef(null);
  const root = useRef(null);
  useDialogFocusTrap(manualRef, manual);
  useEffect(() => {
    const handleTitleKey = event => {
      if (event.repeat || event.defaultPrevented || root.current?.inert) return;
      if (manual && event.key === "Escape") setManual(false);
      if (!manual && event.key === "Enter" && event.target === document.body) onStart();
    };
    window.addEventListener("keydown", handleTitleKey);
    return () => window.removeEventListener("keydown", handleTitleKey);
  }, [manual, onStart]);
  return (
    <main className="horizon-title" ref={root}>
      {!assetError && <img className="intro-key-art" src={assets.intro.src} onError={() => setAssetError(true)} alt="무너진 궤도 아래 새벽의 도시를 지키는 이지스" fetchPriority="high" draggable="false" />}
      <div className="dawn-haze" aria-hidden="true" />
      <div className="ember-field" aria-hidden="true">
        {Array.from({length: 24}, (_, i) => <i key={i} style={{ left: (i * 17.7) % 85 + "%", bottom: (i * 13) % 48 + "%", animationDelay: -(i * 2.7 % 11) + "s", animationDuration: 5 + i % 7 + "s" }} />)}
      </div>
      <div className="title-system">
        <span className="haven-mark"><ShieldChevron weight="duotone"/> HAVEN <i/> 09</span>
        <nav aria-label="시작 화면 도구">
          <button type="button" className="intro-music-toggle" onClick={onToggleMusic} title={musicPlaying ? "타이틀 음악 끄기" : "타이틀 음악 재생"} aria-label={musicPlaying ? "타이틀 음악 끄기" : "타이틀 음악 재생"} aria-pressed={musicPlaying}>
            {musicPlaying ? <SpeakerHigh weight="fill"/> : <SpeakerSlash weight="bold"/>}
          </button>
          <button type="button" className="intro-settings-toggle" onClick={onOpenSettings} title="환경 설정" aria-label="환경 설정 열기"><GearSix weight="bold"/></button>
        </nav>
      </div>
      <section className="intro-minimal-content" aria-labelledby="game-title">
        <h1 id="game-title"><span>HUMAN</span><em>OVERRIDE</em><b>OVERLOAD</b></h1>
        <HorizonWordmark />
        <div className="title-commands">
          <button className="intro-start" type="button" data-ui-sound="uiConfirm" onClick={onStart}>
            <Play weight="fill" /><span>게임 시작</span><CaretDoubleRight weight="bold"/>
          </button>
          <button type="button" className="echo-entry" onClick={onEcho} data-ui-sound="uiConfirm">
            <Waveform weight="bold"/><span>잔향 구조전</span><small>체험 출격</small>
          </button>
        </div>
        {assetError && <p className="asset-warning"><Warning /> 타이틀 이미지를 불러오지 못했습니다.</p>}
      </section>
      <footer className="title-baseline">
        <button type="button" onClick={() => setManual(true)}><GameController weight="duotone" /> 조작 안내</button>
        <i aria-hidden="true" />
        <span>HUMAN OVERRIDE <b>//</b> OVERLOAD</span>
      </footer>
      {manual && <section className="horizon-manual" role="dialog" aria-modal="true" aria-labelledby="control-title" ref={manualRef}>
        <article>
          <header><h2 id="control-title">전투 조작</h2><button type="button" onClick={() => setManual(false)} aria-label="조작 안내 닫기"><X weight="bold" /></button></header>
          {detectMobileRuntime(window).autoAim ? <dl aria-label="모바일 게임 조작">
            <dt>이동</dt><dd>빈 곳을 누른 채 원하는 방향으로 끌어 보세요.</dd>
            <dt>자동 공격</dt><dd>가까운 적을 자동으로 조준해 공격합니다.</dd>
            <dt>위상 대시</dt><dd>대시 버튼을 누르거나 이동 중 다른 손가락으로 빈 곳을 톡 누르세요.</dd>
            <dt>전술 스킬</dt><dd>화면 아래에서 사용할 스킬을 누르세요.</dd>
            <dt>패링</dt><dd>파란 신호에 패링하세요. 금색일 때 누르면 정밀 반격이 됩니다.</dd>
            <dt>교대</dt><dd>동료 이름을 누르세요. 스킬 사용 후 3초 안에 교대하면 5초간 지원을 받습니다.</dd>
            <dt>일시 정지</dt><dd>오른쪽 위 정지 버튼을 누르면 조작 설정을 바꿀 수 있습니다.</dd>
          </dl> : <dl aria-label="키보드와 마우스 조작">
            <dt>이동</dt><dd>WASD 또는 방향키로 이동하세요.</dd>
            <dt>자동 공격</dt><dd>마우스로 조준하면 자동으로 공격합니다.</dd>
            <dt>위상 대시</dt><dd>Space를 누르거나 대시 버튼을 클릭하세요.</dd>
            <dt>전술 스킬</dt><dd>Q · E · F · R로 스킬을 사용하세요.</dd>
            <dt>패링</dt><dd>파란 신호가 뜨면 Shift를 누르세요. 금색일 때 누르면 정밀 반격에 성공합니다.</dd>
            <dt>교대</dt><dd>T로 교대하세요. 스킬을 쓴 뒤 3초 안에 교대하면 물러난 동료가 5초간 지원합니다.</dd>
            <dt>일시 정지</dt><dd>Esc를 누르거나 오른쪽 위의 정지 버튼을 클릭하세요.</dd>
          </dl>}
          <strong>공명 대시</strong>
          <p>적을 연달아 쓰러뜨리거나 공격이 닿기 직전에 대시하면 공명이 찹니다. 보스를 공격하거나 패링해도 됩니다. 공명 100%에서 대시하면 주변 탄환이 사라지고 6초간 공격 피해가 30% 증가합니다.</p>
          <p>유나로 먼저 플레이하려면 타이틀에서 ‘잔향 구조전’을 선택하세요. 유나를 영입하려면 기지에서 잔향 구조전 세 구간을 모두 완료하세요.</p>
        </article>
      </section>}
    </main>
  );
}

const TOUCH_SKILL_TIPS = {
  empPulse: "빈 곳을 밀어 이동하세요. 조준은 자동입니다. 펄스로 기계 무리를 잠시 멈추세요.",
  aegisWard: "포위되거나 보스의 공격이 닿기 직전에 방벽을 펼치세요.",
  stratosRun: "적이 일렬로 늘어서면 항공 지원을 요청하세요.",
  helixTempest: "재사용 대기시간이 깁니다. 사방에서 적이 몰려올 때를 위해 아껴 두세요.",
  spectralSwordArray: "적이 모였을 때 검기를 여러 갈래로 보내세요.",
  phantomRend: "적을 관통해 포위를 벗어나세요. 지나갈 곳의 경고선도 살피세요.",
  imperialSwordDomain: "적이 한곳에 몰리면 검진을 펼치세요.",
  heavenfallExecution: "지금 서 있는 자리에 검이 떨어집니다. 코어가 열리면 보스에게 가까이 붙어 사용하세요.",
  prismRicochet: "적이 모인 곳을 노리세요. 칼날이 적 사이를 튕기며 날아갑니다.",
  ribbonVortex: "적이 가까이 붙었을 때 주변을 한 번에 베세요.",
  cometDuet: "적 무리를 가로지르며 공격하세요. 돌진할 길의 위험 표시를 먼저 확인하세요.",
  heartbeatCarnival: "적이 사방에서 몰려오면 링블레이드를 퍼뜨리세요.",
  vectorStep: "공격이 닿기 직전에 회피하며 사격하세요.",
  zeroMark: "체력이 높은 적에게 표식을 남긴 뒤 레일 버스트로 이어 가세요.",
  railBurst: "일렬로 몰려오는 적을 한 발로 관통하세요.",
  deadline: "강한 적에게 표식을 남기고 빠르게 집중 사격하세요.",
  censorGrid: "적이 몰려오는 길에 격자를 펼쳐 발을 묶으세요.",
  nullAppeal: "적의 방어를 차단하고 다음 공격을 준비하세요.",
  redWarrant: "적들이 모인 순간을 노려 연쇄 판결을 내리세요.",
  finalDecree: "위험한 적이 많아지면 전장에 최종 판결을 내리세요.",
};

function CombatAbilityTutorialOverlay({ ability, stepIndex, totalSteps, portrait, onNext, onBack, onSkip, touch }) {

  useEffect(() => {
    if (!ability) return undefined;
    const handleTutorialKey = (event) => {
      if (event.repeat) return;
      const expected = event.code === `Key${ability.key}`;
      const next = expected || event.code === "Space" || event.code === "Enter" || event.code === "ArrowRight";
      const back = event.code === "ArrowLeft";
      const skip = event.code === "Escape";
      if (!next && !back && !skip && !PAUSED_GAMEPLAY_KEYS.has(event.code)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (skip) onSkip?.();
      else if (back) onBack?.();
      else if (next) onNext?.();
    };
    window.addEventListener("keydown", handleTutorialKey, true);
    return () => window.removeEventListener("keydown", handleTutorialKey, true);
  }, [ability, onBack, onNext, onSkip]);

  if (!ability) return null;
  const portraitSource = portrait?.src || portrait || "";
  return (
    <div className="combat-tutorial-layer">
      <div className="combat-tutorial-scrim" aria-hidden="true" />
      <section className={`combat-tutorial-card tutorial-${ability.id}`}>
        {portraitSource && <div className="combat-tutorial-npc"><NpcPortraitImage source={portraitSource} npcId="rhea" alt="전술 관제관 레아" /></div>}
        <div className="combat-tutorial-copy">
          <small>레아의 스킬 안내 {stepIndex + 1} / {totalSteps}</small>
          <header><kbd>{ability.key}</kbd><div><h2 id="combat-tutorial-title">{ability.koreanName}</h2><span>{ability.name}</span></div></header>
          <p>{ability.overlayPrompt}</p>
          <b>{touch ? "아래에서 금색으로 표시된 스킬을 눌러 " : <><kbd>SPACE</kbd> 또는 강조된 {ability.key} 버튼을 눌러 </>}{stepIndex === totalSteps - 1 ? "전투를 시작하세요." : "다음 설명을 보세요."}</b>
        </div>
        <footer>
          <button type="button" onClick={onBack} disabled={stepIndex === 0}><ArrowLeft weight="bold" /> 이전</button>
          <button type="button" className="combat-tutorial-skip" onClick={onSkip}>건너뛰기 <kbd>Esc</kbd></button>
          <button type="button" className="combat-tutorial-next" data-dialog-initial-focus onClick={onNext}>{stepIndex === totalSteps - 1 ? "실전 시작" : "다음"} <ArrowRight weight="bold" /></button>
        </footer>
      </section>
    </div>
  );
}

const TAG_CUTSCENE_COPY = Object.freeze({
  yuna: Object.freeze({ assetKey: "yunaPortrait", name: "유나", callout: "YUNA // DEEP RESCUE" }),
  nox: Object.freeze({ assetKey: "noxPortrait", name: "녹스", callout: "NOX // RED WARRANT" }),
  aegis: Object.freeze({ assetKey: "player", name: "이지스", callout: "AEGIS // LINK SHIFT" }),
  mika: Object.freeze({ assetKey: "mikaPortrait", name: "미카", callout: "MIKA // PRISM LINK" }),
  vesper: Object.freeze({ assetKey: "vesperPortrait", name: "베스퍼", callout: "VESPER // NIGHT LINK" }),
});

function TagCutsceneOverlay({ cutscene }) {
  if (!cutscene?.source) return null;
  return (
    <aside
      className={`combat-tag-cutscene is-${cutscene.characterId}`}
      aria-live="polite"
      aria-label={`교대 완료 · ${cutscene.name} 출전`}
    >
      <span className="combat-tag-cutscene-rail" aria-hidden="true" />
      <img src={cutscene.source} alt="" />
      <div>
        <small>{cutscene.callout}</small>
        <strong>{cutscene.name}</strong>
        <b>{cutscene.effect || "COMBAT LINK"}</b>
      </div>
    </aside>
  );
}

function PauseOverlay({ timeLeft, echoReturnLabel, audioSettings, settingsSaved, onAudioSettingsChange, onResume, onRestart, onBase, touchControls, onTouchChange }) {
  const modalRef = useRef(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  useDialogFocusTrap(modalRef, !settingsOpen);
  useEffect(() => {
    modalRef.current?.querySelector(".pause-resume")?.focus({ preventScroll: true });
  }, [pendingAction, settingsOpen]);
  useEffect(() => {
    if (!pendingAction) return undefined;
    const cancel = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) setPendingAction(null);
    };
    window.addEventListener("keydown", cancel, true);
    return () => window.removeEventListener("keydown", cancel, true);
  }, [pendingAction]);
  if (settingsOpen) return <GameSettingsOverlay settings={audioSettings} saved={settingsSaved} onChange={onAudioSettingsChange} onReset={() => onAudioSettingsChange?.({ ...DEFAULT_GAME_SETTINGS })} onClose={() => setSettingsOpen(false)} />;
  return (
    <div className="expedition-pause" role="dialog" aria-modal="true" aria-labelledby="pause-title" data-pause-confirmation={pendingAction || undefined}>
      <section className="expedition-pause-card" ref={modalRef} tabIndex={-1}>
        <small>헤이븐-09 · 남은 작전 시간 {formatTime(Math.ceil(timeLeft))}</small>
        <h2 id="pause-title">{!pendingAction ? "일시 정지" : pendingAction === "restart" ? (echoReturnLabel ? "이 구간을 다시 시작할까요?" : "이번 작전을 다시 시작할까요?") : (echoReturnLabel ? "구조전을 종료할까요?" : "기지로 돌아갈까요?")}</h2>
        {pendingAction ? (
          <>
            <p>{echoReturnLabel ? (pendingAction === "restart" ? "이전 구간에서 얻은 신호와 지원 효과는 유지됩니다." : "이번 구조전의 진행 상황은 사라집니다. 이전에 완료한 기록은 남습니다.") : "이번 작전에서 얻은 레벨과 강화 효과가 사라집니다. 해방한 구역과 기지 강화 기록은 그대로 남습니다."}</p>
            <div className="pause-confirm-actions">
              <button type="button" className="pause-resume" onClick={() => setPendingAction(null)} autoFocus><ArrowLeft weight="bold" /><span>전투 메뉴로</span></button>
              <button type="button" className="pause-confirm-leave" onClick={pendingAction === "restart" ? onRestart : onBase}><ArrowCounterClockwise weight="bold" /><span>{pendingAction === "restart" ? (echoReturnLabel ? "구간 다시 시작" : "출격 다시 시작") : echoReturnLabel || "기지로 복귀"}</span></button>
            </div>
          </>
        ) : (
          <>
            <p>전투를 잠시 멈췄습니다.</p>
            {touchControls && <section className="touch-options" aria-label="터치 조작">
              <fieldset><legend>스킬과 대시 위치</legend>
                <div>{['left','right'].map(hand=><button type="button" key={hand} aria-pressed={touchControls.hand===hand}
                  onClick={()=>onTouchChange({...touchControls,hand})}>{hand==='left'?'왼손':'오른손'}</button>)}</div>
              </fieldset>
              <button type="button" role="switch" aria-checked={touchControls.quickDash}
                onClick={()=>onTouchChange({...touchControls,quickDash:!touchControls.quickDash})}>
                <span>빠른 대시<small>이동 중 다른 손가락으로 빈 곳 터치</small></span><i aria-hidden="true"/>
              </button>
            </section>}
            <div>
              <button type="button" className="pause-resume" onClick={onResume} autoFocus><Play weight="fill" /><span>계속</span><kbd>ESC</kbd></button>
              <button type="button" onClick={() => setSettingsOpen(true)}><GearSix weight="fill" /><span>게임 설정</span></button>
              <button type="button" onClick={() => setPendingAction("restart")}><ArrowCounterClockwise weight="bold" /><span>{echoReturnLabel ? "구간 다시 시작" : "처음부터"}</span></button>
              <button type="button" onClick={() => setPendingAction("base")} disabled={!onBase}><MapTrifold weight="fill" /><span>{echoReturnLabel || (onBase ? "헤이븐-09 기지로" : "기지 잠김")}</span></button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function RewardArtwork({ option, assets }) {
  const id = String(option?.id || "");
  const source = assets?.[REWARD_ART_KEYS[id]];
  if (source) return <img src={source.src} alt="" />;
  if (["crescentWave", "titanEdge", "flashRend", "bladeStorm", "edgeReach", "edgeGuard"].includes(id)) return <Sword weight="fill" />;
  if (option?.category === "weapon") return <Target weight="fill" />;
  if (id.includes("shield") || id.includes("regen")) return <ShieldChevron weight="fill" />;
  return <Lightning weight="fill" />;
}

function LevelUpOverlay({ offer, level, assets, rewardState, onChoose }) {
  const modalRef = useRef(null);
  const offerKey = offer?.map((option) => option.id).join("|") || "";
  useEffect(() => {
    if (!offerKey) return undefined;
    const previouslyFocused = document.activeElement;
    const frame = requestAnimationFrame(() => modalRef.current?.focus({ preventScroll: true }));
    const trapFocus = (event) => {
      if (event.key !== "Tab") return;
      const buttons = modalRef.current?.querySelectorAll("button:not([disabled])");
      if (!buttons?.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === modalRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", trapFocus);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", trapFocus);
      previouslyFocused?.focus?.();
    };
  }, [offerKey]);
  if (!offer?.length) return null;
  const queuedRewards = Math.max(0, Number(
    rewardState?.queued
    ?? rewardState?.queueCount
    ?? rewardState?.pendingCount
    ?? rewardState?.batchLevels
    ?? rewardState?.queuedLevels
    ?? rewardState?.remaining
    ?? rewardState?.queue?.length
    ?? 0,
  ) || 0);
  return (
    <div className="reward-backdrop" role="dialog" aria-modal="true" aria-labelledby="reward-title">
      <section className="reward-modal" ref={modalRef} key={offerKey} tabIndex="-1">
        <div className="reward-kicker"><Sparkle weight="fill" /> 강화 선택 · LEVEL {level}</div>
        <h2 id="reward-title">오버로드 프로토콜</h2>
        <p>이번 작전에서 사용할 강화 효과를 하나 고르세요.</p>
        {queuedRewards > 1 && <div className="reward-queue-status"><Timer weight="bold" /> 레벨이 {queuedRewards}단계 올랐습니다. 보상을 한 번에 적용합니다.</div>}
        <div className="reward-options">
          {offer.map((option, index) => {
            const meta = CATEGORY_META[option.category] || CATEGORY_META.skill;
            const badgeType = option.mastery ? "master" : option.level ? "upgrade" : "new";
            const badgeLabel = option.mastery ? "최종 진화" : option.level ? `랭크 ${option.level} → ${option.nextLevel || option.level + 1}` : option.rankGain > 1 ? `신규 · 랭크 ${option.nextLevel}` : option.focus || "신규";
            return (
              <button className={`reward-card is-${meta.color}`} data-badge-type={badgeType} data-recommended={option.focus ? "true" : undefined} key={`${option.category}-${option.id}-${index}`} type="button" onClick={() => onChoose(option.id)}>
                <span className="reward-index">0{index + 1}</span>
                <span className={`reward-status-ribbon is-${badgeType}`}>{badgeLabel}</span>
                <div className="reward-art"><RewardArtwork option={option} assets={assets} /></div>
                <small className="reward-category-label">{meta.label}</small>
                <strong>{option.koreanName || option.name}</strong>
                <p>{option.description}</p>
                <div className="reward-card-footer"><span>{option.mastery ? "최종 단계로 진화" : option.level ? `${option.rankGain || 1}단계 강화` : `${meta.label} 획득`}</span><b>선택 <ArrowRight /></b></div>
              </button>
            );
          })}
        </div>
        <span className="reward-note">카드를 클릭하거나 숫자키 1, 2, 3으로 선택하세요.</span>
      </section>
    </div>
  );
}

const FLOATING_JOYSTICK_BLOCKED_SELECTOR = [
  "button",
  "a",
  "input",
  "select",
  "textarea",
  "[role='dialog']",
  ".narrative-panel",
  ".reward-backdrop",
  ".expedition-pause",
  ".combat-tutorial-layer",
].join(",");

function FloatingTouchJoystick({ surfaceRef, onMove, onQuickDash, disabled = false }) {
  const joystickRef = useRef(null);
  const quickDash = useRef(null);
  quickDash.current = onQuickDash;

  useEffect(() => {
    const surface = surfaceRef.current;
    const joystick = joystickRef.current;
    if (!surface || !joystick) return undefined;
    if (disabled) {
      joystick.classList.remove("is-active");
      joystick.style.setProperty("--joystick-knob-x", "0px");
      joystick.style.setProperty("--joystick-knob-y", "0px");
      onMove(0, 0);
      return undefined;
    }
    const pointer = { id: null, startX: 0, startY: 0, moving: false };
    const radius = Math.min(48, Math.max(34, Math.min(surface.clientWidth, surface.clientHeight) * .11));
    joystick.style.setProperty("--stick-diameter", `${radius * 2}px`);
    const deadzone = 0.12;

    const setVisual = (clientX, clientY, knobX = 0, knobY = 0, active = false) => {
      const bounds = surface.getBoundingClientRect();
      const visualRadius = radius + 4;
      const x = Math.max(visualRadius, Math.min(bounds.width - visualRadius, clientX - bounds.left));
      const y = Math.max(visualRadius, Math.min(bounds.height - visualRadius, clientY - bounds.top));
      joystick.style.setProperty("--joystick-x", `${x}px`);
      joystick.style.setProperty("--joystick-y", `${y}px`);
      joystick.style.setProperty("--joystick-knob-x", `${knobX}px`);
      joystick.style.setProperty("--joystick-knob-y", `${knobY}px`);
      joystick.classList.toggle("is-active", active);
    };

    const update = (event) => {
      const { startX, startY, knobX, knobY, unitX, unitY, activeMagnitude } =
        steerStick(pointer.startX, pointer.startY, event.clientX, event.clientY, radius, deadzone);
      pointer.startX = startX;
      pointer.startY = startY;
      pointer.moving = activeMagnitude > .15;
      setVisual(pointer.startX, pointer.startY, knobX, knobY, true);
      onMove(unitX * activeMagnitude, unitY * activeMagnitude, event);
    };

    const begin = (event) => {
      if (event.pointerType === "mouse") return;
      if (event.target instanceof Element && event.target.closest(FLOATING_JOYSTICK_BLOCKED_SELECTOR)) return;
      if (pointer.id !== null) {
        if (pointer.id !== event.pointerId && pointer.moving && event.pointerType === 'touch') {
          event.preventDefault();
          quickDash.current?.();
        }
        return;
      }
      pointer.id = event.pointerId;
      pointer.startX = event.clientX;
      pointer.startY = event.clientY;
      event.preventDefault();
      surface.setPointerCapture?.(event.pointerId);
      setVisual(event.clientX, event.clientY, 0, 0, true);
      onMove(0, 0, event);
    };

    const move = (event) => {
      if (pointer.id !== event.pointerId) return;
      event.preventDefault();
      update(event);
    };

    const end = (event) => {
      if (pointer.id === null || (event?.pointerId !== undefined && pointer.id !== event.pointerId)) return;
      pointer.id = null;
      pointer.moving = false;
      joystick.classList.remove("is-active");
      joystick.style.setProperty("--joystick-knob-x", "0px");
      joystick.style.setProperty("--joystick-knob-y", "0px");
      onMove(0, 0, event);
    };

    const cancel = () => end();
    surface.addEventListener("pointerdown", begin, { passive: false });
    surface.addEventListener("pointermove", move, { passive: false });
    surface.addEventListener("pointerup", end, { passive: false });
    surface.addEventListener("pointercancel", end, { passive: false });
    surface.addEventListener("lostpointercapture", end, { passive: false });
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", cancel);
    return () => {
      cancel();
      surface.removeEventListener("pointerdown", begin);
      surface.removeEventListener("pointermove", move);
      surface.removeEventListener("pointerup", end);
      surface.removeEventListener("pointercancel", end);
      surface.removeEventListener("lostpointercapture", end);
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", cancel);
      onMove(0, 0);
    };
  }, [disabled, onMove, surfaceRef]);

  return (
    <div ref={joystickRef} className={`floating-touch-joystick${disabled ? " is-disabled" : ""}`} aria-hidden="true">
      <span className="floating-touch-joystick-ring" />
      <i className="floating-touch-joystick-knob" />
    </div>
  );
}

function NarrativePortrait({ portrait }) {
  if (!portrait?.source) return null;
  return (
    <div className={`narrative-portrait is-${portrait.variant}`}>
      {portrait.mode === "atlas" ? (
        <span
          className="narrative-portrait-frame"
          role="img"
          aria-label={portrait.alt}
          style={{
            backgroundImage: `url(${portrait.source})`,
            "--portrait-frame-position": `${portrait.frameIndex * 50}%`,
          }}
        />
      ) : portrait.npcId || portrait.variant === "operator" ? (
        <NpcPortraitImage source={portrait.source} npcId={portrait.npcId || "rhea"} alt={portrait.alt} />
      ) : ['hero', 'mika', 'vesper', 'nox', 'yuna'].includes(portrait.variant) ? (
        <OperativePortraitImage source={portrait.source} characterId={portrait.variant === 'hero' ? 'aegis' : portrait.variant} alt={portrait.alt} />
      ) : (
        <img src={portrait.source} alt={portrait.alt} draggable="false" decoding="async" fetchPriority="high" />
      )}
    </div>
  );
}

function NarrativePanel({ dialogue, assets, region, bossStage, characterId = "aegis", onAdvance }) {
  if (!dialogue) return null;
  const lines = SCENARIO_SCRIPT[dialogue.beat] || [];
  const scriptedLine = lines[dialogue.index];
  if (!scriptedLine) return null;
  const line = resolveCharacterDialogueLine(scriptedLine, dialogue.beat, dialogue.index, characterId);
  const finalLine = dialogue.index >= lines.length - 1;
  const portrait = resolveNarrativePortrait(line.speaker, assets, region, bossStage);
  const hostile = Boolean(NARRATIVE_BOSS_REGION_IDS[line.speaker]);
  return (
    <section className="narrative-panel" role="dialog" aria-live="assertive" aria-label="시나리오 대화">
      <NarrativePortrait portrait={portrait} />
      <div className="narrative-copy">
        <small>{hostile ? "적군 통신" : "저항군 통신"}</small>
        <strong>{localizeSpeakerName(line.speaker)}</strong>
        <p>{line.text}</p>
      </div>
      <button type="button" onClick={onAdvance} aria-label={finalLine ? "대화 마치기" : "다음 대사"}>
        <span>{finalLine ? "계속" : "다음"}<kbd>SPACE</kbd></span><ArrowRight weight="bold" />
      </button>
    </section>
  );
}

const CLEAR_TRANSITION_COPY = Object.freeze({
  warning: Object.freeze(["적 전멸 확인", "보스 구역의 방어망이 무너지고 있습니다."]),
  panic: Object.freeze(["소버린 비상 신호 감지", "추론핵이 퇴로를 차단했습니다. 보스 구역으로 진입하세요."]),
  swap: Object.freeze(["보스 구역으로 이동", "곧 보스전이 시작됩니다."]),
});

function RouteClearTransition({ transition, mission }) {
  if (!transition?.phase) return null;
  const phase = CLEAR_TRANSITION_COPY[transition.phase] ? transition.phase : "warning";
  const copy = mission && phase === "warning"
    ? ["작전 목표 달성", "추론핵으로 이어지는 항로를 확보했습니다."]
    : CLEAR_TRANSITION_COPY[phase];
  const progress = Math.max(0, Math.min(1, Number(transition.progress) || 0));
  return (
    <section className={`route-clear-transition is-${phase}`} role="status" aria-live="assertive">
      <div className="route-clear-rings" aria-hidden="true"><i /><i /><i /></div>
      <small>{phase === "panic" ? "적 통신 감청" : phase === "swap" ? "전장 전환" : mission ? "목표 달성" : "구역 확보"}</small>
      <strong>{copy[0]}</strong>
      <span>{copy[1]}</span>
      <i className="route-clear-progress" aria-hidden="true"><i style={{ width: `${progress * 100}%` }} /></i>
    </section>
  );
}

function clampMapRatio(value, fallback = 0.5) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : fallback;
}

function levelProgress(hud) {
  return clampMapRatio(Number(hud?.xp || 0) / Math.max(1,Number(hud?.nextXp || 1)),0);
}

function RouteMinimap({ hud, region }) {
  const expedition = hud?.expedition;
  if (!expedition) return null;
  const xpRatio = levelProgress(hud);
  const bossRoom = Boolean(hud?.boss || expedition.bossRoom);
  const routeLength = Math.max(1, Number(expedition.routeLength) || 1);
  const progress = bossRoom ? 0.94 : clampMapRatio(expedition.progress, 0);
  const traces = Array.isArray(expedition.traces) ? expedition.traces : [];
  const minimap = expedition.minimap || hud?.minimap || {};
  const player = minimap.player || { x: progress, y: 0.5 };
  const repairs = bossRoom ? [] : minimap.repairs || [];
  const playerX = clampMapRatio(player?.x, 0.5);
  const playerY = clampMapRatio(player?.y, 0.5);
  const enemies = Array.isArray(minimap.enemies) ? minimap.enemies.slice(0, 32) : [];
  const gates = !bossRoom && Array.isArray(minimap.gates)
    ? minimap.gates.filter((gate) => gate?.active).slice(0, 8)
    : [];
  const hostiles = Math.max(0, Number(minimap.liveEnemyCount ?? hud?.enemiesRemaining) || 0);
  const arenaAsset = bossRoom ? null : getRegionArenaAsset(hud?.regionId || region?.id, "performance");
  const terrain = !bossRoom && getRegionalTerrain(hud?.regionId || region?.id);
  const terrainSites = minimap.structures ?? terrain?.structures ?? [];
  const terrainColor = terrain ? `#${terrain.accent.toString(16).padStart(6, '0')}` : '#83bbc5';

  return (
    <aside className={bossRoom ? "route-minimap is-boss" : "route-minimap is-arena"} aria-label={`전술 미니맵. 작전 진행률 ${Math.round(progress * 100)}%, 전장에 남은 적 ${hostiles}기${repairs.length ? ". 초록색 십자가는 수리 키트입니다." : ""}`}>
      <header><MapTrifold weight="fill" /><span>{expedition.mission?.detail ? "목표 확대" : repairs.length ? "+ 수리 키트" : "전술 지도"}</span><b>적 {hostiles}기</b></header>
      <div className={bossRoom ? "route-minimap-field is-boss" : "route-minimap-field is-arena"} aria-hidden="true">
        {terrain ? <svg className="route-minimap-terrain" viewBox="0 0 4096 4096">
          <rect x="144" y="144" width="3808" height="3808" fill="#10252e" stroke="#577984" strokeWidth="28" />
          <path d="M2048 144V3952M144 2048H3952" fill="none" stroke={terrainColor} opacity=".28" strokeWidth="18" />
          <circle cx="2048" cy="2048" r="248" fill="#1d3640" stroke="#8a713c" strokeWidth="26" />
          {terrainSites.map(site => <circle key={site.id} cx={site.x} cy={site.y} r={site.radius} fill={site.breakable || site.maxHp > 0 ? "#b58945" : terrainColor} stroke="#e0e5cf" strokeWidth="14" />)}
        </svg> : arenaAsset?.path && <img className="route-minimap-backdrop" src={arenaAsset.path} alt="" draggable="false" />}
        {!bossRoom && <i className="route-minimap-scan" />}
        {traces.map((trace) => (
          <span
            className={trace.triggered ? "route-minimap-node is-cleared" : "route-minimap-node"}
            style={{
              left: `${clampMapRatio(trace?.x, Number(trace.distance) / routeLength) * 100}%`,
              top: `${clampMapRatio(trace?.y, 0.5) * 100}%`,
            }}
            key={trace.id}
          ><MapPin weight={trace.triggered ? "fill" : "bold"} /></span>
        ))}
        {repairs.map((kit, i) => <i key={kit.id} className="route-minimap-repair" data-nearest={i === 0}
          style={{ left: `${kit.x * 100}%`, top: `${kit.y * 100}%` }} />)}
        {enemies.map((enemy, index) => (
          <i
            className={`route-minimap-enemy${enemy?.elite ? " is-elite" : ""}`}
            style={{ left: `${clampMapRatio(enemy?.x) * 100}%`, top: `${clampMapRatio(enemy?.y) * 100}%` }}
            key={enemy?.id ?? `${index}-${enemy?.x}-${enemy?.y}`}
          />
        ))}
        {!bossRoom && expedition.mission?.targets.map((target, index) => (
          <i key={target.id} className="route-minimap-objective"
            data-current={index === 0} data-started={target.progress > 0}
            data-route={target.id === "safe" || target.id === "fast" ? target.id : undefined}
            style={{ left: `${target.x / 4096 * 100}%`, top: `${target.y / 4096 * 100}%` }} />
        ))}
        {gates.map((gate, index) => (
          <i
            className="route-minimap-transit-gate"
            style={{
              left: `${clampMapRatio(gate?.x) * 100}%`,
              top: `${clampMapRatio(gate?.y) * 100}%`,
              "--gate-progress": clampMapRatio(gate?.progress, 1),
            }}
            key={gate?.id ?? `${gate?.gateId || "gate"}-${index}`}
          />
        ))}
        <span
          className="route-minimap-player"
          style={{ left: `${playerX * 100}%`, top: `${playerY * 100}%` }}
        ><NavigationArrow weight="fill" /></span>
        {expedition.mission?.detail && <MissionInset mission={expedition.mission} player={player} enemies={enemies} />}
      </div>
      {expedition.mission && <div className="expedition-xp" role="progressbar" aria-label="레벨 경험치" aria-valuenow={Math.round(xpRatio * 100)}>
        <i style={{ width: `${xpRatio * 100}%` }} />
      </div>}
    </aside>
  );
}

function PhaserArenaScreen({ echoReturnLabel, restoreBossEntry, assets, regionId, region, combatBonuses, characterSkillRanks, mainWeaponId, characterId, partyCharacterIds, mikaUnlocked = false, vesperUnlocked = false, noxUnlocked = false, yunaUnlocked = false, soundEnabled, audioSettings, settingsSaved, sfx, onToggleSound, onAudioSettingsChange, onFinish, onBase, showCombatTutorial = false, skipOpeningNarrative = false, onCombatTutorialComplete, preparing = false, onRuntimeProgress, onRuntimeReady }) {
  const hostRef = useRef(null);
  const frameRef = useRef(null);
  const controllerRef = useRef(null);
  const finishReportedRef = useRef(false);
  const bossEntryRef = useRef(restoreBossEntry);
  const pausedRef = useRef(false);
  const [hud, setHud] = useState(null);
  const [banner, setBanner] = useState(null);
  const [dialogue, setDialogue] = useState(null);
  const [paused, setPaused] = useState(false);
  const [combatTutorialStep, setCombatTutorialStep] = useState(-1);
  const [tagCutscene, setTagCutscene] = useState(null);
  const [openingNarrativeComplete, setOpeningNarrativeComplete] = useState(!showCombatTutorial);
  const [runRevision, setRunRevision] = useState(0);
  const [loadFailure, setLoadFailure] = useState(null);
  const [bossLoadFailed, setBossLoadFailed] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [hudDensityPreference, setHudDensityPreference] = useState("auto");
  const [touchRuntime] = useState(() => detectMobileRuntime(window).autoAim);
  const [touchControls, setTouchControls] = useState(readTouchControls);
  const changeTouchControls = next => {
    setTouchControls(next);
    storeTouchControls(next);
  };
  const airstrikeBannerShownRef = useRef(false);
  const autoBossEntryHandledRef = useRef(false);
  const combatTutorialActiveRef = useRef(false);
  const combatTutorialHandledRef = useRef(false);
  const openingNarrativeBeatRef = useRef(null);
  const openingScenarioHandledRef = useRef(false);
  const agentVoiceRef = useRef(null);
  const tagCutsceneTimeoutRef = useRef(0);
  const preparingRef = useRef(preparing);
  const onFinishRef = useRef(onFinish);
  const onRuntimeProgressRef = useRef(onRuntimeProgress);
  const onRuntimeReadyRef = useRef(onRuntimeReady);
  const showCombatTutorialRef = useRef(showCombatTutorial);
  const skipOpeningNarrativeRef = useRef(skipOpeningNarrative);
  const replayingFromPause = useRef(false);
  const combatBonusesSignature = JSON.stringify(combatBonuses || {});
  const runtimeCombatBonusesRef = useRef({ signature: combatBonusesSignature, value: combatBonuses });
  if (runtimeCombatBonusesRef.current.signature !== combatBonusesSignature) {
    runtimeCombatBonusesRef.current = { signature: combatBonusesSignature, value: combatBonuses };
  }
  const characterSkillRanksSignature = JSON.stringify(characterSkillRanks || {});
  const runtimeCharacterSkillRanksRef = useRef({ signature: characterSkillRanksSignature, value: characterSkillRanks });
  if (runtimeCharacterSkillRanksRef.current.signature !== characterSkillRanksSignature) {
    runtimeCharacterSkillRanksRef.current = { signature: characterSkillRanksSignature, value: characterSkillRanks };
  }
  onFinishRef.current = onFinish;
  onRuntimeProgressRef.current = onRuntimeProgress;
  onRuntimeReadyRef.current = onRuntimeReady;
  showCombatTutorialRef.current = showCombatTutorial;
  skipOpeningNarrativeRef.current = skipOpeningNarrative || replayingFromPause.current;

  useEffect(() => {
    const voice = createAgentVoice();
    agentVoiceRef.current = voice;
    return () => {
      if (agentVoiceRef.current === voice) agentVoiceRef.current = null;
      voice.dispose();
    };
  }, []);

  useEffect(() => {
    const voice = agentVoiceRef.current;
    voice?.setEnabled(soundEnabled);
    voice?.setVolume(audioSettings?.voiceVolume ?? DEFAULT_GAME_SETTINGS.voiceVolume);
    if (soundEnabled) voice?.preload();
  }, [audioSettings?.voiceVolume, soundEnabled]);

  useEffect(() => {
    preparingRef.current = preparing;
    if (!preparing) primeCombatAim(hostRef.current);
    controllerRef.current?.setSuspended(preparing || pausedRef.current || combatTutorialActiveRef.current);
    if (!preparing && !pausedRef.current && !combatTutorialActiveRef.current) {
      controllerRef.current?.focus();
    }
  }, [preparing]);

  useEffect(() => {
    openingNarrativeBeatRef.current = null;
    openingScenarioHandledRef.current = false;
    setOpeningNarrativeComplete(!showCombatTutorial);
    setHudDensityPreference("auto");
    window.clearTimeout(tagCutsceneTimeoutRef.current);
    setTagCutscene(null);
  }, [regionId, runRevision, showCombatTutorial]);

  useEffect(() => () => window.clearTimeout(tagCutsceneTimeoutRef.current), []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    airstrikeBannerShownRef.current = false;
    autoBossEntryHandledRef.current = false;
    let stopped = false;
    let bannerTimeout = 0;
    let runtimeReadyReported = false;
    const load = watchBattleLoad(setLoadFailure);
    let cancelDeferredCombatPreload = () => {};
    const availableCombatPortraitKeys = new Set(["player", "rheaControlOfficer", characterPortraitAssetKey(characterId)]);
    if (mikaUnlocked) availableCombatPortraitKeys.add("mikaPortrait");
    if (vesperUnlocked) availableCombatPortraitKeys.add("vesperPortrait");
    if (noxUnlocked) availableCombatPortraitKeys.add("noxPortrait");
    if (yunaUnlocked) availableCombatPortraitKeys.add("yunaPortrait");
    const combatDomReady = waitForSurface(domAssetSources([...availableCombatPortraitKeys]), undefined, 600);

    const reportRuntimeReady = () => {
      if (runtimeReadyReported) return;
      runtimeReadyReported = true;
      void combatDomReady.then(() => {
        if (stopped) return;
        setRestarting(false);
        onRuntimeReadyRef.current?.();
        cancelDeferredCombatPreload = scheduleDomImagePreload(domAssetSources(COMBAT_REWARD_DOM_ASSET_KEYS));
      });
    };

    const showBanner = (event) => {
      // The timing lane uses the simulation clock. Avoid stale timed banners over it.
      if (event.type === "bossPatternTelegraph" || event.type === "bossRageWarning"
        || event.type === "bossSiren" || event.type === "bossBombSequenceArmed" || event.type === "bossBombSequenceCleared") {
        window.clearTimeout(bannerTimeout);
        setBanner(null);
        return;
      }
      if (event.type === "bossGroggy" || event.type === "bossWeakness" || event.type === "surgeWarning" || event.type === "surgeStart") return;
      let copy = event.type === "ultimateWarning"
        ? ULTIMATE_WARNING_BANNERS[event.skill] || EVENT_BANNERS.ultimateWarning
        : EVENT_BANNERS[event.type];
      if (event.type === "swarmCleared" && event.objectiveDriven) {
        copy = ["작전 목표 달성", "항로가 열렸습니다. 추론핵으로 이동합니다."];
      }
      if (event.type === "ultimateWarning" && event.skill === "airstrike") {
        if (airstrikeBannerShownRef.current) return;
        airstrikeBannerShownRef.current = true;
      }
      if (event.type === "bossStage" || event.type === "bossStagePulse") {
        copy = event.stage >= 3
          ? ["⚠ 코어 붕괴 · 3단계", "보스가 최종 형태로 변합니다. 모든 포신에서 쏟아지는 탄막을 피하세요."]
          : ["⚠ 장갑 파괴 · 2단계", "장갑이 벗겨지면서 공격이 빨라지고 탄막이 더 촘촘해집니다."];
      } else if (event.type === "overdrive") {
        copy = [`과부하 ${event.tier}단계 · 제한 해제`, event.tier >= 3
          ? "넓은 범위를 연속으로 공격합니다."
          : "공격 속도와 피해량이 증가합니다."];
      }
      if (!copy) return;
      window.clearTimeout(bannerTimeout);
      setBanner({ key: `${event.type}-${event.time}`, type: event.type, title: copy[0], subtitle: copy[1] });
      const duration = event.type === "bossIntro" ? 920
        : event.type === "bossStage" || event.type === "bossStagePulse" ? 920
          : event.type === "bossContact" || event.type === "bossContactHit" || event.type === "playerStunned" ? 860
            : 1250;
      bannerTimeout = window.setTimeout(() => setBanner(null), duration);
    };

    finishReportedRef.current = false;
    let controller = null;
    void import("./phaser/createOverloadGame.ts").then(({ createOverloadGame }) => {
      if (stopped) return;
      controller = createOverloadGame(host, {
        onHud: (snapshot) => {
          if (!stopped) setHud(snapshot);
        },
        onEvent: (event) => {
          if (stopped) return;
          if (event.type === "bossRageCounter" || event.type === "bossParrySuccess") {
            triggerTouchFeedback(event.perfect ? [26, 24, 42] : 22, audioSettings?.hapticsEnabled !== false);
          }
          if (event.type === "playerHit") triggerTouchFeedback(event.critical ? [26, 18, 34] : 18, audioSettings?.hapticsEnabled !== false);
          if (event.type === "manualAbilityActivated" && (event.ability === "stratosRun" || event.ability === "helixTempest")) {
            agentVoiceRef.current?.play(event.ability);
          }
          if (event.type === "characterTagged") {
            const characterId = String(event.characterId || "aegis");
            const copy = TAG_CUTSCENE_COPY[characterId] || TAG_CUTSCENE_COPY.aegis;
            const source = assets?.[copy.assetKey]?.src || assets?.[copy.assetKey] || "";
            window.clearTimeout(tagCutsceneTimeoutRef.current);
            setTagCutscene({
              ...copy,
              effect: event.linked ? event.effect : "",
              characterId,
              source,
              key: `${characterId}-${event.time}`,
            });
            tagCutsceneTimeoutRef.current = window.setTimeout(() => setTagCutscene(null), 1180);
          }
          const sound = resolveEventSound(event);
          if (sound) sfx.play(sound);
          if (event.type === "scenario" && SCENARIO_SCRIPT[event.beat]) {
            const openingScenario = !openingScenarioHandledRef.current;
            openingScenarioHandledRef.current = true;
            if (skipOpeningNarrativeRef.current && openingScenario) {
              window.queueMicrotask(() => {
                if (!stopped) controller?.continueStory();
              });
            } else {
              if (showCombatTutorialRef.current && !openingNarrativeBeatRef.current) openingNarrativeBeatRef.current = event.beat;
              setDialogue({ beat: event.beat, index: 0, key: `${event.beat}-${event.time}` });
            }
          }
          if (event.type === "bossRoomLoadFailed") {
            setBossLoadFailed(true);
            return;
          }
          if (event.type === "bossRoomLoading") return;
          if (event.type === "bossAutoTransition" && !autoBossEntryHandledRef.current) {
            autoBossEntryHandledRef.current = true;
            controller?.enterBossRoom();
          }
          showBanner(event);
        },
        restoreBossEntry: bossEntryRef.current,
        onFinish: (result, retryBoss) => {
          if (stopped || finishReportedRef.current) return;
          finishReportedRef.current = true;
          onFinishRef.current(result, retryBoss);
        },
        onLoadProgress: (progress) => {
          load.progress();
          if (!stopped) onRuntimeProgressRef.current?.(progress);
        },
        onLoadError: () => load.fail("assets"),
        onReady: () => {
          primeCombatAim(host);
          load.stop();
          controllerRef.current?.setSuspended(preparingRef.current || pausedRef.current || combatTutorialActiveRef.current);
          if (!preparingRef.current && !pausedRef.current && !combatTutorialActiveRef.current) controllerRef.current?.focus();
          reportRuntimeReady();
        },
      }, {
        regionId,
        combatBonuses: runtimeCombatBonusesRef.current.value,
        characterSkillRanks: runtimeCharacterSkillRanksRef.current.value,
        mainWeaponId,
        characterId,
        partyCharacterIds,
        mikaUnlocked,
        vesperUnlocked,
        noxUnlocked,
        yunaUnlocked,
        startSuspended: preparingRef.current,
        qualityPreference: audioSettings?.graphicsQuality,
        screenShakeEnabled: audioSettings?.screenShakeEnabled !== false,
      });
      controllerRef.current = controller;
      controller.setSuspended(preparingRef.current || pausedRef.current || combatTutorialActiveRef.current);
    }, () => load.fail("module")).catch(() => load.fail("runtime"));

    return () => {
      stopped = true;
      load.stop();
      window.clearTimeout(bannerTimeout);
      cancelDeferredCombatPreload();
      controllerRef.current = null;
      controller?.destroy();
    };
  }, [assets, characterId, characterSkillRanksSignature, combatBonusesSignature, mainWeaponId, partyCharacterIds, mikaUnlocked, noxUnlocked, yunaUnlocked, regionId, runRevision, loadFailure, sfx, vesperUnlocked]);

  const selectReward = useCallback((id) => {
    controllerRef.current?.chooseReward(id);
  }, []);

  const setTouchMovement = useCallback((x, y, event) => {
    event?.preventDefault();
    controllerRef.current?.setMovement?.(x, y);
  }, []);

  const activateDash = useCallback(() => {
    triggerTouchFeedback(12, audioSettings?.hapticsEnabled !== false);
    controllerRef.current?.dash();
  }, [audioSettings?.hapticsEnabled]);

  const activateAbility = useCallback((slot) => {
    triggerTouchFeedback(14, audioSettings?.hapticsEnabled !== false);
    controllerRef.current?.activateAbility?.(slot);
  }, [audioSettings?.hapticsEnabled]);

  const activateTag = useCallback(() => {
    triggerTouchFeedback([10, 20, 10], audioSettings?.hapticsEnabled !== false);
    controllerRef.current?.tag?.();
  }, [audioSettings?.hapticsEnabled]);

  const advanceDialogue = useCallback(() => {
    if (!dialogue) return;
    const lines = SCENARIO_SCRIPT[dialogue.beat] || [];
    if (dialogue.index < lines.length - 1) {
      setDialogue({ ...dialogue, index: dialogue.index + 1 });
      return;
    }
    if (dialogue.beat === openingNarrativeBeatRef.current) setOpeningNarrativeComplete(true);
    setDialogue(null);
    controllerRef.current?.continueStory();
  }, [dialogue]);

  useEffect(() => {
    if (!dialogue || preparing) return undefined;
    const handleDialogueKey = (event) => {
      if (event.repeat) return;
      if (event.code !== "Enter" && event.code !== "Space") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      advanceDialogue();
    };
    window.addEventListener("keydown", handleDialogueKey, true);
    return () => window.removeEventListener("keydown", handleDialogueKey, true);
  }, [advanceDialogue, dialogue, preparing]);

  const rewardOpen = Boolean(hud?.rewards?.options?.length);
  const combatTutorialAbilities = useMemo(() => MANUAL_ABILITY_GUIDE.filter((ability) => {
    const state = hud?.abilities?.[ability.id];
    return Boolean(state) && !state.locked && Number(state.rank || 0) > 0;
  }).map(ability => {
    const actual = hud.abilities[ability.id];
    const skill = SKILL_GUIDE_BY_ID[actual.id];
    if (!skill || (!touchRuntime && actual.id === ability.id)) return ability;
    return { id: actual.id, key: actual.key, name: actual.name, koreanName: actual.nameKo || skill.name,
      overlayPrompt: skill.description || TOUCH_SKILL_TIPS[actual.id] || skill.detail };
  }), [hud?.abilities, touchRuntime]);

  const pauseCombat = useCallback(() => {
    if (preparing || restarting || loadFailure || bossLoadFailed || pausedRef.current || combatTutorialActiveRef.current || dialogue || rewardOpen) return;
    triggerTouchFeedback(10, audioSettings?.hapticsEnabled !== false);
    pausedRef.current = true;
    setPaused(true);
    controllerRef.current?.setSuspended(true);
  }, [audioSettings?.hapticsEnabled, dialogue, preparing, restarting, loadFailure, bossLoadFailed, rewardOpen]);

  useEffect(() => {
    const onHidden = () => { if (document.hidden) pauseCombat(); };
    const orientation = touchRuntime ? window.matchMedia("(orientation: portrait)") : null;
    orientation?.addEventListener?.("change", pauseCombat);
    window.addEventListener("pagehide", pauseCombat);
    window.addEventListener("blur", pauseCombat);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      orientation?.removeEventListener?.("change", pauseCombat);
      window.removeEventListener("pagehide", pauseCombat);
      window.removeEventListener("blur", pauseCombat);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [pauseCombat, touchRuntime]);

  useEffect(() => {
    if (!showCombatTutorial || !openingNarrativeComplete || combatTutorialHandledRef.current || combatTutorialStep >= 0) return;
    if (!hud || dialogue || rewardOpen || combatTutorialAbilities.length === 0) return;
    combatTutorialActiveRef.current = true;
    setCombatTutorialStep(0);
    controllerRef.current?.setSuspended(true);
  }, [combatTutorialAbilities.length, combatTutorialStep, dialogue, hud, openingNarrativeComplete, rewardOpen, showCombatTutorial]);

  const finishCombatTutorial = useCallback(() => {
    if (combatTutorialHandledRef.current) return;
    combatTutorialHandledRef.current = true;
    combatTutorialActiveRef.current = false;
    setCombatTutorialStep(-1);
    onCombatTutorialComplete?.();
    if (!pausedRef.current && !dialogue && !rewardOpen) {
      controllerRef.current?.setSuspended(false);
      controllerRef.current?.focus();
    }
  }, [dialogue, onCombatTutorialComplete, rewardOpen]);

  const advanceCombatTutorial = useCallback(() => {
    if (combatTutorialStep >= combatTutorialAbilities.length - 1) {
      finishCombatTutorial();
      return;
    }
    setCombatTutorialStep((step) => Math.min(combatTutorialAbilities.length - 1, step + 1));
  }, [combatTutorialAbilities.length, combatTutorialStep, finishCombatTutorial]);

  const rewindCombatTutorial = useCallback(() => {
    setCombatTutorialStep((step) => Math.max(0, step - 1));
  }, []);

  const resumeCombat = useCallback(() => {
    if (combatTutorialActiveRef.current) return;
    triggerTouchFeedback(8, audioSettings?.hapticsEnabled !== false);
    pausedRef.current = false;
    setPaused(false);
    controllerRef.current?.setSuspended(false);
    controllerRef.current?.focus();
  }, [audioSettings?.hapticsEnabled]);

  const restartCombat = useCallback(() => {
    if (pausedRef.current) {
      replayingFromPause.current = true;
      bossEntryRef.current = undefined;
    }
    controllerRef.current?.setSuspended(true);
    pausedRef.current = false;
    setPaused(false);
    setBanner(null);
    setDialogue(null);
    setHud(null);
    setRestarting(true);
    setBossLoadFailed(false);
    setRunRevision((revision) => revision + 1);
  }, []);

  const returnToBase = useCallback(() => {
    if (!onBase) return;
    controllerRef.current?.setSuspended(true);
    pausedRef.current = false;
    setPaused(false);
    onBase();
  }, [onBase]);

  useEffect(() => {
    if (preparing || restarting || loadFailure || bossLoadFailed) return undefined;
    const handleEscape = (event) => {
      // The foreground menu owns navigation; never resume combat beneath it.
      if (paused && document.querySelector(".game-settings-layer")) return;
      if (paused && event.key === "Escape" && document.querySelector("[data-pause-confirmation]")) return;
      if (paused && event.key !== "Escape") {
        if (PAUSED_GAMEPLAY_KEYS.has(event.code)) {
          if (!(event.code === "Space" && event.target?.closest?.("button"))) event.preventDefault();
          event.stopImmediatePropagation();
        }
        return;
      }
      if (event.key !== "Escape" || event.repeat) return;
      if (paused) {
        event.preventDefault();
        event.stopImmediatePropagation();
        resumeCombat();
        return;
      }
      if (combatTutorialActiveRef.current || dialogue || rewardOpen) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      pausedRef.current = true;
      setPaused(true);
      controllerRef.current?.setSuspended(true);
    };
    window.addEventListener("keydown", handleEscape, true);
    return () => window.removeEventListener("keydown", handleEscape, true);
  }, [dialogue, paused, preparing, restarting, loadFailure, bossLoadFailed, resumeCombat, rewardOpen]);

  const xpRatio = levelProgress(hud);
  const field = hud?.field;
  const guardian = field?.kind === 'guardian' ? field : null;
  const mission = hud?.expedition?.mission;
  const routeRatio = guardian ? Math.max(0, guardian.hp / guardian.maxHp) : hud?.boss
    ? Math.max(0, Math.min(1, Number(hud.boss.hp || 0) / Math.max(1, Number(hud.boss.maxHp || 1))))
    : Math.max(0, Math.min(1, Number(hud?.expedition?.progress || 0)));
  const playerStunTime = Math.max(0, Number(hud?.player?.stunTimer ?? hud?.player?.stun ?? hud?.player?.stunnedFor ?? 0) || 0);
  const playerStunned = Boolean(hud?.player?.stunned) || playerStunTime > 0;
  const parry = hud?.boss?.parry;
  const parryActive = Boolean(parry?.life > 0);
  const cue = hud?.boss?.cue;
  const parryReady = parryActive || (cue?.optional && (cue.phase === 'parry' || cue.phase === 'perfect'));
  const precise = cue?.phase === 'perfect';
  const parryProgress = parryReady
    ? Math.min(1, (cue?.life ?? parry.life) / (cue?.parryStart || parry.duration))
    : 0;
  const bossSiren = Boolean(hud?.boss?.siren?.active);
  const bombSequence = hud?.boss?.bombSequence;
  const bombPhase = String(bombSequence?.phase || "");
  const bombSlowMotion = bombPhase === "siren" || bombPhase === "armed";
  const bombTargeting = bombPhase === "armed";
  const bombRetaliation = bombPhase === "retaliation";
  const mobileBossPatternActive = bombTargeting;
  const movementLocked = mobileBossPatternActive || preparing || paused || Boolean(dialogue || rewardOpen || combatTutorialStep >= 0);
  const bombArmorActive = Boolean(hud?.boss?.bombArmor?.active);
  const hudAutoFocusEligible = Number(hud?.time || 0) >= 6 || Number(hud?.kills || 0) > 0;
  const hudFocusMode = Boolean(
    !hud?.boss
    && !dialogue
    && !rewardOpen
    && combatTutorialStep < 0
    && (hudDensityPreference === "compact" || (hudDensityPreference === "auto" && hudAutoFocusEligible)),
  );
  const toggleHudFocus = () => {
    triggerTouchFeedback(8, audioSettings?.hapticsEnabled !== false);
    setHudDensityPreference(hudFocusMode ? "expanded" : "compact");
  };
  const openingProtection = hud?.openingProtection;
  const combatAccessibilityNotice = playerStunned
    ? `행동 불가 ${Math.ceil(playerStunTime)}초`
    : hud?.surge?.warning
      ? `${hud.surge.warning.label} ${Math.ceil(Number(hud.surge.warning.startsIn || 0))}초 후 시작`
      : openingProtection?.active
        ? openingProtection.graceRemaining > 0
          ? `진입 보호 ${Math.ceil(openingProtection.graceRemaining)}초`
          : `진입 피해 감소 ${Math.ceil(openingProtection.remaining)}초`
        : "";

  const playerHp = Math.max(0, Number(hud?.player?.hp) || 0);
  const playerMaxHp = Math.max(1, Number(hud?.player?.maxHp) || 1);
  const isCriticalHealth = playerHp > 0 && (playerHp / playerMaxHp) <= 0.3;
  const combatTutorialAbility = combatTutorialStep >= 0
    ? combatTutorialAbilities[combatTutorialStep] || null
    : null;
  // The highlighted skill is a live part of the tutorial, so trap focus around
  // both the instruction card and its button, leaving the arena suspended.
  const tutorialSurface = useRef(null);
  useDialogFocusTrap(tutorialSurface, Boolean(combatTutorialAbility));

  if (loadFailure) return <BattleLoadFailure reason={loadFailure} onBack={onBase} backLabel={echoReturnLabel}
    onRetry={() => { onRuntimeProgressRef.current?.(0); setLoadFailure(null); restartCombat(); }} />;

  return (
    <main
      className={`expedition-game is-phaser-runtime${parryActive ? " is-parry-window" : ""}${bossSiren ? " is-boss-siren" : ""}${bombSlowMotion ? " is-bomb-slow-motion" : ""}${bombTargeting ? " is-bomb-targeting" : ""}${bombRetaliation ? " is-bomb-retaliation" : ""}${mobileBossPatternActive ? " is-mobile-boss-pattern" : ""}${hudFocusMode ? " is-hud-focus" : ""}${isCriticalHealth ? " is-low-health" : ""}`}
      data-touch-hand={touchRuntime ? touchControls.hand : undefined}
      aria-hidden={preparing ? "true" : undefined}
      inert={preparing}
    >
      {restarting && !preparing && <div className="battle-restart" role="status">전투를 다시 준비하고 있습니다.</div>}
      {bossLoadFailed && <BattleLoadFailure reason="boss" onBack={onBase} backLabel={echoReturnLabel}
        onRetry={() => {
          setBossLoadFailed(false);
          controllerRef.current?.enterBossRoom();
        }} />}
      <section className="expedition-stage" inert={restarting || bossLoadFailed}>
          <div className="expedition-canvas-frame" ref={frameRef}>
            {isCriticalHealth && <div className="critical-health-vignette" aria-hidden="true" />}
            <div
              ref={hostRef}
              className="game-canvas phaser-host"
              role="application"
              tabIndex="0"
              aria-label="휴먼 오버라이드 전투 화면. 모바일에서는 가까운 적을 자동으로 조준합니다."
              onPointerDown={() => controllerRef.current?.focus()}
            />
            {tagCutscene && <TagCutsceneOverlay key={tagCutscene.key} cutscene={tagCutscene} />}
            <div className="expedition-hud" aria-label="필수 전투 정보">
              <div className={`route-objective${guardian ? ' is-boss is-guardian' : hud?.boss ? ' is-boss' : field ? ' is-field' : ''}${mission || hud?.boss || field ? ' has-mission' : ''}`}>
                <span>{guardian ? (mission ? '중간 보스 · 임무 정지' : '중간 보스') : combatBonuses?.signalStage ? `잔향 구조전 · ${combatBonuses.signalStage} / 3` : hud?.boss ? `${hud.boss.stage || 1}단계${touchRuntime ? ` · ${Math.ceil(routeRatio * 100)}%` : ""}` : mission ? `${mission.kind === 'keys' ? '인증' : mission.kind === 'escort' ? '호송' : '중계'} ${Math.floor(routeRatio * 100)}%` : `${hud?.expedition?.bossRoom ? 4 : field?.section || 1} / 4 구간`}</span>
                <strong>{hud?.boss ? (touchRuntime ? localizeBossName(hud.boss.name).split(' · ')[0] : localizeBossName(hud.boss.name)) : field && (!mission || guardian) ? field.label : localizeObjective(hud?.expedition?.objective, hud)}</strong>
                <div><i style={{ width: `${routeRatio * 100}%` }} /></div>
                {openingProtection?.active && (
                  <em className="combat-entry-shield" aria-hidden="true">
                    <ShieldChevron weight="fill" />
                    {openingProtection.graceRemaining > 0
                      ? `진입 보호 ${Math.ceil(openingProtection.graceRemaining)}초`
                      : `피해 완화 ${Math.ceil(openingProtection.remaining)}초`}
                  </em>
                )}
                <b>{guardian ? `체력 ${Math.ceil(routeRatio * 100)}%` : hud?.boss ? `체력 ${Math.ceil(routeRatio * 100)}%` : hud?.expedition?.mission ? '화살표를 따라 이동' : `남은 적 ${hud?.enemiesRemaining ?? 0}기`}</b>
                {hud?.boss ? <BossCue boss={hud.boss} /> : guardian ? <GuardianCue field={guardian} ultimate={hud.abilities?.helixTempest} /> : <>
                  {!mission && <FieldCue field={field} />}
                  <TerminalMissionReadout mission={mission} />
                </>}
              </div>
              <div className="expedition-hud-actions" aria-label="전투 편의 기능">
                <button
                  type="button"
                  className="expedition-sound"
                  onClick={onToggleSound}
                  aria-label={soundEnabled ? "전체 사운드 끄기" : "전체 사운드 켜기"}
                  data-tooltip={soundEnabled ? "사운드 끄기" : "사운드 켜기"}
                >
                  {soundEnabled ? <SpeakerHigh weight="fill" /> : <SpeakerSlash />}
                </button>
                <button
                  type="button"
                  className="expedition-focus-toggle"
                  onClick={toggleHudFocus}
                  aria-expanded={!hudFocusMode}
                  aria-label={hudFocusMode ? "전술 정보 펼치기" : "전투 HUD 간소화"}
                  data-tooltip={hudFocusMode ? "전술 정보 펼치기" : "전투 HUD 간소화"}
                >
                  <MapTrifold weight={hudFocusMode ? "fill" : "regular"} />
                </button>
                <button
                  type="button"
                  className="expedition-pause-toggle"
                  onClick={pauseCombat}
                  disabled={Boolean(dialogue || rewardOpen || combatTutorialStep >= 0)}
                  aria-label="전투 일시정지"
                  aria-keyshortcuts="Escape"
                  data-tooltip="일시정지 · ESC"
                >
                  <Pause weight="fill" />
                  {hud?.timeLeft > 0 && hud.timeLeft <= 90 &&
                    <small className="sortie-countdown" aria-hidden="true">{formatTime(Math.ceil(hud.timeLeft))}</small>}
                </button>
              </div>
            </div>
            <p className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">{combatAccessibilityNotice}</p>
            <div ref={tutorialSurface} style={{ display: "contents" }}
              role={combatTutorialAbility ? "dialog" : undefined}
              aria-modal={combatTutorialAbility ? true : undefined}
              aria-labelledby={combatTutorialAbility ? "combat-tutorial-title" : undefined}>
            {!dialogue && !rewardOpen ? (
              <ExpeditionCombatDock
                hud={hud}
                compact={hudFocusMode || Boolean(hud?.expedition?.mission)}
                onDash={activateDash}
                onTag={activateTag}
                onActivateAbility={activateAbility}
                tutorialAbilityId={combatTutorialAbility?.id || null}
                onTutorialTarget={advanceCombatTutorial}
              />
            ) : null}
            {combatTutorialStep >= 0 && (
              <CombatAbilityTutorialOverlay
                touch={touchRuntime}
                ability={combatTutorialAbility}
                stepIndex={combatTutorialStep}
                totalSteps={combatTutorialAbilities.length}
                portrait={assets?.rheaControlOfficer}
                onNext={advanceCombatTutorial}
                onBack={rewindCombatTutorial}
                onSkip={finishCombatTutorial}
              />
            )}
            </div>
            {banner && !hud?.expedition?.clearTransition?.phase && !dialogue && !rewardOpen && !bombSequence && !parryReady && guardian?.phase !== 'windup' && field?.kind !== 'volley' && (!mission || (mission.nextImpact == null && !mission.channeling)) && (
              <div key={banner.key} className={`expedition-alert banner-${banner.type}`} aria-live="assertive">
                <strong>{banner.title}</strong><span>{banner.subtitle}</span>
              </div>
            )}
            {parryReady && (
              <button
                className="boss-parry-prompt"
                data-precision={precise}
                data-optional={Boolean(cue?.optional)}
                type="button"
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  controllerRef.current?.parry?.();
                }}
                onClick={(event) => {
                  if (event.detail === 0) controllerRef.current?.parry?.();
                }}
                style={{ "--parry-progress": `${Math.round(parryProgress * 360)}deg` }}
                aria-label="보스 공격 패링"
              >
                <span><kbd>SHIFT</kbd><strong>{precise ? '정밀 반격' : cue?.helio || cue?.chrono ? '이번 공격 반사' : cue?.optional ? '분노 차단' : '지금 패링'}</strong></span>
                <small>{touchRuntime ? (precise ? '대시 회복' : '금색에 정밀 반격') : precise ? cue?.helio || cue?.chrono ? '대시 회복 · 무피격 시 노출 연장' : '코어 노출 연장 · 대시 회복' : '금색 구간에서 정밀 반격'}</small>
              </button>
            )}
            {bombSequence && (
              <div className={`boss-bomb-directive is-${bombSequence.phase}`} role="status" aria-live="assertive">
                <Warning weight="fill" />
                <span>
                  <small>{bombRetaliation ? "해제 실패 · 회피 불가" : bombSequence.phase === "siren" ? "초록 고리가 뜨면 시작" : "번호 순서대로 해제 · 성공 시 피해 2배"}</small>
                  <strong>{bombRetaliation ? `남은 폭탄 ${bombSequence.retaliationCount}개 접근 중` : bombSequence.phase === "siren" ? `설치 중 · ${bombSequence.count}개` : `${bombSequence.expectedOrder}번 ${touchRuntime ? "터치" : "클릭"} · 총 ${bombSequence.count}개`}</strong>
                </span>
                <b>{Math.max(0, Number(bombSequence.timer || 0)).toFixed(1)}초</b>
              </div>
            )}
            {bombArmorActive && (
              <div className="boss-bomb-armor" role="status" aria-live="polite">
                <ShieldChevron weight="fill" />
                <span><small>해제 실패 · 방어 회로 활성</small><strong>보스가 받는 피해가 평소의 {Math.round((hud.boss.bombArmor.damageMultiplier || 0.16) * 100)}%로 감소</strong></span>
                <b>{Math.max(0, Number(hud.boss.bombArmor.timer || 0)).toFixed(1)}초</b>
              </div>
            )}
            {(parryActive || bombSlowMotion || bombRetaliation) && <div className="boss-crisis-screen" aria-hidden="true"><i /><i /></div>}
            {playerStunned && <div className="stun-screen-effect" aria-hidden="true"><i /><i /><i /><i /></div>}
            {!dialogue && !hud?.boss && <RouteMinimap hud={hud} region={region} />}
            {!dialogue && <RouteClearTransition transition={hud?.expedition?.clearTransition} mission={hud?.expedition?.mission} />}
            {!mission && <div className="expedition-xp"><i style={{ width: `${xpRatio * 100}%` }} /></div>}
            <div className="transient-controls">
              <span>이동: WASD</span>
              <span>{hud?.player?.characterId === "yuna" ? "작살 4회 적중 · 해류 메아리" : hud?.player?.characterId !== "aegis" ? "포인터 방향으로 자동 공격" : mainWeaponId === "beam-sword" ? "포인터 방향 · 빔 소드 자동 베기" : "포인터로 조준 · 소총 자동 발사"}</span>
            </div>
            <div className="touch-controls expedition-touch-controls" aria-label="빈 곳을 드래그해 이동">
              <FloatingTouchJoystick surfaceRef={frameRef} onMove={setTouchMovement} disabled={movementLocked}
                onQuickDash={touchRuntime && touchControls.quickDash && !playerStunned
                  && hud?.player?.dashCooldown <= ACTION_BUFFER_SECONDS ? activateDash : null} />
              <span className="portrait-touch-hint">빈 곳을 누른 채 드래그해 이동 · 가까운 적 자동 조준</span>
            </div>
            <NarrativePanel dialogue={dialogue} assets={assets} region={region} bossStage={hud?.boss?.stage} characterId={hud?.player?.characterId || characterId} onAdvance={advanceDialogue} />
            {paused && <PauseOverlay timeLeft={hud?.timeLeft} echoReturnLabel={echoReturnLabel} audioSettings={audioSettings} settingsSaved={settingsSaved} onAudioSettingsChange={onAudioSettingsChange} onResume={resumeCombat} onRestart={restartCombat} onBase={onBase ? returnToBase : null} touchControls={touchRuntime ? touchControls : null} onTouchChange={changeTouchControls} />}
          </div>
      </section>

      <LevelUpOverlay offer={hud?.rewards?.options} level={hud?.level || 1} assets={assets} rewardState={hud?.rewards} onChoose={selectReward} />
    </main>
  );
}

function ResultScreen({ result, assets, region, onRestart, onBossRetry, onBase, onContinue }) {
  const victory = result?.status === "victory" || result?.phase === "victory";
  const stats = result?.stats || {};
  const directAttempts = Math.max(0, Number(stats.shots || 0));
  const directHits = Math.max(0, Number(stats.hits || 0));
  const suppliedDirectAccuracy = Number(stats.directAccuracy ?? stats.projectileAccuracy);
  const accuracy = directAttempts > 0
    ? Number.isFinite(suppliedDirectAccuracy)
      ? Math.round(suppliedDirectAccuracy <= 1 ? suppliedDirectAccuracy * 100 : suppliedDirectAccuracy)
      : Math.round(directHits / directAttempts * 100)
    : null;
  const bossName = region?.bossName || region?.boss?.name || "SOVEREIGN CORE";
  const bossDisplayName = localizeBossName(bossName);
  const backdrop = region?.assets?.dom?.thumbnail?.path || assets?.map?.src;
  const bossArt = region?.assets?.dom?.bossPortrait?.path;
  const bossFrame = victory ? 2 : Math.max(0, Math.min(2, (result?.boss?.stage || 1) - 1));
  const missionReport = {
    relays: "중계기 세 곳을 가동해 지상과 궤도 사이의 통신을 복구했습니다.",
    escort: "방주가 정박했습니다. 생존자 모두 무사히 내렸습니다.",
    keys: "인증 키 세 개로 소버린의 판결 권한을 차단하고 방주의 통제권을 되찾았습니다.",
  }[region?.missionKind];
  const lastHit = String(stats.defeatSource || "").split(":")[0];
  const recoveryHint = {
    suicideDrone: "자폭 드론이 멈추면 폭발 범위가 고정됩니다. 붉은 원 밖으로 대시해 다음 무리를 노리세요.",
    sniper: "저격선이 멈추면 옆으로 피하세요. 뒤로만 물러나면 계속 사정거리 안에 남습니다.",
    rifleman: "소총병의 연사가 시작되면 탄막을 가로질러 대시하세요. 공명이 가득 찼다면 주변 탄환도 사라집니다.",
    bossTimedBomb: stats.defeatSource === "bossTimedBomb:wrongOrder"
      ? "폭탄을 순서대로 해제하지 못했습니다. 초록 고리가 뜨면 1번부터 차례로 누르세요. 전부 해제하면 코어가 열립니다."
      : "폭탄 해제 시간이 끝났습니다. 설치 중에 1번을 찾고 초록 고리가 뜨면 번호순으로 누르세요. 폭발은 대시로 피할 수 없습니다.",
    bossCharge: "돌진에 맞았습니다. 조준선이 멈추면 옆으로 대시하고, 보스가 멈춘 틈에 반격하세요.",
    bossParryFail: "파란 신호가 뜨면 패링할 수 있습니다. 금색으로 바뀔 때 패링하면 정밀 반격에 성공합니다.",
    bossRage: "분노 탄막은 처음 조준한 방향으로만 날아옵니다. 빈틈으로 빠지거나 파란 신호에 맞춰 패링하세요.",
    bossSweep: "광선 회전 방향을 확인하고, 닿기 직전에 광선을 가로질러 대시하세요.",
    boss: ({
      verdictGrid:'× 표시가 없는 칸에서 기다렸다가 폭발이 끝난 칸으로 옮겨 가세요. 다음 판결에는 안전한 칸이 바뀝니다.',
      memoryReplay:'지나온 길을 따라 폭발이 이어집니다. 옆으로 빠진 뒤 마지막 폭발까지 돌아가지 마세요. 봉인 원이 생기면 한 번 더 피하세요.',
      throneCollapse:stats.worstSequence?.type === 'memoryReplay'
        ? '경로 재판은 지나온 길 옆으로 피하세요. 왕좌 붕괴는 첫 원에서 폭발이 끝날 때까지 기다렸다가 다음 원으로 옮겨 가세요.'
        : '첫 번째 피난 원에서 폭발이 끝날 때까지 버티세요. 화살표가 가리키는 다음 원으로 이동하면 후속타도 피할 수 있습니다.',
      railBarrage:'화살표 쪽으로 먼저 비키고, 1번 선로가 청록색으로 바뀌면 돌아가세요. 그 자리에서 0.4초 버티면 반격 시간이 늘어납니다.',
      wakeMines:'번호 순서대로 폭발합니다. 먼저 터진 자리에 나타나는 잔향을 회수하고 다음 폭발을 피하세요.',
      gravityWake:'밝은 틈에 몸을 맞추고 파문이 지나갈 때까지 기다리세요. 패링하려면 파문이 닿기 직전을 노리세요.',
      eclipseShelter:'큰 원이나 보스 앞의 작은 원 안으로 완전히 들어가세요. 파란 신호에 패링하면 한 차례 막을 수 있습니다.',
      relayCrossfire:'세로로 표시된 포격은 좌우로, 가로로 표시된 포격은 위아래로 피하세요. 패링은 연속 포격 중 한 번만 사용할 수 있습니다.',
      solarSweep:'회전 광선이 닿기 전에 안쪽으로 파고드세요. 보스 바로 앞의 작은 원에서 0.4초 버티면 반격 시간이 늘어납니다.',
    })[String(stats.defeatSource).split(':')[1]] || SIGNATURE_PATTERN_BANNERS[String(stats.defeatSource).split(':')[1]]?.[1],
    bossContact: "보스와 충돌했습니다. 이동 방향이 보이면 옆으로 대시한 뒤 다시 거리를 좁히세요.",
    "ark-destroyed": "방주가 파괴됐습니다. 가까이 붙은 적부터 처치하고, 수리가 가능한 아래쪽 항로를 이용하세요.",
    timeout: "작전 시간이 끝났습니다. 공격력과 연사 속도를 함께 강화해 보스전 시간을 확보하세요.",
  }[lastHit];
  const mission = result?.expedition?.mission;
  const missionRecord = victory ? missionDebrief(mission) : "";
  const syncHint = finalSyncHint(mission, lastHit);
  const retryTip = syncHint || recoveryHint || region?.tip || (stats.resonanceBursts
    ? "적이 공격하기 직전에 대시하면 완벽 회피가 발동해 다음 대시를 0.8초 더 빨리 쓸 수 있습니다."
    : "연속 처치로 공명을 100% 채운 뒤 대시하세요. 주변 탄환을 지우고 6초 동안 공격 피해가 30% 증가합니다.");
  const campaignRewards = result?.campaignRewards;
  const previousBestTime = Number(result?.previousBestTime) || 0;
  const runTime = Number(result?.time) || 0;
  const pbImprovement = previousBestTime > 0 && runTime > 0 && runTime < previousBestTime
    ? previousBestTime - runTime
    : 0;
  const rankTotal = (category) => Object.values(result?.build?.[category] || {}).reduce(
    (total, rank) => total + Math.max(0, Number(rank) || 0),
    0,
  );
  return (
    <main className={victory ? "overload-result is-victory" : "overload-result is-defeat"}>
      <div className="ambient-grid" aria-hidden="true" />
      {backdrop && <img className="result-map" src={backdrop} alt="" />}
      <section className="result-card">
        <div className="result-emblem">{victory ? <Trophy weight="fill" /> : <Warning weight="fill" />}</div>
        <div className="result-kicker">{victory ? `${bossDisplayName} 격파` : mixedRegionName(region)}</div>
        <h1>{victory ? "작전 성공" : "작전 실패"}</h1>
        <p>
          {victory ? <>
            {missionRecord && <strong className="result-mission-record">{missionRecord}</strong>}
            {missionReport || `${region?.koreanName || region?.name || "이 구역"}의 추론핵을 파괴했습니다. 기지에서 보상을 확인하세요.`}
          </> : <>
            {result?.boss && <strong className="result-boss-left">
              보스 체력 {Math.ceil(result.boss.hp * 100 / result.boss.maxHp)}% 남음
              {stats.worstSequence && ` · ${stats.worstSequence.label} ${stats.worstSequence.hits}회 피격`}
            </strong>}
            {retryTip}
          </>}
        </p>
        {bossArt && <span className="result-boss" aria-hidden="true" style={{
          backgroundImage: `url("${bossArt}")`, backgroundPosition: `${bossFrame * 50}% center`,
          backgroundSize: "300% 100%", aspectRatio: "1",
        }} />}
        <div className="result-stats">
          <span><small>처치한 적</small><b>{result?.kills || result?.stats?.kills || 0}</b></span>
          <span><small>최종 레벨</small><b>LV.{result?.level || 1}</b></span>
          <span><small>직접 공격 명중률</small><b>{accuracy === null ? "공격 없음" : `${accuracy}%`}</b></span>
          <span><small>작전 시간</small><b>{formatTime(result?.time || 0)}</b></span>
        </div>
        {victory && (
          <div className="result-evidence" aria-label="작전 분석 결과">
            <span><small>개인 기록</small><b>{!previousBestTime ? "첫 기록" : pbImprovement > 0 ? `${formatTime(pbImprovement)} 단축` : `최고 ${formatTime(result?.bestTime || previousBestTime)}`}</b></span>
            <span><small>최종 강화</small><b>무기 {rankTotal("weapons")} · 스킬 {rankTotal("skills")} · 지원기 {rankTotal("allies")}</b></span>
            <span>
              <small>보스 대응</small>
              <b>패링 {stats.bossParries || 0} · {region?.missionKind === "relays" ? <>돌파 {stats.bossBreaches || 0}</>
                : region?.missionKind ? <>분노 차단 {stats.rageCounters || 0}</> : <>폭탄 {stats.bossBombsDefused || 0}</>}</b>
              <em>정밀 {stats.perfectParries || 0} · {region?.missionKind ? <>완벽 회피 {stats.perfectDodges || 0}</>
                : <>실패 {Number(stats.bossParryFailures || 0) + Number(stats.bossBombFailures || 0)}회</>}</em>
            </span>
          </div>
        )}
        <div className="resonance-summary">
          <span>최고 연속 처치 <b>{stats.bestChain || 0}</b></span>
          <span>완벽 회피 <b>{stats.perfectDodges || 0}</b></span>
          <span>공명 대시 <b>{stats.resonanceBursts || 0}</b></span>
        </div>
        <p className="result-kill-breakdown" aria-label="처치 기여 분석">
          <span>직접 {stats.directKills || 0}</span>
          <span>스킬 {stats.abilityKills || 0}</span>
          <span>지원 {stats.supportKills || 0}</span>
          <span>자폭·환경 {stats.environmentKills || 0}</span>
          {stats.skillCombos > 0 && <span>스킬 연계 {stats.skillCombos}회</span>}
          {stats.tags > 0 && <span>연계 교대 {stats.relayBursts || 0}/{stats.tags}회</span>}
        </p>
        {victory && campaignRewards && (
          <div className="result-rewards" aria-label="이번 작전 획득 자원">
            <small>{campaignRewards.firstClear ? "첫 승리 보상" : "재도전 보상"}</small>
            <span>연구 자료 +{campaignRewards.researchData || 0}</span>
            <span>장비 부품 +{campaignRewards.equipmentParts || 0}</span>
            <span>동기화 코어 +{campaignRewards.augmentationCores || 0}</span>
          </div>
        )}
        <div className="result-actions">
          {victory ? (
            <button className="primary-cta result-continue" type="button" onClick={onContinue || onBase}><span>계속</span><ArrowRight weight="bold" /></button>
          ) : (
            <>
              {onBossRetry && <button className="primary-cta result-boss-retry" type="button" onClick={onBossRetry}><span>보스전 재도전<small>레벨과 강화 유지</small></span><ArrowCounterClockwise weight="bold" /></button>}
              <button className={onBossRetry ? "result-base-return result-from-start" : "primary-cta"} type="button" onClick={onRestart}><span>{onBossRetry ? "구역 처음부터" : "같은 구역 재도전"}</span><ArrowCounterClockwise weight="bold" /></button>
              {onBase && <button className="result-base-return" type="button" onClick={onBase}><span>헤이븐-09로 귀환</span><HouseLine weight="bold" /></button>}
            </>
          )}
        </div>
      </section>
    </main>
  );
}

function CampaignWriteWarning({ onRetry, onDismiss }) {
  const dialog = useRef(null);
  const [failedAgain, setFailedAgain] = useState(false);
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog ref={dialog} className="campaign-write-warning" role="alertdialog" aria-labelledby="save-warning-title"
      aria-describedby="save-warning-hint" onCancel={onDismiss}>
      <h2 id="save-warning-title">기기에 저장하지 못했습니다</h2>
      <p id="save-warning-hint" role="status">{failedAgain ? "아직 저장할 수 없습니다. 저장 공간과 브라우저의 사이트 데이터 설정을 확인해 주세요."
        : "지금 창을 닫으면 진행 상황이 사라질 수 있습니다. 저장 공간을 확보한 뒤 다시 시도해 주세요."}</p>
      <button type="button" onClick={() => setFailedAgain(!onRetry())}>다시 저장</button>
      <button type="button" onClick={onDismiss}>저장 없이 계속</button>
    </dialog>
  );
}

export function App() {
  const assets = DOM_ASSET_REFS;
  const [screen, setScreen] = useState("intro");
  const [echoBattle, setEchoBattle] = useState(null);
  const [storyEpisodeId, setStoryEpisodeId] = useState("prologue");
  const [storyReplay, setStoryReplay] = useState(false);
  const [audioSettings, setAudioSettings] = useState(loadGameSettings);
  const [settingsSaved, setSettingsSaved] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(() => audioSettings.masterSoundEnabled !== false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [result, setResult] = useState(null);
  const [campaign, setCampaign] = useState(() => loadCampaign());
  const [cloudStatus, setCloudStatus] = useState("connecting");
  const [showWriteWarning, setShowWriteWarning] = useState(false);
  const unsavedCampaign = useRef(null);
  const recordLocalSave = useCallback((ok, value) => {
    unsavedCampaign.current = ok ? null : value;
    setShowWriteWarning(!ok);
  }, []);
  const saveCampaign = useCallback((value) => {
    const ok = writeCampaign(value);
    recordLocalSave(ok, value);
    return ok;
  }, []);
  const [activeSlotId, setActiveSlotId] = useState(null);
  const [activeRegionId, setActiveRegionId] = useState(DEFAULT_REGION_ID);
  const [sortieCharacterIds, setSortieCharacterIds] = useState(null);
  const [activeDefenseStageId, setActiveDefenseStageId] = useState("haven-perimeter");
  const [activeDefenseDoctrineId, setActiveDefenseDoctrineId] = useState("rapidDeployment");
  const [defenseResult, setDefenseResult] = useState(null);
  const [activeNpc, setActiveNpc] = useState(null);
  const [npcLineIndex, setNpcLineIndex] = useState(0);
  const [activeFacilityId, setActiveFacilityId] = useState(null);
  const [guideReturnScreen, setGuideReturnScreen] = useState("sortie");
  const [swordGuideReturnScreen, setSwordGuideReturnScreen] = useState("return");
  const [bgmPlaying, setBgmPlaying] = useState(false);
  const [transitionLabel, setTransitionLabel] = useState("다음 화면 준비 중");
  const [transitionProgress, setTransitionProgress] = useState(0);
  const [repeatSortie, setRepeatSortie] = useState(false);
  const [combatRuntimeReady, setCombatRuntimeReady] = useState(false);
  const [combatLoadProgress, setCombatLoadProgress] = useState(0);
  const bgmRef = useRef(null);
  const musicPlayerRef = useRef(null);
  const transitionTokenRef = useRef(0);
  const sfx = useMemo(() => createSfxEngine(), []);

  useEffect(() => startCampaignCloudSync({
    onCampaign: (nextCampaign) => setCampaign(nextCampaign),
    onStatus: setCloudStatus,
    onLocalSave: recordLocalSave,
    getUnsavedCampaign: () => unsavedCampaign.current,
  }), []);

  const regions = useMemo(() => getCampaignRegions(), []);
  const defenseStages = useMemo(() => getDefenseStages(), []);
  const regionClusters = useMemo(() => getRegionClusters(), []);
  const mainWeapons = useMemo(() => getMainWeapons(), []);
  const flightPlans = useMemo(() => getFlightPlans(), []);
  const playableCharacterDefinitions = useMemo(() => getPlayableCharacters(), []);
  const npcs = useMemo(() => Object.values(BASE_NPCS), []);
  const activeSlot = useMemo(
    () => (activeSlotId ? getCampaignSlot(campaign, activeSlotId) : null),
    [activeSlotId, campaign],
  );
  const playableCharacters = useMemo(
    () => playableCharacterDefinitions.map((character) => ({
      ...character,
      unlocked: isCharacterUnlocked(character.id, activeSlot?.completedRegionIds || [], activeSlot?.echoRecord),
    })),
    [activeSlot?.completedRegionIds, activeSlot?.echoRecord, playableCharacterDefinitions],
  );

  const mikaUnlocked = isCharacterUnlocked("mika", activeSlot?.completedRegionIds || []);
  const vesperUnlocked = isCharacterUnlocked("vesper", activeSlot?.completedRegionIds || []);
  const noxUnlocked = isCharacterUnlocked("nox", activeSlot?.completedRegionIds || []);
  const yunaUnlocked = isCharacterUnlocked("yuna", activeSlot?.completedRegionIds || [], activeSlot?.echoRecord);
  const beamSwordUnlocked = isMainWeaponUnlocked("beam-sword", activeSlot?.completedRegionIds || []);
  const activeRegion = useMemo(() => getRegion(activeRegionId) || getRegion(DEFAULT_REGION_ID), [activeRegionId]);
  const activeBgmPath = useMemo(() => screen === "last-echo"
    ? resolveMusicTrack(echoBattle ? "game" : "story", echoBattle)
    : resolveMusicTrack(screen, activeRegionId), [screen, activeRegionId, echoBattle]);
  const slotIndex = activeSlotId ? Math.max(0, Number(activeSlotId.split("-")[1] || 1) - 1) : 0;
  const campaignView = activeSlot ? { ...activeSlot, slotIndex } : null;
  const larkAlert = Boolean(
    activeSlot
    && ["wrong-engine-core", "glass-dune", "abyssal-archive"].every((regionId) => activeSlot.completedRegionIds.includes(regionId))
    && !activeSlot.storyFlags.includes(OUTER_SECTOR_BRIEFING_FLAG)
  );
  const availableFacilityUpgrades = useMemo(() => {
    if (!activeSlotId || !activeSlot) return { research: false, equipment: false, augmentation: false };
    const checkFacility = (npcId) => {
      const upgrades = getBaseUpgrades(npcId);
      return upgrades.some((upgrade) => {
        const status = getCampaignUpgradeStatus(campaign, activeSlotId, upgrade.id);
        return Boolean(status.purchasable);
      });
    };
    return {
      research: checkFacility("hana"),
      equipment: checkFacility("ilya"),
      augmentation: checkFacility("aegis"),
    };
  }, [activeSlotId, activeSlot, campaign]);
  const combatBonuses = useMemo(
    () => (activeSlotId ? getCampaignCombatBonuses(campaign, activeSlotId) : null),
    [activeSlotId, campaign],
  );
  const characterSkillRanks = useMemo(
    () => getCharacterSkillRanks(activeSlot?.progression),
    [activeSlot?.progression],
  );
  const activeMainWeaponId = useMemo(
    () => (activeSlotId ? getCampaignMainWeapon(campaign, activeSlotId) : "pulse-rifle"),
    [activeSlotId, campaign],
  );
  const activeCharacterId = useMemo(
    () => (activeSlotId ? getCampaignCharacter(campaign, activeSlotId) : "aegis"),
    [activeSlotId, campaign],
  );
  const activeFlightPlan = useMemo(
    () => (activeSlotId ? getCampaignFlightPlan(campaign, activeSlotId) : flightPlans[0] || null),
    [activeSlotId, campaign, flightPlans],
  );
  const activeFacility = useMemo(() => {
    if (!activeFacilityId || !activeSlotId || !activeSlot) return null;
    const facility = getBaseFacility(activeFacilityId);
    if (!facility) return null;
    const currency = BASE_CURRENCIES[facility.currencyId];
    const facilityNpc = BASE_NPCS[facility.npcId] || null;
    const copy = FACILITY_COPY[facility.id] || {};
    const progression = activeSlot.progression || {};
    const upgrades = getBaseUpgrades(facility.npcId).map((upgrade, index) => {
      const status = getCampaignUpgradeStatus(campaign, activeSlotId, upgrade.id);
      const rank = status.rank || 0;
      const skillLoadout = upgrade.characterId ? getCharacterSkillLoadout(upgrade.characterId) : null;
      const currentRanks = upgrade.ranks.slice(0, rank);
      const nextRanks = upgrade.ranks.slice(0, Math.min(upgrade.ranks.length, rank + 1));
      const characterLockedReason = status.reason === "character-locked" ? status.requirementLabel || "전투원 해금 필요" : null;
      const lockedReason = status.reason === "rank-locked"
        ? status.requirementLabel || `${status.requiredCompletedRegions}개 구역 해방 필요`
        : status.reason === "insufficient-funds" ? `${currency?.koreanName || "재화"} 부족`
          : status.reason === "base-locked" ? "헤이븐-09 잠김" : null;
      return {
        id: upgrade.id,
        characterId: upgrade.characterId || null,
        statusReason: status.reason || null,
        requiredRegionId: status.requiredRegionId || null,
        skillLoadout,
        unlockedSkills: skillLoadout?.skills.filter((skill) => skill.requiredGrade <= rank) || [],
        nextSkillUnlock: skillLoadout?.skills.find((skill) => skill.requiredGrade === rank + 1) || null,
        skillUnlockRanks: upgrade.ranks.map((entry) => ({
          rank: entry.rank,
          slot: entry.unlockSlot || null,
          abilityKey: entry.unlockAbilityKey || null,
          name: entry.unlockName || null,
          cost: entry.cost,
          requiresCompletedRegions: entry.requiresCompletedRegions,
        })),
        order: index + 1,
        category: upgrade.category === "research" ? "영구 연구" : upgrade.category === "augmentation" ? "전투원 강화" : "영구 장비",
        name: upgrade.koreanName,
        description: upgrade.description,
        rank,
        maxRank: upgrade.ranks.length,
        currentEffect: formatBaseBonusEntries(currentRanks),
        nextEffect: formatBaseBonusEntries(nextRanks),
        nextCost: status.cost || 0,
        canPurchase: Boolean(status.purchasable),
        lockedReason: characterLockedReason || lockedReason,
      };
    });
    const exchanges = facility.id === "research" ? getBaseResourceExchanges(facility.npcId).map((exchange) => {
      const status = getCampaignResourceExchangeStatus(campaign, activeSlotId, exchange.id);
      const lockedReason = status.reason === "exchange-locked"
        ? `${status.requiredCompletedRegions}개 구역 해방 필요`
        : status.reason === "insufficient-funds" ? "재료 부족"
          : status.reason === "base-locked" ? "헤이븐-09 잠김" : null;
      return {
        ...exchange,
        canExchange: Boolean(status.exchangeable),
        lockedReason,
        costLabel: formatCurrencyMap(status.costs || exchange.costs),
        rewardLabel: formatCurrencyMap(status.rewards || exchange.rewards),
      };
    }) : [];
    return {
      ...facility,
      ...copy,
      name: facility.koreanName,
      currency: progression[facility.currencyId] || 0,
      currencyLabel: currency?.koreanName || facility.currencyId,
      currencyShortLabel: facility.currencyId === "researchData" ? "연구 자료" : facility.currencyId === "augmentationCores" ? "동기화 코어" : "장비 부품",
      artSource: facility.id === "research"
        ? assets?.hanaResearchLab
        : facility.id === "equipment"
          ? assets?.ilyaEquipmentWorkshop
          : facility.id === "augmentation" ? assets?.characterSyncChamber : null,
      augmentationCoreVisual: facility.id === "augmentation" ? assets?.augmentationCoreVisual : null,
      npc: facilityNpc ? {
        ...facilityNpc,
        portraitSource: assets?.[facilityNpc.portraitKey] || facilityNpc.portraitPath,
      } : null,
      selectedCharacterId: activeCharacterId,
      mainWeaponId: activeMainWeaponId,
      weapons: facility.id === "augmentation" ? mainWeapons : [],
      completedRegionIds: activeSlot.completedRegionIds || [],
      equipmentRanks: progression.equipmentRanks || {},
      characters: facility.id === "augmentation" ? playableCharacters.map((character) => ({
        ...character,
        weaponName: character.id !== "aegis"
          ? character.weaponName
          : mainWeapons.find((weapon) => weapon.id === activeMainWeaponId)?.koreanName || character.weaponName,
        portraitSource: assets?.[character.portraitAssetKey] || assets?.player,
      })) : [],
      combatStats: facility.id === "augmentation" ? {
        maxHp: 360 + (combatBonuses?.maxHpFlat || 0),
        damageOutput: Math.round((combatBonuses?.damageMultiplier || 1) * 100),
        aegisSpeed: Math.round(245 * (combatBonuses?.moveSpeedMultiplier || 1)),
        mikaSpeed: Math.round(245 * 1.08 * (combatBonuses?.moveSpeedMultiplier || 1)),
        vesperSpeed: Math.round(245 * 1.12 * (combatBonuses?.moveSpeedMultiplier || 1)),
        yunaSpeed: Math.round(245 * 1.04 * (combatBonuses?.moveSpeedMultiplier || 1)),
        yunaLink: combatBonuses?.yunaLink || 0,
        noxSpeed: Math.round(245 * 1.06 * (combatBonuses?.moveSpeedMultiplier || 1)),
        fireRate: Math.round((combatBonuses?.fireRateMultiplier || 1) * 100),
        completedRegions: activeSlot.completedRegionIds?.length || 0,
      } : null,
      upgrades,
      exchanges,
    };
  }, [activeFacilityId, activeSlotId, activeSlot, campaign, assets, activeCharacterId, activeMainWeaponId, playableCharacters, mainWeapons, combatBonuses]);
  const campaignAssets = useMemo(() => ({
    homeBase: assets?.havenLobby || assets?.havenBase,
    dawn: assets?.dawn, lastEcho: assets?.lastEcho,
    researchLab: assets?.hanaResearchLab,
    equipmentWorkshop: assets?.ilyaEquipmentWorkshop,
    characterSyncChamber: assets?.characterSyncChamber,
    augmentationCoreVisual: assets?.augmentationCoreVisual,
    hanaPortrait: assets?.hanaPortrait,
    ilyaPortrait: assets?.ilyaPortrait,
    nightjarPilot: assets?.nightjarPilot,
    controlOfficer: assets?.rheaControlOfficer,
    regionMap: assets?.airshipRegionMap,
    playerPortrait: assets?.player,
    mikaPortrait: assets?.mikaPortrait,
    vesperPortrait: assets?.vesperPortrait,
    noxPortrait: assets?.noxPortrait,
    yunaPortrait: assets?.yunaPortrait,
    tutorialEmpPulse: assets?.tutorialEmpPulse,
    tutorialAegisWard: assets?.tutorialAegisWard,
    tutorialStratosRun: assets?.tutorialStratosRun,
    tutorialHelixTempest: assets?.tutorialHelixTempest,
    returnToHaven: assets?.returnToHaven,
    defenseBattlefield: assets?.defenseBattlefield,
    defenseBattlefieldPortrait: assets?.defenseBattlefieldPortrait,
  }), [assets]);
  const debugGuideBypass = import.meta.env.DEV
    && typeof window !== "undefined"
    && new URLSearchParams(window.location.search).get("debug") === "1";

  useEffect(() => {
    if (screen !== "save" && screen !== "story") return undefined;
    return scheduleDomImagePreload(domAssetSources(baseSurfaceAssetKeys(activeCharacterId)));
  }, [activeCharacterId, screen]);

  useEffect(() => {
    if (navigator.connection?.saveData) return;
    if (screen === "regions" || screen === "guide" || screen === "last-echo") {
      void import("./phaser/createOverloadGame.ts").catch(() => {});
    } else if (screen === "defense-select") {
      void import("./phaser/createDefenseGame.ts").catch(() => {});
    }
  }, [screen]);

  useEffect(() => {
    if (screen === "sortie" && combatRuntimeReady) setScreen("game");
  }, [combatRuntimeReady, screen]);

  useEffect(() => () => {
    sfx.dispose();
  }, [sfx]);
  useEffect(() => {
    const player = createMusicPlayer(bgmRef.current, { gainForTrack: musicTrackGain });
    musicPlayerRef.current = player;
    return () => {
      player.dispose();
      musicPlayerRef.current = null;
    };
  }, []);
  useEffect(() => sfx.setEnabled(soundEnabled), [sfx, soundEnabled]);
  useEffect(() => sfx.setVolume(audioSettings.sfxVolume), [audioSettings.sfxVolume, sfx]);
  useEffect(() => { setSettingsSaved(persistGameSettings(audioSettings).saved); }, [audioSettings]);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("game-reduced-motion", Boolean(audioSettings.reducedMotion));
    root.classList.toggle("game-high-contrast", Boolean(audioSettings.highContrast));
    return () => {
      root.classList.remove("game-reduced-motion");
      root.classList.remove("game-high-contrast");
    };
  }, [audioSettings.highContrast, audioSettings.reducedMotion]);
  useEffect(() => {
    musicPlayerRef.current?.update({
      track: activeBgmPath,
      enabled: soundEnabled,
      volume: audioSettings.musicVolume,
    });
  }, [activeBgmPath, audioSettings.musicVolume, soundEnabled]);

  useEffect(() => {
    const handleButtonPointer = (event) => {
      const button = event.target instanceof Element ? event.target.closest("button") : null;
      if (!button || button.disabled) return;
      sfx.start();
      sfx.play(button.dataset.uiSound || "click");
    };
    const handleButtonHover = (event) => {
      const button = event.target instanceof Element ? event.target.closest("button") : null;
      const previous = event.relatedTarget instanceof Element ? event.relatedTarget.closest("button") : null;
      if (!button || button === previous || button.disabled) return;
      sfx.play("uiHover");
    };
    document.addEventListener("pointerdown", handleButtonPointer, true);
    document.addEventListener("pointerover", handleButtonHover, true);
    return () => {
      document.removeEventListener("pointerdown", handleButtonPointer, true);
      document.removeEventListener("pointerover", handleButtonHover, true);
    };
  }, [sfx]);

  useEffect(() => {
    const handleBaseEscape = (event) => {
      if (event.key !== "Escape" || screen !== "base") return;
      if (activeFacilityId) {
        event.preventDefault();
        setActiveFacilityId(null);
      } else if (activeNpc) {
        event.preventDefault();
        setActiveNpc(null);
        setNpcLineIndex(0);
      }
    };
    window.addEventListener("keydown", handleBaseEscape);
    return () => window.removeEventListener("keydown", handleBaseEscape);
  }, [activeFacilityId, activeNpc, screen]);

  const startTitleMusic = useCallback(() => {
    sfx.start();
    if (!activeBgmPath) return;
    if (bgmPlaying) {
      musicPlayerRef.current?.update({ enabled: false });
      setBgmPlaying(false);
      setSoundEnabled(false);
      setAudioSettings((current) => mergeGameSettings(current, { masterSoundEnabled: false }));
      return;
    }
    setSoundEnabled(true);
    setAudioSettings((current) => mergeGameSettings(current, { masterSoundEnabled: true }));
    musicPlayerRef.current?.update({ track: activeBgmPath, enabled: true, volume: audioSettings.musicVolume });
  }, [activeBgmPath, audioSettings.musicVolume, bgmPlaying, sfx]);

  const prepareSurface = useCallback((label, sources, onReady) => {
    const token = transitionTokenRef.current + 1;
    transitionTokenRef.current = token;
    setTransitionLabel(label);
    setTransitionProgress(0);
    setScreen("loading");
    void waitForSurface(sources, (progress) => {
      if (transitionTokenRef.current === token) setTransitionProgress(progress);
    }).then(() => {
      if (transitionTokenRef.current === token) onReady();
    });
  }, []);

  const openPostVictoryStep = useCallback((nextStep) => {
    if (STORY_EPISODES[nextStep]) {
      setStoryEpisodeId(nextStep);
      setStoryReplay(false);
      prepareSurface("작전 기록 불러오는 중", [STORY_ART[STORY_EPISODES[nextStep].lines[0].art]], () => setScreen("story"));
      return;
    }
    if (nextStep === "sword-guide") {
      setSwordGuideReturnScreen("post-victory");
      setScreen("sword-guide");
      return;
    }
    if (nextStep === "return") {
      prepareSurface("나이트자 귀환 준비 중", [DOM_ASSET_REFS.returnToHaven?.src], () => setScreen("return"));
      return;
    }
    setScreen("base");
  }, [prepareSurface]);

  const openEcho = useCallback((guest = false) => {
    if (guest) setActiveSlotId(null);
    setEchoBattle(null);
    sfx.start();
    prepareSurface("심해 신호 수신 중", domAssetSources(["lastEcho"]), () => setScreen("last-echo"));
  }, [prepareSurface, sfx]);

  const saveEchoRecord = useCallback(record => {
    if (!activeSlotId) return;
    const updated = recordEchoVictory(campaign, activeSlotId, record);
    setCampaign(updated);
    return saveCampaign(updated);
  }, [activeSlotId, campaign]);

  const openSaveSlots = useCallback(() => {
    sfx.start();
    sfx.play("start");
    setSettingsOpen(false);
    setScreen("save");
  }, [sfx]);

  const beginSortie = useCallback((regionId) => {
    const isRepeatSortie = Boolean(activeSlot?.completedRegionIds?.includes(regionId));
    setActiveRegionId(regionId);
    setRepeatSortie(isRepeatSortie || debugGuideBypass);
    setCombatRuntimeReady(false);
    setCombatLoadProgress(0);
    musicPlayerRef.current?.update({ track: null });
    setScreen("sortie");
  }, [activeSlot, debugGuideBypass]);

  const handleCombatRuntimeReady = useCallback(() => setCombatRuntimeReady(true), []);
  const handleCombatRuntimeProgress = useCallback((progress) => {
    setCombatLoadProgress(Math.max(0, Math.min(1, Number(progress) || 0)));
  }, []);

  const launchCombat = useCallback((regionId, requestedParty) => {
    const slot = activeSlotId ? getCampaignSlot(campaign, activeSlotId) : null;
    if (!slot || !canLaunchRegion(slot, regionId)) return;
    const party = Array.isArray(requestedParty) ? requestedParty : sortieCharacterIds || [activeCharacterId];
    setSortieCharacterIds(resolveSortieRoster({ characterId: party[0] || activeCharacterId,
      partyCharacterIds: party, mikaUnlocked, vesperUnlocked, noxUnlocked, yunaUnlocked }));
    setActiveNpc(null);
    setActiveFacilityId(null);
    setActiveRegionId(regionId);
    setResult(null);
    if (!slot.abilityGuideSeen && !debugGuideBypass) {
      setGuideReturnScreen("sortie");
      prepareSurface("전술 가이드 준비 중", domAssetSources(GUIDE_DOM_ASSET_KEYS), () => setScreen("guide"));
      return;
    }
    beginSortie(regionId);
  }, [activeSlotId, activeCharacterId, sortieCharacterIds, mikaUnlocked, vesperUnlocked, noxUnlocked, yunaUnlocked, beginSortie, campaign, debugGuideBypass, prepareSurface]);

  const selectSaveSlot = useCallback((index) => {
    setSortieCharacterIds(null);
    const slotId = `slot-${index + 1}`;
    const existing = getCampaignSlot(campaign, slotId);
    const nextCampaign = existing ? campaign : createCampaignSlot(campaign, slotId);
    const nextSlot = getCampaignSlot(nextCampaign, slotId);
    setCampaign(nextCampaign);
    if (!existing) saveCampaign(nextCampaign);
    setActiveSlotId(slotId);
    setActiveRegionId(nextSlot?.lastRegionId || DEFAULT_REGION_ID);
    // Rhea already briefs the player in the prologue. Leave the deck interactive.
    setActiveNpc(null);
    setNpcLineIndex(0);
    setActiveFacilityId(null);
    setResult(null);
    setGuideReturnScreen("base");
    const pendingStep = getCampaignPostVictorySteps(nextCampaign, slotId)[0];
    if (pendingStep) {
      openPostVictoryStep(pendingStep);
      return;
    }
    const nextCharacterId = getCampaignCharacter(nextCampaign, slotId);
    prepareSurface("헤이븐-09 기지 불러오는 중", domAssetSources(baseSurfaceAssetKeys(nextCharacterId)), () => setScreen("base"));
  }, [campaign, openPostVictoryStep, prepareSurface]);

  const continuePostVictory = useCallback(() => {
    const nextStep = activeSlotId ? getCampaignPostVictorySteps(campaign, activeSlotId)[0] : null;
    openPostVictoryStep(nextStep || "return");
  }, [activeSlotId, campaign, openPostVictoryStep]);

  const consumePostVictoryScene = useCallback((step, sourceCampaign = campaign) => {
    if (!activeSlotId) {
      setScreen("base");
      return sourceCampaign;
    }
    const completed = consumeCampaignPostVictoryStep(sourceCampaign, activeSlotId, step);
    setCampaign(completed);
    saveCampaign(completed);
    if (step === "yuna-recruit") {
      prepareSurface("유나와 교신 연결 중", domAssetSources(["yunaPortrait", "dawn"]), () => setScreen("yuna-welcome"));
    } else openPostVictoryStep(getCampaignPostVictorySteps(completed, activeSlotId)[0]);
    return completed;
  }, [activeSlotId, campaign, openPostVictoryStep, prepareSurface]);

  const finish = useCallback((nextResult, retryBoss) => {
    const status = nextResult?.status || nextResult?.phase;
    const regionId = nextResult?.regionId || activeRegionId;
    if (status === "victory" && activeSlotId) {
      const slotBeforeVictory = getCampaignSlot(campaign, activeSlotId);
      const completed = completeRegion(campaign, activeSlotId, regionId, {
        ...nextResult,
        status: "victory",
        runId: nextResult?.runId || `${regionId}-${Date.now()}`,
      });
      saveCampaign(completed);
      setCampaign(completed);
      setActiveNpc(null);
      setActiveFacilityId(null);
      const completedSlot = getCampaignSlot(completed, activeSlotId);
      const previousBestTime = slotBeforeVictory?.regionRecords?.[regionId]?.bestTime || null;
      const completedRecord = completedSlot?.regionRecords?.[regionId] || null;
      setResult({
        ...nextResult,
        regionId,
        previousBestTime,
        bestTime: completedRecord?.bestTime || null,
        campaignRewards: completedSlot?.lastRegionRewards || null,
      });
      setScreen("result");
      return;
    }
    setResult({ ...nextResult, regionId, retryBoss });
    setScreen("result");
  }, [activeRegionId, activeSlotId, campaign]);

  const finishSwordAbilityGuide = useCallback(() => {
    if (swordGuideReturnScreen === "post-victory") {
      consumePostVictoryScene("sword-guide");
      return;
    }
    let nextCampaign = campaign;
    if (activeSlotId) {
      nextCampaign = completeSwordAbilityGuide(campaign, activeSlotId);
      setCampaign(nextCampaign);
      saveCampaign(nextCampaign);
    }
    if (swordGuideReturnScreen === "return") {
      prepareSurface("나이트자 귀환 준비 중", [DOM_ASSET_REFS.returnToHaven?.src], () => setScreen("return"));
      return;
    }
    setScreen(swordGuideReturnScreen);
  }, [activeSlotId, campaign, consumePostVictoryScene, prepareSurface, swordGuideReturnScreen]);

  const openSwordAbilityGuide = useCallback((returnScreen = "regions") => {
    if (!beamSwordUnlocked) return;
    setSwordGuideReturnScreen(returnScreen);
    setScreen("sword-guide");
  }, [beamSwordUnlocked]);

  const talkToNpc = useCallback((npc) => {
    setActiveFacilityId(null);
    setActiveNpc(npc?.id === "lark" ? {
      ...npc,
      interactionLabel: npc.flightOperationLabel || npc.interactionLabel,
      dialogue: larkAlert
        ? npc.milestoneDialogue || npc.dialogue
        : npc.flightOperationsDialogue || npc.dialogue,
    } : npc);
    setNpcLineIndex(0);
  }, [larkAlert]);

  const closeNpc = useCallback(() => {
    setActiveNpc(null);
    setNpcLineIndex(0);
  }, []);

  const openFacility = useCallback((facilityId) => {
    const facility = getBaseFacility(facilityId);
    if (!facility) return;
    setActiveNpc(null);
    setNpcLineIndex(0);
    const facilityAssetKeys = facilityId === "research"
      ? ["hanaResearchLab", "hanaPortrait"]
      : facilityId === "equipment"
        ? ["ilyaEquipmentWorkshop", "ilyaPortrait"]
        : ["characterSyncChamber", "augmentationCoreVisual", characterPortraitAssetKey(activeCharacterId)];
    prepareSurface(
      `${facility.koreanName} 준비 중`,
      domAssetSources(facilityAssetKeys),
      () => {
        setActiveFacilityId(facilityId);
        setScreen("base");
      },
    );
  }, [activeCharacterId, prepareSurface]);

  const closeFacility = useCallback(() => setActiveFacilityId(null), []);

  const [initialRegionId, setInitialRegionId] = useState(null);
  const openRegionSelect = useCallback((requestedRegion) => {
    setInitialRegionId(typeof requestedRegion === "string" ? requestedRegion : null);
    closeNpc();
    closeFacility();
    const target = regions.find(region => region.id === requestedRegion);
    const cluster = target && regionClusters.find(group => group.regionIds.includes(target.id));
    const keys = cluster ? [REGION_MAP_DOM_ASSET_KEYS[cluster.order]] : ["airshipRegionMap"];
    prepareSurface(
      "비행선 전술 지도 준비 중",
      [...domAssetSources(keys), target?.assets?.dom?.thumbnail?.path].filter(Boolean),
      () => setScreen("regions"),
    );
  }, [closeFacility, closeNpc, prepareSurface, regions, regionClusters]);

  const openFlightOperations = useCallback(() => {
    closeNpc();
    closeFacility();
    prepareSurface(
      "나이트자 항로 불러오는 중",
      domAssetSources(["airshipRegionMap", "nightjarPilot", "havenLobby"]),
      () => setScreen("flight-operations"),
    );
  }, [closeFacility, closeNpc, prepareSurface]);

  const openDefenseSelect = useCallback(() => {
    closeNpc();
    closeFacility();
    prepareSurface("헤이븐 방어망 준비 중", defenseStages.map(stage => stage.previewPath), () => setScreen("defense-select"));
  }, [closeFacility, closeNpc, prepareSurface, defenseStages]);

  const launchDefense = useCallback((stageId, doctrineId = "rapidDeployment") => {
    const slot = activeSlotId ? getCampaignSlot(campaign, activeSlotId) : null;
    if (!slot || !canLaunchDefenseStage(slot, stageId)) {
      sfx.play("denied");
      return;
    }
    setActiveDefenseStageId(stageId);
    setActiveDefenseDoctrineId(doctrineId);
    setDefenseResult(null);
    setScreen("defense");
  }, [activeSlotId, campaign, sfx]);

  const finishDefense = useCallback((nextResult) => {
    if (nextResult?.status === "victory" && activeSlotId) {
      const completed = completeDefenseStage(campaign, activeSlotId, nextResult.stageId || activeDefenseStageId, nextResult);
      saveCampaign(completed);
      setCampaign(completed);
      setDefenseResult({ ...nextResult, rewards: getCampaignSlot(completed, activeSlotId)?.lastDefenseRewards || null });
    } else {
      setDefenseResult(nextResult);
    }
    setScreen("defense-result");
  }, [activeDefenseStageId, activeSlotId, campaign]);

  const handleNpcInteraction = useCallback((interaction) => {
    closeNpc();
    closeFacility();
    if (interaction === "open-ability-guide") {
      setGuideReturnScreen("base");
      prepareSurface("전술 가이드 준비 중", domAssetSources(GUIDE_DOM_ASSET_KEYS), () => setScreen("guide"));
      return;
    }
    if (interaction === "open-region-select") {
      if (larkAlert && activeSlotId) {
        const nextCampaign = completeOuterSectorBriefing(campaign, activeSlotId);
        setCampaign(nextCampaign);
        saveCampaign(nextCampaign);
      }
      openRegionSelect();
      return;
    }
    if (interaction === "open-flight-operations") {
      if (larkAlert && activeSlotId) {
        const nextCampaign = completeOuterSectorBriefing(campaign, activeSlotId);
        setCampaign(nextCampaign);
        saveCampaign(nextCampaign);
      }
      openFlightOperations();
    }
  }, [activeSlotId, campaign, closeFacility, closeNpc, larkAlert, openFlightOperations, openRegionSelect, prepareSurface]);

  const finishAbilityGuide = useCallback(() => {
    let nextCampaign = campaign;
    if (activeSlotId) {
      nextCampaign = completeAbilityGuide(campaign, activeSlotId);
      setCampaign(nextCampaign);
      saveCampaign(nextCampaign);
    }
    setActiveNpc(null);
    setNpcLineIndex(0);
    setActiveFacilityId(null);
    if (guideReturnScreen === "sortie") {
      beginSortie(activeRegionId);
      return;
    }
    setScreen(guideReturnScreen);
  }, [activeRegionId, activeSlotId, beginSortie, campaign, guideReturnScreen]);

  const finishCombatOverlay = useCallback(() => {
    if (!activeSlotId) return;
    setCampaign((currentCampaign) => {
      const nextCampaign = completeCombatOverlay(currentCampaign, activeSlotId);
      saveCampaign(nextCampaign);
      return nextCampaign;
    });
  }, [activeSlotId]);

  const finishDefenseGuide = useCallback(() => {
    if (!activeSlotId) return;
    const nextCampaign = completeDefenseGuide(campaign, activeSlotId);
    setCampaign(nextCampaign);
    saveCampaign(nextCampaign);
  }, [activeSlotId, campaign]);

  const purchaseBaseUpgrade = useCallback((upgradeId) => {
    if (!activeSlotId) return;
    const purchase = purchaseCampaignUpgrade(campaign, activeSlotId, upgradeId);
    if (!purchase.ok) {
      sfx.play("alert");
      return;
    }
    setCampaign(purchase.campaign);
    saveCampaign(purchase.campaign);
    sfx.play("upgrade");
  }, [activeSlotId, campaign, sfx]);

  const exchangeBaseResources = useCallback((exchangeId) => {
    if (!activeSlotId) return;
    const exchange = exchangeCampaignResources(campaign, activeSlotId, exchangeId);
    if (!exchange.ok) {
      sfx.play("alert");
      return;
    }
    setCampaign(exchange.campaign);
    saveCampaign(exchange.campaign);
    sfx.play("upgrade");
  }, [activeSlotId, campaign, sfx]);

  const selectMainWeapon = useCallback((mainWeaponId) => {
    if (!activeSlotId) return;
    const nextCampaign = setCampaignMainWeapon(campaign, activeSlotId, mainWeaponId);
    setCampaign(nextCampaign);
    saveCampaign(nextCampaign);
    sfx.play("click");
  }, [activeSlotId, campaign, sfx]);

  const selectCharacter = useCallback((characterId) => {
    if (!activeSlotId) return;
    const nextCampaign = setCampaignCharacter(campaign, activeSlotId, characterId);
    setCampaign(nextCampaign);
    saveCampaign(nextCampaign);
    sfx.play("click");
  }, [activeSlotId, campaign, sfx]);

  const selectFlightPlan = useCallback((planId) => {
    if (!activeSlotId) return;
    const currentPlanId = getCampaignFlightPlan(campaign, activeSlotId)?.id;
    const nextCampaign = setCampaignFlightPlan(campaign, activeSlotId, planId);
    const nextPlanId = getCampaignFlightPlan(nextCampaign, activeSlotId)?.id;
    if (nextPlanId !== planId || nextPlanId === currentPlanId) {
      sfx.play(nextPlanId === currentPlanId ? "click" : "denied");
      return;
    }
    setCampaign(nextCampaign);
    saveCampaign(nextCampaign);
    sfx.play("uiConfirm");
  }, [activeSlotId, campaign, sfx]);

  const toggleSound = useCallback(() => {
    const nextEnabled = !soundEnabled;
    setSoundEnabled(nextEnabled);
    setAudioSettings((current) => mergeGameSettings(current, { masterSoundEnabled: nextEnabled }));
  }, [soundEnabled]);

  const updateAudioSettings = useCallback((patch) => {
    setAudioSettings((current) => mergeGameSettings(current, patch));
    if (Object.prototype.hasOwnProperty.call(patch || {}, "masterSoundEnabled")) {
      setSoundEnabled(patch.masterSoundEnabled !== false);
    }
  }, []);

  const resetGameSettings = useCallback(() => {
    setAudioSettings({ ...DEFAULT_GAME_SETTINGS });
    setSoundEnabled(DEFAULT_GAME_SETTINGS.masterSoundEnabled);
    sfx.play("uiConfirm");
  }, [sfx]);

  let content;
  if (screen === "loading") {
    content = <InitialAssetLoadingScreen progress={transitionProgress} label={transitionLabel} />;
  } else if (screen === "save") {
    content = <SaveSlotScreen slots={campaign.slots} status={cloudStatus} assets={assets} onSelect={selectSaveSlot} onBack={() => setScreen("intro")} />;
  } else if (screen === "last-echo") {
    content = <LastEcho
      key={activeSlotId || "guest"} slotId={activeSlotId} artwork={assets.lastEcho.src} sfx={sfx}
      records={activeSlot?.echoRecord} onRecordsChange={activeSlot ? saveEchoRecord : undefined}
      onBattleChange={setEchoBattle}
      onBase={() => activeSlot ? openPostVictoryStep(getCampaignPostVictorySteps(campaign, activeSlotId)[0]) : setScreen("intro")}
      renderCombat={props => <PhaserArenaScreen
        assets={assets} region={getRegion(props.regionId)}
        soundEnabled={soundEnabled} audioSettings={audioSettings} settingsSaved={settingsSaved}
        sfx={sfx} onToggleSound={toggleSound} onAudioSettingsChange={updateAudioSettings}
        {...props} />}
    />;
  } else if (screen === "yuna-welcome" && activeSlot) {
    content = <YunaWelcome portrait={assets.yunaPortrait.src} deck={assets.dawn.src}
      onContinue={lead => {
        if (lead) selectCharacter("yuna");
        openPostVictoryStep(getCampaignPostVictorySteps(campaign, activeSlotId)[0]);
      }} />;
  } else if (screen === "story") {
    content = <StorySceneScreen key={`${storyReplay}:${storyEpisodeId}`} episodeId={storyEpisodeId} replay={storyReplay} onComplete={() => {
      if (storyReplay) setScreen("story-archive");
      else consumePostVictoryScene(storyEpisodeId);
    }} />;
  } else if (screen === "story-archive" && activeSlot) {
    content = <StoryArchiveScreen initialId={storyReplay ? storyEpisodeId : undefined} echoRecord={activeSlot.echoRecord} completedRegionIds={activeSlot.completedRegionIds} onBack={() => setScreen("base")} onReplay={id => {
      if (!isStoryAvailable(id, activeSlot.completedRegionIds, activeSlot.echoRecord)) return;
      setStoryEpisodeId(id);
      setStoryReplay(true);
      prepareSurface("작전 기록 불러오는 중", [STORY_ART[STORY_EPISODES[id].lines[0].art]], () => setScreen("story"));
    }} />;
  } else if (screen === "guide") {
    content = (
      <AbilityGuideScreen
        assets={campaignAssets}
        npc={BASE_NPCS.rhea}
        guideType="starter"
        onComplete={finishAbilityGuide}
        onBack={guideReturnScreen === "base" ? () => setScreen("base") : null}
      />
    );
  } else if (screen === "sword-guide") {
    content = (
      <AbilityGuideScreen
        assets={campaignAssets}
        npc={BASE_NPCS.rhea}
        guideType="sword"
        onComplete={finishSwordAbilityGuide}
        onBack={swordGuideReturnScreen === "regions" || swordGuideReturnScreen === "base" ? () => setScreen(swordGuideReturnScreen) : null}
      />
    );
  } else if (screen === "base" && campaignView) {
    content = (
      <HomeBaseScreen
        campaign={campaignView}
        npcs={npcs}
        assets={campaignAssets}
        activeNpc={activeNpc}
        lineIndex={npcLineIndex}
        activeFacility={activeFacility}
        larkAlert={larkAlert}
        availableUpgrades={availableFacilityUpgrades}
        onNpc={talkToNpc}
        onAdvanceNpc={(step = 1) => setNpcLineIndex((index) => Math.max(0, index + step))}
        onCloseNpc={closeNpc}
        onOpenFacility={openFacility}
        onNpcInteraction={handleNpcInteraction}
        onPurchaseUpgrade={purchaseBaseUpgrade}
        onExchangeResources={exchangeBaseResources}
        onCharacterChange={selectCharacter}
        onWeaponChange={selectMainWeapon}
        onOpenSwordGuide={() => openSwordAbilityGuide("base")}
        onCloseFacility={closeFacility}
        onBoard={openRegionSelect}
        onEcho={() => openEcho(false)}
        onDefense={openDefenseSelect}
        onOpenSettings={() => setSettingsOpen(true)}
        onArchive={() => { closeNpc(); closeFacility(); setScreen("story-archive"); }}
        onTitle={() => { closeNpc(); closeFacility(); setScreen("save"); }}
      />
    );
  } else if (screen === "flight-operations" && campaignView) {
    content = (
      <LarkFlightOperationsScreen
        campaign={campaignView}
        pilot={BASE_NPCS.lark}
        plans={flightPlans}
        activePlanId={activeFlightPlan?.id}
        assets={campaignAssets}
        onSelect={selectFlightPlan}
        onBack={() => setScreen("base")}
      />
    );
  } else if (screen === "regions" && campaignView) {
    content = <RegionSelectScreen initialRegionId={initialRegionId} regions={regions} clusters={regionClusters} campaign={campaignView} assets={campaignAssets} weapons={mainWeapons} equippedWeaponId={activeMainWeaponId} characters={playableCharacters} selectedCharacterId={activeCharacterId} onCharacterChange={selectCharacter} onSelect={launchCombat} onBack={() => setScreen("base")} />;
  } else if (screen === "defense-select" && campaignView) {
    content = <DefenseStageSelectScreen stages={defenseStages} campaign={campaignView} assets={campaignAssets} onSelect={launchDefense} onBack={() => setScreen("base")} />;
  } else if (screen === "defense") {
    content = <DefenseArenaScreen stageId={activeDefenseStageId} doctrineId={activeDefenseDoctrineId} assets={campaignAssets} sfx={sfx} showTutorial={activeDefenseStageId === "haven-perimeter" && !activeSlot?.defenseGuideSeen} onTutorialComplete={finishDefenseGuide} onFinish={finishDefense} onBase={() => setScreen("base")} />;
  } else if (screen === "defense-result") {
    content = <DefenseResultScreen result={defenseResult} stage={getDefenseStage(activeDefenseStageId)} rewards={defenseResult?.rewards} onRetry={() => { setDefenseResult(null); setScreen("defense"); }} onBase={() => setScreen("base")} />;
  } else if (screen === "sortie" || screen === "game") {
    content = (
      <div className={`combat-runtime-shell${screen === "sortie" ? " is-preparing" : " is-live"}`}>
        <PhaserArenaScreen
          assets={assets}
          regionId={activeRegionId}
          region={activeRegion}
          combatBonuses={combatBonuses}
          characterSkillRanks={characterSkillRanks}
          mainWeaponId={activeMainWeaponId}
          characterId={sortieCharacterIds?.[0] || activeCharacterId}
          partyCharacterIds={sortieCharacterIds}
          mikaUnlocked={mikaUnlocked}
          vesperUnlocked={vesperUnlocked}
          noxUnlocked={noxUnlocked}
          yunaUnlocked={yunaUnlocked}
          soundEnabled={soundEnabled}
          audioSettings={audioSettings}
          settingsSaved={settingsSaved}
          sfx={sfx}
          onToggleSound={toggleSound}
          onAudioSettingsChange={updateAudioSettings}
          onFinish={finish}
          restoreBossEntry={result?.retryBoss}
          onBase={activeSlot?.homeBaseUnlocked ? () => { setResult(null); setScreen("base"); } : null}
          showCombatTutorial={Boolean(activeSlot && !activeSlot.combatOverlaySeen && !debugGuideBypass && audioSettings.combatHintsEnabled !== false)}
          skipOpeningNarrative={repeatSortie || Boolean(result?.retryBoss)}
          onCombatTutorialComplete={finishCombatOverlay}
          preparing={screen === "sortie"}
          onRuntimeProgress={handleCombatRuntimeProgress}
          onRuntimeReady={handleCombatRuntimeReady}
        />
        {screen === "sortie" && (
          <SortieCinematicScreen
            region={activeRegion}
            party={sortieCharacterIds.map(id => playableCharacters.find(character => character.id === id)).filter(Boolean)}
            combatLoadProgress={combatLoadProgress}
            repeatSortie={repeatSortie}
          />
        )}
      </div>
    );
  } else if (screen === "return") {
    content = <ReturnCinematicScreen region={activeRegion} backgroundSource={campaignAssets.returnToHaven} onComplete={() => consumePostVictoryScene("return")} />;
  } else if (screen === "result") {
    content = <ResultScreen result={result} assets={assets} region={activeRegion}
      onBossRetry={result?.retryBoss ? () => setScreen("game") : null}
      onRestart={() => launchCombat(activeRegionId)}
      onBase={activeSlot?.homeBaseUnlocked ? () => { setResult(null); setScreen("base"); } : null}
      onContinue={continuePostVictory} />;
  } else {
    content = (
      <IntroScreen
        assets={assets}
        onStart={openSaveSlots}
        onEcho={() => openEcho(true)}
        musicPlaying={bgmPlaying}
        onToggleMusic={startTitleMusic}
        onOpenSettings={() => setSettingsOpen(true)}
      />
    );
  }

  return (
    <>
      {content}
      {showWriteWarning && !["game", "defense", "sortie"].includes(screen) && !echoBattle && (
        <CampaignWriteWarning onRetry={() => saveCampaign(campaign)} onDismiss={() => setShowWriteWarning(false)} />
      )}
      {settingsOpen && (
        <GameSettingsOverlay
          key={SETTINGS_STORAGE_KEY}
          settings={audioSettings}
          saved={settingsSaved}
          onChange={updateAudioSettings}
          onReset={resetGameSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      <audio
        key="app-background-music"
        ref={bgmRef}
        loop
        preload="metadata"
        hidden
        aria-hidden="true"
        onPlay={() => setBgmPlaying(true)}
        onPause={() => setBgmPlaying(false)}
      />
    </>
  );
}
