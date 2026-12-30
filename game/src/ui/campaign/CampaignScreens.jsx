import { YUNA_KIT } from './YunaWelcome.jsx';
import { detectMobileRuntime } from '../../platform/mobileRuntime.ts';
import { contactDialogue, contactStatus, stationFor } from './havenContacts.js';
import './haven-contacts.css';
import './stations.css';
import './touch-sortie.css';
import { yunaLinkLevel } from '../../game/save/campaignSave.js';
import { TERRAIN_TACTICS } from '../../game/content/regionalTerrain.js';
import { SORTIE_BRIEFINGS } from '../../game/content/sortieBriefings.js';
import { CAMPAIGN_REGIONS } from '../../game/content/campaign.js';
import { AbilityIcon } from '../abilities/AbilityIcon.jsx';
import { defaultSortieParty } from '../../game/content/sortieFormation.js';
import { NpcPortraitImage } from '../portrait/NpcPortraitImage.jsx';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MoonStars, Sun, BookOpenText, CaretLeft, CaretRight, CaretDoubleRight,
  AirplaneTilt,
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  Brain,
  Broadcast,
  CheckCircle,
  ChatText,
  Crosshair,
  FloppyDisk,
  GearSix,
  Lightning,
  Lock,
  MapTrifold,
  Play,
  Plus,
  ShieldChevron,
  ShieldStar,
  Sparkle,
  Sword,
  Target,
  User,
  Wrench,
} from "@phosphor-icons/react";
import { useDialogFocusTrap } from "../useDialogFocusTrap.js";
import { InteractivePortrait, OperativePortraitImage } from "../portrait/InteractivePortrait.jsx";
import { MIKA_RECRUIT_DIALOGUE } from "../../game/content/characterDialogue.js";
import { DEFENSE_DOCTRINES } from "../../defense/content.js";
import { getCampaignDirective } from "../../game/progression/campaignDirective.js";

const VESPER_RECRUIT_DIALOGUE = Object.freeze([
  Object.freeze({ portrait: "aegis", speaker: "이지스", text: "네가 신호를 보냈구나. 침몰한 예언자의 감시망을 혼자 뚫은 거야?" }),
  Object.freeze({ portrait: "vesper", speaker: "베스퍼", text: "조금 늦었군. 마지막 좌표는 무사해. 나도 그렇고." }),
  Object.freeze({ portrait: "vesper", speaker: "베스퍼", text: "베스퍼라고 불러. 앞장서. 네가 가는 길은 내가 엄호하지." }),
]);

const NOX_RECRUIT_DIALOGUE = Object.freeze([
  Object.freeze({ portrait: "aegis", speaker: "이지스", text: "주조로가 멈추기 직전에 심사 기록이 넘어왔어. 네가 보낸 거지?" }),
  Object.freeze({ portrait: "nox", speaker: "녹스", text: "네. 원본은 따로 보관했습니다. 소버린의 명령이 무효였다는 증거입니다." }),
  Object.freeze({ portrait: "nox", speaker: "녹스", text: "녹스입니다. 헤이븐-09에 합류하겠습니다. 이 기록을 끝까지 지켜야 하니까요." }),
]);

function assetSource(asset, fallback = "") {
  return asset?.src || asset || fallback;
}

function nextDialogueIndex(index, lines) {
  return lines?.length ? (index + 1) % lines.length : -1;
}

function getRailIndex(container) {
  const children = Array.from(container?.children || []);
  if (!children.length) return 0;
  const center = container.scrollLeft + container.clientWidth * 0.5;
  let closestIndex = 0;
  let closestDistance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index];
    const childCenter = child.offsetLeft + child.offsetWidth * 0.5;
    const distance = Math.abs(childCenter - center);
    if (distance >= closestDistance) continue;
    closestDistance = distance;
    closestIndex = index;
  }
  return closestIndex;
}

function scrollRailTo(ref, index) {
  const container = ref.current;
  const target = container?.children?.[index];
  if (!target) return;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest", inline: "center" });
}

function CarouselPosition({ className, label, index, count, onPrevious, onNext }) {
  if (count < 2) return null;
  return (
    <div className={className} aria-label={`${label} ${index + 1}/${count}`}>
      <button type="button" onClick={onPrevious} disabled={index <= 0} aria-label={`${label} 이전 항목`}><ArrowLeft weight="bold" /></button>
      <span aria-hidden="true">
        {Array.from({ length: count }, (_, dotIndex) => <i className={dotIndex === index ? "is-active" : ""} key={dotIndex} />)}
      </span>
      <b>{index + 1} / {count}</b>
      <button type="button" onClick={onNext} disabled={index >= count - 1} aria-label={`${label} 다음 항목`}><ArrowRight weight="bold" /></button>
    </div>
  );
}

const NPC_DISPLAY = Object.freeze({
  hana: Object.freeze({ name: "하나", role: "기지 지휘관 · 연구실" }),
  ilya: Object.freeze({ name: "일리야", role: "장비 기술자 · 정비소" }),
  lark: Object.freeze({ name: "세라", role: "나이트자 수석 조종사 · 항로 관제" }),
  rhea: Object.freeze({ name: "레아", role: "전술 관제관 · 관제실" }),
});

const BOSS_DISPLAY = Object.freeze({
  'HELIO JUDGE': '헬리오스 심판관 · HELIO JUDGE',
  'CHRONO LEVIATHAN': '크로노 레비아탄 · CHRONO LEVIATHAN',
  'NULL SOVEREIGN': '널 소버린 · NULL SOVEREIGN',
  "THE WRONG ENGINE": "오답 엔진 · THE WRONG ENGINE",
  "MIRROR TYRANT": "거울 폭군 · MIRROR TYRANT",
  "DROWNED ORACLE": "침몰한 예언자 · DROWNED ORACLE",
  "FORGE COLOSSUS": "용광로 거신 · FORGE COLOSSUS",
  "TEMPEST WYRM": "폭풍룡 · TEMPEST WYRM",
  "PALE ARCHON": "창백한 집정관 · PALE ARCHON",
});

const CHARACTER_ACTIVE_LOADOUTS = Object.freeze({
  aegisRifle: Object.freeze([
    Object.freeze({ key: "Q", id: "empPulse", name: "EMP 펄스", detail: "기계 정지", icon: Broadcast }),
    Object.freeze({ key: "E", id: "aegisWard", name: "방벽 전개", detail: "회복·보호", icon: ShieldChevron }),
    Object.freeze({ key: "F", id: "stratosRun", name: "항공 지원", detail: "편대 사격", icon: AirplaneTilt }),
    Object.freeze({ key: "R", id: "helixTempest", name: "섬멸 모드", detail: "전방위 회전", icon: Crosshair }),
  ]),
  aegisSword: Object.freeze([
    Object.freeze({ key: "Q", id: "spectralSwordArray", name: "환검진", detail: "다중 검기", icon: Sword }),
    Object.freeze({ key: "E", id: "phantomRend", name: "유령 참격", detail: "고속 관통", icon: Crosshair }),
    Object.freeze({ key: "F", id: "imperialSwordDomain", name: "천검 영역", detail: "광역 베기", icon: Sparkle }),
    Object.freeze({ key: "R", id: "heavenfallExecution", name: "천검 낙하", detail: "거대 낙하검", icon: AirplaneTilt }),
  ]),
  mika: Object.freeze([
    Object.freeze({ key: "Q", id: "prismRicochet", name: "프리즘 연무", detail: "연쇄 도탄", icon: Sparkle }),
    Object.freeze({ key: "E", id: "ribbonVortex", name: "리본 와류", detail: "주변 절단", icon: Crosshair }),
    Object.freeze({ key: "F", id: "cometDuet", name: "쌍성 질주", detail: "왕복 돌진", icon: AirplaneTilt }),
    Object.freeze({ key: "R", id: "heartbeatCarnival", name: "심장박동 카니발", detail: "링블레이드 폭풍", icon: Broadcast }),
  ]),
  vesper: Object.freeze([
    Object.freeze({ key: "Q", id: "vectorStep", name: "벡터 스텝", detail: "회피 사격", icon: Lightning }),
    Object.freeze({ key: "E", id: "zeroMark", name: "제로 마크", detail: "약점 표식", icon: Target }),
    Object.freeze({ key: "F", id: "railBurst", name: "레일 버스트", detail: "관통 저격", icon: Crosshair }),
    Object.freeze({ key: "R", id: "deadline", name: "데드라인", detail: "고속 섬멸", icon: AirplaneTilt }),
  ]),
  yuna: YUNA_KIT,
  nox: Object.freeze([
    Object.freeze({ key: "Q", id: "censorGrid", name: "검열 격자", detail: "표식 구속", icon: Target }),
    Object.freeze({ key: "E", id: "nullAppeal", name: "항소 무효", detail: "방어 차단", icon: ShieldChevron }),
    Object.freeze({ key: "F", id: "redWarrant", name: "적색 영장", detail: "연쇄 판결", icon: Crosshair }),
    Object.freeze({ key: "R", id: "finalDecree", name: "최종 판결", detail: "전장 처형", icon: Broadcast }),
  ]),
});

export const SKILL_GUIDE_BY_ID = Object.freeze(Object.fromEntries(
  Object.values(CHARACTER_ACTIVE_LOADOUTS).flat().map(skill => [skill.id, skill])
));
export { MIKA_RECRUIT_DIALOGUE };

const ABILITY_CATEGORY_KO = Object.freeze({
  "BASIC CONTROL": "필수 조작",
  "SURVIVAL CONTROL": "생존 조작",
  "TACTICAL UTILITY": "전술 지원",
  "SURVIVAL SUPPORT": "생존 지원",
  "FIRE SUPPORT": "화력 지원",
  "ROTARY ULTIMATE": "회전형 필살기",
  "SWORD CONTROL": "근접 기본기",
  "DASH CUT": "돌진 참격",
  "SWORD DOMAIN": "광역 검술",
  "SWORD ULTIMATE": "검술 필살기",
});

const WORLD_TERM_KO = Object.freeze({
  "WRONG ENGINE": "오답 엔진",
  "GLASS DUNE": "유리 사구",
  "ABYSSAL ARCHIVE": "심해 기록고",
  "SOVEREIGN": "소버린",
  "AEGIS": "이지스",
  "HAVEN-09": "헤이븐-09",
  "NIGHTJAR": "나이트자",
  "NEON FOUNDRY": "네온 주조구",
  "STORM SPIRE": "폭풍 첨탑",
  "GENE VAULT": "생체 금고",
});

function localizeWorldText(value = "") {
  const protectedWrongEngine = "__THE_WRONG_ENGINE_PROPER_NAME__";
  const source = String(value).replaceAll("THE WRONG ENGINE", protectedWrongEngine);
  const localized = Object.entries(WORLD_TERM_KO).reduce(
    (copy, [term, korean]) => copy.replaceAll(term, korean),
    source,
  );
  return localized.replaceAll(protectedWrongEngine, "THE WRONG ENGINE");
}

function localizeThreatText(value = "") {
  return localizeWorldText(value)
    .replaceAll("DRONE", "자폭 드론")
    .replaceAll("RIFLE", "소총병")
    .replaceAll("SNIPER", "저격수")
    .replaceAll("RADIAL", "방사 탄막")
    .replaceAll("SWEEP", "전장 휩쓸기")
    .replaceAll("RAPID CHARGE", "연속 돌진")
    .replaceAll("PRISM LATTICE", "프리즘 격자")
    .replaceAll("SOLAR FLARE", "태양 폭발")
    .replaceAll("MEMORY SPIRAL", "기억 나선")
    .replaceAll("DEPTH COLLAPSE", "심해 붕괴")
    .replaceAll("WELDER", "용접기")
    .replaceAll("ENFORCER", "집행병")
    .replaceAll("RAIL WALKER", "레일 보행 병기")
    .replaceAll("INTERCEPTOR", "요격기")
    .replaceAll("GUN WING", "포격기")
    .replaceAll("NEEDLE GLIDER", "침형 활공기")
    .replaceAll("SEED", "종자체")
    .replaceAll("SYNTHETIC", "합성 병기")
    .replaceAll("BIO RAIL", "생체 레일포")
    .replaceAll("FURNACE SWEEP", "용광로 휩쓸기")
    .replaceAll("PRESS CHARGE", "프레스 돌진")
    .replaceAll("MELTDOWN", "노심 용융")
    .replaceAll("CHAIN STORM", "연쇄 폭풍")
    .replaceAll("WYRM DIVE", "폭풍룡 급강하")
    .replaceAll("TEMPEST COIL", "폭풍 고리")
    .replaceAll("CHIMERA RUSH", "키메라 돌진")
    .replaceAll("GENE RUPTURE", "유전자 파열")
    .replaceAll("ARCHON HUNT", "집정관의 사냥");
}

