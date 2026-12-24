import Phaser from "phaser";
import { ASSET_KEYS } from "../../game/assets/manifest";
import { getDefenseTowerStats, ORBITAL_RADIUS } from "../../defense/engine.js";
import { sampleDefenseRoute } from "../../defense/battlefields.js";
import { resolveDefenseDirection, DEFENSE_SPECIALIZATION_STYLE } from "./animation/defensePresentation";

type DefenseState = any;
type DefenseEvent = Readonly<Record<string, unknown>>;
type WorldPoint = Readonly<{ x: number; y: number }>;

const ENEMY_ROWS: Readonly<Record<string, number>> = Object.freeze({
  hunter: 0,
  rifleman: 1,
  sniper: 2,
  siegeWalker: 3,
});

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

export class DefenseView {
  private readonly scene: Phaser.Scene;
  private readonly portrait: boolean;
  private readonly portraitScale:number;
  private readonly background:Phaser.GameObjects.Image;
  private readonly towerSprites = new Map<string, Phaser.GameObjects.Sprite>();
  private readonly enemySprites = new Map<string, Phaser.GameObjects.Sprite>();
  private readonly projectileSprites = new Map<string, Phaser.GameObjects.Sprite>();
  private readonly effectSprites = new Map<string, Phaser.GameObjects.Sprite>();
  // Reuse hot-loop scratch collections. Defense waves can keep hundreds of
  // actors alive, so allocating four Sets and a Map every render creates
  // avoidable garbage-collector spikes on mobile browsers.
  private readonly liveTowerIds = new Set<string>();
  private readonly liveEnemyIds = new Set<string>();
  private readonly liveProjectileIds = new Set<string>();
  private readonly liveEffectIds = new Set<string>();
  private readonly occupiedRanks = new Map<string, number>();
  private readonly deathSprites: Phaser.GameObjects.Sprite[] = [];
  private readonly nodeZones = new Map<string, Phaser.GameObjects.Arc>();
  private readonly nodeLabels = new Map<string, Phaser.GameObjects.Text>();
  private readonly routeGraphics: Phaser.GameObjects.Graphics;
  private readonly tacticalGraphics: Phaser.GameObjects.Graphics;
  private readonly effectGraphics: Phaser.GameObjects.Graphics;
  private readonly towerModuleGraphics: Phaser.GameObjects.Graphics;
  private readonly healthGraphics: Phaser.GameObjects.Graphics;
  private readonly coreGlow: Phaser.GameObjects.Arc;
  private readonly coreLabel: Phaser.GameObjects.Text;
  private selectedNodeId: string | null = null;
  reticle:WorldPoint|null = null;
  preview:string|null = null;
  private readonly coreSprite:Phaser.GameObjects.Sprite;
  private readonly stageColor:number;
  private readonly approachMarkers:Phaser.GameObjects.Text[]=[];
  private readonly motionAllowed=!window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(scene: Phaser.Scene, state: DefenseState, portrait = false) {
    this.scene = scene;
    this.portrait = portrait;
    const width = portrait ? 720 : 1280;
    const height = scene.scale.height;
    this.portraitScale=height/1280;
    const backgroundKey = portrait ? ASSET_KEYS.defenseBattlefieldPortrait : ASSET_KEYS.defenseBattlefield;
    this.background=scene.add.image(width / 2, height / 2, backgroundKey).setDisplaySize(width, height).setDepth(-20);
    this.routeGraphics = scene.add.graphics().setDepth(-4);
    this.tacticalGraphics = scene.add.graphics().setDepth(2);
    const routeColor = Phaser.Display.Color.HexStringToColor(String(state.battlefield?.routeColor || "#63efff")).color;
    this.stageColor=routeColor;
    for (const route of state.battlefield.routes) {
      const points = route.points.map(({ x, y }: WorldPoint) => {
        const point = this.toDisplay(x, y);
        return new Phaser.Math.Vector2(point.x, point.y);
      });
      this.routeGraphics.lineStyle(portrait ? 10 : 12, routeColor, 0.08).strokePoints(points, false, false);
      this.routeGraphics.lineStyle(2, routeColor, portrait ? 0.34 : 0.42).strokePoints(points, false, false);
      // Inset beacons stay inside the visible viewport on all three maps.
      const origin=sampleDefenseRoute(route,105);
      const p=this.toDisplay(origin.x,origin.y);
      const label=scene.add.text(p.x,p.y,"",{
        backgroundColor:"#0a131ed9",fontFamily:"Rajdhani, sans-serif",fontSize:portrait?"30px":"24px",
        fontStyle:"bold",padding:{x:6,y:1},color:"#e6f4ff"
      }).setOrigin(.5).setDepth(10);
      this.approachMarkers.push(label);
    }
    const core = this.toDisplay(state.battlefield.core.x, state.battlefield.core.y);
    const coreRadius = portrait ? 46 : 54;
    this.coreGlow = scene.add.circle(core.x, core.y, coreRadius, 0x63efff, 0.12).setStrokeStyle(3, 0x9bfbff, 0.86).setDepth(-3);
    this.coreLabel = scene.add.text(core.x, core.y+58, "HAVEN", {
      align: "center",
      color: "#c9fbff",
      fontFamily: "Pretendard Variable, Arial, sans-serif",
      fontSize: portrait ? "22px" : "18px",
      fontStyle: "bold",
      lineSpacing: 1,
    }).setOrigin(0.5).setDepth(1).setAlpha(0.9);
    this.effectGraphics = scene.add.graphics().setDepth(7);
    this.towerModuleGraphics = scene.add.graphics().setDepth(5);
    this.healthGraphics = scene.add.graphics().setDepth(9);
    this.ensureAtlasFrames(ASSET_KEYS.defenseSystemsMotion, "defense-system", 6, 4);
    this.ensureAtlasFrames(ASSET_KEYS.defenseEnemyMotion, "defense-enemy", 6, 4);
    this.ensureAtlasFrames(ASSET_KEYS.defenseEnemyDirections, "defense-direction", 8, 4);
    this.ensureAtlasFrames(ASSET_KEYS.defenseCombatFxMotion, "defense-fx", 6, 4);
    this.coreSprite=scene.add.sprite(core.x,core.y,ASSET_KEYS.defenseSystemsMotion,"defense-system-3-3")
      .setDisplaySize(150,150).setDepth(0);

    for (const node of state.nodes) {
      const point = this.toDisplay(node.x, node.y);
      const zone = scene.add.circle(point.x, point.y, portrait ? 31 : 34, 0x061116, 0.24)
        .setStrokeStyle(2, 0x63efff, 0.58)
        .setDepth(1)
        .setInteractive({ useHandCursor: true,
          hitArea:new Phaser.Geom.Circle(portrait?31:34,portrait?31:34,portrait?42:48),
          hitAreaCallback:Phaser.Geom.Circle.Contains });
      zone.on("pointerover", () => zone.setScale(1.08));
      zone.on("pointerout", () => zone.setScale(1));
      this.nodeZones.set(node.id, zone);
      const label = scene.add.text(point.x, point.y, "+", {
        color: "#b9f8ff",
        fontFamily: "Pretendard Variable, Arial, sans-serif",
        fontSize: portrait ? "20px" : "22px",
        fontStyle: "bold",
      }).setOrigin(0.5).setDepth(2).setAlpha(0.82);
      this.nodeLabels.set(node.id, label);
    }
  }

