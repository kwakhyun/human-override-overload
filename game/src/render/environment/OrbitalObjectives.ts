import * as THREE from 'three';
import type { Batch } from './buildRegionalEnvironment';
import { FLOOR_SIN } from './projection.js';

type Material = THREE.MeshStandardMaterial;
type ModelBuilder = {
  batch: (parent: THREE.Group) => Batch;
  material: (color: number, map?: THREE.Texture, emissive?: number) => Material;
  metal: THREE.Texture;
};
type Position = { x: number; y: number };
type TerminalNode = Position & { id: string; complete: boolean; charge: number };
export type OrbitalMission = {
  kind: 'escort' | 'relays' | 'keys'; complete: boolean;
  nodes: TerminalNode[]; hub: TerminalNode;
  ark?: Position & { moving: boolean; hp: number; maxHp: number };
  checkpoint: number; waypoints: Position[]; carrying?: string;
  deposited: number; channel: number; route?: string;
};

// The footprint is fixed by gameplay. Recede into the deck behind a nearby
// player so that metallic highlights don't mask hostile bullets or the reticle.
export function objectiveExposure(target: Position, player: Position, escort: boolean) {
  const d = Math.hypot(target.x - player.x, target.y - player.y);
  const t = Math.min(1, Math.max(0, (d - (escort ? 92 : 58)) / (escort ? 104 : 84)));
  return .14 + .86 * t * t * (3 - 2 * t);
}

function expose(materials: Material[], opacity: number) {
  for (const m of materials) m.opacity = opacity;
}

// Objective models are local to the route. The simulation owns every
// waypoint, escort radius, capture check, damage event and objective flag.
export class OrbitalObjectives {
  readonly group = new THREE.Group();
  private readonly exhaust = new THREE.Group();
  private readonly beacons: { body: THREE.Group; rotor: THREE.Group; light: Material; materials: Material[] }[] = [];
  private readonly hullMaterials: Material[] = [];
  private drive?: Material;

  constructor(c: ModelBuilder, style: string) {
    // Local palettes keep each station's opacity independent. The renderer
    // owns disposal and the original metal map is shared by every instance.
    const palette = (materials: Material[]) => {
      const armor = c.material(0xadbecb, c.metal);
      const dark = c.material(0x152336, c.metal);
      const glass = c.material(0x21546b, undefined, 0x123b54);
      armor.roughness = .39;
      glass.metalness = .72;
      glass.roughness = .19;
      materials.push(armor, dark, glass);
      for (const material of materials) material.transparent = true;
      return { armor, dark, glass };
    };
    if (style === 'ark') {
      const stripe = c.material(0xe99954);
      const lamp = c.material(0xacffff, undefined, 0x26d9fc);
      this.hullMaterials.push(stripe, lamp);
      const { armor, dark, glass } = palette(this.hullMaterials);
      this.group.scale.setScalar(.78);
      const b = c.batch(this.group);
      // An armoured life-support train with two swept sponsons, four
      // cryo modules and paired magnetoplasma nozzles aft.
      const hull = (mat: Material, x: number, y: number, w: number, d: number, h: number, lift: number, taper: number) =>
        b.add(new THREE.CylinderGeometry(taper, 1, h, 8).scale(w / 2, 1, d / 2), mat, x, y, lift + h / 2);
      hull(dark, 5, 0, 223, 109, 26, 13, .87);
      hull(armor, 6, 0, 210, 101, 19, 29, .88);
      hull(dark, 6, 0, 186, 86, 11, 41, .9);
      hull(armor, 54, 0, 94, 78, 19, 43, .82);
      hull(glass, 58, 0, 76, 72, 15, 53, .6);
      hull(armor, 39, 0, 48, 58, 12, 58, .8);
      b.box(lamp, 63, 0, 2, 30, 1, 68);
      for (let i = 0; i < 4; i++) {
        const x = -63 + i * 21;
        b.box(armor, x, 0, 18, 64, 8, 49);
        b.box(dark, x, 0, 15, 48, 4, 57);
        b.box(glass, x, 0, 12, 36, 4, 61);
        b.box(lamp, x, 0, 3, 29, 1, 65);
      }
      for (const side of [-1, 1]) {
        const y = side * 50;
        hull(dark, -15, y, 184, 37, 24, 21, .86);
        hull(armor, -12, y, 174, 31, 9, 44, .85);
        b.box(stripe, -22, y, 88, 5, 2, 53);
        b.box(dark, -90, y, 41, 27, 32, 18);
        b.box(lamp, -109, y, 7, 19, 22, 23);
        for (let i = 0; i < 5; i++) b.box(dark, -96 + 6*i, y, 3, 25, 2, 51);
        b.box(lamp, 65, y, 8, 8, 4, 35);
        b.box(stripe, 5, side * 35, 10, 5, 4, 53);
      }
      b.finish();
      this.drive = c.material(0x7eefff, undefined, 0x4bdbff);
      this.drive.transparent = true; this.drive.opacity = .62; this.drive.depthWrite = false;
      const jets = c.batch(this.exhaust);
      for (const y of [-50, 50]) {
        jets.add(new THREE.ConeGeometry(11, 54, 8), this.drive, -27, y, 34, new THREE.Euler(0, 0, Math.PI / 2));
      }
      jets.finish();
      this.exhaust.position.x = -110;
      this.group.add(this.exhaust);
    } else {
      for (let i = 0; i < 4; i++) {
        const body = new THREE.Group(), rotor = new THREE.Group();
        this.group.add(body); body.add(rotor);
        const light = c.material(0xbfe8ff, undefined, 0x49cddd);
        const materials = [light];
        const { armor, dark, glass } = palette(materials);
        body.scale.setScalar(.81);
        const base = c.batch(body), cap = c.batch(rotor);
        base.cylinder(dark, 0, 0, 58, 12, 9, 12, 54);
        base.cylinder(armor, 0, 0, 51, 7, 21, 12, 46);
        base.cylinder(dark, 0, 0, 42, 7, 28, 24);
        base.cylinder(light, 0, 0, 30, 4, 35, 24);
        base.cylinder(glass, 0, 0, 24, 12, 39, 12, 14);
        for (let n = 0; n < 6; n++) {
          const a = n * Math.PI / 3;
          const x = Math.cos(a) * 47, y = Math.sin(a) * 47;
          base.cylinder(dark, x, y, 9, 15, 22, 6);
          base.cylinder(light, x, y, 5, 3, 37, 6);
        }
        if (style === 'eclipse') {
          cap.cylinder(dark, 0, 0, 6, 58, -25, 8);
          cap.cylinder(light, 0, 0, 9, 9, 29, 8);
          for (const sign of [-1, 1]) {
            cap.box(dark, sign * 29, 0, 54, 7, 6);
            cap.box(armor, sign * 42, 0, 36, 41, 5, 5);
            for (let n = -1; n <= 1; n++) cap.box(glass, sign * 42, n * 12, 32, 10, 3, 10);
          }
        } else {
          cap.add(new THREE.OctahedronGeometry(23).scale(1,1.46,1), light, 0, 0, 0);
          for (const sign of [-1, 1]) {
            cap.add(new THREE.TorusGeometry(32, 2.6, 6, 28), armor, 0, 0, 0, new THREE.Euler(sign * .52, .63, 0));
          }
        }
        base.finish(); cap.finish();
        this.beacons.push({ body, rotor, light, materials });
      }
    }
  }

