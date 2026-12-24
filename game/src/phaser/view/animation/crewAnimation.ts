import { anchors } from './crewEmitters.js';

// All sheets use the same 4 × 6 action layout as Yuna. Only the presentation
// clock consumes these events. Neither collision geometry nor aim is changed.
export const CREW_ATLAS = { columns: 4, rows: 6 } as const;
export const ACTION = { idle: 0, run: 1, fire: 2, cast: 3, up: 4, down: 5 } as const;

export const STYLE = {
  aegis:  { light: 0x77eaff, accent: 0x489cff, attack: .16, cast: .42, kick: 3.2 },
  sword:  { light: 0x92faff, accent: 0x777dff, attack: .265, cast: .39, kick: 0 },
  mika:   { light: 0xff96ce, accent: 0x62f5ff, attack: .23, cast: .46, kick: 1.6 },
  vesper: { light: 0xffda78, accent: 0xff943c, attack: .18, cast: .43, kick: 5.4 },
  nox:    { light: 0xff567c, accent: 0xcc92ff, attack: .225, cast: .49, kick: 4.1 },
} as const;
export type Kit = keyof typeof STYLE;
type Event = { type: string; kind?: string; ability?: string; lockLance?: boolean; angle?: number };
type Actor = { characterId: string; mainWeaponId: string; angle: number; vx: number; vy: number;
  dashTimer: number; dashDuration: number; stunTimer: number; dead?: boolean };
const step = (t: number) => Math.max(0, Math.min(3, Math.floor(t * 4)));
export function activeKit(player: Pick<Actor, 'characterId'|'mainWeaponId'>): Kit {
  const c = player.characterId;
  if (c === 'mika' || c === 'vesper' || c === 'nox') return c;
  return player.mainWeaponId === 'beam-sword' ? 'sword' : 'aegis';
}

export class CrewMotion {
  private shotAt = -Infinity;
  private actionAt = -Infinity;
  private castAt = -Infinity;
  private flipX = false;
  private strong = false;
  private odd = false;
  private attackAngle?: number;

  impact(e: Event, now: number) {
    switch (e.type) {
      case 'characterTagged':
        this.shotAt = this.actionAt = -Infinity;
        this.strong = this.odd = false;
        this.attackAngle = undefined;
        this.castAt = now;
        return;
      case 'manualAbilityActivated':
        this.castAt = now;
        return;
      case 'shot':
        // Each other operative emits a dedicated event, including at high
        // fire rates where the generic shot event can be throttled.
        if (e.kind !== 'pulse' && e.kind !== 'rail' && e.kind !== 'rocket') return;
        break;
      case 'swordAttack':
      case 'swordSlash':
      case 'titanEdge':
      case 'bladeStorm':
      case 'flashRend':
      case 'mikaHaloAttack':
      case 'vesperNeedleAttack':
      case 'noxWarrantAttack':
        break;
      default: return;
    }
    this.shotAt = now;
    this.attackAngle = e.angle;
    this.strong = !!e.lockLance || e.kind === 'rail' || e.type === 'titanEdge' || e.type === 'flashRend';
    // Rapid bursts still kick the muzzle, but don't trap the actor on cel 0.
    if (now - this.actionAt >= .126 || this.strong) {
      this.actionAt = now;
      this.odd = !this.odd;
    }
  }

  sample(p: Actor, now: number, size: number, reduced: boolean) {
    const kit = activeKit(p), style = STYLE[kit];
    const elapsed = now - this.actionAt, shot = now - this.shotAt;
    const dash = p.dashTimer > 0, inert = p.dead || p.stunTimer > 0;
    const casting = !inert && !dash && now >= this.castAt && now - this.castAt < style.cast;
    const firing = !inert && !dash && !casting && shot >= 0 && elapsed >= 0 && elapsed < style.attack;
    const angle = firing && this.attackAngle != null ? this.attackAngle : p.angle;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    this.flipX = dash && Math.abs(p.vx)>20 ? p.vx<0 : Math.abs(cos)<.085 ? this.flipX : cos<0;
    const running = Math.hypot(p.vx,p.vy)>12;
    // A gunner can sprint between shots. Preserve movement on alternate
    // salvos and use the running muzzle anchors instead of restarting the legs.
    const stride = running && (!firing || (this.odd && !this.strong &&
      (kit === 'aegis' || kit === 'vesper') && Math.abs(sin)<.64));
    const row = inert ? ACTION.idle : dash ? ACTION.run : casting ? ACTION.cast
      : stride ? ACTION.run : !firing ? ACTION.idle : Math.abs(sin)<.64 ? ACTION.fire
      : sin<0 ? ACTION.up : ACTION.down;
    const cast = (now-this.castAt)/style.cast, attack = elapsed/style.attack;
    const column = inert ? 0 : dash ? step(1-p.dashTimer/Math.max(.01,p.dashDuration))
      : casting ? step(cast) : stride ? Math.floor(now*13)%4
      : firing ? step(attack) : reduced ? 0 : Math.floor(now*3.5)%4;
    const recoil = reduced || !firing ? 0 : style.kick * (this.strong ? 1.3 : 1) * Math.max(0,1-shot/.115)**2;
    const [ax,ay] = anchors[kit][row][column];
    const muzzle = { x:(ax-64)*size/128*(this.flipX?-1:1)-cos*recoil, y:(ay-64)*size/128-sin*recoil, angle };
    return { kit, row, column, flipX:this.flipX, dash, casting, firing, recoil, angle, muzzle,
      cast, attack, shot, strong:this.strong, odd:this.odd, flash:firing && shot<.085 };
  }
}
export type CrewPose = ReturnType<CrewMotion['sample']>;
