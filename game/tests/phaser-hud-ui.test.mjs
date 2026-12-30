import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("Phaser combat dock gives HP visual priority and exposes only the five manual input slots", async () => {
  const [app, styles, tacticalStyles] = await Promise.all([
    Promise.all([readFile(new URL("src/App.jsx", root), "utf8"), readFile(new URL("src/ui/combat/ExpeditionCombatDock.jsx", root), "utf8")]).then(parts => parts.join("\n")),
    readFile(new URL("src/styles.css", root), "utf8"),
    readFile(new URL("src/styles/tactical-os.css", root), "utf8"),
  ]);

  for (const slot of [
    ['id: "dash", key: "SPACE"', "dash"],
    ['id: "empPulse", key: "Q"', "empPulse"],
    ['id: "aegisWard", key: "E"', "aegisWard"],
    ['id: "stratosRun", key: "F"', "stratosRun"],
    ['id: "helixTempest", key: "R"', "helixTempest"],
  ]) {
    assert.ok(app.includes(slot[0]), `${slot[1]} slot should keep its visible keyboard binding`);
  }
  const slotStart = app.indexOf("const COMBAT_DOCK_SLOTS");
  const slotEnd = app.indexOf("function resolveCombatDockSlot", slotStart);
  const slotContract = app.slice(slotStart, slotEnd);
  assert.match(slotContract, /label: "방벽 전개"/);
  assert.match(slotContract, /label: "항공 지원"/);
  assert.match(slotContract, /label: "섬멸 모드"/);
  assert.doesNotMatch(slotContract, /squadRecall|chain|nova|airstrike/);
  assert.doesNotMatch(app, /4-FRONT RECALL|touchRecall|\.recall\(\)/);

  assert.match(app, /function resolveCombatDockSlot\(hud, slot\)/);
  assert.match(app, /const locked = !hasAbility \|\| Boolean\(ability\.locked\) \|\| rank <= 0/);
  assert.match(app, /const targetAvailable = ability\?\.available !== false/);
  assert.match(app, /cooldownPresentation\(\{ remaining, cooldownMax, locked, blocked, available: targetAvailable/);
  assert.match(app, /ability\?\.remaining \?\? ability\?\.cooldownRemaining \?\? ability\?\.cooldown/);
  assert.match(app, /function ExpeditionCombatDock\(\{ hud, compact = false, onDash, onTag, onActivateAbility, tutorialAbilityId = null, onTutorialTarget \}\)/);
  assert.match(app, /className="vital-bar"[\s\S]*aria-valuenow=\{Math\.ceil\(hp\)\}/);
  assert.match(app, /<button[\s\S]*className=\{`combat-ability-chip[\s\S]*aria-label=\{`\$\{slot\.key\} \$\{slot\.label\}\. \$\{slot\.status\}`\}/);
  assert.match(app, /if \(slot\.action === "dash"\) onDash\?\.\(\);\s*else onActivateAbility\?\.\(slot\.action\)/);
  assert.doesNotMatch(app, /if \(slot\.locked\) return;/);
  assert.match(app, /controllerRef\.current\?\.activateAbility\?\.\(slot\)/);
  assert.match(app, /<ExpeditionCombatDock[\s\S]*hud=\{hud\}[\s\S]*onDash=\{activateDash\}[\s\S]*onActivateAbility=\{activateAbility\}[\s\S]*tutorialAbilityId=/);
  assert.match(app, /!dialogue && !rewardOpen \? \([\s\S]*<ExpeditionCombatDock/);
  assert.match(app, /data-combat-ability=\{slot\.id\}/);
  assert.match(app, /is-tutorial-target/);
  assert.match(app, /className="combat-ability-cooldown"/);
  assert.match(app, /"--cooldown-sweep": `\$\{Math\.round\(\(1 - slot\.meter\) \* 360\)\}deg`/);
  assert.match(app, /previousHpRef[\s\S]*hp < previous - 0\.01|previousHpRef[\s\S]*hp >= previous - 0\.01/);
  assert.match(app, /className="vital-damage-flash"/);

  const dockStart = styles.indexOf(".expedition-combat-dock {");
  const dockEnd = styles.indexOf("}\n", dockStart);
  const dock = styles.slice(dockStart, dockEnd);
  assert.match(dock, /bottom: max\(18px, env\(safe-area-inset-bottom\)\)/);
  assert.match(dock, /left: 50%/);
  assert.match(dock, /width: min\(760px, calc\(100% - 560px\)\)/);
  assert.match(dock, /grid-template-rows: auto auto/);
  assert.match(styles, /\.vital-cluster b \{ color: #fbfeff; font-size: 22px/);
  assert.match(styles, /\.combat-dock-abilities \{[\s\S]*grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
  assert.match(styles, /\.combat-ability-chip \{[\s\S]*pointer-events: auto;[\s\S]*cursor: pointer/);
  assert.match(styles, /\.combat-ability-cooldown \{[\s\S]*conic-gradient\(from 0deg/);
  assert.match(styles, /@keyframes vital-damage-warning/);
  assert.match(styles, /prefers-reduced-motion: reduce[\s\S]*\.vital-damage-flash \{ opacity: 1; animation: none;/);

  const mobileStart = styles.indexOf("@media (max-width: 760px), (max-height: 560px)");
  const mobileEnd = styles.indexOf("@media (prefers-reduced-motion: reduce)", mobileStart);
  const mobile = styles.slice(mobileStart, mobileEnd);
  assert.match(mobile, /\.expedition-combat-dock \{[\s\S]*top: 52px;[\s\S]*bottom: auto;[\s\S]*left: 12px;[\s\S]*width: min\(440px, calc\(100% - 190px\)\)/);
  assert.match(mobile, /\.expedition-touch-controls \{[\s\S]*display: block;[\s\S]*inset: 0;[\s\S]*width: auto;[\s\S]*background: transparent;/);
  assert.match(styles, /\.floating-touch-joystick \{[\s\S]*border-radius: 50%;[\s\S]*pointer-events: none/);
  assert.match(app, /function FloatingTouchJoystick[\s\S]*surface\.addEventListener\("pointerdown", begin[\s\S]*surface\.addEventListener\("pointermove", move[\s\S]*surface\.addEventListener\("pointercancel", end/);
  assert.match(app, /event\.pointerType === "mouse"/);
  assert.match(app, /FLOATING_JOYSTICK_BLOCKED_SELECTOR/);
  assert.match(app, /controllerRef\.current\?\.setMovement\?\.\(x, y\)/);
  assert.doesNotMatch(app, /function TouchDirectionButton|<TouchDirectionButton/);
  assert.match(mobile, /\.route-minimap \{[\s\S]*top: 51px;[\s\S]*right: 12px;[\s\S]*width: 156px/);
  const p0Mobile = styles.slice(styles.lastIndexOf("/* P0/P1 legibility and interaction pass"));
  assert.match(p0Mobile, /\.combat-dock-abilities \{[\s\S]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(p0Mobile, /\.combat-ability-copy strong \{[\s\S]*-webkit-line-clamp: 2/);

  const mobileDock = tacticalStyles.slice(tacticalStyles.lastIndexOf("/* MOBILE COMBAT DOCK"));
  assert.match(mobileDock, /@media \(max-width: 720px\) and \(orientation: portrait\)/);
  assert.match(mobileDock, /\.combat-dock-abilities \{[\s\S]*repeat\(auto-fit, minmax\(44px, 1fr\)\)/);
  assert.match(mobileDock, /\.combat-ability-icon kbd,[\s\S]*\.combat-tag-switch kbd,[\s\S]*\.combat-ability-chip \.combat-ability-copy \{[\s\S]*display: none !important/);
  assert.match(mobileDock, /\.combat-ability-cooldown-badge,[\s\S]*display: grid !important/);
});

test("level-up focus starts on the dialog, not option one, until real keyboard navigation", async () => {
  const [app, styles] = await Promise.all([
    Promise.all([readFile(new URL("src/App.jsx", root), "utf8"), readFile(new URL("src/ui/combat/ExpeditionCombatDock.jsx", root), "utf8")]).then(parts => parts.join("\n")),
    readFile(new URL("src/styles.css", root), "utf8"),
  ]);

  const overlay = app.slice(app.indexOf("function LevelUpOverlay"), app.indexOf("const FLOATING_JOYSTICK_BLOCKED_SELECTOR"));
  assert.match(overlay, /modalRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(overlay, /className="reward-modal"[\s\S]*tabIndex="-1"/);
  assert.doesNotMatch(overlay, /firstOptionRef|firstOptionRef\.current\?\.focus/);
  assert.match(overlay, /event\.key !== "Tab"/);
  assert.match(styles, /\.reward-card:hover,[\s\S]*\.reward-card:focus-visible/);
});

test("Phaser DOM HUD shows authored combat and transit cues without restoring a boss gate", async () => {
  const [app, styles] = await Promise.all([
    Promise.all([readFile(new URL("src/App.jsx", root), "utf8"), readFile(new URL("src/ui/combat/ExpeditionCombatDock.jsx", root), "utf8")]).then(parts => parts.join("\n")),
    readFile(new URL("src/styles.css", root), "utf8"),
  ]);

  assert.doesNotMatch(app, /GateLockedNotice|gateNotice/);
  assert.match(app, /function RouteClearTransition\(\{ transition, mission \}\)/);
  assert.match(app, /hud\?\.expedition\?\.clearTransition/);
  assert.match(app, /CLEAR_TRANSITION_COPY[\s\S]*warning[\s\S]*panic[\s\S]*swap/);
  assert.match(app, /event\.type === "bossAutoTransition" && !autoBossEntryHandledRef\.current/);
  assert.match(app, /autoBossEntryHandledRef\.current = true;[\s\S]*controller\?\.enterBossRoom\(\)/);
  assert.doesNotMatch(app, /function BossGateOverlay|className="boss-gate-overlay"/);

  assert.match(app, /const minimap = expedition\.minimap \|\| hud\?\.minimap \|\| \{\}/);
  assert.match(app, /Array\.isArray\(minimap\.enemies\)/);
  assert.doesNotMatch(app, /minimap\.bossGate|route-minimap-engine|route-minimap-next-wave/);
  assert.match(app, /const playerX = clampMapRatio\(player\?\.x, 0\.5\)/);
  assert.match(app, /const playerY = clampMapRatio\(player\?\.y, 0\.5\)/);
  assert.match(app, /const gates = !bossRoom && Array\.isArray\(minimap\.gates\)[\s\S]*filter\(\(gate\) => gate\?\.active\)\.slice\(0, 8\)/);
  assert.match(app, /gates\.map\(\(gate, index\)[\s\S]*className="route-minimap-transit-gate"[\s\S]*--gate-progress/);
  assert.match(app, /className=\{`route-minimap-enemy/);
  assert.match(app, /getRegionArenaAsset\(hud\?\.regionId \|\| region\?\.id, "performance"\)/);
  assert.match(app, /className="route-minimap-backdrop"/);
  assert.match(styles, /\.route-minimap-field\.is-arena \{/);
  assert.match(styles, /\.route-minimap-field\.is-arena \{[\s\S]*aspect-ratio: 1/);
  assert.match(styles, /\.route-minimap-backdrop \{/);
  assert.doesNotMatch(styles, /\.route-minimap-next-wave \{/);
  assert.match(styles, /\.route-minimap-transit-gate \{[\s\S]*width: 9px;[\s\S]*rotate\(45deg\)/);
  assert.match(styles, /\.route-minimap-enemy \{/);
  assert.doesNotMatch(styles, /\.gate-locked-notice/);
  assert.match(styles, /\.route-clear-transition \{/);
});

test("active HUD and HAVEN interactions expose Korean-first copy with NPC menu portraits", async () => {
  const [app, screens, styles, combatPresentation] = await Promise.all([
    Promise.all([readFile(new URL("src/App.jsx", root), "utf8"), readFile(new URL("src/ui/combat/ExpeditionCombatDock.jsx", root), "utf8")]).then(parts => parts.join("\n")),
    readFile(new URL("src/ui/campaign/CampaignScreens.jsx", root), "utf8"),
    readFile(new URL("src/styles.css", root), "utf8"),
    readFile(new URL("src/ui/combat/combatPresentation.js", root), "utf8"),
  ]);

  assert.match(combatPresentation, /const BOSS_NAME_KO/);
  assert.match(combatPresentation, /function localizeObjective/);
  assert.match(combatPresentation, /normalized\.includes\("GATE SEALED"\)/);
  assert.match(combatPresentation, /clearPhase === "panic"/);
  assert.match(combatPresentation, /\? \(expedition\?\.bossRoom \? "보스 구역 교전" : "계속 전진"\)/);
  assert.match(combatPresentation, /오답 엔진[\s\S]*거울 폭군[\s\S]*침몰한 예언자/);
  assert.match(combatPresentation, /bossGroggy: \["보스 그로기 · 피해 2\.5배"/);
  assert.match(app, /<strong>\{option\.koreanName \|\| option\.name\}<\/strong>/);
  assert.match(app, /<p>\{option\.description\}<\/p>/);
  assert.match(screens, /function NpcPortrait/);
  assert.match(screens, /className=\{`base-menu-button npc-\$\{npc\.id\}/);
  for (const id of ["hana", "ilya", "lark", "rhea"]) assert.match(screens, new RegExp(`${id}: Object\\.freeze`));
  assert.match(styles, /\.base-npc-portrait \{/);
  assert.match(styles, /background-size: auto 100%/);
});

test("Escape pause is guarded from modal states and supports resume, local restart, and unlocked base exit", async () => {
  const [app, styles] = await Promise.all([
    Promise.all([readFile(new URL("src/App.jsx", root), "utf8"), readFile(new URL("src/ui/combat/ExpeditionCombatDock.jsx", root), "utf8")]).then(parts => parts.join("\n")),
    readFile(new URL("src/styles.css", root), "utf8"),
  ]);
  assert.match(app, /const pausedRef = useRef\(false\)/);
  assert.match(app, /const \[paused, setPaused\] = useState\(false\)/);
  assert.match(app, /const \[runRevision, setRunRevision\] = useState\(0\)/);
  assert.match(app, /controllerRef\.current\?\.setSuspended\(preparingRef\.current \|\| pausedRef\.current \|\| combatTutorialActiveRef\.current\)/);
  assert.match(app, /if \(event\.key !== "Escape" \|\| event\.repeat\) return/);
  assert.match(app, /if \(combatTutorialActiveRef\.current \|\| dialogue \|\| rewardOpen\) return/);
  assert.match(app, /pausedRef\.current = true;\s*setPaused\(true\);\s*controllerRef\.current\?\.setSuspended\(true\)/);
  assert.match(app, /if \(combatTutorialActiveRef\.current\) return;[\s\S]*controllerRef\.current\?\.setSuspended\(false\)/);
  assert.match(app, /setRunRevision\(\(revision\) => revision \+ 1\)/);
  assert.match(app, /const pauseCombat = useCallback\(\(\) => \{[\s\S]*pausedRef\.current = true;[\s\S]*controllerRef\.current\?\.setSuspended\(true\)/);
  assert.match(app, /className="expedition-hud-actions"[\s\S]*className="expedition-pause-toggle"[\s\S]*onClick=\{pauseCombat\}/);
  assert.match(app, /function triggerTouchFeedback\(pattern = 12, enabled = true\)/);
  assert.match(styles, /\.expedition-hud-actions \{[\s\S]*pointer-events: auto/);
  assert.match(styles, /\.expedition-pause-toggle \{[\s\S]*width: 38px;[\s\S]*height: 38px/);
  assert.match(styles, /@media \(max-width: 720px\) and \(orientation: portrait\)[\s\S]*\.expedition-pause-toggle \{ width: 48px; height: 48px; \}/);
  assert.match(app, /\[assets, characterId, characterSkillRanksSignature, combatBonusesSignature, mainWeaponId, partyCharacterIds, mikaUnlocked, noxUnlocked, yunaUnlocked, regionId, runRevision, loadFailure, sfx, vesperUnlocked\]/);
  assert.match(app, /<PauseOverlay[\s\S]*onResume=\{resumeCombat\}[\s\S]*onRestart=\{restartCombat\}[\s\S]*onBase=\{onBase \? returnToBase : null\}[\s\S]*onTouchChange=\{changeTouchControls\} \/>/);
  assert.match(app, /onBase=\{activeSlot\?\.homeBaseUnlocked \? \(\) => \{ setResult\(null\); setScreen\("base"\); \} : null\}/);
});

test("combat onboarding follows only unlocked HUD skills and character tags render a transient side cut-in", async () => {
  const [app, main, cutsceneStyles] = await Promise.all([
    Promise.all([readFile(new URL("src/App.jsx", root), "utf8"), readFile(new URL("src/ui/combat/ExpeditionCombatDock.jsx", root), "utf8")]).then(parts => parts.join("\n")),
    readFile(new URL("src/main.jsx", root), "utf8"),
    readFile(new URL("src/styles/tag-cutscene.css", root), "utf8"),
  ]);
  assert.match(app, /const combatTutorialAbilities = useMemo\(\(\) => MANUAL_ABILITY_GUIDE\.filter/);
  assert.match(app, /!state\.locked && Number\(state\.rank \|\| 0\) > 0/);
  assert.match(app, /ability=\{combatTutorialAbility\}/);
  assert.match(app, /event\.type === "characterTagged"/);
  assert.match(app, /setTimeout\(\(\) => setTagCutscene\(null\), 1180\)/);
  assert.match(app, /function TagCutsceneOverlay/);
  assert.match(main, /import "\.\/styles\/tag-cutscene\.css"/);
  assert.match(cutsceneStyles, /\.combat-tag-cutscene/);
  assert.match(cutsceneStyles, /pointer-events: none/);
  assert.match(cutsceneStyles, /object-position: 50% 12%/);
  assert.match(cutsceneStyles, /\.combat-tag-cutscene\.is-vesper img[\s\S]*scale\(1\.68\)/);
  assert.match(cutsceneStyles, /animation: tag-cutscene-fade 1\.18s ease both/);
  assert.match(cutsceneStyles, /prefers-reduced-motion/);
});

test("airstrike banner dedupe and independent manual ability SFX stay separate", async () => {
  const [app, combatPresentation] = await Promise.all([
    Promise.all([readFile(new URL("src/App.jsx", root), "utf8"), readFile(new URL("src/ui/combat/ExpeditionCombatDock.jsx", root), "utf8")]).then(parts => parts.join("\n")),
    readFile(new URL("src/ui/combat/combatPresentation.js", root), "utf8"),
  ]);
  assert.match(app, /const airstrikeBannerShownRef = useRef\(false\)/);
  assert.match(app, /airstrikeBannerShownRef\.current = false;[\s\S]*const showBanner = \(event\) =>/);

  const showStart = app.indexOf("const showBanner = (event) =>");
  const showEnd = app.indexOf("finishReportedRef.current = false", showStart);
  const showBanner = app.slice(showStart, showEnd);
  assert.match(showBanner, /event\.type === "ultimateWarning" && event\.skill === "airstrike"/);
  assert.match(showBanner, /if \(airstrikeBannerShownRef\.current\) return;\s*airstrikeBannerShownRef\.current = true;/);

  const soundsStart = combatPresentation.indexOf("const EVENT_SOUNDS");
  const soundsEnd = combatPresentation.indexOf("const WEAPON_EVENT_SOUNDS", soundsStart);
  const sounds = combatPresentation.slice(soundsStart, soundsEnd);
  assert.match(sounds, /empPulseActivated: "emp"/);
  assert.match(sounds, /aegisWardActivated: "collect"/);
  assert.match(sounds, /stratosRunSweep: "rail"/);
  assert.match(sounds, /stratosRunImpact: "explosion"/);
  assert.match(sounds, /helixTempestStarted: "bossBreak"/);
  assert.match(sounds, /manualAbilityRejected: "alert"/);
  assert.doesNotMatch(sounds, /^\s*manualAbilityActivated:/m);

  const onEventStart = app.indexOf("onEvent: (event) =>", showEnd);
  const onEventEnd = app.indexOf("onFinish: (result) =>", onEventStart);
  const onEvent = app.slice(onEventStart, onEventEnd);
  assert.ok(onEvent.indexOf("sfx.play(sound)") < onEvent.indexOf("showBanner(event)"), "SFX must play before optional banner suppression");
});

test("result actions keep retry and base return as two readable responsive buttons", async () => {
  const [app, styles] = await Promise.all([
    Promise.all([readFile(new URL("src/App.jsx", root), "utf8"), readFile(new URL("src/ui/combat/ExpeditionCombatDock.jsx", root), "utf8")]).then(parts => parts.join("\n")),
    readFile(new URL("src/styles.css", root), "utf8"),
  ]);
  const result = app.slice(app.indexOf("function ResultScreen"), app.indexOf("function App"));
  assert.match(result, /className="result-actions"/);
  assert.match(result, /같은 구역 재도전/);
  assert.match(result, /className="result-base-return"[\s\S]*헤이븐-09로 귀환[\s\S]*<HouseLine/);
  assert.match(styles, /\.result-actions \{[\s\S]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(styles, /\.result-actions \.primary-cta,[\s\S]*\.result-base-return \{[\s\S]*width: 100%;[\s\S]*min-width: 0;/);
  assert.match(styles, /@media \(max-width: 1120px\)[\s\S]*\.result-actions \{ grid-template-columns: 1fr; \}/);
});

test("phone landscape keeps rewards, defeat actions, dialogue advance, and movement controls inside the viewport", async () => {
  const [app, styles] = await Promise.all([
    Promise.all([readFile(new URL("src/App.jsx", root), "utf8"), readFile(new URL("src/ui/combat/ExpeditionCombatDock.jsx", root), "utf8")]).then(parts => parts.join("\n")),
    readFile(new URL("src/styles.css", root), "utf8"),
  ]);
  const landscapeStart = styles.lastIndexOf("@media (max-height: 600px) and (orientation: landscape)");
  assert.ok(landscapeStart > 0);
  const landscape = styles.slice(landscapeStart);
  assert.match(landscape, /\.reward-modal \{[\s\S]*max-height: calc\(100dvh - 12px\);[\s\S]*overflow-y: auto/);
  assert.match(landscape, /\.reward-options \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(landscape, /\.reward-card \{[\s\S]*height: clamp\(190px, calc\(100dvh - 154px\), 270px\);[\s\S]*min-height: 0/);
  assert.match(landscape, /\.overload-result \{[\s\S]*height: 100dvh;[\s\S]*overflow-y: auto/);
  assert.match(landscape, /\.overload-result \.result-actions \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(landscape, /\.narrative-panel \{[\s\S]*min-height: 132px/);
  assert.match(styles, /\.narrative-panel > button \{[\s\S]*min-width: 92px;[\s\S]*min-height: 58px/);
  assert.match(styles, /\.narrative-panel > button span \{ display: inline; \}/);
  assert.equal((app.match(/<TouchJoystick onMove=/g) || []).length, 0);
  assert.equal((app.match(/<FloatingTouchJoystick surfaceRef=/g) || []).length, 1);
});