function formatUpdatedAt(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "기록 없음";
  return new Intl.DateTimeFormat("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

const CAMPAIGN_REGION_IDS = Object.freeze(Object.keys(CAMPAIGN_REGIONS));

export function campaignCompletion(completedRegionIds) {
  const known = new Set(Array.isArray(completedRegionIds) ? completedRegionIds : []);
  const completed = CAMPAIGN_REGION_IDS.filter((id) => known.has(id)).length;
  const total = CAMPAIGN_REGION_IDS.length;
  return { completed, total, progress: Math.round(completed / total * 100), complete: completed === total };
}

export function SaveSlotScreen({ slots, assets, onSelect, onBack, status }) {
  const normalized = Array.from({ length: 3 }, (_, index) => slots?.[index] ?? null);
  const checking = status === "connecting";
  useEffect(() => {
    const navigate = event => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === "Escape") onBack();
      const index = Number(event.key) - 1;
      if (/^[123]$/.test(event.key) && (!checking || slots?.[index])) onSelect(index);
    };
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [checking, slots, onBack, onSelect]);
  return (
    <main id="profiles" className="campaign-shell save-slot-screen" style={{ "--profile-sky": assets?.archiveSky ? `url("${assets.archiveSky.src}")` : "none" }}>
      <div className="campaign-grid" aria-hidden="true" />
      <header className="campaign-heading">
        <button type="button" className="campaign-back" onClick={onBack}><ArrowLeft weight="bold" /> 메인 메뉴</button>
        <small>HAVEN-09 &nbsp; / &nbsp; ARCHIVE</small>
        <h1>저장 슬롯 선택</h1>
        <p role="status">{checking ? "저장 기록을 확인하고 있습니다."
          : status === "offline" ? "기기 저장 기록을 표시합니다. 연결되면 자동으로 동기화합니다."
          : status === "synced" ? "저장 기록을 동기화했습니다. 슬롯을 선택하세요."
          : status === "syncing" ? "이 기기에 저장했습니다. 서버와 동기화 중입니다."
          : "선택한 슬롯에 캠페인과 잔향 구조전 기록이 자동으로 저장됩니다."}</p>
      </header>
      <section className="save-slot-grid" aria-label="캠페인 저장 슬롯">
        {normalized.map((slot, index) => {
          const { completed, total, progress, complete } = campaignCompletion(slot?.completedRegionIds);
          const operative = slot?.loadout?.characterId || "aegis";
          const portrait = assets?.[operative === "aegis" ? "player" : operative + "Portrait"]?.src;
          const statusKey = !slot ? (checking ? "checking" : "new") : complete ? "clear" : completed > 0 ? "in-progress" : "ready";
          const statusLabel = { checking: "조회 중", new: "신규", clear: "완료", "in-progress": "진행 중", ready: "준비" }[statusKey];
          return (
            <button
              type="button"
              className={slot ? "save-slot-card has-data" : "save-slot-card is-empty"}
              aria-keyshortcuts={String(index + 1)}
              disabled={checking && !slot}
              onClick={() => onSelect(index)}
              key={`slot-${index + 1}`}
            >
              <div className="save-slot-card-header">
                <span className="save-slot-number">SLOT 0{index + 1}</span>
                <span className={`save-slot-status-tag is-${statusKey}`}>{statusLabel}</span>
              </div>
              {slot ? (
                <>
                  <div className="save-slot-icon-wrapper is-saved" aria-hidden="true">{portrait && <img src={portrait} alt=""/>}<span>{operative.toUpperCase()}</span></div>
                  <strong>헤이븐-09</strong>
                  <p>해방 구역 {completed} / {total} · 구조전 결말 {yunaLinkLevel(slot.echoRecord)} / 3</p>
                  <div className="save-slot-meter" role="progressbar" aria-label={`전체 달성률 ${progress}%`} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progress}%` }} /></div>
                  <small>{formatUpdatedAt(slot.updatedAt)}</small>
                  <b>이어 하기 <Play weight="fill" /></b>
                </>
              ) : (
                <>
                  <div className="save-slot-icon-wrapper is-new" aria-hidden="true"><Plus weight="regular" /></div>
                  <strong>{checking ? "기록 확인 중" : "새 캠페인"}</strong>
                  <p>{checking ? "이 슬롯에 저장한 작전을 찾고 있습니다." : "이지스의 첫 구조 작전부터 시작합니다."}</p>
                  {!checking && <b>새로 시작 <Play weight="fill" /></b>}
                </>
              )}
            </button>
          );
        })}
      </section>
    </main>
  );
}

const NPC_ICON = Object.freeze({ hana: Broadcast, ilya: Wrench, lark: User, rhea: Crosshair });

function MenuAtlasIcon({ icon, fallback: FallbackIcon = Sparkle, className = "" }) {
  return (
    <span
      className={`generated-menu-icon is-${icon}${className ? ` ${className}` : ""}`}
      aria-hidden="true"
    >
      <FallbackIcon weight="duotone" />
    </span>
  );
}

export const MANUAL_ABILITY_GUIDE = Object.freeze([
  Object.freeze({
    key: "Q",
    id: "empPulse",
    name: "EMP PULSE",
    koreanName: "EMP 펄스",
    category: "TACTICAL UTILITY",
    cooldown: 18,
    icon: "emp",
    summary: "적이 모인 곳을 조준하고 Q를 누르세요. 범위 안의 기계가 잠시 멈춥니다.",
    details: ["일반 적은 3.6초, 정예 적은 1.8초 동안 멈춥니다. 보스는 멈추지 않습니다.", "이미 날아오는 탄환은 피하세요."],
    timing: "저격수가 조준하는데 자폭 드론까지 다가오면 드론 무리 한가운데를 노리세요.",
    quote: "드론이 딱 멈췄지? 저 틈에 빠져나와. 날아오던 총알은 아직 살아 있어.",
    exampleAssetKey: "tutorialEmpPulse",
    exampleAlt: "EMP 펄스로 기계의 이동과 사격을 멈추는 모습",
    overlayPrompt: "적이 모인 곳을 조준하고 Q나 강조된 버튼을 누르세요.",
    callouts: Object.freeze([
      Object.freeze({ label: "조준 지점", x: 38, y: 37 }),
      Object.freeze({ label: "EMP 정지 범위", x: 24, y: 48 }),
      Object.freeze({ label: "Q 스킬 버튼", x: 31, y: 92 }),
    ]),
  }),
  Object.freeze({
    key: "E",
    id: "aegisWard",
    name: "AEGIS WARD",
    koreanName: "방벽 전개",
    category: "SURVIVAL SUPPORT",
    cooldown: 28,
    icon: "ward",
    summary: "공격이 닿기 전에 E를 누르세요. 방벽이 5초 동안 이지스를 따라다닙니다.",
    details: ["내구도를 36 회복하고 보호막 96을 얻습니다.", "방벽이 유지되는 동안 받는 피해가 38% 줄어듭니다."],
    timing: "보스의 공격 예고가 뜨면 첫 타격이 들어오기 전에 방벽을 펼치세요.",
    quote: "첫발을 막아야 두 번째 공격도 견뎌. 경고가 보이면 바로 펴.",
    exampleAssetKey: "tutorialAegisWard",
    exampleAlt: "방벽이 이지스를 감싸는 모습",
    overlayPrompt: "적에게 둘러싸이거나 보스의 공격 예고가 뜨면 E나 강조된 버튼을 누르세요.",
    callouts: Object.freeze([
      Object.freeze({ label: "이지스를 따라오는 방벽", x: 50, y: 50 }),
      Object.freeze({ label: "5초 보호 범위", x: 35, y: 31 }),
      Object.freeze({ label: "E 스킬 버튼", x: 44, y: 92 }),
    ]),
  }),
  Object.freeze({
    key: "F",
    id: "stratosRun",
    name: "STRATOS RUN",
    koreanName: "항공 지원",
    category: "FIRE SUPPORT",
    cooldown: 34,
    icon: "stratos",
    summary: "적이 늘어선 방향을 조준하고 F를 누르세요. 세 편대가 나란히 날아오며 사격합니다.",
    details: ["밝은 선 세 줄이 사격 경로입니다.", "소총병과 저격수가 길게 늘어섰을 때 효과적입니다."],
    timing: "적 대열의 끝으로 이동해 반대쪽 끝을 조준하세요.",
    quote: "적들이 줄을 섰네. 맨 뒤 녀석까지 한 줄로 보이면 그때 편대를 불러.",
    exampleAssetKey: "tutorialStratosRun",
    exampleAlt: "세 편대가 나란히 사격하며 적 대열을 가로지르는 모습",
    overlayPrompt: "적 대열을 따라 조준한 뒤 F나 강조된 버튼을 누르세요.",
    callouts: Object.freeze([
      Object.freeze({ label: "사격 방향", x: 50, y: 51 }),
      Object.freeze({ label: "세 편대의 사격 경로", x: 37, y: 25 }),
      Object.freeze({ label: "F 스킬 버튼", x: 59, y: 92 }),
    ]),
  }),
  Object.freeze({
    key: "R",
    id: "helixTempest",
    name: "HELIX TEMPEST",
    koreanName: "섬멸 모드",
    category: "ROTARY ULTIMATE",
    cooldown: 72,
    duration: 3.2,
    icon: "tempest",
    summary: "포위됐을 때 R을 누르세요. 랜스 네 자루가 3.2초 동안 주변을 휩씁니다.",
    details: ["랜스가 여러 바퀴 회전하며 사방을 연속 타격합니다.", "재사용 대기시간은 72초입니다. 다음 공세가 언제 올지 살피세요."],
    timing: "적이 사방에서 몰려오거나 보스의 코어가 열렸을 때 사용하세요.",
    quote: "다시 쓰려면 72초나 걸려. 그래도 포위됐을 땐 아끼지 마.",
    exampleAssetKey: "tutorialHelixTempest",
    exampleAlt: "랜스 네 자루가 이지스를 중심으로 회전하는 모습",
    overlayPrompt: "포위됐을 때 R이나 강조된 버튼을 누르세요. 사방의 적을 한꺼번에 공격합니다.",
    callouts: Object.freeze([
      Object.freeze({ label: "이지스 중심", x: 50, y: 50 }),
      Object.freeze({ label: "360° 회전 랜스", x: 78, y: 37 }),
      Object.freeze({ label: "R 스킬 버튼", x: 72, y: 92 }),
    ]),
  }),
]);

export const STARTER_BRIEFING_GUIDE = Object.freeze([
  Object.freeze({
    key: "WASD",
    id: "starterMovement",
    name: "MOVE & AUTO ATTACK",
    koreanName: "이동과 자동 공격",
    category: "BASIC CONTROL",
    cooldownLabel: "상시",
    icon: "emp",
    summary: "WASD나 방향키로 위험한 곳을 벗어나세요. 이지스가 포인터를 향해 자동으로 사격합니다.",
    details: ["마우스로 적을 가리키세요. 클릭하지 않아도 사격합니다.", "모바일에서는 빈 곳을 끌어 이동하세요. 가까운 적을 자동으로 조준합니다."],
    timing: "적을 한쪽에 몰아 두면 공격을 피하면서도 조준을 유지하기 쉽습니다.",
    quote: "사격은 자동이야. 넌 먼저 빠져나갈 길부터 봐.",
    exampleAssetKey: "tutorialEmpPulse",
    exampleAlt: "실제 전투에서 이동하며 자동 공격하는 이지스",
    callouts: Object.freeze([
      Object.freeze({ label: "이동 경로", x: 36, y: 64 }),
      Object.freeze({ label: "포인터 조준", x: 61, y: 36 }),
    ]),
  }),
  Object.freeze({
    key: "SPACE",
    id: "starterSurvival",
    name: "PHASE DASH & ACTIVE SKILLS",
    koreanName: "대시와 위기 대응",
    category: "SURVIVAL CONTROL",
    cooldownLabel: "충전식",
    icon: "ward",
    summary: "붉은 경고선을 넘을 때 Space를 눌러 대시하세요. 전술 스킬은 Q, E, F, R로 직접 사용합니다.",
    details: ["공격 직전에 대시하면 완벽 회피가 발동해 재사용 대기시간이 0.8초 줄어듭니다.", "연속 처치, 완벽 회피, 보스 타격, 패링으로 공명을 채우세요."],
    timing: "공명이 100%일 때 대시하면 주변 탄환이 사라지고 6초간 공격 피해가 30% 증가합니다.",
    quote: "처음엔 하나만 기억해. 위험하면 Space야. 스킬은 전투가 시작되면 알려 줄게.",
    exampleAssetKey: "tutorialAegisWard",
    exampleAlt: "실제 전투에서 대시와 방어 스킬로 위험을 넘기는 이지스",
    callouts: Object.freeze([
      Object.freeze({ label: "위험 범위", x: 63, y: 35 }),
      Object.freeze({ label: "대시로 통과", x: 46, y: 60 }),
    ]),
  }),
]);

export const SWORD_ABILITY_GUIDE = Object.freeze([
  Object.freeze({
    key: "Q", id: "spectralSwordArray", name: "SPECTRAL SWORD ARRAY", koreanName: "환검진", category: "SWORD CONTROL", cooldown: 6, icon: "sword",
    summary: "Q를 누르면 여러 자루의 환검이 동시에 주변 적을 벱니다.",
    details: ["반경 350 안의 적을 한꺼번에 공격합니다.", "6초마다 다시 쓸 수 있어 자주 몰려오는 적을 상대하기 좋습니다."],
    timing: "가까이 붙은 적이 둘 이상이면 바로 사용하세요.",
    quote: "두세 놈이 붙으면 바로 베어 버려. 다음 무리가 올 때쯤엔 또 쓸 수 있어.", callouts: Object.freeze([]),
  }),
  Object.freeze({
    key: "E", id: "phantomRend", name: "PHANTOM REND", koreanName: "유령 참격", category: "DASH CUT", cooldown: 9, icon: "sword",
    summary: "조준한 방향으로 돌진하며 경로에 있는 적을 관통합니다.",
    details: ["돌진 중에는 피해를 받지 않습니다.", "포위망을 뚫거나 멀리 있는 적에게 빠르게 접근할 수 있습니다."],
    timing: "공격이 닿기 직전, 적 뒤쪽의 안전한 곳을 조준하고 E를 누르세요.",
    quote: "적을 뚫고 나갈 땐 그 뒤부터 봐. 발 디딜 곳이 안전해야 하니까.", callouts: Object.freeze([]),
  }),
  Object.freeze({
    key: "F", id: "imperialSwordDomain", name: "IMPERIAL SWORD DOMAIN", koreanName: "천검 영역", category: "SWORD DOMAIN", cooldown: 15, icon: "sword",
    summary: "주변에 넓은 검술 영역을 펼쳐 한꺼번에 많은 적을 벱니다.",
    details: ["반경 520 안의 적에게 큰 피해를 줍니다.", "작전 후반에 적 무리가 겹겹이 몰려올 때 특히 효과적입니다."],
    timing: "적이 사방에서 접근하면 범위 안에 들어온 순간 F를 누르세요.",
    quote: "지금은 앞줄밖에 안 닿아. 뒷줄까지 조금만 더 끌어들여 봐.", callouts: Object.freeze([]),
  }),
  Object.freeze({
    key: "R", id: "heavenfallExecution", name: "HEAVENFALL EXECUTION", koreanName: "천검 낙하", category: "SWORD ULTIMATE", cooldown: 45, icon: "sword",
    summary: "시전한 자리에 거대한 검이 떨어지며 충격파가 주변을 휩씁니다.",
    details: ["경고 표시가 뜨면 0.68초 뒤 반경 720 안의 적을 공격합니다.", "한 번 쓰면 45초 뒤에 다시 쓸 수 있습니다."],
    timing: "적이 한곳에 모이거나 보스의 코어가 열리면 가까이 다가가 R을 누르세요.",
    quote: "네가 선 자리에 검이 떨어져. 적을 끌어들인 다음, 검을 부르고 빠져.", callouts: Object.freeze([]),
  }),
]);

const ABILITY_ICON = Object.freeze({
  emp: Broadcast,
  ward: ShieldChevron,
  stratos: AirplaneTilt,
  tempest: Sparkle,
  sword: Sword,
});

function resolveNpcPortraitSource(npc, assets) {
  if (npc?.portraitKey === "hanaPortrait") return assetSource(assets?.hanaPortrait);
  if (npc?.portraitKey === "ilyaPortrait") return assetSource(assets?.ilyaPortrait);
  if (npc?.portraitKey === "nightjarPilot") return assetSource(assets?.nightjarPilot);
  if (npc?.portraitKey === "rheaControlOfficer") return assetSource(assets?.controlOfficer);
  return assetSource(npc?.portraitPath);
}

function NpcPortrait({ npc, assets }) {
  const portrait = resolveNpcPortraitSource(npc, assets);
  return (
    <div
      className={`base-npc-portrait is-standalone is-${npc.id}`}
      role="img"
      aria-label={`${npc.name} 대화 일러스트`}
    >
      {portrait && <NpcPortraitImage source={portrait} npcId={npc.id} />}
    </div>
  );
}

function ContactBadge({ npc, assets }) {
  const portrait = resolveNpcPortraitSource(npc, assets);
  const FallbackIcon = NPC_ICON[npc.id] || User;
  return <span className="contact-badge" data-host={npc.id}>
    {portrait ? <img src={portrait} alt="" draggable="false" /> : <FallbackIcon weight="duotone" aria-hidden="true" />}
  </span>;
}

export function NpcDialoguePanel({ npc, assets, lineIndex = 0, onAdvance, onClose, onFacility, onInteraction, contacts = [], onSwitch, campaign, larkAlert }) {
  const dialogRef = useRef(null);
  useDialogFocusTrap(dialogRef, Boolean(npc));
  const lines = contactDialogue(npc, campaign);
  const line = localizeWorldText(lines[Math.min(lineIndex, Math.max(0, lines.length - 1))] || "통신 기록이 없습니다.");
  const final = lineIndex >= lines.length - 1;
  useEffect(() => {
    if (!npc) return undefined;
    const handleDialogueSpace = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || dialogRef.current?.inert) return;
      if (event.code === "ArrowLeft" || event.code === "ArrowRight") {
        event.preventDefault();
        if (event.repeat) return;
        if (event.code === "ArrowLeft" && lineIndex > 0) onAdvance?.(-1);
        if (event.code === "ArrowRight" && !final) onAdvance?.();
        return;
      }
      if (event.code !== "Space" || event.repeat) return;
      if (event.target.closest?.("button:not(.base-dialogue-next)")) return;
      event.preventDefault();
      event.stopPropagation();
      if (final) onClose?.();
      else onAdvance?.();
    };
    window.addEventListener("keydown", handleDialogueSpace);
    return () => window.removeEventListener("keydown", handleDialogueSpace);
  }, [final, lineIndex, npc, onAdvance, onClose]);
  if (!npc) return null;
  const display = NPC_DISPLAY[npc.id] || { name: npc.name, role: npc.role };
  const station = stationFor(npc.id);
  const status = contactStatus(npc.id, campaign);
  const backdrop = assetSource(assets?.[station.art] || assets?.homeBase);
  const StationIcon = { hana: Brain, ilya: Wrench, lark: AirplaneTilt, rhea: Crosshair }[npc.id] || ChatText;
  return (
    <section id="haven-contact" className="base-dialogue" role="dialog" aria-modal="true" aria-labelledby="base-dialogue-name"
      data-contact={npc.id} style={{ "--contact-tint": station.colour }} ref={dialogRef} tabIndex={-1}>
      <div className="contact-scene" key={npc.id} aria-hidden="true">
        {backdrop && <img className="contact-location" src={backdrop} alt="" />}
        <NpcPortrait npc={npc} assets={assets} />
      </div>
      <header className="contact-bar">
        <button type="button" onClick={onClose} className="contact-back" data-ui-sound="uiClose" aria-label="대화를 닫고 기지로 돌아가기">
          <ArrowLeft weight="bold" /> 기지로 <kbd>ESC</kbd>
        </button>
        <span className="contact-origin"><ShieldChevron weight="duotone"/> HAVEN <i>/</i> 09</span>
        {onSwitch && contacts.length > 1 && <nav className="contact-switch" aria-label="대화 상대 변경">
          {contacts.map(person => {
            const name = NPC_DISPLAY[person.id]?.name || person.name;
            return <button type="button" key={person.id} aria-pressed={person.id === npc.id}
              aria-label={name + "와 대화"} title={name + " · " + stationFor(person.id).short}
              onClick={() => { if (person.id !== npc.id) onSwitch(person); }}>
              <ContactBadge npc={person} assets={assets} /><b>{name}</b>
              {person.id === 'lark' && larkAlert && <i aria-label="신규 브리핑" />}
            </button>;
          })}
        </nav>}
      </header>
      <div className="base-dialogue-copy">
        <div className="contact-rank"><StationIcon weight="duotone" />{display.role}</div>
        <h2 id="base-dialogue-name">{display.name}<span aria-hidden="true">{npc.name}</span></h2>
        <div className="contact-speech" aria-live="polite" aria-atomic="true">
          <p key={npc.id + lineIndex}>{line}</p>
        </div>
        <div className="contact-pages">
          <button type="button" disabled={!lineIndex} onClick={() => onAdvance?.(-1)} aria-label="이전 대사"><CaretLeft weight="bold" /></button>
          <span aria-label={`${lines.length}개 중 ${lineIndex+1}번째 대사`}>
            {lines.map((entry,index)=><i className={index <= lineIndex ? "is-lit" : ""} key={index} />)}
          </span>
          <button className="base-dialogue-next" type="button" data-dialog-initial-focus data-ui-sound={final ? "uiClose" : "click"} onClick={final ? onClose : () => onAdvance?.()}>
            {final ? "대화 종료" : "다음 대사"}<CaretRight weight="bold" />
          </button>
          <small className="dialogue-escape-hint"><kbd>SPACE</kbd> {final ? "대화 종료" : "다음 대사"}</small>
        </div>
        <footer className="base-dialogue-actions">
          {npc.facilityId && onFacility && (
            <button type="button" className="base-facility-cta" onClick={() => onFacility(npc.facilityId)}>
              <StationIcon weight="fill" />{npc.facilityLabel || "시설 이용"}<CaretDoubleRight weight="bold" />
            </button>
          )}
          {npc.interaction && onInteraction && (
            <button type="button" className="base-interaction-cta" onClick={() => onInteraction(npc.interaction)}>
              <StationIcon weight="fill"/>{npc.flightOperationLabel || npc.interactionLabel || "상호작용"}<CaretDoubleRight weight="bold" />
            </button>
          )}
          <span className="contact-status">{status[0]}<b>{status[1]}</b></span>
        </footer>
      </div>
    </section>
  );
}

const MODIFICATION_ICONS = {
  "hana-combat-forecast": Target, "hana-adaptive-learning": Brain, "hana-threat-cartography": MapTrifold,
  "ilya-rifle-emitter": Crosshair, "ilya-sword-resonator": Sword, "ilya-accelerator-coil": Lightning,
  "ilya-reactive-plating": ShieldChevron, "ilya-nanite-injector": Plus,
};

export function BaseFacilityPanel({ facility, onPurchase, onExchange, onClose, onWeaponChange, onOpenSwordGuide, resources }) {
  if (!facility) return null;
  if (facility.id === "augmentation") {
    return <CharacterInformationPanel facility={facility} onPurchase={onPurchase} onClose={onClose} onCharacterChange={facility.onCharacterChange} onWeaponChange={onWeaponChange} onOpenSwordGuide={onOpenSwordGuide} />;
  }
  return <Workshop key={facility.id} {...{facility, onPurchase, onExchange, onClose, resources}} />;
}

function Workshop({ facility, onPurchase, onExchange, onClose, resources }) {
  const dialogRef = useRef(null);
  useDialogFocusTrap(dialogRef);
  const upgrades = facility.upgrades || [];
  const [selection, setSelection] = useState(() => (upgrades.find(item => item.canPurchase) || upgrades[0])?.id);
  const [receipt, setReceipt] = useState(null);
  const [npcReactionIndex, setNpcReactionIndex] = useState(-1);
  const upgrade = upgrades.find(item => item.id === selection);
  const maxed = upgrade && upgrade.rank >= upgrade.maxRank;
  const disabled = !upgrade || maxed || !upgrade.canPurchase;
  const isResearch = facility.id === "research";
  const FacilityIcon = isResearch ? Brain : Wrench;
  const DetailIcon = MODIFICATION_ICONS[selection] || FacilityIcon;
  const facilityNpc = facility.npc;
  const display = facilityNpc && (NPC_DISPLAY[facilityNpc.id] || facilityNpc);
  const dialogue = facilityNpc?.portraitDialogue?.length ? facilityNpc.portraitDialogue : facilityNpc?.dialogue || [];
  const greeting = isResearch
    ? "연구 효과는 모두에게 적용돼요. 자료가 남으면 부품이나 코어를 만들어 보세요."
    : "어느 무기부터 손볼까? 못 고르겠으면 장갑부터 보자. 누가 입어도 든든하거든.";
  const reaction = npcReactionIndex >= 0 && dialogue.length ? localizeWorldText(dialogue[npcReactionIndex]) : greeting;
  const select = id => { setSelection(id); setReceipt(null); };
  // Confirm only actual debits. Costs, eligibility and save updates belong to the campaign engine.
  const completed = receipt && facility.currency < receipt.before;
  return (
    <section id="haven-workshop" className={`base-facility-panel facility-${facility.id}${facility.artSource ? " has-key-art" : ""}${facilityNpc ? " has-npc-host" : ""}`}
      role="dialog" aria-modal="true" aria-labelledby="base-facility-name" ref={dialogRef} tabIndex={-1}>
      {facility.artSource && <img className="facility-key-art" src={assetSource(facility.artSource)} alt="" />}
      <header className="station-heading">
        <button type="button" className="facility-close" data-ui-sound="uiClose" onClick={onClose} aria-label={`${facility.name} 닫기`}><ArrowLeft weight="bold" /> 기지로 <kbd>ESC</kbd></button>
        <div><small>{facility.kicker}</small><h2 id="base-facility-name">{isResearch ? '연구실' : '정비소'}</h2></div>
        <div className="facility-resource">
          <FacilityIcon weight="duotone" /><small>{facility.currencyShortLabel}</small>
          <strong aria-live="polite">{facility.currency}</strong>
        </div>
      </header>

      {facilityNpc && (
        <aside className={`facility-npc-stage is-${facilityNpc.id}`} aria-label={`${display.name} 대화`}>
          <button type="button" className={`facility-npc-portrait is-${facilityNpc.id}${facilityNpc.portraitMode === "standalone" ? " is-standalone" : ""}`}
            onClick={() => setNpcReactionIndex((index) => nextDialogueIndex(index, dialogue))}
            aria-label={`${display.name}에게 말 걸기`}>
            {facilityNpc.portraitSource && <NpcPortraitImage source={assetSource(facilityNpc.portraitSource)} npcId={facilityNpc.id} />}
          </button>
          <div className="facility-npc-dialogue" role="status">
            <strong><ChatText weight="duotone" />{display.name}</strong><p>{reaction}</p>
          </div>
        </aside>
      )}

      <div className="workshop-body">
        <nav className="workshop-lines" aria-label={isResearch ? '연구 및 합성 선택' : '장비 개조 선택'}>
          {upgrades.map(item => {
            const Icon = MODIFICATION_ICONS[item.id] || FacilityIcon;
            return <button type="button" key={item.id} aria-pressed={selection === item.id}
              onClick={() => select(item.id)} data-ready={item.canPurchase}>
              <Icon weight="duotone" /><span>{item.name}</span>
              <small>{item.rank === item.maxRank ? 'MAX' : item.rank + '/' + item.maxRank}</small>
            </button>;
          })}
          {facility.exchanges?.length > 0 && <button type="button" className="workshop-alchemy"
            aria-pressed={selection === 'exchange'} onClick={() => select('exchange')}>
            <Sparkle weight="duotone" /><span>전술 물자 합성</span><CaretRight weight="bold" />
          </button>}
        </nav>

        <div className="facility-upgrade-grid">
          {upgrade && <article className={`facility-upgrade${maxed ? " is-maxed" : ""}${!disabled ? " is-purchasable" : ""} upgrade-${upgrade.id}`} key={upgrade.id}>
            <header>
              <DetailIcon weight="duotone" />
              <div><small>{upgrade.category}</small><h3>{upgrade.name}</h3></div>
              <b>{maxed ? "MAX" : `${upgrade.rank} / ${upgrade.maxRank}`}</b>
            </header>
            <div className="upgrade-ranks" aria-label={`${upgrade.maxRank}단계 중 ${upgrade.rank}단계`}>
              {Array.from({ length: upgrade.maxRank }, (_, index) => <i className={index < upgrade.rank ? "is-active" : ""} key={index} />)}
            </div>
            <p>{localizeWorldText(upgrade.description)}</p>
            <dl>
              <div><dt>현재 효과</dt><dd className="effect-current">{upgrade.currentEffect || "효과 없음"}</dd></div>
              <div><dt>{maxed ? "완료" : "다음 단계"}</dt><dd className="effect-next">{maxed ? "최고 단계" : upgrade.nextEffect}</dd></div>
            </dl>
            <button type="button" className={`command-ui-button${!disabled ? " is-ready-cta" : ""}`} data-ui-sound={disabled ? "denied" : "uiConfirm"} disabled={disabled}
              onClick={() => {
                setReceipt({before:facility.currency, text:upgrade.name + ' ' + (upgrade.rank + 1) + '단계 강화 완료'});
                onPurchase(upgrade.id);
              }}>
              {maxed ? <><CheckCircle weight="fill" /> 강화 완료</> : upgrade.lockedReason
                ? <><Lock weight="fill" /> {upgrade.lockedReason}{upgrade.nextCost > 0 && <em>{facility.currencyShortLabel} {upgrade.nextCost} 필요</em>}</>
                : <><FacilityIcon weight="bold" /> {facility.currencyShortLabel} {upgrade.nextCost}개로 강화 <CaretDoubleRight weight="bold" /></>}
            </button>
          </article>}

          {selection === 'exchange' && <section className="facility-exchange-panel" aria-labelledby="facility-exchange-title">
            <header>
              <h3 id="facility-exchange-title">전술 물자 합성</h3>
              <small>보유 부품 {resources?.equipmentParts ?? 0}　·　코어 {resources?.augmentationCores ?? 0}</small>
            </header>
            <div className="facility-exchange-grid">
              {facility.exchanges.map(exchange => (
                <article key={exchange.id}>
                  <strong>{exchange.koreanName}</strong>
                  <span><b>{exchange.costLabel}</b><ArrowRight weight="bold" /><em>{exchange.rewardLabel}</em></span>
                  <button type="button" className="command-ui-button" data-ui-sound={exchange.canExchange ? "uiConfirm" : "denied"} disabled={!exchange.canExchange}
                    onClick={() => {
                      setReceipt({before:facility.currency, text:exchange.koreanName + ' 완료 · ' + exchange.rewardLabel + ' 획득'});
                      onExchange?.(exchange.id);
                    }}>
                    {exchange.lockedReason ? <><Lock weight="fill" /> {exchange.lockedReason}</> : <><Sparkle weight="fill" /> 1회 제작</>}
                  </button>
                </article>
              ))}
            </div>
          </section>}
          <div role="status" className="workshop-receipt">{completed
            ? <span key={facility.currency}><CheckCircle weight="fill" />{receipt.text}</span>
            : facility.currencyHint}</div>
        </div>
      </div>
    </section>
  );
}

function CharacterInformationPanel({ facility, onPurchase, onClose, onCharacterChange, onWeaponChange, onOpenSwordGuide }) {
  const dialogRef = useRef(null);
  const [activeTab, setActiveTab] = useState("profile");
  const [profileId, setProfileId] = useState(facility?.selectedCharacterId || facility?.characters?.[0]?.id || "aegis");
  const [portraitCompact, setPortraitCompact] = useState(false);
  const [inspectedSlot, setInspectedSlot] = useState(null);
  useDialogFocusTrap(dialogRef, true);
  useEffect(() => {
    setProfileId(facility?.selectedCharacterId || facility?.characters?.[0]?.id || "aegis");
  }, [facility?.selectedCharacterId, facility?.characters]);
  const profile = facility?.characters?.find((character) => character.id === profileId) || facility?.characters?.[0];
  useEffect(() => {
    if (!inspectedSlot || activeTab !== 'upgrade') return undefined;
    const frame = requestAnimationFrame(() => {
      const row = dialogRef.current?.querySelector(`[data-skill-slot="${inspectedSlot}"]`);
      row?.focus({preventScroll:true});
      row?.scrollIntoView({block:'center', inline:'nearest'});
    });
    return () => cancelAnimationFrame(frame);
  }, [activeTab, inspectedSlot]);
  const openSkillDetails = slot => {
    setInspectedSlot(slot);
    setActiveTab('upgrade');
  };
  const upgrades = facility?.upgrades || [];
  const activeLoadout = profile?.id === "yuna" ? CHARACTER_ACTIVE_LOADOUTS.yuna : profile?.id === "mika"
    ? CHARACTER_ACTIVE_LOADOUTS.mika
    : profile?.id === "vesper"
      ? CHARACTER_ACTIVE_LOADOUTS.vesper
      : profile?.id === "nox"
        ? CHARACTER_ACTIVE_LOADOUTS.nox
        : facility?.mainWeaponId === "beam-sword" ? CHARACTER_ACTIVE_LOADOUTS.aegisSword : CHARACTER_ACTIVE_LOADOUTS.aegisRifle;
  const progressionUpgrade = upgrades.find((upgrade) => upgrade.characterId === profile?.id)
    || upgrades.find((upgrade) => String(upgrade.id || "").startsWith(`${profile?.id}-`))
    || null;
  const progressionRank = Math.max(0, Number(progressionUpgrade?.rank || 0));
  const progressionSkills = progressionUpgrade?.skillLoadout?.skills || [];
  const skillNodes = activeLoadout.map((ability, index) => {
    const key = String(ability.key || "").trim().toUpperCase();
    const runtimeSkill = progressionSkills.find((skill) => String(skill.slot || "").toUpperCase() === key);
    const requiredGrade = Number(runtimeSkill?.requiredGrade ?? index);
    const unlocked = Boolean(profile?.unlocked) && requiredGrade <= progressionRank;
    return {
      ability,
      upgrade: progressionUpgrade,
      key,
      requiredGrade,
      unlocked,
      index,
      state: unlocked ? "unlocked" : requiredGrade === progressionRank + 1 ? "next" : "locked",
    };
  });
  const unlockedSkillCount = skillNodes.filter((node) => node.unlocked).length;
  const baseDamageOutput = facility?.combatStats?.damageOutput || 100;
  const baseFireRate = facility?.combatStats?.fireRate || 100;
  const baseHull = profile?.id === "vesper" ? 320 : profile?.id === "nox" ? 338 : profile?.id === "yuna" ? 344 : 360;
  const displayedMaxHp = baseHull + (facility?.combatStats?.maxHp ?? 360) - 360;
  const displayedDamageOutput = profile?.id === "vesper" ? Math.round(baseDamageOutput * 1.16) : profile?.id === "nox" ? Math.round(baseDamageOutput * 1.11) : baseDamageOutput;
  const displayedFireRate = profile?.id === "vesper" ? Math.round(baseFireRate * 1.08) : profile?.id === "nox" ? Math.round(baseFireRate * 1.03) : baseFireRate;
  const completedRegions = new Set(facility?.completedRegionIds || []);
  const campaignProgress = campaignCompletion(facility?.completedRegionIds);
  const chooseCharacter = (characterId) => {
    const selected = facility?.characters?.find((character) => character.id === characterId);
    if (!selected) return;
    setInspectedSlot(null);
    setProfileId(characterId);
    // A new operative should open at their own stats or first skill.
    dialogRef.current?.querySelector('.character-profile-content, .character-upgrade-content')?.scrollTo(0, 0);
    if (selected.unlocked) onCharacterChange?.(characterId);
  };
  const purchaseUpgrade = (upgradeId) => {
    onPurchase?.(upgradeId);
  };
  return (
    <section id="haven-operatives" className={`character-information-panel is-${profile?.accent || "cyan"}${portraitCompact ? " is-portrait-compact" : ""}`} role="dialog" aria-modal="true" aria-labelledby="character-information-name" ref={dialogRef} tabIndex={-1}>
      {facility?.artSource && <img className="character-info-environment" src={assetSource(facility.artSource)} alt="" aria-hidden="true" />}
      <header className="character-info-topbar">
        <div>
          <small>{facility?.kicker || "HAVEN-09 // SYNC CHAMBER"}</small>
          <strong>전투원 정보</strong>
        </div>
        <div className="character-core-balance" aria-label={`보유 ${facility?.currencyLabel} ${facility?.currency}`}>
          <MenuAtlasIcon atlas={facility?.menuIconAtlas} icon="augmentation" fallback={Sparkle} /><span>{facility?.currencyLabel}</span><b>{facility?.currency}</b>
        </div>
        <button type="button" className="facility-close" data-ui-sound="uiClose" onClick={onClose} aria-label="전투원 정보 닫기"><ArrowLeft weight="bold" /> 기지로 <kbd>ESC</kbd></button>
      </header>

      <button
        type="button"
        className="character-portrait-toggle"
        aria-expanded={!portraitCompact}
        aria-controls="character-art-stage"
        onClick={() => setPortraitCompact((compact) => !compact)}
      >
        {portraitCompact ? "초상화 펼치기" : "초상화 접고 정보 보기"}
      </button>

      <figure className={`character-art-stage is-${profile?.id || "aegis"}`} id="character-art-stage">
        {profile?.portraitSource && <InteractivePortrait key={profile.id} source={assetSource(profile.portraitSource)} characterId={profile.id} name={profile.koreanName} />}
        {!profile?.unlocked && (
          <div className="character-lock-banner" role="status">
            <Lock weight="fill" />
            <span><small>OPERATIVE LOCKED</small><strong>{profile?.unlockDescription || "구역 해방 후 합류"}</strong></span>
          </div>
        )}
        <figcaption>
          <small>{profile?.role}</small>
          <h2 id="character-information-name">{profile?.koreanName}</h2>
          <strong>{profile?.name}</strong>
          <span>스킬 링크 {unlockedSkillCount} / {skillNodes.length}</span>
        </figcaption>
      </figure>

      <section className="character-data-console">
        <nav className="character-info-tabs" aria-label="전투원 정보 분류">
          <button type="button" className={activeTab === "profile" ? "is-active" : ""} aria-pressed={activeTab === "profile"} onClick={() => { setActiveTab("profile"); setInspectedSlot(null); }}><MenuAtlasIcon atlas={facility?.menuIconAtlas} icon="operative" fallback={User} /> 기본 정보</button>
          <button type="button" className={activeTab === "upgrade" ? "is-active" : ""} aria-pressed={activeTab === "upgrade"} onClick={() => openSkillDetails(null)}><MenuAtlasIcon atlas={facility?.menuIconAtlas} icon="augmentation" fallback={Sparkle} /> 스킬 해금 <b aria-label="해금 진행도">{unlockedSkillCount}/{skillNodes.length}</b></button>
        </nav>

        {activeTab === "profile" ? (
          <div className="character-profile-content">
            <header>
              <div><small>{profile?.unlocked ? "ACTIVE OPERATIVE" : "합류 전 미리보기"}</small><h3>{profile?.koreanName} · {profile?.name}</h3></div>
              <span>{profile?.weaponName}</span>
            </header>
            <p>{profile?.description}</p>
            {profile?.id === "yuna" && <div className="yuna-archive-link">
              <Broadcast weight="duotone" />
              {profile.unlocked
                ? <span>교신 복원 {facility.combatStats.yunaLink} / 3　·　메아리 피해 +{10 * facility.combatStats.yunaLink}%<small>새 결말을 볼 때마다 소나 펄스와 해류 메아리가 강해집니다.</small></span>
                : <span>기지에서 잔향 구조전 완수 시 합류<small>체험 출격에서는 네 가지 스킬을 모두 사용할 수 있습니다.</small></span>}
            </div>}
            <dl className="character-stat-grid">
              <div><dt>최대 내구도</dt><dd>{displayedMaxHp}</dd></div>
              <div><dt>공격 출력</dt><dd>{displayedDamageOutput}%</dd></div>
              <div><dt>기동 속도</dt><dd>{profile?.id === "yuna" ? facility?.combatStats?.yunaSpeed : profile?.id === "mika" ? facility?.combatStats?.mikaSpeed : profile?.id === "vesper" ? facility?.combatStats?.vesperSpeed : profile?.id === "nox" ? facility?.combatStats?.noxSpeed : facility?.combatStats?.aegisSpeed}</dd></div>
              <div><dt>연사 속도</dt><dd>{displayedFireRate}%</dd></div>
              <div><dt>해방 구역</dt><dd>{campaignProgress.completed} / {campaignProgress.total}</dd></div>
              <div><dt>교대 대기</dt><dd>10초</dd></div>
            </dl>
            <section className="character-active-kit" aria-label={`${profile?.koreanName} 전술 스킬`}>
              <header><small>MANUAL COMBAT LINK</small><strong>전술 스킬</strong><span>스킬을 눌러 조건 확인</span></header>
              <div>
                {skillNodes.map(({ ability, key, unlocked, state }) => {
                  return (
                    <article className={unlocked ? "is-unlocked" : "is-locked"} key={key}>
                      <button type="button" className="skill-jump" onClick={() => openSkillDetails(key)}
                        aria-label={`${key} ${ability.name} · ${unlocked ? '스킬 정보' : '해금 조건'} 보기`} />
                      <kbd>{key}</kbd>
                      <AbilityIcon abilityId={ability.id} fallback={ability.icon} />
                      <span><b>{ability.name}</b><small>{unlocked ? ability.detail : state === "next" ? "다음 강화로 해금" : "선행 스킬 해금 필요"}</small></span>
                      {!unlocked && <Lock className="character-skill-lock" weight="fill" />}
                    </article>
                  );
                })}
              </div>
            </section>
            {profile?.id === "aegis" ? (
              <section className="character-weapon-management" aria-labelledby="character-weapon-title">
                <header>
                  <div><small>MAIN WEAPON LOADOUT</small><strong id="character-weapon-title">주무기 장착</strong></div>
                  <span>무기에 따라 전투 중 선택할 증강이 달라집니다.</span>
                </header>
                <div className="character-weapon-options">
                  {(facility?.weapons || []).map((weapon) => {
                    const equipped = weapon.id === facility?.mainWeaponId;
                    const unlocked = !weapon.unlockRegionId || completedRegions.has(weapon.unlockRegionId);
                    const rankKey = weapon.id === "beam-sword" ? "ilya-sword-resonator" : "ilya-rifle-emitter";
                    const rank = facility?.equipmentRanks?.[rankKey] || 0;
                    const WeaponIcon = weapon.id === "beam-sword" ? Sword : Crosshair;
                    return (
                      <button
                        type="button"
                        className={`character-weapon-card${equipped ? " is-equipped" : ""}${unlocked ? "" : " is-locked"}`}
                        disabled={!unlocked}
                        aria-pressed={equipped}
                        data-ui-sound={unlocked ? equipped ? "click" : "uiConfirm" : "denied"}
                        onClick={() => unlocked && onWeaponChange?.(weapon.id)}
                        key={weapon.id}
                      >
                        <span><WeaponIcon weight="fill" /></span>
                        <div><small>{weapon.role}</small><strong>{weapon.koreanName}</strong><em>{weapon.name}</em></div>
                        <p>{unlocked ? weapon.description : weapon.unlockDescription}</p>
                        <footer><b>{unlocked ? `${weapon.treeLabel} · 개조 ${rank}단계` : "유리 사구 최초 클리어 필요"}</b></footer>
                        {equipped ? <mark><CheckCircle weight="fill" /> 장착 중</mark> : !unlocked && <mark><Lock weight="fill" /> 미해금</mark>}
                      </button>
                    );
                  })}
                </div>
                {completedRegions.has("glass-dune") && <button type="button" className="character-sword-guide-button" data-ui-sound="click" onClick={onOpenSwordGuide}><Sword weight="fill" /> 빔 소드 스킬 가이드</button>}
              </section>
            ) : (
              <section className="character-fixed-weapon-note"><strong>{profile?.weaponName}</strong><span>{profile?.koreanName} 전용 무기 · 교대 시 자동 장착</span></section>
            )}
            <section className="character-trait-note"><small>OPERATIVE TRAIT</small><strong>{profile?.traitName}</strong><span>{profile?.traitDescription}</span></section>
            <button type="button" className="character-open-upgrades command-ui-button" data-ui-sound="click" onClick={() => setActiveTab("upgrade")}><Sparkle weight="fill" /> 스킬 해금 조건 보기</button>
            <section className="character-story-archive" aria-labelledby="character-story-title">
              <header><small>PERSONNEL ARCHIVE</small><strong id="character-story-title">{profile?.backgroundTitle || "전투원 기록"}</strong></header>
              <p>{profile?.backgroundSummary}</p>
              <div>
                {(profile?.storyEntries || []).map((entry, index) => (
                  <article key={`${profile?.id}-story-${index}`}>
                    <small>FILE {String(index + 1).padStart(2, "0")}</small>
                    <strong>{entry.title}</strong>
                    <span>{entry.text}</span>
                  </article>
                ))}
              </div>
            </section>
          </div>
        ) : (
          <div className="character-upgrade-content">
            <header className="character-skill-ladder-heading">
              <div><small>COMBAT LINK AUTHORIZATION</small><h3>전투 스킬 해금 경로</h3></div>
              <span>Q 기본 지급 · E → F → R 순차 개방</span>
            </header>
            <section className="character-skill-ladder-summary" aria-label="스킬 해금 진행 요약">
              <div><small>현재 전투원</small><strong>{profile?.koreanName}</strong></div>
              <div><small>해금 진행</small><strong>{unlockedSkillCount} / {skillNodes.length}</strong></div>
              <p>{profile?.id === "yuna" ? "해방한 구역 수와 확인한 결말 수 중 더 큰 값을 적용합니다. E, F, R 해금에 코어가 각각 1개, 2개, 3개 필요합니다." : "앞선 스킬을 해금한 뒤 동기화 코어로 다음 스킬을 열 수 있습니다."}</p>
            </section>
            <ol className="character-skill-ladder" aria-label={`${profile?.koreanName} Q E F R 스킬 해금 경로`}>
              {skillNodes.map(({ ability, upgrade, key, state, unlocked, requiredGrade }, index) => {
                const canPurchase = Boolean(upgrade && !unlocked && state === "next" && upgrade.canPurchase);
                const disabled = !canPurchase;
                return (
                  <li className={`character-skill-node is-${state}`} key={key} data-skill-slot={key}
                    data-inspecting={key === inspectedSlot} tabIndex={-1}>
                    <span className="character-skill-connector" aria-hidden="true"><i /></span>
                    <div className="character-skill-emblem"><kbd>{key}</kbd><AbilityIcon abilityId={ability.id} fallback={ability.icon} /></div>
                    <div className="character-skill-copy">
                      <small>{index === 0 ? "BASE LINK" : `AUTHORIZATION 0${requiredGrade}`}</small>
                      <h4>{ability.name}</h4>
                      <p>{ability.description || ability.detail}</p>
                      <span>{!profile?.unlocked ? "전투원 합류 필요" : unlocked ? "사용 가능" : state === "next" ? "다음 스킬" : `${skillNodes[index - 1]?.key || "선행"} 스킬 해금 필요`}</span>
                    </div>
                    <div className="character-skill-state">
                      {unlocked ? (
                        <strong><CheckCircle weight="fill" /> {key === "Q" ? "기본 해금" : "해금 완료"}</strong>
                      ) : upgrade && state === "next" ? (
                        <button
                          type="button"
                          className={`command-ui-button${canPurchase ? " is-ready-cta" : ""}`}
                          data-ui-sound={disabled ? "denied" : "uiConfirm"}
                          disabled={disabled}
                          onClick={() => purchaseUpgrade(upgrade.id)}
                        >
                          {upgrade.lockedReason ? <><Lock weight="fill" /> {upgrade.lockedReason}</> : <><Sparkle weight="fill" /> 코어 {upgrade.nextCost || 1}개로 해금</>}
                        </button>
                      ) : (
                        <strong className="is-locked"><Lock weight="fill" /> {!profile?.unlocked ? "합류 전" : state === "locked" ? `${skillNodes[index - 1]?.key || "선행"} 해금 필요` : "조건 확인 중"}</strong>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
            <footer className="character-skill-ladder-footer">
              <Sparkle weight="fill" /><span>{facility?.currencyHint || "작전을 완료하면 동기화 코어를 얻습니다."}</span>
            </footer>
          </div>
        )}
      </section>

      <nav className="character-roster-rail" aria-label="전투원 선택">
        {(facility?.characters || []).map((character) => (
          <button type="button" className={`${character.id === profile?.id ? "is-active" : ""}${character.unlocked ? "" : " is-locked"}`} aria-label={character.unlocked ? `${character.koreanName} 정보 보기` : `${character.koreanName} 미리보기. ${character.unlockDescription}`} aria-pressed={character.id === profile?.id} onClick={() => chooseCharacter(character.id)} key={character.id}>
            <img src={assetSource(character.portraitSource)} alt="" /><span>{character.unlocked ? character.koreanName : <><Lock weight="fill" /> {character.koreanName}</>}</span>
          </button>
        ))}
      </nav>
    </section>
  );
}

function MotionPortraitStage({ source, characterId, name, onOpen }) {
  return (
    <section
      className={`base-motion-portrait is-${characterId}`}
      data-portrait-surface="interactive-operative"
      aria-label={`${name} 초상화`}
    >
      <div className="motion-portrait-body">
        <InteractivePortrait key={characterId} source={assetSource(source)} characterId={characterId} name={name} presentation="lobby" />
      </div>
      <button type="button" className="motion-portrait-caption" onClick={onOpen} aria-label={`${name} 전투원 정보 열기`}>
        <small>ACTIVE OPERATIVE</small><strong>{name}</strong><em>전투원 정보</em>
      </button>
    </section>
  );
}

export function MikaRecruitScreen({ assets, onComplete }) {
  const dialogRef = useRef(null);
  const [lineIndex, setLineIndex] = useState(0);
  const line = MIKA_RECRUIT_DIALOGUE[Math.min(lineIndex, MIKA_RECRUIT_DIALOGUE.length - 1)];
  const finalLine = lineIndex >= MIKA_RECRUIT_DIALOGUE.length - 1;
  const next = useCallback(
    () => finalLine ? onComplete?.() : setLineIndex((index) => index + 1),
    [finalLine, onComplete],
  );
  const portraitSource = line.portrait === "rhea"
    ? assets?.controlOfficer
    : line.portrait === "aegis" ? assets?.playerPortrait : assets?.mikaPortrait;
  useDialogFocusTrap(dialogRef, true);
  useEffect(() => {
    const advance = (event) => {
      if ((event.code !== "Space" && event.code !== "Enter") || event.repeat) return;
      event.preventDefault();
      next();
    };
    window.addEventListener("keydown", advance);
    return () => window.removeEventListener("keydown", advance);
  }, [next]);
  return (
    <main className="campaign-shell mika-recruit-screen">
      {assets?.characterSyncChamber && <img className="campaign-background" src={assetSource(assets.characterSyncChamber)} alt="헤이븐-09 전투원 동기화실" />}
      <div className="mika-recruit-shade" aria-hidden="true" />
      <header className="mika-recruit-heading">
        <small>오답 엔진 중앙로 · 최초 클리어</small>
        <strong id="mika-recruit-title">새 전투원 합류</strong>
      </header>
      <section className="mika-recruit-stage" role="dialog" aria-modal="true" aria-labelledby="mika-recruit-title" ref={dialogRef} tabIndex={-1}>
        <figure className={`mika-recruit-character is-${line.portrait}`} key={`${lineIndex}-${line.portrait}`}>
          {portraitSource && (line.portrait === "rhea" ? <NpcPortraitImage source={assetSource(portraitSource)} npcId="rhea" alt={`${line.speaker} 대화 일러스트`} /> : <OperativePortraitImage source={assetSource(portraitSource)} characterId={line.portrait} alt={`${line.speaker} 대화 일러스트`} />)}
        </figure>
        <div className="mika-recruit-progress" aria-label={`${lineIndex + 1}/${MIKA_RECRUIT_DIALOGUE.length} 대화`}>
          {MIKA_RECRUIT_DIALOGUE.map((_, index) => <i className={index <= lineIndex ? "is-active" : ""} key={index} />)}
        </div>
        <div className="mika-recruit-dialogue-box">
          <div><small>{line.portrait === "mika" ? "PRISM RINGBLADE OPERATIVE" : line.portrait === "aegis" ? "AEGIS FIELD LEAD" : "HAVEN-09 CONTROL"}</small><strong>{line.speaker}</strong></div>
          <p>{line.text}</p>
          <button type="button" data-ui-sound={finalLine ? "uiConfirm" : "click"} onClick={next}>
            <span>{finalLine ? "미카 합류 확인" : "다음 대사"}<kbd>SPACE</kbd></span><ArrowRight weight="bold" />
          </button>
        </div>
      </section>
    </main>
  );
}

export function VesperRecruitScreen({ assets, onComplete }) {
  const dialogRef = useRef(null);
  const [lineIndex, setLineIndex] = useState(0);
  const line = VESPER_RECRUIT_DIALOGUE[Math.min(lineIndex, VESPER_RECRUIT_DIALOGUE.length - 1)];
  const finalLine = lineIndex >= VESPER_RECRUIT_DIALOGUE.length - 1;
  const next = useCallback(
    () => finalLine ? onComplete?.() : setLineIndex((index) => index + 1),
    [finalLine, onComplete],
  );
  const portraitSource = line.portrait === "aegis" ? assets?.playerPortrait : assets?.vesperPortrait;
  useDialogFocusTrap(dialogRef, true);
  useEffect(() => {
    const advance = (event) => {
      if ((event.code !== "Space" && event.code !== "Enter") || event.repeat) return;
      event.preventDefault();
      next();
    };
    window.addEventListener("keydown", advance);
    return () => window.removeEventListener("keydown", advance);
  }, [next]);
  return (
    <main className="campaign-shell mika-recruit-screen vesper-recruit-screen">
      {assets?.characterSyncChamber && <img className="campaign-background" src={assetSource(assets.characterSyncChamber)} alt="헤이븐-09 전투원 동기화실" />}
      <div className="mika-recruit-shade" aria-hidden="true" />
      <header className="mika-recruit-heading">
        <small>심해 기록고 · 최초 클리어</small>
        <strong id="vesper-recruit-title">새 전투원 합류</strong>
      </header>
      <section className="mika-recruit-stage" role="dialog" aria-modal="true" aria-labelledby="vesper-recruit-title" ref={dialogRef} tabIndex={-1}>
        <figure className={`mika-recruit-character is-${line.portrait}`} key={`${lineIndex}-${line.portrait}`}>
          {portraitSource && (line.portrait === "rhea" ? <NpcPortraitImage source={assetSource(portraitSource)} npcId="rhea" alt={`${line.speaker} 대화 일러스트`} /> : <OperativePortraitImage source={assetSource(portraitSource)} characterId={line.portrait} alt={`${line.speaker} 대화 일러스트`} />)}
        </figure>
        <div className="mika-recruit-progress" aria-label={`${lineIndex + 1}/${VESPER_RECRUIT_DIALOGUE.length} 대화`}>
          {VESPER_RECRUIT_DIALOGUE.map((_, index) => <i className={index <= lineIndex ? "is-active" : ""} key={index} />)}
        </div>
        <div className="mika-recruit-dialogue-box">
          <div><small>{line.portrait === "vesper" ? "VESPER PRECISION OPERATIVE" : "AEGIS FIELD LEAD"}</small><strong>{line.speaker}</strong></div>
          <p>{line.text}</p>
          <button type="button" data-ui-sound={finalLine ? "uiConfirm" : "click"} onClick={next}>
            <span>{finalLine ? "베스퍼 합류 확인" : "다음 대사"}<kbd>SPACE</kbd></span><ArrowRight weight="bold" />
          </button>
        </div>
      </section>
    </main>
  );
}

export function NoxRecruitScreen({ assets, onComplete }) {
  const dialogRef = useRef(null);
  const [lineIndex, setLineIndex] = useState(0);
  const line = NOX_RECRUIT_DIALOGUE[Math.min(lineIndex, NOX_RECRUIT_DIALOGUE.length - 1)];
  const finalLine = lineIndex >= NOX_RECRUIT_DIALOGUE.length - 1;
  const next = useCallback(
    () => finalLine ? onComplete?.() : setLineIndex((index) => index + 1),
    [finalLine, onComplete],
  );
  const portraitSource = line.portrait === "aegis" ? assets?.playerPortrait : assets?.noxPortrait;
  useDialogFocusTrap(dialogRef, true);
  useEffect(() => {
    const advance = (event) => {
      if ((event.code !== "Space" && event.code !== "Enter") || event.repeat) return;
      event.preventDefault();
      next();
    };
    window.addEventListener("keydown", advance);
    return () => window.removeEventListener("keydown", advance);
  }, [next]);
  return (
    <main className="campaign-shell mika-recruit-screen nox-recruit-screen">
      {assets?.characterSyncChamber && <img className="campaign-background" src={assetSource(assets.characterSyncChamber)} alt="헤이븐-09 전투원 동기화실" />}
      <div className="mika-recruit-shade" aria-hidden="true" />
      <header className="mika-recruit-heading">
        <small>네온 주조구 · 불법 명령 기록 회수</small>
        <strong id="nox-recruit-title">새 전투원 합류</strong>
      </header>
      <section className="mika-recruit-stage" role="dialog" aria-modal="true" aria-labelledby="nox-recruit-title" ref={dialogRef} tabIndex={-1}>
        <figure className={`mika-recruit-character is-${line.portrait}`} key={`${lineIndex}-${line.portrait}`}>
          {portraitSource && (line.portrait === "rhea" ? <NpcPortraitImage source={assetSource(portraitSource)} npcId="rhea" alt={`${line.speaker} 대화 일러스트`} /> : <OperativePortraitImage source={assetSource(portraitSource)} characterId={line.portrait} alt={`${line.speaker} 대화 일러스트`} />)}
        </figure>
        <div className="mika-recruit-progress" aria-label={`${lineIndex + 1}/${NOX_RECRUIT_DIALOGUE.length} 대화`}>
          {NOX_RECRUIT_DIALOGUE.map((_, index) => <i className={index <= lineIndex ? "is-active" : ""} key={index} />)}
        </div>
        <div className="mika-recruit-dialogue-box">
          <div><small>{line.portrait === "nox" ? "NOX JUDGMENT OPERATIVE" : "AEGIS FIELD LEAD"}</small><strong>{line.speaker}</strong></div>
          <p>{line.text}</p>
          <button type="button" data-ui-sound={finalLine ? "uiConfirm" : "click"} onClick={next}>
            <span>{finalLine ? "녹스 합류 확인" : "다음 대사"}<kbd>SPACE</kbd></span><ArrowRight weight="bold" />
          </button>
        </div>
      </section>
    </main>
  );
}

export function HomeBaseScreen({ campaign, npcs, assets, activeNpc, lineIndex, activeFacility, larkAlert = false, availableUpgrades = {}, onNpc, onAdvanceNpc, onCloseNpc, onOpenFacility, onNpcInteraction, onPurchaseUpgrade, onExchangeResources, onCharacterChange, onWeaponChange, onOpenSwordGuide, onCloseFacility, onBoard, onEcho, onDefense, onOpenSettings, onArchive, onTitle }) {
  const skyKey = "human-override.overload.haven-sky";
  const [night, setNight] = useState(() => {
    try { return localStorage.getItem(skyKey) === "night"; }
    catch { return false; }
  });
  function switchSky() {
    setNight(!night);
    try { localStorage.setItem(skyKey, night ? "dawn" : "night"); }
    catch { /* Keep the switch usable even with browser storage disabled. */ }
  }
  const background = assetSource(night ? assets?.homeBase : assets?.dawn || assets?.homeBase);
  const directive = getCampaignDirective(campaign);
  const activeCharacterId = campaign?.loadout?.characterId || "aegis";
  const activeCharacterName = activeCharacterId === "mika" ? "미카" : activeCharacterId === "vesper" ? "베스퍼" : activeCharacterId === "nox" ? "녹스" : activeCharacterId === "yuna" ? "유나" : "이지스";
  const activePortrait = activeCharacterId === "mika" ? assets?.mikaPortrait : activeCharacterId === "vesper" ? assets?.vesperPortrait : activeCharacterId === "nox" ? assets?.noxPortrait : activeCharacterId === "yuna" ? assets?.yunaPortrait : assets?.playerPortrait;
  const modalOpen = Boolean(activeNpc || activeFacility);
  return (
    <main className={`campaign-shell home-base-screen${modalOpen ? " has-modal" : ""}`}>
      <div id="haven" className="home-base-surface" inert={modalOpen} aria-hidden={modalOpen}>
        <img className="deck-sky" src={background} alt="인류 저항군 이동 기지 헤이븐-09" />
        <header className="deck-top">
          <div className="deck-identity"><ShieldChevron weight="duotone" /><div>
            <small>HAVEN / 09</small><strong>헤이븐-09</strong>
          </div></div>
          <nav className="base-currency-rail" aria-label="기지 보유 재화">
            {[
              ["research", "연구 자료", "researchData", Brain],
              ["equipment", "장비 부품", "equipmentParts", Wrench],
              ["augmentation", "동기화 코어", "augmentationCores", Sparkle],
            ].map(([facility, label, key, Icon]) => <button type="button" key={facility}
              className={availableUpgrades?.[facility] ? "has-upgrade-ready" : ""}
              onClick={() => onOpenFacility(facility)}
              aria-label={`${label} ${campaign.progression?.[key] || 0} · ${facility === "research" ? "연구실" : facility === "equipment" ? "정비소" : "전투원 정보"} 열기`}>
              <Icon weight="duotone"/><small>{label}</small><small className="compact-label">{label.split(" ").at(-1)}</small><b>{campaign.progression?.[key] || 0}</b>
              {availableUpgrades?.[facility] && <i aria-label="강화 가능" />}
            </button>)}
          </nav>
          <div className="deck-tools">
            <button type="button" aria-label={night ? "새벽 배경으로 전환" : "야간 배경으로 전환"} title={night ? "새벽 배경" : "야간 배경"} onClick={switchSky}>{night ? <Sun weight="bold"/> : <MoonStars weight="bold"/>}</button>
            <button type="button" className="base-settings-button" onClick={onOpenSettings} aria-label="게임 설정 열기"><GearSix weight="bold"/></button>
          </div>
        </header>

        <MotionPortraitStage source={activePortrait} characterId={activeCharacterId} name={activeCharacterName} onOpen={() => onOpenFacility("augmentation")} />

        <section className="deck-mission">
          <button type="button" className="base-directive-action" onClick={() => {
            const pilot = npcs?.find((npc) => npc.id === "lark");
            if (directive.target === "pilot" && pilot) onNpc(pilot);
            else onBoard(directive.regionId);
          }}>
            <span className="deck-chapter"><Target weight="bold" /> 해방 작전 <b>{directive.cleared} / {directive.total}</b></span>
            <strong>{directive.title}<ArrowRight weight="bold"/></strong>
            <span className="deck-progress" role="progressbar" aria-label="구역 해방 진행도" aria-valuemin={0} aria-valuemax={directive.total} aria-valuenow={directive.cleared}>
              {Array.from({ length: directive.total }, (_, index) => <i className={index < directive.cleared ? "is-complete" : ""} key={index}/>)}
            </span>
          </button>
          <div className="base-record-actions">
            <button type="button" onClick={onArchive}><BookOpenText weight="duotone"/>작전 기록</button>
            <button type="button" onClick={onTitle}><FloppyDisk weight="duotone"/>슬롯 {(campaign?.slotIndex ?? 0) + 1} 변경</button>
          </div>
        </section>

        <nav className="base-lobby-navigation" aria-label="헤이븐-09 시설 메뉴">
          {(npcs || []).map((npc) => {
            const display = NPC_DISPLAY[npc.id] || { name: npc.name, role: npc.role };
            return <button type="button"
              className={`base-menu-button npc-${npc.id}${npc.id === "lark" && larkAlert ? " has-mission-alert" : ""}`}
              onClick={() => onNpc(npc)} aria-label={`${display.name}와 대화`} key={npc.id}
              title={`${display.name} · ${stationFor(npc.id).short}`}>
              <ContactBadge npc={npc} assets={assets} />
              <span><small>{stationFor(npc.id).short}</small><b>{display.name}</b></span>
              {npc.id === "lark" && larkAlert && <em className="npc-mission-alert" aria-label="신규 권역 브리핑">!</em>}
            </button>;
          })}
        </nav>

        <aside className="deck-deploy">
          <button type="button" className="echo-entry" onClick={onEcho} data-ui-sound="uiConfirm">
            <img src={assetSource(assets.lastEcho)} alt="" />
            <span><small><Broadcast weight="bold" /> LAST ECHO</small><b>잔향 구조전</b></span>
            <em>{campaign.echoRecord?.clears > 0 ? `유나 지원 Lv.${yunaLinkLevel(campaign.echoRecord)}` : "유나 영입"}</em>
          </button>
          <button type="button" className="base-character-action" onClick={() => onOpenFacility("augmentation")}>
            <User weight="duotone" />전투원 · 강화
            {availableUpgrades?.augmentation && <i aria-label="강화 가능" />}
          </button>
          <button type="button" className="base-defense-action command-ui-button" data-ui-sound="uiConfirm" onClick={onDefense}>
            <ShieldStar weight="duotone" />기지 방어전
          </button>
          <button type="button" className="base-sortie-action command-ui-button" data-ui-sound="uiConfirm" onClick={() => onBoard()}>
            <AirplaneTilt weight="fill" /><span><small>CAMPAIGN</small><b>작전 권역 · 출격</b></span><ArrowRight weight="bold"/>
          </button>
        </aside>
      </div>
      <NpcDialoguePanel npc={activeNpc} assets={assets} lineIndex={lineIndex} onAdvance={onAdvanceNpc} onClose={onCloseNpc} onFacility={onOpenFacility} onInteraction={onNpcInteraction} contacts={npcs} onSwitch={onNpc} campaign={campaign} larkAlert={larkAlert} />
      <BaseFacilityPanel facility={activeFacility ? { ...activeFacility, onCharacterChange } : null} resources={campaign.progression} onPurchase={onPurchaseUpgrade} onExchange={onExchangeResources} onClose={onCloseFacility} onWeaponChange={onWeaponChange} onOpenSwordGuide={onOpenSwordGuide} />
    </main>
  );
}

const FLIGHT_PLAN_ICON = Object.freeze({
  "night-veil": AirplaneTilt,
  "lifeline-corridor": ShieldChevron,
  "raptor-escort": Crosshair,
});

export function LarkFlightOperationsScreen({ campaign, pilot, plans = [], activePlanId, assets, onSelect, onBack }) {
  const [selectedPlanId, setSelectedPlanId] = useState(activePlanId || plans[0]?.id || null);
  const [pilotReactionIndex, setPilotReactionIndex] = useState(-1);
  const { completed: completedRegions, total: regionTotal } = campaignCompletion(campaign?.completedRegionIds);
  const operations = campaign?.flightOperations || {};
  const background = assetSource(assets?.regionMap || assets?.homeBase);
  const pilotPortrait = assetSource(assets?.nightjarPilot);
  const selectedPlan = plans.find((plan) => plan.id === selectedPlanId) || plans[0] || null;
  const selectedUnlocked = Boolean(selectedPlan && completedRegions >= selectedPlan.unlockClears);
  const selectedActive = selectedPlan?.id === activePlanId;
  const unlockedPlanCount = plans.filter((plan) => completedRegions >= plan.unlockClears).length;
  const SelectedIcon = FLIGHT_PLAN_ICON[selectedPlan?.id] || AirplaneTilt;
  const pilotDialogue = pilot?.portraitDialogue?.length ? pilot.portraitDialogue : pilot?.dialogue || [];
  const pilotLine = pilotReactionIndex >= 0 && pilotDialogue.length
    ? localizeWorldText(pilotDialogue[pilotReactionIndex % pilotDialogue.length])
    : selectedPlan?.pilotQuote || "어떤 지원이 필요해? 다음 출격에 맞춰 준비할게.";

  useEffect(() => {
    setSelectedPlanId(activePlanId || plans[0]?.id || null);
  }, [activePlanId, plans]);

  useEffect(() => {
    const close = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onBack?.();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onBack]);

  return (
    <main id="nightjar-support" className="campaign-shell flight-ops-screen">
      {background && <img className="campaign-background flight-ops-map" src={background} alt="나이트자 작전 항로 지도" />}
      <div className="flight-ops-shade" aria-hidden="true" />
      <header className="flight-ops-heading">
        <button type="button" className="campaign-back" data-ui-sound="uiClose" onClick={onBack}><ArrowLeft weight="bold" /> 기지로 <kbd>ESC</kbd></button>
        <div>
          <small>SERA FLIGHT CONTROL · NIGHTJAR SUPPORT</small>
          <h1>항공 지원 전술</h1>
          <p>다음 작전에서 받을 지원을 하나 고르세요. 효과는 전투가 끝날 때까지 이어집니다.</p>
          <ol className="flight-ops-purpose" aria-label="항공 지원 전술 적용 순서">
            <li><b>01</b> 전술 선택</li><li><b>02</b> 효과 확인</li><li><b>03</b> 전술 적용</li>
          </ol>
        </div>
        <dl className="flight-ops-record">
          <div><dt>해방 구역</dt><dd>{completedRegions} / {regionTotal}</dd></div>
          <div><dt>지원 출격</dt><dd>{operations.completedSorties || 0}</dd></div>
          <div><dt>적용 전술</dt><dd>{plans.find((plan) => plan.id === activePlanId)?.routeCode || "FC-01"}</dd></div>
        </dl>
      </header>

      <section className="flight-ops-console" aria-label="세라 항공 지원 전술 통제실">
        <aside className="flight-ops-lark is-sera">
          <button
            type="button"
            className="flight-ops-lark-portrait is-sera"
            onClick={() => setPilotReactionIndex((index) => nextDialogueIndex(index, pilotDialogue))}
            aria-label="나이트자 수석 조종사 세라와 대화"
          >
            {pilotPortrait && <NpcPortraitImage source={pilotPortrait} npcId="sera" alt="나이트자 수석 조종사 세라" />}
            <span><ChatText weight="fill" /> 세라에게 말 걸기</span>
          </button>
          <div>
            <small>NIGHTJAR CHIEF PILOT · FLIGHT CONTROL</small>
            <strong>세라</strong>
            <p role="status">“{pilotLine}”</p>
          </div>
        </aside>

        <section className="flight-command-board" aria-label="나이트자 출격 지원 현황" style={{ "--flight-accent": selectedPlan?.accent || "#c7ff4a" }}>
          <header>
            <span className="flight-command-emblem"><MapTrifold weight="fill" /></span>
            <div><small>NIGHTJAR SUPPORT CONTROL</small><strong>출격 지원 현황</strong></div>
            <span className="flight-command-link"><CheckCircle weight="fill" /> 전술 링크 정상</span>
          </header>
          <div className="flight-command-main">
            <div className="flight-command-selection">
              <small>{selectedActive ? "적용 중인 전술" : "적용 전 미리보기"}</small>
              <b>{selectedPlan?.koreanName || "선행 정찰 지원"}</b>
              <em>{selectedPlan?.routeCode || "FC-01"} · {selectedPlan?.callSign || "PATHFINDER"}</em>
            </div>
            <ol className="flight-command-phases" aria-label="지원 작전 단계">
              <li className="is-complete"><span>01</span><b>정찰</b></li>
              <li className="is-active"><span>02</span><b>진입</b></li>
              <li><span>03</span><b>전투 지원</b></li>
              <li><span>04</span><b>귀환</b></li>
            </ol>
            <dl className="flight-command-summary">
              <div><dt>선택 효과</dt><dd>{selectedPlan?.effects?.map((effect) => `${effect.label} ${effect.value}`).join(" · ") || "-"}</dd></div>
              <div><dt>해금 현황</dt><dd>{unlockedPlanCount} / {plans.length}</dd></div>
            </dl>
          </div>
        </section>

        <nav className="flight-plan-rail" aria-label="항공 지원 전술 선택">
          {plans.map((plan) => {
            const unlocked = completedRegions >= plan.unlockClears;
            const active = plan.id === activePlanId;
            const selected = plan.id === selectedPlan?.id;
            const Icon = FLIGHT_PLAN_ICON[plan.id] || AirplaneTilt;
            return (
              <button
                type="button"
                className={`flight-plan-card${selected ? " is-selected" : ""}${active ? " is-active" : ""}${unlocked ? "" : " is-locked"}`}
                style={{ "--flight-accent": plan.accent }}
                aria-pressed={selected}
                aria-label={`${plan.koreanName}, ${unlocked ? active ? "현재 적용 중" : "적용 가능" : `구역 ${plan.unlockClears}곳 해방 필요`}`}
                onClick={() => {
                  if (!unlocked) return;
                  setPilotReactionIndex(-1);
                  setSelectedPlanId(plan.id);
                }}
                disabled={!unlocked}
                key={plan.id}
              >
                <span className="flight-plan-index">0{plan.order}</span>
                <span className="flight-plan-icon">{unlocked ? <Icon weight="fill" /> : <Lock weight="fill" />}</span>
                <span className="flight-plan-title"><small>{plan.category}</small><strong>{plan.koreanName}</strong><em>{plan.callSign}</em></span>
                <span className="support-preview">{plan.effects.map(effect => effect.label+' '+effect.value).join(' · ')}</span>
                <span className="flight-plan-status">{unlocked ? active ? <><CheckCircle weight="fill" /> 적용 중</> : "적용 가능" : `구역 ${plan.unlockClears}곳 해방`}</span>
              </button>
            );
          })}
        </nav>

        {selectedPlan && (
          <article className="flight-plan-brief" aria-live="polite" style={{ "--flight-accent": selectedPlan.accent }}>
            <header>
              <span><SelectedIcon weight="fill" /></span>
              <div><small>{selectedPlan.routeCode} · {selectedPlan.category}</small><h2>{selectedPlan.koreanName}</h2><em>{selectedPlan.callSign}</em></div>
            </header>
            <p>{selectedPlan.summary}</p>
            <dl>
              {selectedPlan.effects.map((effect) => <div key={effect.label}><dt>{effect.label}</dt><dd>{effect.value}</dd></div>)}
            </dl>
            {!selectedUnlocked && <p className="flight-plan-lock-copy"><Lock weight="fill" /> 구역 {selectedPlan.unlockClears}곳을 해방하면 이 전술이 열립니다.</p>}
            <button
              type="button"
              className="flight-plan-activate command-ui-button"
              data-ui-sound={selectedUnlocked ? "uiConfirm" : "denied"}
              disabled={!selectedUnlocked || selectedActive}
              onClick={() => onSelect?.(selectedPlan.id)}
            >
              {selectedActive ? <><CheckCircle weight="fill" /> 적용 중인 전술</> : selectedUnlocked ? <><AirplaneTilt weight="fill" /> 이 전술 적용</> : <><Lock weight="fill" /> 해금 필요</>}
            </button>
          </article>
        )}
      </section>
    </main>
  );
}

export function DefenseStageSelectScreen({ stages, campaign, assets, onSelect, onBack }) {
  const completedIds = campaign?.completedDefenseStageIds || [];
  const unlockedIds = campaign?.unlockedDefenseStageIds || [];
  const activeFront = stages.find(stage => unlockedIds.includes(stage.id) && !completedIds.includes(stage.id));
  const background = activeFront?.previewPath || stages.at(-1)?.previewPath || assetSource(assets?.defenseBattlefield);
  const [selectedDoctrineId, setSelectedDoctrineId] = useState("rapidDeployment");
  const doctrine = DEFENSE_DOCTRINES[selectedDoctrineId];
  const doctrineIcons = { rapidDeployment: Lightning, fireControl: Target, lastBastion: ShieldStar };
  useEffect(() => {
    const close = (event) => {
      if (["1","2","3"].includes(event.key) && !event.ctrlKey && !event.metaKey) {
        setSelectedDoctrineId(Object.keys(DEFENSE_DOCTRINES)[Number(event.key)-1]);
        return;
      }
      if (event.key !== "Escape") return;
      event.preventDefault();
      onBack?.();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onBack]);
  return (
    <main id="fronts" className="campaign-shell defense-stage-select-screen">
      {background && <img className="front-sky" src={background} alt="" />}
      <header className="fronts-heading">
        <button type="button" className="campaign-back" data-ui-sound="uiClose" onClick={onBack}><ArrowLeft weight="bold" /> 기지로 <kbd>ESC</kbd></button>
        <small>RHEA  /  DEFENSE</small>
        <h1>헤이븐 방어망</h1>
        <p>지휘 교리와 방어선을 선택하세요. 두 번의 공세를 막을 때마다 새 지휘 기술을 고를 수 있습니다.</p>
      </header>
      <section className="fronts-doctrine" aria-label="출격 교리 선택">
        <header><strong>지휘 교리</strong><span>이번 출격에만 적용</span></header>
        <div>
          {Object.values(DEFENSE_DOCTRINES).map((doctrine, index) => {
            const Icon = doctrineIcons[doctrine.id] || ShieldChevron;
            const selected = doctrine.id === selectedDoctrineId;
            return (
              <button type="button" className={selected ? "is-selected" : ""} style={{ "--doctrine-accent": doctrine.accent }} aria-pressed={selected} onClick={() => setSelectedDoctrineId(doctrine.id)} key={doctrine.id}>
                <kbd>{index + 1}</kbd><Icon weight={selected ? "fill" : "duotone"} />
                <span><small>{doctrine.callSign}</small><b>{doctrine.name}</b><em>{doctrine.description}</em></span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="fronts-list" aria-label="방어선 선택">
        {(stages || []).map((stage) => {
          const unlocked = unlockedIds.includes(stage.id);
          const completed = completedIds.includes(stage.id);
          const record = campaign?.defenseStageRecords?.[stage.id];
          const loot = completed ? stage.rewards.repeatClear : stage.rewards.firstClear;
          return (
            <button type="button" className={`defense-stage-card${unlocked ? "" : " is-locked"}${completed ? " is-cleared" : ""}`} style={{ "--defense-stage-art": `url("${stage.previewPath}")` }} aria-label={`${stage.name}, ${unlocked ? completed ? "방어 완료" : "출격 가능" : "잠김"}`} disabled={!unlocked} onClick={() => onSelect(stage.id, selectedDoctrineId)} key={stage.id}>
              <span className="front-art" aria-hidden="true" />
              <span className="defense-stage-card-top">0{stage.order} <span>{stage.missionTag}</span></span>
              <span className="front-title">
                <b>{stage.name}</b>
                <span>{stage.subtitle}</span>
              </span>
              <span className="front-stats">
                <span>웨이브 <b>{stage.waveCounts.length}</b></span>
                <span>내구 <b data-boost={!!doctrine.baseHp}>{stage.baseHp+(doctrine.baseHp||0)}</b></span>
                <span>자원 <b data-boost={!!doctrine.startingCredits}>{stage.startingCredits+(doctrine.startingCredits||0)}</b></span>
              </span>
              <span className="front-risk"><span>{stage.threat} · </span>{stage.mutator}</span>
              <span className="front-prizes">연구 {loot.researchData} · 부품 {loot.equipmentParts} · 코어 {loot.augmentationCores}</span>
              <span className="front-status">{!unlocked ? <><Lock weight="fill"/>앞선 방어선부터 지키세요</> :
                <>{completed ? <><CheckCircle weight="fill"/>{record?.clears || 1}회 방어 · 재출격</> : '방어 작전 시작'}<ArrowRight weight="bold" /></>}</span>
            </button>
          );
        })}
      </section>
    </main>
  );
}

// Desktop examples include cursor callouts and keyboard-specific directions.
// The touch guide reuses the same ability data and replaces only input hints.
const TOUCH_GUIDE_COPY = {
  starterMovement: {
    summary: "빈 곳에 엄지를 대고 이동할 방향으로 끌어 보세요.",
    details: ["가까운 적을 자동으로 조준하고 공격합니다."],
    timing: "적을 한쪽으로 몰면서 크게 원을 그리세요.",
    callouts: [{ label: "이동 방향", x: 35, y: 63 }, { label: "자동 조준", x: 65, y: 34 }],
  },
  starterSurvival: {
    summary: "이동하면서 반대쪽 엄지로 대시를 누르세요.",
    details: ["맞기 직전에 대시하면 재사용 대기시간이 0.8초 줄어듭니다."],
    timing: "공명 100%에서 대시하면 주변 탄환이 사라지고 6초간 공격 피해가 30% 늘어납니다.",
    quote: "대시할 때도 이동하던 손은 떼지 마. 그래야 원하는 쪽으로 빠져나갈 수 있어.",
  },
  empPulse: { summary: "적이 모이면 EMP 펄스를 누르세요. 범위 안의 기계가 잠시 멈춥니다.", timing: "저격수와 자폭 드론이 동시에 접근할 때 사용하세요." },
  aegisWard: { summary: "공격이 닿기 전에 방벽 전개를 누르세요. 방벽이 5초간 이지스를 보호합니다." },
  stratosRun: { summary: "적이 줄지어 다가올 때 항공 지원을 누르세요. 세 편대가 나란히 사격합니다.", timing: "적 대열 끝으로 이동해 한 번에 많은 적을 맞히세요." },
  helixTempest: { summary: "포위되면 섬멸 모드를 누르세요. 랜스 네 자루가 3.2초 동안 주변을 휩씁니다." },
  spectralSwordArray: { summary: "환검진을 누르면 여러 자루의 환검이 주변을 즉시 베어 냅니다." },
  phantomRend: { summary: "유령 참격을 누르면 조준한 적을 향해 파고들며 경로의 적을 관통합니다.", timing: "목표 뒤편이 안전한지 확인하고 누르세요." },
  imperialSwordDomain: { timing: "적 무리가 가까이 모였을 때 천검 영역으로 정리하세요." },
  heavenfallExecution: { timing: "적들이 모인 곳이나 코어가 열린 보스 곁에서 천검 낙하를 누르세요." },
};

export function AbilityGuideScreen({ assets, npc, guideType = "rifle", onComplete, onBack }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [rheaReactionIndex, setRheaReactionIndex] = useState(-1);
  const guideEntries = guideType === "sword" ? SWORD_ABILITY_GUIDE : guideType === "starter" ? STARTER_BRIEFING_GUIDE : MANUAL_ABILITY_GUIDE;
  const touch = typeof window !== "undefined" && detectMobileRuntime(window).autoAim;
  const selected = guideEntries[activeIndex];
  const ability = touch ? { ...selected, ...TOUCH_GUIDE_COPY[selected.id] } : selected;
  const ActiveIcon = ABILITY_ICON[ability.icon] || Crosshair;
  const portrait = assetSource(assets?.controlOfficer);
  const background = assetSource(assets?.homeBase);
  const example = assetSource(assets?.[ability.exampleAssetKey]);
  const final = activeIndex === guideEntries.length - 1;
  const rheaDialogue = npc?.portraitDialogue?.length ? npc.portraitDialogue : npc?.dialogue || [];
  const rheaGuideLine = rheaReactionIndex >= 0 && rheaDialogue.length
    ? localizeWorldText(rheaDialogue[rheaReactionIndex % rheaDialogue.length])
    : ability.quote;

  const advanceGuide = useCallback(() => {
    if (final) onComplete?.();
    else setActiveIndex((index) => Math.min(guideEntries.length - 1, index + 1));
  }, [final, guideEntries.length, onComplete]);

  useEffect(() => {
    const handleGuideKey = (event) => {
      if (event.repeat) return;
      if (event.code === "Escape" && onBack) {
        event.preventDefault();
        onBack();
        return;
      }
      if (event.code === "ArrowLeft") {
        event.preventDefault();
        setActiveIndex((index) => Math.max(0, index - 1));
        return;
      }
      if (event.code !== "Space" && event.code !== "Enter" && event.code !== "ArrowRight") return;
      event.preventDefault();
      advanceGuide();
    };
    window.addEventListener("keydown", handleGuideKey);
    return () => window.removeEventListener("keydown", handleGuideKey);
  }, [advanceGuide, onBack]);

  return (
    <main className={`campaign-shell ability-guide-screen${guideType === "sword" ? " is-sword-guide" : guideType === "starter" ? " is-starter-guide" : ""}`}>
      {background && <img className="campaign-background" src={background} alt="헤이븐-09 전술 관제실" />}
      <div className="ability-guide-shade" aria-hidden="true" />
      <aside className="ability-guide-rhea" aria-label="전술 관제관 레아">
        <button type="button" className="npc-illustration-button" onClick={() => setRheaReactionIndex((index) => nextDialogueIndex(index, rheaDialogue))} aria-label="전술 관제관 레아와 대화">
          {portrait && <NpcPortraitImage source={portrait} npcId="rhea" alt="전술 관제관 레아" />}
        </button>
        <div><small>전술 관제 · 레아</small><strong role="status">“{rheaGuideLine}”</strong></div>
      </aside>

      <section className="ability-guide-console" aria-labelledby="ability-guide-title">
        <header>
          <div>
            <small>{guideType === "sword" ? "신규 장비 해금 · 공명 검술 실전 교본" : guideType === "starter" ? (onBack ? "기본 조작 복습" : "첫 출격 · 필수 조작 2단계") : "헤이븐-09 · 실제 전투 화면으로 배우기"}</small>
            <h1 id="ability-guide-title">{touch
              ? (guideType === "sword" ? "빔 소드 전용 검술" : guideType === "starter" ? "두 손으로 익히는 전투 조작" : "전술 스킬 사용법")
              : (guideType === "sword" ? "빔 소드 전용 Q · E · F · R" : guideType === "starter" ? "이동과 대시부터 익혀 보세요" : "Q · E · F · R, 이것만 기억하세요")}</h1>
          </div>
          {onBack && <button type="button" className="campaign-back" onClick={onBack}><ArrowLeft weight="bold" /> 기지로</button>}
        </header>

        {touch ? <div className="touch-guide-tip">
          {guideType === "starter" ? "기본 공격은 자동 · 이동과 대시는 직접" : "아래 스킬을 눌러 사용법을 확인하세요."}
        </div> : <div className="ability-circuit-separation" role="note" aria-label="자동 스킬과 수동 스킬의 차이">
          <span><i>{guideType === "sword" ? "기본" : "자동"}</i><b>{guideType === "sword" ? "자동 근접 베기" : guideType === "starter" ? "기본 공격" : "레벨업 기술"}</b><em>{guideType === "sword" ? "주변 적 자동 공격" : guideType === "starter" ? "포인터 방향 자동 발사" : "자동 발동"}</em></span>
          <span className="is-manual"><i>직접</i><b>{guideType === "starter" ? "이동 · 대시" : "Q · E · F · R"}</b><em>{guideType === "sword" ? "빔 소드 전용 검술" : guideType === "starter" ? "스킬은 전투 중 안내" : "직접 사용 · 레벨업 기술과 별도"}</em></span>
        </div>}

        <nav className="ability-guide-tabs" aria-label={guideType === "starter" ? "조작 안내" : "전술 스킬 선택"}>
          {guideEntries.map((entry, index) => {
            const Icon = ABILITY_ICON[entry.icon] || Crosshair;
            return (
              <button
                type="button"
                className={index === activeIndex ? "is-active" : ""}
                aria-pressed={index === activeIndex}
                onClick={() => setActiveIndex(index)}
                key={entry.id}
              >
                {!touch && <kbd>{entry.key}</kbd>}<AbilityIcon abilityId={entry.id} fallback={Icon} /><span><b>{entry.koreanName}</b><small>{entry.cooldownLabel || `${entry.cooldown}초`}</small></span>
              </button>
            );
          })}
        </nav>

        <div className={`ability-guide-detail ability-${ability.id}`} key={ability.id} aria-live="polite">
          <figure className="ability-guide-example">
            {example ? <img src={example} alt={ability.exampleAlt} /> : guideType === "sword" ? (
              <div className={`ability-guide-sword-demo is-${ability.id}`} aria-label={`${ability.koreanName} 검술 범위 예시`}>
                <span className="sword-demo-core"><Sword weight="fill" /></span>
                <i /><i /><i /><i />
                <strong>{!touch && <kbd>{ability.key}</kbd>}{ability.koreanName}</strong>
              </div>
            ) : <div className="ability-guide-example-missing">전투 예시 불러오는 중</div>}
            <span className="ability-guide-live-badge">{guideType === "sword" ? "검술 범위 예시" : "실제 전투 화면"}</span>
            {(!touch || guideType === "starter") && ability.callouts.map((callout) => (
              <span className="ability-example-callout" style={{ left: `${callout.x}%`, top: `${callout.y}%` }} key={callout.label}>
                <i />{callout.label}
              </span>
            ))}
          </figure>
          <article className="ability-guide-copy">
            <header>
              <div className="ability-guide-emblem"><AbilityIcon abilityId={ability.id} fallback={ActiveIcon} />{!touch && <kbd>{ability.key}</kbd>}</div>
              <div><small>{ABILITY_CATEGORY_KO[ability.category] || ability.category} · {ability.cooldownLabel || `${ability.cooldown}초`}</small><h2>{ability.koreanName}</h2><span>{ability.name}</span></div>
            </header>
            <p>{ability.summary}</p>
            <ul>{ability.details.map((detail) => <li key={detail}>{detail}</li>)}</ul>
            <div className="ability-guide-timing"><small>활용 팁</small><strong>{ability.timing}</strong></div>
          </article>
        </div>

        <footer className="ability-guide-actions">
          <span><i style={{ width: `${(activeIndex + 1) / guideEntries.length * 100}%` }} /></span>
          <small>{activeIndex + 1} / {guideEntries.length}</small>
          <button type="button" disabled={activeIndex === 0} onClick={() => setActiveIndex((index) => Math.max(0, index - 1))}><ArrowLeft weight="bold" /> 이전</button>
          <button type="button" className="ability-guide-next" onClick={advanceGuide}>
            {final ? guideType === "sword" ? "교본 닫기" : onBack ? "기지로" : guideType === "starter" ? "출격하기" : "브리핑 완료 · 출격" : guideType === "starter" ? "다음 조작" : "다음 스킬"}<ArrowRight weight="bold" />
          </button>
        </footer>
      </section>
    </main>
  );
}

function FormationPortrait({ character, assets }) {
  const key = character.portraitAssetKey === "player" ? "playerPortrait" : character.portraitAssetKey;
  const portrait = assetSource(assets?.[key]);
  return <>
    {portrait && <img src={portrait} alt="" />}
    <span><small>{character.role}</small><strong>{character.koreanName}</strong><em>{character.name}</em></span>
  </>;
}

export function RegionSelectScreen({ initialRegionId, regions, clusters = [], campaign, assets, weapons = [], equippedWeaponId = "pulse-rifle", characters = [], selectedCharacterId = "aegis", onCharacterChange, onSelect, onBack }) {
  const regionRailRef = useRef(null);
  const sortieDialogRef = useRef(null);
  const loadoutRef = useRef(null);
  const [atLoadout, setAtLoadout] = useState(false);
  const loadoutStart = layout => loadoutRef.current.getBoundingClientRect().top - layout.getBoundingClientRect().top + layout.scrollTop;
  const jumpToSection = () => {
    const layout = loadoutRef.current?.parentElement;
    if (!layout) return;
    layout.scrollTo({
      top: atLoadout ? 0 : loadoutStart(layout),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  };
  const [touch, setTouch] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  useEffect(() => {
    const input = window.matchMedia('(pointer: coarse)');
    const update = () => setTouch(input.matches);
    input.addEventListener('change', update);
    return () => input.removeEventListener('change', update);
  }, []);
  const background = assetSource(assets?.regionMap);
  const unlocked = new Set(campaign?.unlockedRegionIds || ["wrong-engine-core"]);
  const completed = new Set(campaign?.completedRegionIds || []);
  const storyFlags = new Set(campaign?.storyFlags || []);
  const directRegion = unlocked.has(initialRegionId) ? initialRegionId : null;
  const [selectedClusterId, setSelectedClusterId] = useState(() => directRegion ? clusters.find(c => c.regionIds.includes(directRegion))?.id || null : null);
  const [selectedRegionId, setSelectedRegionId] = useState(directRegion);
  const [hoveredRegionId, setHoveredRegionId] = useState(null);
  const [regionRailIndex, setRegionRailIndex] = useState(0);
  const availableCharacters = useMemo(
    () => (characters || []).filter((character) => character?.unlocked !== false),
    [characters],
  );
  const selectedCluster = useMemo(
    () => (clusters || []).find((cluster) => cluster.id === selectedClusterId) || null,
    [clusters, selectedClusterId],
  );
  const clusterRegions = useMemo(
    () => selectedCluster ? (regions || []).filter((region) => selectedCluster.regionIds.includes(region.id)) : [],
    [regions, selectedCluster],
  );
  const previewRegionId = selectedRegionId || hoveredRegionId;
  const previewRegion = useMemo(
    () => (regions || []).find((region) => region.id === previewRegionId) || null,
    [previewRegionId, regions],
  );
  const selectedRegion = useMemo(
    () => (regions || []).find((region) => region.id === selectedRegionId) || null,
    [selectedRegionId, regions],
  );
  const [partyIds, setPartyIds] = useState(() => defaultSortieParty(selectedCharacterId, availableCharacters.map(character => character.id)));
  const selectedParty = partyIds.filter(id => availableCharacters.some(character => character.id === id)).slice(0, 2);
  const selectedCharacter = availableCharacters.find(character => character.id === selectedParty[0]) || null;
  const reserve = availableCharacters.find(character => character.id === selectedParty[1]);
  useEffect(() => { setAtLoadout(false); }, [selectedRegionId]);
  const togglePartyMember = (id) => {
    const removing = selectedParty.includes(id);
    if (removing && selectedParty.length === 1) return;
    if (!removing && !touch && selectedParty.length >= 2) return;
    const next = removing ? selectedParty.filter(member => member !== id) : [...selectedParty.slice(0,1), id];
    setPartyIds(next);
    if (next[0] && next[0] !== selectedParty[0]) onCharacterChange?.(next[0]);
  };
  const makeLead = (id) => {
    setPartyIds([id, ...selectedParty.filter(member => member !== id)]);
    onCharacterChange?.(id);
  };
  const equippedWeapon = weapons.find((weapon) => weapon.id === equippedWeaponId) || null;
  const equippedWeaponUnlocked = Boolean(equippedWeapon && (!equippedWeapon.unlockRegionId || completed.has(equippedWeapon.unlockRegionId)));
  const formationConfirmed = Boolean(selectedCharacter && equippedWeaponUnlocked);
  const repeatOperation = Boolean(selectedRegion && completed.has(selectedRegion.id));
  const briefing = selectedRegion ? SORTIE_BRIEFINGS[selectedRegion.id] : null;
  useDialogFocusTrap(sortieDialogRef, Boolean(selectedRegion));

  useEffect(() => {
    setRegionRailIndex(0);
  }, [selectedClusterId]);

  const moveRegionRail = useCallback((delta) => {
    const nextIndex = Math.max(0, Math.min(clusterRegions.length - 1, regionRailIndex + delta));
    setRegionRailIndex(nextIndex);
    scrollRailTo(regionRailRef, nextIndex);
  }, [clusterRegions.length, regionRailIndex]);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (selectedRegionId) {
        setSelectedRegionId(null);
        return;
      }
      if (selectedClusterId) {
        setSelectedClusterId(null);
        setHoveredRegionId(null);
        return;
      }
      onBack?.();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onBack, selectedClusterId, selectedRegionId]);

  const previewSource = selectedCluster
    ? (previewRegion?.assets?.dom?.thumbnail?.path || selectedCluster.previewPath)
    : null;
  const canEnterCluster = (cluster) => {
    if (!cluster || cluster.comingSoon) return false;
    if (!(cluster.prerequisiteRegionIds || []).every((regionId) => completed.has(regionId))) return false;
    return !cluster.briefingFlag || storyFlags.has(cluster.briefingFlag);
  };
  const nextRoute = regions.find(region => !completed.has(region.id) && unlocked.has(region.id)
    && clusters.some(cluster => cluster.regionIds.includes(region.id) && canEnterCluster(cluster)));
  const openNext = () => {
    if (!nextRoute) return;
    setSelectedClusterId(nextRoute.clusterId);
    setSelectedRegionId(nextRoute.id);
  };
  const released = regions.filter(region => completed.has(region.id)).length;
  return (
    <main id="nightjar-atlas" className={`campaign-shell region-select-screen${selectedRegion ? " has-selection" : ""}${selectedCluster ? " has-cluster" : " is-cluster-map"}`}>
      {background && <img className="campaign-background" src={background} alt="나이트자 비행선의 권역 전술 지도" />}
      {previewSource && (
        <img
          className={`region-focus-background region-focus-${previewRegion?.id}${selectedRegion ? " is-selected" : ""}`}
          src={previewSource}
          alt=""
          aria-hidden="true"
          key={previewRegion?.id || selectedCluster?.id}
        />
      )}
      <div className="region-map-shade" aria-hidden="true" />
      <header className="region-select-heading" inert={Boolean(selectedRegion)} aria-hidden={Boolean(selectedRegion)}>
        <div className="region-heading-navigation">
          <button type="button" className="campaign-back" data-ui-sound="uiClose" onClick={selectedCluster ? () => {setSelectedClusterId(null);setHoveredRegionId(null);} : onBack}><ArrowLeft weight="bold" /> {selectedCluster ? "권역 지도" : "기지"} <kbd>ESC</kbd></button>
          <small>{selectedCluster ? selectedCluster.rangeLabel : "NIGHTJAR  /  09"}</small>
        </div>
        <h1>{selectedCluster ? <>{selectedCluster.koreanName}<span> · 구역 선택</span></> : "작전 권역 선택"}</h1>
        <p>{selectedCluster ? selectedCluster.name : "OPERATION MAP"}</p>
      </header>
      {selectedCluster && !selectedRegion && (
        <div className="region-mobile-swipe-hint" role="status" aria-hidden={Boolean(selectedRegion)}>
          <ArrowLeft weight="bold" /><span>좌우로 밀어 출격 구역 선택</span><ArrowRight weight="bold" />
        </div>
      )}
      {!selectedCluster ? (
        <section className="region-world-map" aria-label="작전 권역 지도" inert={Boolean(selectedRegion)} aria-hidden={Boolean(selectedRegion)}>
          {(clusters || []).map((cluster) => {
            const available = canEnterCluster(cluster);
            const clearedCount = cluster.regionIds.filter((regionId) => completed.has(regionId)).length;
            const milestoneReady = !cluster.comingSoon
              && (cluster.prerequisiteRegionIds || []).every((regionId) => completed.has(regionId))
              && cluster.briefingFlag
              && !storyFlags.has(cluster.briefingFlag);
            return (
              <button
                type="button"
                className={`region-map-hotspot cluster-${cluster.id}${available ? " is-available" : " is-locked"}${milestoneReady ? " needs-briefing" : ""}`}
                data-next={cluster.regionIds.includes(nextRoute?.id)}
                style={{ "--map-x": `${cluster.mapPosition?.x ?? 50}%`, "--map-y": `${cluster.mapPosition?.y ?? 50}%`, "--chart-region": `url("${cluster.previewPath}")` }}
                disabled={!available}
                onClick={() => { setSelectedClusterId(cluster.id); setSelectedRegionId(null); }}
                key={cluster.id}
              >
                <i aria-hidden="true"><i /></i>
                <span>{cluster.rangeLabel}</span>
                <strong>{cluster.koreanName}<em>{cluster.name}</em></strong>
                <small>{cluster.comingSoon ? "항로 분석 중" : milestoneReady ? "신규 항로 브리핑 필요" : available ? `${clearedCount} / ${cluster.regionIds.length} 해방` : `${clusters[cluster.order-2]?.koreanName || "선행 권역"} 해방 필요`}</small>
                {available ? <ArrowRight weight="bold" /> : <Lock weight="fill" />}
              </button>
            );
          })}
        </section>
      ) : (
      <section
        className="region-card-grid"
        aria-label={`${selectedCluster.koreanName} 출격 구역`}
        ref={regionRailRef}
        onScroll={(event) => setRegionRailIndex(getRailIndex(event.currentTarget))}
        inert={Boolean(selectedRegion)}
        aria-hidden={Boolean(selectedRegion)}
      >
        {clusterRegions.map((region) => {
          const isUnlocked = unlocked.has(region.id);
          const missing = !isUnlocked && regions.find(candidate =>
            region.prerequisiteRegionIds?.includes(candidate.id) && !completed.has(candidate.id));
          const isCompleted = completed.has(region.id);
          return (
            <button
              type="button"
              className={`region-card region-${region.order}${isCompleted ? " is-completed" : ""}${isUnlocked ? "" : " is-locked"}`}
              data-next={region.id === nextRoute?.id}
              disabled={!isUnlocked}
              aria-pressed={selectedRegionId === region.id}
              onMouseEnter={() => isUnlocked && setHoveredRegionId(region.id)}
              onMouseLeave={() => setHoveredRegionId(null)}
              onFocus={() => isUnlocked && setHoveredRegionId(region.id)}
              onBlur={() => setHoveredRegionId(null)}
              onClick={() => setSelectedRegionId(region.id)}
              key={region.id}
            >
              <img className="chart-scene" alt="" src={region.assets.dom.thumbnail.path} decoding="async" />
              <span className="chart-index">{String(region.order).padStart(2, "0")}</span>
              <strong className="region-mixed-name"><span>{region.koreanName || region.name}</span><em>{region.name}</em></strong>
              <p>{localizeWorldText(region.summary)}</p>
              <small>보스 · {(BOSS_DISPLAY[region.bossName] || region.bossName).split(" · ")[0]}</small>
              <b className={`region-card-status${!isUnlocked ? " is-locked" : isCompleted ? " is-completed" : " is-ready"}`}>{!isUnlocked ? <><Lock weight="fill" /> {missing ? String(missing.order).padStart(2,"0") + "구역 해방 필요" : "선행 작전 필요"}</> : isCompleted ? <><CheckCircle weight="fill" /> 해방 완료 · 재출격</> : <><MapTrifold weight="fill" /> 작전 정보 보기</>}{isUnlocked && <ArrowRight weight="bold" />}</b>
            </button>
          );
        })}
      </section>
      )}
      {!selectedCluster && (
        <footer className="chart-log">
          <div className="chart-progress">해방 구역 <strong>{released} / {regions.length}</strong>
            <span aria-hidden="true">{regions.map(region => <i key={region.id} data-done={completed.has(region.id)} data-next={nextRoute?.id === region.id} />)}</span>
          </div>
          {nextRoute && <button type="button" className="chart-next" onClick={openNext}>
            <AirplaneTilt weight="fill"/><span><small>다음 작전 · {String(nextRoute.order).padStart(2,"0")}</small>
            <strong>{nextRoute.koreanName}</strong></span><ArrowRight weight="bold"/>
          </button>}
        </footer>
      )}
      {selectedCluster && !selectedRegion && (
        <CarouselPosition
          className="region-card-position"
          label="출격 구역"
          index={regionRailIndex}
          count={clusterRegions.length}
          onPrevious={() => moveRegionRail(-1)}
          onNext={() => moveRegionRail(1)}
        />
      )}
      {selectedRegion && (
        <section id="formation" className={`region-sortie-dialog${repeatOperation ? " is-repeat-operation" : ""}`} role="dialog" aria-modal="true" aria-labelledby="region-sortie-title" ref={sortieDialogRef} tabIndex={-1}>
          <header className="region-sortie-command-header">
            <button type="button" className="region-sortie-close" data-ui-sound="uiClose" onClick={() => setSelectedRegionId(null)} aria-label="작전 상세 닫기">
              <ArrowLeft weight="bold" /> 구역 목록 <kbd>ESC</kbd>
            </button>
            <div className="region-sortie-kicker"><span>{selectedRegion.chapterLabel}</span><i>{completed.has(selectedRegion.id) ? "해방 완료" : "첫 공략"}</i></div>
          </header>
          <div className="region-sortie-layout" onScroll={event => {
            const layout = event.currentTarget;
            const start = Math.min(loadoutStart(layout), layout.scrollHeight - layout.clientHeight);
            setAtLoadout(start > 0 && layout.scrollTop >= start - 3);
          }}>
            <section className="region-sortie-briefing">
              <h2 className="region-mixed-name" id="region-sortie-title" style={{"--briefing-art": `url("${selectedRegion.assets.dom.thumbnail.path}")`}}><span>{selectedRegion.koreanName || selectedRegion.name}</span><em>{selectedRegion.name}</em></h2>
              <p>{localizeWorldText(selectedRegion.description)}</p>
              <p className="sortie-clear-route">{selectedRegion.missionKind
                ? selectedRegion.objective
                : <>적 {selectedRegion.enemyBudget}기 · 중간 보스 {selectedRegion.midBoss.koreanName} → 최종 보스</>}</p>
              {yunaLinkLevel(campaign?.echoRecord) > 0 && <div className="deck-link"><Broadcast weight="bold"/><span>유나의 소나 펄스 Lv.{yunaLinkLevel(campaign.echoRecord)} · 공명 대시 직후 주변 적 공격 · 내구도 {2 + yunaLinkLevel(campaign.echoRecord)}% 회복</span></div>}
              <details className="region-sortie-repeat-intel">
                <summary>적과 보스 공략 보기</summary>
                <div className="sortie-boss-preview">
                  <span className="sortie-boss-image" role="img" aria-label={`${BOSS_DISPLAY[selectedRegion.bossName] || selectedRegion.bossName} 전투 모습`}
                    style={{backgroundImage: `url(${selectedRegion.missionKind ? selectedRegion.assets.dom.bossPortrait.path : `./assets/overload/quality-v3/performance/${selectedRegion.id}-boss.png`})`, backgroundSize: selectedRegion.missionKind ? '300% 100%' : `${selectedRegion.order >= 4 ? 800 : 600}% 400%`}} />
                  <div><small>최종 보스</small><strong>{(BOSS_DISPLAY[selectedRegion.bossName] || selectedRegion.bossName).split(" · ")[0]}</strong><p>보스전은 별도 전장에서 진행됩니다. 출격 전에 공격 패턴과 대처법을 확인하세요.</p></div>
                </div>
                <dl className="region-sortie-intel">
                  {selectedRegion.threatProfile && <div>
                    <dt>{localizeWorldText(selectedRegion.threatProfile.label)}</dt>
                    <dd>{localizeThreatText(selectedRegion.threatProfile.composition)} · {localizeThreatText(selectedRegion.threatProfile.bossSignatures)}</dd>
                  </div>}
                  <div><dt>주로 만나는 적</dt><dd>{briefing?.enemies}</dd></div>
                  <div><dt>지형 활용</dt><dd>{TERRAIN_TACTICS[selectedRegion.id]?.hint}</dd></div>
                  <div><dt>중간 보스 · {selectedRegion.midBoss.koreanName}</dt><dd>보스가 공격을 준비할 때 궁극기를 맞히면 차단 게이지가 65% 더 찹니다. 공격을 차단하면 2초간 주는 피해가 두 배로 늘어납니다.</dd></div>
                  <div><dt>보스의 위험한 공격</dt><dd>{briefing?.danger}</dd></div>
                  <div><dt>이렇게 대응하세요</dt><dd>{briefing?.tip}</dd></div>
                </dl>
              </details>
              <div className="region-sortie-rewards">
                <div className="reward-tier is-first-clear">
                  <small><Sparkle weight="fill" /> {repeatOperation ? "최초 클리어 보상 (획득 완료)" : "최초 클리어 보상"}</small>
                  <div className="reward-chips">
                    <span>연구 +{selectedRegion.victoryRewards?.firstClear?.researchData || 0}</span>
                    <span>부품 +{selectedRegion.victoryRewards?.firstClear?.equipmentParts || 0}</span>
                    <span>코어 +{selectedRegion.victoryRewards?.firstClear?.augmentationCores || 0}</span>
                  </div>
                </div>
                {repeatOperation && selectedRegion.victoryRewards?.repeatClear && (
                  <div className="reward-tier is-repeat-clear">
                    <small><ArrowCounterClockwise weight="bold" /> 재도전 성공 보상</small>
                    <div className="reward-chips">
                      <span>연구 +{selectedRegion.victoryRewards.repeatClear.researchData || 0}</span>
                      <span>부품 +{selectedRegion.victoryRewards.repeatClear.equipmentParts || 0}</span>
                      <span>코어 +{selectedRegion.victoryRewards.repeatClear.augmentationCores || 0}</span>
                    </div>
                  </div>
                )}
              </div>
            </section>
            <section className="sortie-character-loadout" ref={loadoutRef} aria-labelledby="sortie-character-title">
              <header>
                <div><small>출격 편성 · {selectedParty.length} / 2명</small><h3 id="sortie-character-title">함께 출격할 전투원</h3></div>
                <span>{selectedParty.length > 1 ? "스킬 사용 후 3초 안에 교대하면 5초간 동료가 지원합니다." : "최대 2명 편성 · 둘이 출격하면 전투 중에 교대할 수 있습니다."}</span>
              </header>
              <div className="sortie-party-order" aria-label="출격 순서" aria-live="polite">
                {selectedParty.map((id, index) => <button key={id} type="button" aria-pressed={index === 0} onClick={() => makeLead(id)}>
                  {index === 0 ? '선봉' : '교대'} · {availableCharacters.find(character => character.id === id)?.koreanName}
                  {index > 0 && <small>선봉으로 변경</small>}
                </button>)}
              </div>
              <div className="sortie-character-options">
                {availableCharacters.map((character) => {
                  const selected = selectedParty.includes(character.id);
                  return (
                    <button
                      type="button"
                      className={`sortie-character-card is-${character.accent}${selected ? " is-selected" : ""}`}
                      aria-pressed={selected}
                      data-ui-sound={selected ? "click" : "uiConfirm"}
                      disabled={!touch && !selected && selectedParty.length >= 2}
                      title={character.description}
                      onClick={() => togglePartyMember(character.id)}
                      key={character.id}
                    >
                      <FormationPortrait character={character} assets={assets} />
                      {touch && !selected && <mark className="reserve-change"><Plus weight="bold"/>{selectedParty.length > 1 ? "교대원 변경" : "교대원 추가"}</mark>}
                      {selected && <mark><CheckCircle weight="fill" /> {selectedParty[0] === character.id ? "선봉" : "교대"} · {selectedParty.length > 1 ? "눌러서 제외" : "선택됨"}</mark>}
                    </button>
                  );
                })}
                {characters.filter(c => c.unlocked === false).map(character => (
                  <div className="sortie-character-card is-locked" key={character.id} title={character.unlockDescription}>
                    <FormationPortrait character={character} assets={assets} />
                    <mark className="formation-lock"><Lock weight="fill"/> {character.id === "yuna" ? "잔향 구조전 완수" : character.unlockRegionName + " 해방"}</mark>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <footer className="region-sortie-command-footer">
            <button type="button" className="sortie-jump" onClick={jumpToSection}>
              {atLoadout ? <><MapTrifold weight="duotone"/>작전 정보</> : <><User weight="duotone"/>편성 변경</>}
            </button>
            <span className={formationConfirmed ? "is-confirmed" : "is-pending"}>{formationConfirmed ? <CheckCircle weight="fill" /> : <Crosshair weight="bold" />} {formationConfirmed ? "현재 편성으로 즉시 출격할 수 있습니다." : "함께 출격할 전투원을 선택하세요."}</span>
            <button type="button" className="region-sortie-launch command-ui-button" data-ui-sound={formationConfirmed ? "uiConfirm" : "denied"} disabled={!formationConfirmed} onClick={() => formationConfirmed && onSelect(selectedRegion.id, selectedParty)}>
              <AirplaneTilt weight="fill" /><span><small>{selectedCharacter?.koreanName || "이지스"} 선봉{touch && reserve && " · "+reserve.koreanName+" 교대"}</small><strong>{formationConfirmed ? (repeatOperation ? "즉시 재출격" : "이 편성으로 출격") : "편성 확인 필요"}</strong></span><ArrowRight weight="bold" />
            </button>
          </footer>
        </section>
      )}
    </main>
  );
}

// Loading shares the suspended arena's lifetime. A cached, ready battle
// can start immediately, even if the destination poster fails to decode.
export function SortieCinematicScreen({ region, party = [], combatLoadProgress = 0, repeatSortie = false }) {
  const progress = Math.round(Math.max(0, Math.min(1, Number(combatLoadProgress) || 0)) * 100);
  const name = region?.koreanName || region?.name || "작전 구역";
  return (
    <main className="sortie-cinematic" id="route-transfer" aria-label={`${name} 출격 준비`}>
      <img src={region?.assets?.dom?.thumbnail?.path} alt="" />
      <section>
        <small><AirplaneTilt weight="fill" /> {repeatSortie ? "재출격" : "출격"}  /  SECTOR {String(region?.order ?? 1).padStart(2, "0")}</small>
        <h1>{name}</h1>
        <p>{party.map((character,index) => <span key={character.id}>{index ? "교대" : "선봉"} <b>{character.koreanName}</b></span>)}</p>
        <div role="progressbar" aria-label="전장 불러오는 중" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
          <i style={{width:progress + "%"}} />
        </div>
        <footer>전장 불러오는 중 <b>{progress}%</b></footer>
      </section>
    </main>
  );
}

export function ReturnCinematicScreen({ region, backgroundSource, onComplete }) {
  const completedRef = useRef(false);
  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete?.();
  }, [onComplete]);

  useEffect(() => {
    completedRef.current = false;
    // The destination surface is already warmed before this lightweight
    // handoff screen opens, so do not hold the player behind a fake load.
    const timer = window.setTimeout(finish, 1000);
    const handleKey = (event) => {
      if (event.repeat) return;
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") finish();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", handleKey);
    };
  }, [finish, region?.id]);

  return (
    <main className="return-cinematic" aria-label={`${region?.koreanName || "작전 구역"}에서 헤이븐-09로 귀환`}>
      <img className="return-cinematic-background" src={assetSource(backgroundSource)} alt="나이트자 비행선이 헤이븐-09 격납고로 귀환하는 모습" />
      <div className="return-cinematic-speed" aria-hidden="true" />
      <section className="return-cinematic-copy">
        <small>MISSION COMPLETE // NIGHTJAR RTB</small>
        <h1>작전 완료</h1>
        <strong>{region?.koreanName || region?.name}에서 귀환 중</strong>
        <span><AirplaneTilt weight="fill" /> 헤이븐-09 귀환 항로 확보</span>
      </section>
      <button type="button" className="return-cinematic-skip" onClick={finish}>귀환 연출 건너뛰기 <kbd>ESC</kbd></button>
    </main>
  );
}
