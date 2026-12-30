import Phaser from "phaser";
import { detectInitialQuality, QUALITY_PRESETS } from "../swarm/performance.js";
import { detectMobileRuntime } from "../platform/mobileRuntime";
import { DefenseBootScene } from "./scenes/DefenseBootScene";
import { DefenseScene, type DefenseSceneCallbacks } from "./scenes/DefenseScene";

export type DefenseGameController = Readonly<{
  game: Phaser.Game;
  buildTower: (towerType: string) => boolean;
  upgradeTower: () => boolean;
  boostTower: () => boolean;
  specializeTower: (branchIndex: number) => boolean;
  cycleTargetPriority: () => boolean;
  sellTower: () => boolean;
  activateAbility: (abilityId: string) => boolean;
  previewTower: (type: string | null) => void;
  chooseProtocol: (id: string) => boolean;
  focusEnemy: (id: string) => boolean;
  cancelAim: () => void;
  startWave: () => boolean;
  selectNode: (nodeId: string) => boolean;
  cycleNode: (direction: number) => boolean;
  setSuspended: (suspended: boolean) => void;
  interrupt: () => void;
  setSpeed: (speed: number) => boolean;
  destroy: () => void;
}>;

export function createDefenseGame(parent: HTMLElement, callbacks: DefenseSceneCallbacks, stageId: string, doctrineId = "rapidDeployment"): DefenseGameController {
  const quality = detectInitialQuality(window);
  const preset = QUALITY_PRESETS[quality] ?? QUALITY_PRESETS.balanced;
  const mobile = detectMobileRuntime(window);
  // The defense battlefield owns a native portrait composition.  Use it for
  // every portrait viewport instead of relying on pointer-capability hints:
  // desktop mobile emulation and some Android WebViews report a fine pointer
  // during startup even though their usable canvas is still portrait.
  const portrait = mobile.portrait || window.innerHeight > window.innerWidth;
  const assetProfile = quality === "performance" || mobile.touchOptimized || portrait
    ? "performance"
    : "full";
  const logicalWidth = portrait ? 720 : 1280;
  const logicalHeight = portrait ? 1280 : 720;
  const boot = new DefenseBootScene(stageId, assetProfile, callbacks.onLoadProgress, callbacks.onLoadError);
  const battle = new DefenseScene(stageId, doctrineId, callbacks, portrait);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: logicalWidth,
    height: logicalHeight,
    backgroundColor: "#020608",
    antialias: quality !== "performance",
    antialiasGL: quality !== "performance",
    powerPreference: "high-performance",
    disableContextMenu: true,
    autoFocus: true,
    scene: [boot, battle],
    fps: { target: preset.renderFps, limit: preset.renderFps, smoothStep: true },
    render: { antialias: quality !== "performance", antialiasGL: quality !== "performance", powerPreference: "high-performance", batchSize: 4096, maxTextures: -1 },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: logicalWidth, height: logicalHeight, expandParent: true },
    input: { activePointers: 3, windowEvents: true },
    banner: false,
    audio: { noAudio: true },
  });
  let destroyed = false;
  return Object.freeze({
    game,
    buildTower: (towerType: string) => battle.buildTower(towerType),
    upgradeTower: () => battle.upgradeTower(),
    boostTower: () => battle.boostTower(),
    specializeTower: (branchIndex: number) => battle.specializeTower(branchIndex),
    cycleTargetPriority: () => battle.cycleTargetPriority(),
    sellTower: () => battle.sellTower(),
    activateAbility: (abilityId: string) => battle.activateAbility(abilityId),
    previewTower: (type: string | null) => battle.previewTower(type),
    chooseProtocol: (id: string) => battle.chooseProtocol(id),
    focusEnemy: (id: string) => battle.focusEnemy(id),
    cancelAim: () => battle.cancelAim(),
    startWave: () => battle.startWave(),
    selectNode: (nodeId: string) => battle.selectNode(nodeId),
    cycleNode: (direction: number) => battle.cycleNode(direction),
    setSuspended: (suspended: boolean) => battle.setSuspended(suspended),
    interrupt: () => battle.interrupt(),
    setSpeed: (speed: number) => battle.setSpeed(speed),
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      game.destroy(true);
      parent.replaceChildren();
    },
  });
}