  update(mission: OrbitalMission | undefined, time: number, reduced: boolean, player: Position) {
    this.group.visible = !!mission && !mission.complete;
    if (!mission || mission.complete) return;
    const clock = reduced ? 0 : time;
    if (this.drive && mission.ark) {
      const { ark, checkpoint, waypoints } = mission;
      const target = waypoints[checkpoint];
      const opacity = objectiveExposure(ark, player, true);
      expose(this.hullMaterials, opacity);
      this.drive.opacity = .62 * opacity;
      this.group.position.set(ark.x, Math.sin(clock * 2.5) * 3, (ark.y + 16) / FLOOR_SIN);
      if (target) this.group.rotation.y = -Math.atan2((target.y - ark.y) / FLOOR_SIN, target.x - ark.x);
      this.exhaust.scale.x = (ark.moving ? 1 : .36) * (1 + Math.sin(clock * 12) * .14);
      this.drive.emissive.setHex(ark.hp < ark.maxHp * .3 ? 0xff354d : 0x4bdbff);
      return;
    }
    for (let i = 0; i < this.beacons.length; i++) {
      const { body, rotor, light, materials } = this.beacons[i];
      const node = mission.nodes[i] ?? mission.hub;
      const hub = node === mission.hub;
      const active = hub ? Boolean(mission.carrying || mission.nodes.every(n => n.complete)) : !node.complete && !mission.carrying;
      expose(materials, objectiveExposure(node, player, false) * (active ? 1 : .57));
      body.position.set(node.x, 0, (node.y + 15) / FLOOR_SIN);
      light.emissive.setHex(node.complete ? 0x28db90 : active ? mission.kind === 'keys' ? 0xc573ff : 0x44d2ff : 0x302342);
      light.emissiveIntensity = active ? 1.4 + Math.sin(clock * 3) * .2 : .55;
      light.color.setHex(active ? 0x7ee6ff : 0x404c61);
      rotor.position.y = 91 + Math.sin(clock * 2.4 + i) * 6;
      rotor.rotation.y = i + clock * (active ? .9 : .27);
      rotor.visible = !node.complete;
    }
  }
}