  private toDisplay(x: number, y: number): WorldPoint {
    if (!this.portrait) return { x, y };
    return { x: 40 + (x / 1280) * 640, y: (80 + (y / 720) * 1180)*this.portraitScale };
  }

  worldAt(x:number,y:number):WorldPoint {
    return this.portrait
      ? {x:Phaser.Math.Clamp((x-40)*2,0,1280),y:Phaser.Math.Clamp((y/this.portraitScale-80)*720/1180,0,720)}
      : {x:Phaser.Math.Clamp(x,0,1280),y:Phaser.Math.Clamp(y,0,720)};
  }

  pickTarget(state:DefenseState,x:number,y:number,touch:boolean) {
    const scale=this.scene.scale;
    const minimum=touch?23*scale.width/Math.max(1,scale.displaySize.width):0;
    let pick:{id:string;kind:"enemy"|"pad"}|null=null,closest=Infinity;
    for(const [id,zone] of this.nodeZones) {
      const distance=Math.hypot(zone.x-x,zone.y-y);
      if(distance<=Math.max(minimum,this.portrait?42:48)&&distance<closest){
        closest=distance;pick={id,kind:"pad"};
      }
    }
    for(const enemy of state.enemies){
      if(enemy.hp<=0)continue;
      const p=this.toDisplay(enemy.x,enemy.y);
      const distance=Math.hypot(p.x-x,p.y-y);
      if(distance<Math.max(minimum,this.enemySize(enemy.role)*.46,this.portrait?44:38) && distance<closest){
        closest=distance; pick={id:enemy.id,kind:"enemy"};
      }
    }
    return pick;
  }

