import Phaser from "phaser";
import {
  activateDefenseAbility,
  buildDefenseTower,
  boostDefenseTower,
  createDefenseState,
  cycleDefenseTargetPriority,
  drainDefenseEvents,
  getDefenseHud,
  getDefenseResult,
  focusDefenseEnemy,
  selectDefenseNode,
  sellDefenseTower,
  specializeDefenseTower,
  startDefenseWave,
  stepDefense,
  upgradeDefenseTower,
} from "../../defense/engine.js";
import { applyDefenseProtocol } from "../../defense/operations.js";
import { DefenseView } from "../view/DefenseView";

export type DefenseSceneCallbacks = Readonly<{
  onHud: (hud: unknown) => void;
  onEvent: (event: Record<string, unknown>) => void;
  onFinish: (result: unknown) => void;
  onLoadProgress?: (progress: number) => void;
  onLoadError?: () => void;
  onReady?: () => void;
}>;

export class DefenseScene extends Phaser.Scene {
  readonly state: any;
  private readonly callbacks: DefenseSceneCallbacks;
  private view?: DefenseView;
  private accumulator = 0;
  private suspended = false;
  private finishSent = false;
  private hudElapsed = 0;
  private portrait: boolean;
  private simulationSpeed = 1;
  private aiming = false;
  private selling = false;

  constructor(stageId: string, doctrineId: string, callbacks: DefenseSceneCallbacks, portrait = false) {
    super({ key: "DefenseBattle" });
    this.state = createDefenseState({ stageId, doctrineId });
    this.callbacks = callbacks;
    this.portrait = portrait;
  }

  private fitBoard(host:HTMLElement) {
    const portrait=window.innerHeight>window.innerWidth;
    const height=portrait?Math.round(Phaser.Math.Clamp(720*host.clientHeight/Math.max(1,host.clientWidth),720,1280)):720;
    const width=portrait?720:1280;
    if(this.view && portrait===this.portrait && this.scale.height===height)return;
    this.portrait=portrait;
    const reticle=this.view?.reticle||null;
    this.view?.destroy();
    this.scale.setGameSize(width,height);
    this.cameras.main.setViewport(0,0,width,height);
    this.view = new DefenseView(this, this.state, this.portrait);
    this.view.reticle=reticle;
    this.view.render(this.state);
  }

