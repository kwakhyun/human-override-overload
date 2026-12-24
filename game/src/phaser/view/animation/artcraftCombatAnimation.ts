/** Eight authored temporal cells; progression is derived only from simulation state. */
export const ARTCRAFT_COMBAT_COLUMNS = 8;
const clamp = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;

/** Pure scalar sampling avoids allocating frame records in the render loop. */
export function artcraftLifetimeFrame(progress: number) {
  return Math.min(ARTCRAFT_COMBAT_COLUMNS - 1, Math.floor(clamp(progress) * ARTCRAFT_COMBAT_COLUMNS));
}

export function artcraftStratosFrame(sweeping: boolean, warningProgress: number, sweepProgress: number) {
  if (!sweeping) return Math.min(1, Math.floor(clamp(warningProgress) * 2));
  return 2 + Math.min(5, Math.floor(clamp(sweepProgress) * 6));
}

/** The ward holds its active motif until simulation time enters dissipation. */
export function artcraftWardFrame(progress: number, time: number) {
  const phase = clamp(progress);
  if (phase < 0.1) return Math.min(1, Math.floor(phase * 20));
  if (phase > 0.9) return 7;
  return 2 + Math.floor(Math.max(0, Number.isFinite(time) ? time : 0) * 7) % 3;
}

/** A projectile may remain damaging beyond one short cast animation. */
export function artcraftProjectileFrame(age: number, life: number) {
  const elapsed = Math.max(0, Number.isFinite(age) ? age : 0);
  const remaining = Math.max(0, Number.isFinite(life) ? life : 0);
  return artcraftLifetimeFrame(elapsed / Math.max(0.001, elapsed + remaining));
}

/** Keep the sustained rotor in active material poses; collapse only at expiry. */
export function artcraftRotorFrame(progress: number, angle: number) {
  const phase = clamp(progress);
  if (phase < 0.08) return Math.min(1, Math.floor(phase / 0.08 * 2));
  if (phase >= 0.9) return 7;
  const turn = Number.isFinite(angle) ? ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) : 0;
  return 2 + Math.floor(turn / (Math.PI * 2) * 3);
}