  // Portrait scales x and y independently. Project world-space circles as
  // ellipses so the displayed edge is the real edge of the damage test.
  private ring(g:Phaser.GameObjects.Graphics,point:WorldPoint,radius:number,color:number,alpha:number,fill=0) {
    const width=radius*(this.portrait?1:2),height=radius*2*(this.portrait?1180/720*this.portraitScale:1);
    if(fill)g.fillStyle(color,fill).fillEllipse(point.x,point.y,width,height,68);
    g.lineStyle(this.portrait?3:2,color,alpha).strokeEllipse(point.x,point.y,width,height,68);
  }

  private ensureAtlasFrames(textureKey: string, prefix: string, columns: number, rows: number) {
    const texture = this.scene.textures.get(textureKey);
    const source = texture.getSourceImage() as { width: number; height: number };
    const frameWidth = Math.floor(source.width / columns);
    const frameHeight = Math.floor(source.height / rows);
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const name = `${prefix}-${row}-${column}`;
        if (!texture.has(name)) texture.add(name, 0, column * frameWidth, row * frameHeight, frameWidth, frameHeight);
      }
    }
  }

  private enemySize(role: string) {
    const sizes: Readonly<Record<string, number>> = this.portrait
      ? { hunter: 64, rifleman: 76, sniper: 88, siegeWalker: 132 }
      : { hunter: 72, rifleman: 86, sniper: 98, siegeWalker: 154 };
    return sizes[role] || sizes.hunter;
  }

  private syncTowers(state: DefenseState) {
    const modules = this.towerModuleGraphics;
    modules.clear();
    const live = this.liveTowerIds;
    live.clear();
    for (const tower of state.towers) {
      live.add(tower.id);
      let sprite = this.towerSprites.get(tower.id);
      const point = this.toDisplay(tower.x, tower.y);
      if (!sprite) {
        sprite = this.scene.add.sprite(point.x, point.y, ASSET_KEYS.defenseSystemsMotion).setDepth(4);
        this.towerSprites.set(tower.id, sprite);
      }
      const row = tower.type === "pulseSentry" ? 0 : tower.type === "arcRelay" ? 1 : tower.type === "skyfireBattery" ? 2 : 3;
      const progress = tower.attackTimer > 0 ? 1 - tower.attackTimer / 0.32 : 0;
      const column = tower.attackTimer > 0 ? Math.min(5, 2 + Math.floor(progress * 4)) : Math.floor(state.time * 2.4 + tower.rank) % 2;
      const frameName = `defense-system-${row}-${column}`;
      if (sprite.frame.name !== frameName) sprite.setFrame(frameName);
      sprite.setPosition(point.x, point.y);
      const baseSize = this.portrait ? 88 : 102;
      sprite.setDisplaySize(baseSize + tower.rank * 7, baseSize + tower.rank * 7);
      const target=state.enemies.find((e:any)=>e.id===tower.targetId);
      if (tower.type==="pulseSentry" && target) {
        const aim=this.toDisplay(target.x,target.y);
        const angle=Math.atan2(aim.y-point.y,aim.x-point.x)+Math.PI/2;
        sprite.setRotation(Phaser.Math.Angle.RotateTo(sprite.rotation,angle,.4));
        if (tower.attackTimer>.2 && this.motionAllowed) {
          sprite.x-=Math.sin(angle)*3;sprite.y+=Math.cos(angle)*3;
        }
      }
      sprite.setTint(tower.jammed>0?0x8c699e:tower.nodeId===state.selectedNodeId?0xffffff:0xd7f8ff);
      if(tower.jammed>0){
        modules.lineStyle(4,0xf08dff,1).lineBetween(point.x-20,point.y-20,point.x+20,point.y+20);
        modules.lineBetween(point.x-20,point.y+20,point.x+20,point.y-20);
      } else if(tower.boost>0) {
        const t=this.motionAllowed?state.time*4:0;
        modules.lineStyle(3,0xffdf7b,.95);
        for(let n=0;n<4;n++) {
          const a=t+n*Math.PI/2;
          modules.beginPath().arc(point.x,point.y,42,a,a+1.05).strokePath();
        }
      }
      const module = DEFENSE_SPECIALIZATION_STYLE[String(tower.specialization)];
      if (module) {
        const radius = (baseSize + tower.rank * 7) * 0.29;
        modules.lineStyle(2, module.color, 0.9);
        modules.fillStyle(0x0c1826, 0.96);
        if (module.shape === 'shield') {
          modules.strokeEllipse(point.x, point.y + radius * 0.45, radius * 2.2, radius * 1.1);
        } else if (module.shape === 'rails') {
          for (const sign of [-1, 1]) {
            modules.fillRoundedRect(point.x + sign*radius - 3, point.y - radius*0.55, 6, radius*1.1, 2);
            modules.strokeRoundedRect(point.x + sign*radius - 3, point.y - radius*0.55, 6, radius*1.1, 2);
          }
        } else {
          for (let index = 0; index < 3; index++) {
            const x = point.x + (index-1)*radius*0.65;
            const y = point.y + radius*0.75;
            modules.fillCircle(x, y, 4);
            modules.strokeCircle(x, y, 4);
          }
        }
      }
    }
    for (const [id, sprite] of this.towerSprites) {
      if (live.has(id)) continue;
      sprite.destroy();
      this.towerSprites.delete(id);
    }
  }

  private syncEnemies(state: DefenseState) {
    const live = this.liveEnemyIds;
    live.clear();
    for (const enemy of state.enemies) {
      live.add(enemy.id);
      const point = this.toDisplay(enemy.x, enemy.y);
      let sprite = this.enemySprites.get(enemy.id);
      if (!sprite) {
        sprite = this.scene.add.sprite(point.x, point.y, ASSET_KEYS.defenseEnemyDirections).setDepth(3);
        sprite.setData("previousX", point.x);
        sprite.setData("previousY", point.y);
        sprite.setData("direction", 0);
        sprite.setData("frameOffset", Number(String(enemy.id).split("-").at(-1)) || 0);
        this.enemySprites.set(enemy.id, sprite);
      }
      const row = ENEMY_ROWS[enemy.role] ?? 0;
      const frameOffset = Number(sprite.getData("frameOffset")) || 0;
      const previousX = Number(sprite.getData("previousX") ?? point.x);
      const previousY = Number(sprite.getData("previousY") ?? point.y);
      const direction = resolveDefenseDirection(point.x-previousX, point.y-previousY, Number(sprite.getData("direction")) || 0);
      const column = direction*2 + ((enemy.cast || enemy.stunTimer>0)?0:Math.floor(state.time * (enemy.role === "siegeWalker" ? 4.5 : 7) + frameOffset) % 2);
      const frameName = `defense-direction-${row}-${column}`;
      if (sprite.frame.name !== frameName) sprite.setFrame(frameName);
      sprite.setFlipX(false).setRotation(0);
      sprite.setData("previousX", point.x);
      sprite.setData("previousY", point.y);
      sprite.setData("direction", direction);
      const size = this.enemySize(enemy.role);
      sprite.setPosition(point.x, point.y).setDisplaySize(size, size);
      const shadow=this.towerModuleGraphics;
      shadow.fillStyle(0x010308,.52).fillEllipse(point.x,point.y+size*.24,size*.59,size*.19);
      if(enemy.role==="hunter" && this.motionAllowed && !enemy.stunTimer) sprite.y+=Math.sin(state.time*8+frameOffset)*2;
      if(enemy.hitFlash>.045 && this.motionAllowed){
        sprite.setTint(0xb56630).setTintMode(Phaser.TintModes.ADD);
        continue;
      }
      sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      sprite.setTint(enemy.hitFlash > 0 ? 0xffffff : enemy.vulnerableTimer > 0 ? 0xff84cf : enemy.slowTimer > 0 || enemy.stunTimer > 0 ? 0x9ab7ff : enemy.elite ? 0xffdf8c : 0xffffff);
    }
    for (const [id, sprite] of this.enemySprites) {
      if (live.has(id)) continue;
      sprite.destroy();
      this.enemySprites.delete(id);
    }
  }

  private syncProjectiles(state: DefenseState) {
    const live = this.liveProjectileIds;
    live.clear();
    for (const projectile of state.projectiles) {
      live.add(projectile.id);
      const point = this.toDisplay(projectile.x, projectile.y);
      let sprite = this.projectileSprites.get(projectile.id);
      if (!sprite) {
        sprite = this.scene.add.sprite(point.x, point.y, ASSET_KEYS.defenseCombatFxMotion).setDepth(8);
        this.projectileSprites.set(projectile.id, sprite);
      }
      const row = projectile.kind === "mortar" ? 2 : 0;
      const column = projectile.kind === "mortar" ? 1 : 1 + Math.floor(state.time * 18) % 2;
      const frameName = `defense-fx-${row}-${column}`;
      if (sprite.frame.name !== frameName) sprite.setFrame(frameName);
      sprite.setPosition(point.x, point.y);
      if(projectile.kind==="mortar"){
        const dx=projectile.targetX-projectile.originX, dy=projectile.targetY-projectile.originY;
        const remain=Math.hypot(projectile.targetX-projectile.x,projectile.targetY-projectile.y)/Math.max(1,Math.hypot(dx,dy));
        const lift=Math.sin(Math.PI*remain)*52;
        sprite.y-=lift;
        this.towerModuleGraphics.fillStyle(0x000000,.4).fillCircle(point.x,point.y,8);
        this.towerModuleGraphics.lineStyle(3,0xffcf86,.5).lineBetween(point.x,point.y-lift,point.x-dx*.09,point.y-lift-dy*.09);
      }
      const size = projectile.kind === "mortar" ? (this.portrait ? 38 : 44) : (this.portrait ? 30 : 36);
      sprite.setDisplaySize(size, size);
      if (Number.isFinite(projectile.targetX) && Number.isFinite(projectile.targetY)) {
        const target = this.toDisplay(projectile.targetX, projectile.targetY);
        sprite.setRotation(Math.atan2(target.y - point.y, target.x - point.x));
      }
    }
    for (const [id, sprite] of this.projectileSprites) {
      if (live.has(id)) continue;
      sprite.destroy();
      this.projectileSprites.delete(id);
    }
  }

  private syncEffects(state: DefenseState) {
    this.effectGraphics.clear();
    const live = this.liveEffectIds;
    live.clear();
    for (const effect of state.effects) {
      live.add(effect.id);
      const progress = clamp01(1 - effect.life / Math.max(0.001, effect.maxLife));
      let row = 0;
      let column = Math.min(5, Math.floor(progress * 6));
      let x = effect.x;
      let y = effect.y;
      let size = this.portrait ? 62 : 72;
      if (effect.kind === "arc" || effect.kind==="beam") {
        row = 1;
        const start = this.toDisplay(effect.x1, effect.y1);
        const end = this.toDisplay(effect.x2, effect.y2);
        x = (effect.x1 + effect.x2) * 0.5;
        y = (effect.y1 + effect.y2) * 0.5;
        const beam=effect.kind==="beam";
        for(let i=0;i<2;i++){
          this.effectGraphics.lineStyle(i?2:beam?15:7,i?0xffffff:beam?0xff416d:0xb789ff,(1-progress)*(i?1:.65));
          this.effectGraphics.beginPath().moveTo(start.x,start.y);
          if(!beam)for(let n=1;n<6;n++){
            const phase=Math.sin(n*4+Math.floor(progress*4))*7;
            this.effectGraphics.lineTo(start.x+(end.x-start.x)*n/6+phase,start.y+(end.y-start.y)*n/6-phase);
          }
          this.effectGraphics.lineTo(end.x,end.y).strokePath();
        }
        if(beam)continue;
      } else if(effect.kind==="break") {
        this.ring(this.effectGraphics,this.toDisplay(x,y),progress*90,0x70ffd0,1-progress);
        row=3; size=116;
      } else if (effect.kind === "blast") {
        row = 2;
        column = Math.min(5, 2 + Math.floor(progress * 4));
        size = Math.max(this.portrait ? 92 : 120, (effect.radius || 72) * (this.portrait ? 1.28 : 2));
      } else if (effect.kind === "bastion") {
        row = 3;
        size = (effect.radius || 145) * (this.portrait ? 1.18 : 2);
      } else if (effect.kind === "emp") {
        row = 1;
        size = (effect.radius || 420) * (this.portrait ? 1.2 : 2);
      } else if (effect.kind === "orbital") {
        row = 2;
        column = Math.min(5, 2 + Math.floor(progress * 4));
        size = (effect.radius || 195) * (this.portrait ? 1.5 : 2.2);
      } else if (effect.kind === "repair") {
        row = 3;
        size = (effect.radius || 120) * (this.portrait ? 1.4 : 2);
      } else if (effect.kind === "incendiary") {
        row = 2;
        column = 4 + Math.floor(progress * 2);
        size = (effect.radius || 90) * (this.portrait ? 1.25 : 1.8);
      } else {
        row = 0;
        column = Math.min(5, 3 + Math.floor(progress * 3));
        size = this.portrait ? 54 : 64;
      }
      const point = this.toDisplay(x, y);
      if(effect.kind==="orbital"){
        this.ring(this.effectGraphics,point,effect.radius,0xffac4a,1-progress,.16*(1-progress));
        this.effectGraphics.lineStyle(30*(1-progress),0xff973e,.58*(1-progress)).lineBetween(point.x,0,point.x,point.y);
        this.effectGraphics.lineStyle(7*(1-progress),0xffffff,1-progress).lineBetween(point.x,0,point.x,point.y);
      }
      if(effect.kind==="emp")this.ring(this.effectGraphics,point,progress*1050,0x73deff,1-progress,.1*(1-progress));
      let sprite = this.effectSprites.get(effect.id);
      if (!sprite) {
        sprite = this.scene.add.sprite(point.x, point.y, ASSET_KEYS.defenseCombatFxMotion).setDepth(effect.kind === "bastion" ? 2 : 7);
        this.effectSprites.set(effect.id, sprite);
      }
      const frameName = `defense-fx-${row}-${column}`;
      if (sprite.frame.name !== frameName) sprite.setFrame(frameName);
      sprite.setPosition(point.x, point.y).setDisplaySize(size, size).setAlpha(0.92 - progress * 0.24);
      if(this.portrait && ["bastion","blast","orbital","incendiary"].includes(effect.kind))
        sprite.setDisplaySize(effect.radius,effect.radius*2*1180/720*this.portraitScale);
    }
    for (const [id, sprite] of this.effectSprites) {
      if (live.has(id)) continue;
      sprite.destroy();
      this.effectSprites.delete(id);
    }
  }

  private drawHealth(state: DefenseState) {
    this.healthGraphics.clear();
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0 || (enemy.hp >= enemy.maxHp && !enemy.elite && enemy.role !== "siegeWalker")) continue;
      const point = this.toDisplay(enemy.x, enemy.y);
      const width = enemy.role === "siegeWalker" ? (this.portrait ? 98 : 118) : enemy.elite ? (this.portrait ? 58 : 66) : (this.portrait ? 44 : 52);
      const ratio = clamp01(enemy.hp / enemy.maxHp);
      const y = point.y - this.enemySize(enemy.role) * 0.48 - 10;
      this.healthGraphics.fillStyle(0x020608, 0.9).fillRoundedRect(point.x - width / 2, y, width, 6, 2);
      this.healthGraphics.fillStyle(enemy.elite ? 0xffce67 : 0xff5876, 1).fillRoundedRect(point.x - width / 2 + 1, y + 1, (width - 2) * ratio, 4, 1);
    }
  }

  private drawTactical(state: DefenseState) {
    this.tacticalGraphics.clear();
    const selected = state.towers.find((tower: any) => tower.nodeId === state.selectedNodeId);
    const field=this.tacticalGraphics;
    const core=state.battlefield.core;
    const hub=this.toDisplay(core.x,core.y);
    const crest=state.baseHp/state.maxBaseHp;
    const color=crest<.35?0xff4e6e:this.stageColor;
    for(let i=0;i<12;i++){
      const start=i*Math.PI/6;
      field.lineStyle(5,color,i<Math.round(crest*12)?.98:.16).beginPath().arc(hub.x,hub.y,58,start,start+.42).strokePath();
    }
    if(this.reticle){
      const p=this.toDisplay(this.reticle.x,this.reticle.y);
      const valid=state.enemies.some((e:any)=>e.hp>0 && Math.hypot(e.x-this.reticle!.x,e.y-this.reticle!.y)<=ORBITAL_RADIUS);
      const tint=valid?0xffc255:0xff5a77;
      this.ring(this.healthGraphics,p,ORBITAL_RADIUS,tint,1,.19);
      this.healthGraphics.lineStyle(3,tint,1).strokeCircle(p.x,p.y,22).lineBetween(p.x-34,p.y,p.x+34,p.y).lineBetween(p.x,p.y-34,p.x,p.y+34);
    }else if (selected) {
      const point = this.toDisplay(selected.x, selected.y);
      const stats = state.protocols.length ? getDefenseTowerStats(selected,state.doctrine,state.protocols) : getDefenseTowerStats(selected, state.doctrine);
      const color = selected.type === "arcRelay" ? 0xb789ff : selected.type === "skyfireBattery" ? 0xffb45f : selected.type === "aegisBastion" ? 0x7ff7ff : 0x63efff;
      this.ring(field,point,stats.range,color,.72,.055);
      const target = state.enemies.find((enemy: any) => enemy.id === selected.targetId && enemy.hp > 0);
      if (target) {
        const targetPoint = this.toDisplay(target.x, target.y);
        this.tacticalGraphics.lineStyle(1, color, 0.7).lineBetween(point.x, point.y, targetPoint.x, targetPoint.y);
        this.tacticalGraphics.lineStyle(2, 0xffffff, 0.8).strokeCircle(targetPoint.x, targetPoint.y, this.portrait ? 18 : 22);
      }
    }else if(this.preview){
      const node=state.nodes.find((n:any)=>n.id===state.selectedNodeId);
      if(node)this.ring(field,this.toDisplay(node.x,node.y),getDefenseTowerStats({type:this.preview,rank:1},state.doctrine,state.protocols).range,0x92ffdf,.95,.09);
    }
    for (const enemy of state.enemies) {
      const point=this.toDisplay(enemy.x,enemy.y);
      const h=this.healthGraphics;
      const r=this.enemySize(enemy.role)*.39;
      if(enemy.cast){
        const {x,y,remaining,duration,integrity,max}=enemy.cast;
        const p=this.toDisplay(x,y);
        const t=1-remaining/duration;
        const tint=enemy.role==="siegeWalker"?0xff576d:0xe59aff;
        h.lineStyle(4,tint,.5).lineBetween(point.x,point.y,p.x,p.y);
        h.lineStyle(2,0xffffff,.8).lineBetween(point.x,point.y,point.x+(p.x-point.x)*t,point.y+(p.y-point.y)*t);
        h.lineStyle(5,0x080d18,.95).strokeCircle(point.x,point.y,r);
        h.lineStyle(4,tint,1).beginPath().arc(point.x,point.y,r,-Math.PI/2,-Math.PI/2+t*2*Math.PI).strokePath();
        h.fillStyle(0x0a1220,.9).fillRect(point.x-r,point.y+r,2*r,8);
        h.fillStyle(tint,1).fillRect(point.x-r+1,point.y+r+1,(2*r-2)*integrity/max,6);
      }
      if(enemy.id===state.focusId){
        for(let n=0;n<4;n++){
          const a=n*Math.PI/2;
          h.lineStyle(4,0xfff191,1).beginPath().arc(point.x,point.y,r+8,a-.38,a+.38).strokePath();
        }
      }
      if (!enemy.elite && enemy.role !== "siegeWalker") continue;
      const radius = this.enemySize(enemy.role) * 0.52 + 8 + Math.sin(state.time * 5 + enemy.sequence) * 2;
      this.tacticalGraphics.lineStyle(enemy.role === "siegeWalker" ? 3 : 2, enemy.role === "siegeWalker" ? 0xff5b72 : 0xffce67, 0.72).strokeCircle(point.x, point.y, radius);
    }
    for (let routeIndex = 0; routeIndex < state.battlefield.routes.length; routeIndex += 1) {
      const route = state.battlefield.routes[routeIndex];
      const marker=this.approachMarkers[routeIndex];
      const count=state.plans[state.waveIndex].lanes[routeIndex];
      marker.setVisible(state.phase==="intermission");
      const text="ABC"[routeIndex]+"  "+count;
      if(marker.text!==text)marker.setText(text);
      for(let d=56+(this.motionAllowed?state.time*52%118:0);d<route.totalLength-80;d+=118){
        const a=sampleDefenseRoute(route,d),b=sampleDefenseRoute(route,d+5);
        const p=this.toDisplay(a.x,a.y), q=this.toDisplay(b.x,b.y);
        const angle=Math.atan2(q.y-p.y,q.x-p.x);
        const x=Math.cos(angle)*10,y=Math.sin(angle)*10;
        field.lineStyle(3,this.stageColor,state.phase==="wave"?.42:.8)
          .beginPath().moveTo(p.x-x+y*.75,p.y-y-x*.75).lineTo(p.x,p.y).lineTo(p.x-x-y*.75,p.y-y+x*.75).strokePath();
      }
    }
  }

  handleEvent(event: DefenseEvent) {
    if(this.motionAllowed && event.type==="defenseCoreHit")this.scene.cameras.main.shake(115,.004);
    if(event.type==="defenseTowerBuilt" || event.type==="defenseCastBroken" || event.type==="defenseTowerBoosted"){
      const point=this.toDisplay(Number(event.x),Number(event.y));
      const ring=this.scene.add.circle(point.x,point.y,33,0x8effdc,.17).setStrokeStyle(3,0x8effdc).setDepth(11);
      this.scene.tweens.add({targets:ring,scale:this.motionAllowed?2.8:1,alpha:0,duration:500,onComplete:()=>ring.destroy()});
    }
    if (event.type !== "defenseEnemyDestroyed") return;
    const role = String(event.role || "hunter");
    const point = this.toDisplay(Number(event.x) || 0, Number(event.y) || 0);
    const sprite = this.scene.add.sprite(point.x, point.y, ASSET_KEYS.defenseEnemyMotion, `defense-enemy-${ENEMY_ROWS[role] ?? 0}-5`)
      .setDepth(6)
      .setDisplaySize(this.enemySize(role) * 1.08, this.enemySize(role) * 1.08);
    this.deathSprites.push(sprite);
    while (this.deathSprites.length > 28) this.deathSprites.shift()?.destroy();
    this.scene.tweens.add({
      targets: sprite,
      alpha: 0,
      scaleX: sprite.scaleX * 1.18,
      scaleY: sprite.scaleY * 1.18,
      angle: sprite.angle + ((Number(String(event.enemyId || "0").split("-").at(-1)) || 0) % 2 ? 8 : -8),
      duration: 360,
      ease: "Quad.easeOut",
      onComplete: () => {
        const index = this.deathSprites.indexOf(sprite);
        if (index >= 0) this.deathSprites.splice(index, 1);
        sprite.destroy();
      },
    });
  }

  render(state: DefenseState) {
    this.coreSprite.setTint(state.baseHp/state.maxBaseHp<.35?0xff7987:0xccfcff);
    if(this.motionAllowed)this.coreSprite.setRotation(state.time*.22);
    this.coreGlow.setAlpha(state.baseHp / Math.max(1, state.maxBaseHp) * 0.28 + 0.08);
    this.coreGlow.setScale(1 + Math.sin(state.time * 3) * 0.04);
    if (this.selectedNodeId !== state.selectedNodeId) {
      this.selectedNodeId = state.selectedNodeId;
      for (const [id, zone] of this.nodeZones) {
        zone.setFillStyle(id === state.selectedNodeId ? 0x63efff : 0x061116, id === state.selectedNodeId ? 0.28 : 0.18);
        zone.setStrokeStyle(id === state.selectedNodeId ? 4 : 2, id === state.selectedNodeId ? 0xffffff : 0x63efff, id === state.selectedNodeId ? 0.95 : 0.52);
      }
    }
    const occupiedRanks = this.occupiedRanks;
    occupiedRanks.clear();
    for (const tower of state.towers) occupiedRanks.set(tower.nodeId, tower.rank);
    const pulse = 0.72 + Math.sin(state.time * 3.2) * 0.16;
    for (const [id, zone] of this.nodeZones) {
      const rank = occupiedRanks.get(id);
      const selected = id === state.selectedNodeId;
      zone.setAlpha(rank ? (selected ? 0.92 : 0.38) : selected ? 1 : pulse);
      const label = this.nodeLabels.get(id);
      if (!label) continue;
      const nextLabel = rank ? `L${rank}` : String(id.slice(-2));
      if (label.text !== nextLabel) {
        label.setDepth(rank?8:2).setY(zone.y+(rank?34:0));
        label.setBackgroundColor(rank?"#03141e":"transparent");
        label.setText(nextLabel);
      }
      label.setColor(selected ? "#ffffff" : rank ? "#8eeeff" : "#b9f8ff");
      label.setAlpha(rank ? 0.72 : pulse);
    }
    this.syncTowers(state);
    this.syncEnemies(state);
    this.syncProjectiles(state);
    this.syncEffects(state);
    this.drawHealth(state);
    this.drawTactical(state);
  }

  destroy() {
    this.background.destroy();
    for (const sprite of this.towerSprites.values()) sprite.destroy();
    for (const sprite of this.enemySprites.values()) sprite.destroy();
    for (const sprite of this.projectileSprites.values()) sprite.destroy();
    for (const sprite of this.effectSprites.values()) sprite.destroy();
    for (const sprite of this.deathSprites) sprite.destroy();
    for (const zone of this.nodeZones.values()) zone.destroy();
    for (const label of this.nodeLabels.values()) label.destroy();
    this.routeGraphics.destroy();
    this.tacticalGraphics.destroy();
    this.effectGraphics.destroy();
    this.towerModuleGraphics.destroy();
    this.healthGraphics.destroy();
    this.coreGlow.destroy();
    this.coreSprite.destroy();
    for(const marker of this.approachMarkers)marker.destroy();
    this.coreLabel.destroy();
  }
}
