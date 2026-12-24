// Yuna has action strips rather than the compass-row layout of the other
// operatives. Every cell faces screen right, including the diagonal poses.
export const YUNA_ATLAS = Object.freeze({ columns: 4, rows: 6 });
export const YUNA_ACTION = Object.freeze({ idle: 0, run: 1, fire: 2, cast: 3, up: 4, down: 5 });
export const YUNA_CAST_TIME = .44;
// Barrel endpoints in the authored 128px cells. The alternate muzzle in
// row 3 follows the casting hand while the rifle is lowered.
const EMITTERS = [
  [[110,64], [110,64], [113,66], [112,65]],
  [[111,69], [112,69], [113,71], [112,67]],
  [[113,63], [110,63], [108,51], [112,65]],
  [[106,92], [105,92], [103,48], [105,49]],
  [[98,31], [96,28], [101,27], [99,28]],
  [[94,79], [95,83], [96,75], [97,83]],
] as const;

type PoseInput = {
  angle: number; vx: number; vy: number; dashTimer: number; dashDuration: number;
  hitFlash: number; stunTimer: number; dead?: boolean;
};
const cycle = (seconds: number, fps: number) => Math.floor(Math.max(0, seconds) * fps) % YUNA_ATLAS.columns;
const phase = (seconds: number, duration: number) => Math.max(0, Math.min(3, Math.floor(seconds * 4 / duration)));

export function yunaPose(player: PoseInput, now: number, lastShot: number, lastCast: number, facingLeft: boolean, reduced: boolean) {
  const angle = Number.isFinite(player.angle) ? player.angle : 0;
  const aimX = Math.cos(angle), aimY = Math.sin(angle);
  const moving = Math.hypot(player.vx, player.vy) > 12;
  const dash = player.dashTimer > 0;
  const stunned = player.stunTimer > 0 || player.dead;
  const cast = !stunned && !dash && now - lastCast >= 0 && now - lastCast < YUNA_CAST_TIME;
  const shotAge = now - lastShot;
  const diagonal = Math.abs(aimY) > .65;
  const firing = !cast && !stunned && !dash && shotAge >= 0 && shotAge < (diagonal ? .305 : .19);
  // Hysteresis prevents a tiny cursor movement above the player's head
  // from repeatedly swapping the left and right diagonal poses.
  const flipX = dash && Math.abs(player.vx) > 20 ? player.vx < 0
    : Math.abs(aimX) < .085 ? facingLeft : aimX < 0;
  const row = stunned ? YUNA_ACTION.idle
    : dash ? YUNA_ACTION.run
    : cast ? YUNA_ACTION.cast
    : firing && diagonal ? aimY < 0 ? YUNA_ACTION.up : YUNA_ACTION.down
    : moving ? YUNA_ACTION.run : firing ? YUNA_ACTION.fire : YUNA_ACTION.idle;
  const column = stunned ? 0 : dash ? phase(player.dashDuration - player.dashTimer, player.dashDuration || .16)
    : cast ? phase(now - lastCast, YUNA_CAST_TIME)
    : row === YUNA_ACTION.run ? cycle(now, 12)
    : firing ? phase(shotAge, .19) : reduced ? 0 : cycle(now, 4.5);
  const recoil = reduced || !firing ? 0 : 3.7 * Math.max(0, 1 - shotAge / .115) ** 2;
  return { row, column, flipX, dash, firing, cast, recoil, angle };
}

export function yunaMuzzle(pose: ReturnType<typeof yunaPose>, size: number) {
  const [x, y] = EMITTERS[pose.row][pose.column];
  return {
    x: (x - 64) * (pose.flipX ? -1 : 1) * size / 128 - Math.cos(pose.angle) * pose.recoil,
    y: (y - 64) * size / 128 - Math.sin(pose.angle) * pose.recoil,
    angle: pose.angle,
  };
}

export function isSonarWave(type: string) {
  return type === 'sonarBeacon' || type === 'rescueBuoy' || type === 'tidalTow'
    || type === 'whaleSong' || type === 'tidalEcho';
}