  create() {
    const initial = this.state.stage.order===1 ? 3 : 8;
    selectDefenseNode(this.state,this.state.nodes[initial].id);
    const host=this.game.canvas.parentElement!;
    this.fitBoard(host);
    const resize=new ResizeObserver(()=>this.fitBoard(host));
    resize.observe(host);
    this.input.on("pointermove",(p:Phaser.Input.Pointer)=>{
      if(this.aiming && this.view)this.view.reticle=this.view.worldAt(p.worldX,p.worldY);
    });
    this.input.on("pointerdown",(p:Phaser.Input.Pointer)=>{
      if(this.suspended || !this.view || this.state.choices.length)return;
      if(this.aiming) {
        const point=this.view.worldAt(p.worldX,p.worldY);
        this.view.reticle=point;
        if(activateDefenseAbility(this.state,"orbitalStrike",point)) this.cancelAim();
        else this.callbacks.onEvent({type:"defenseEmptyStrike"});
      } else {
        // A unit passing a pad must never issue two commands for one tap.
        const target=this.view.pickTarget(this.state,p.worldX,p.worldY,p.wasTouch);
        if(target?.kind==="pad")this.selectNode(target.id);
        else if(target)this.focusEnemy(target.id);
      }
    });
    this.input.keyboard?.on("keydown-SPACE", () => this.startWave());
    this.input.keyboard?.on("keydown-ONE", () => this.buildTower("pulseSentry"));
    this.input.keyboard?.on("keydown-TWO", () => this.buildTower("arcRelay"));
    this.input.keyboard?.on("keydown-THREE", () => this.buildTower("skyfireBattery"));
    this.input.keyboard?.on("keydown-FOUR", () => this.buildTower("aegisBastion"));
    this.input.keyboard?.on("keydown-U", () => this.upgradeTower());
    this.input.keyboard?.on("keydown-B", () => this.boostTower());
    this.input.keyboard?.on("keydown-T", () => this.cycleTargetPriority());
    this.input.keyboard?.on("keydown-S", (e:KeyboardEvent) => { if(!e.repeat)this.sellTower(); });
    this.input.keyboard?.on("keydown-Z", () => this.specializeTower(0));
    this.input.keyboard?.on("keydown-X", () => this.specializeTower(1));
    this.input.keyboard?.on("keydown-Q", () => this.activateAbility("empSweep"));
    this.input.keyboard?.on("keydown-W", () => this.activateAbility("orbitalStrike"));
    this.input.keyboard?.on("keydown-E", () => this.activateAbility("emergencyRepair"));
    this.input.keyboard?.on("keydown-P", () => this.setSpeed(this.simulationSpeed > 0 ? 0 : 1));
    this.input.keyboard?.on("keydown-F", () => this.setSpeed(this.simulationSpeed === 2 ? 1 : 2));
    this.input.keyboard?.on("keydown-LEFT", () => this.cycleNode(-1));
    this.input.keyboard?.on("keydown-UP", () => this.cycleNode(-1));
    this.input.keyboard?.on("keydown-RIGHT", () => this.cycleNode(1));
    this.input.keyboard?.on("keydown-DOWN", () => this.cycleNode(1));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {resize.disconnect();this.view?.destroy();});
    this.events.once(Phaser.Scenes.Events.DESTROY, () => resize.disconnect());
    this.publishHud();
    this.callbacks.onReady?.();
  }

  update(_time: number, deltaMs: number) {
    if (this.suspended || this.state.finished) {
      this.view?.render(this.state);
      return;
    }
    const delta = Math.min(0.1, deltaMs / 1000);
    if (!this.aiming && !this.state.choices.length) this.accumulator += delta * this.simulationSpeed;
    while (this.accumulator >= 1 / 60) {
      stepDefense(this.state, 1 / 60);
      this.accumulator -= 1 / 60;
    }
    this.view?.render(this.state);
    for (const event of drainDefenseEvents(this.state)) {
      this.view?.handleEvent(event as Record<string, unknown>);
      this.callbacks.onEvent(event as Record<string, unknown>);
    }
    this.hudElapsed += delta;
    if (this.hudElapsed >= 0.1 || this.state.finished) {
      this.hudElapsed = 0;
      this.publishHud();
    }
    if (this.state.finished && !this.finishSent) {
      this.finishSent = true;
      this.callbacks.onFinish(getDefenseResult(this.state));
    }
  }

  private publishHud() {
    this.callbacks.onHud({ ...getDefenseHud(this.state), simulationSpeed: this.simulationSpeed, aiming:this.aiming, selling:this.selling });
  }

  private get blocked() { return this.suspended || this.aiming || this.state.choices.length>0; }

  chooseProtocol(id:string) {
    const picked=applyDefenseProtocol(this.state,id);
    if(picked)this.publishHud();
    return picked;
  }

  focusEnemy(id:string) {
    if(this.blocked)return false;
    const focused=focusDefenseEnemy(this.state,id);
    if(focused)this.publishHud();
    return focused;
  }

  previewTower(type:string|null) {
    if(this.view)this.view.preview=this.blocked?null:type;
  }

  cancelAim() {
    this.aiming=false;
    this.selling=false;
    if(this.view)this.view.reticle=null;
    this.publishHud();
  }

  selectNode(nodeId: string) {
    if (this.blocked) return false;
    this.selling=false;
    const changed = selectDefenseNode(this.state, nodeId);
    if (changed) this.publishHud();
    return changed;
  }

  cycleNode(direction = 1) {
    if (this.suspended || !this.state.nodes.length) return false;
    const step = direction < 0 ? -1 : 1;
    const currentIndex = this.state.nodes.findIndex((node: { id: string }) => node.id === this.state.selectedNodeId);
    const startIndex = currentIndex < 0 ? (step < 0 ? 0 : -1) : currentIndex;
    const nextIndex = (startIndex + step + this.state.nodes.length) % this.state.nodes.length;
    return this.selectNode(this.state.nodes[nextIndex].id);
  }

  private selectNextEmptyNode(fromNodeId: string | null) {
    if (!this.state.nodes.length) return false;
    const startIndex = this.state.nodes.findIndex((node: { id: string }) => node.id === fromNodeId);
    for (let offset = 1; offset <= this.state.nodes.length; offset += 1) {
      const node = this.state.nodes[(Math.max(0, startIndex) + offset) % this.state.nodes.length];
      const occupied = this.state.towers.some((tower: { nodeId: string }) => tower.nodeId === node.id);
      if (occupied) continue;
      selectDefenseNode(this.state, node.id);
      return true;
    }
    return false;
  }

  buildTower(towerType: string) {
    if (this.blocked) return false;
    const builtNodeId = this.state.selectedNodeId;
    const built = buildDefenseTower(this.state, towerType);
    if (built) {
      this.selectNextEmptyNode(builtNodeId);
      this.publishHud();
    }
    return built;
  }

  upgradeTower() {
    if (this.blocked) return false;
    this.selling=false;
    const upgraded = upgradeDefenseTower(this.state);
    if (upgraded) this.publishHud();
    return upgraded;
  }

  boostTower() {
    if(this.blocked)return false;
    this.selling=false;
    const boosted=boostDefenseTower(this.state);
    if(boosted)this.publishHud();
    return boosted;
  }

  specializeTower(branchIndex: number) {
    if (this.blocked) return false;
    this.selling=false;
    // Branch ids live in the deterministic HUD so DOM and keyboard paths share one source of truth.
    const hud: any = getDefenseHud(this.state);
    const branchId = hud.selectedTower?.branches?.[branchIndex]?.id;
    if (!branchId) return false;
    const changed = specializeDefenseTower(this.state, branchId);
    if (changed) this.publishHud();
    return changed;
  }

  cycleTargetPriority() {
    if (this.blocked) return false;
    this.selling=false;
    const changed = cycleDefenseTargetPriority(this.state);
    if (changed) this.publishHud();
    return changed;
  }

  sellTower() {
    if (this.blocked || !getDefenseHud(this.state).selectedTower) return false;
    if(!this.selling){
      this.selling=true;
      this.publishHud();
      return false;
    }
    this.selling=false;
    const changed = sellDefenseTower(this.state);
    if (changed) this.publishHud();
    return changed;
  }

  activateAbility(abilityId: string) {
    if (this.suspended) return false;
    if (this.aiming && abilityId==="orbitalStrike") {this.cancelAim();return false;}
    if(this.blocked)return false;
    this.selling=false;
    if (abilityId==="orbitalStrike") {
      if(!getDefenseHud(this.state).abilities.find(a=>a.id===abilityId)?.ready)return false;
      this.aiming=true;
      if(this.view)this.view.reticle=this.state.enemies.find((e:any)=>e.id===this.state.focusId)||this.state.enemies[0];
      this.publishHud();
      return true;
    }
    const activated = activateDefenseAbility(this.state, abilityId);
    if (activated) this.publishHud();
    return activated;
  }

  startWave() {
    if (this.blocked || !this.state.towers.length) return false;
    this.selling=false;
    const started = startDefenseWave(this.state);
    if (started) this.publishHud();
    return started;
  }

  setSuspended(suspended: boolean) {
    this.suspended = suspended;
    if(suspended) {
      this.selling=false;
      if(this.view)this.view.preview=null;
    }
  }

  interrupt() {
    // Preserve the pause even if interrupted inside a suspended guide or picker.
    if(this.state.phase==="wave" || this.state.waveIndex>0)this.simulationSpeed=0;
    if(this.view)this.view.preview=null;
    this.cancelAim();
  }

  setSpeed(speed: number) {
    if (this.blocked)return false;
    this.simulationSpeed = speed <= 0 ? 0 : speed >= 2 ? 2 : 1;
    this.publishHud();
    return true;
  }
}
