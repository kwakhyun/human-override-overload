// Presentation-only sampling. Never infer a hit, dash cost or collision from
// the visual radius. Replay, pause and slow motion all use simulation seconds.
export function waveProgress(life: number, duration: number) {
  if (!Number.isFinite(life) || !Number.isFinite(duration) || duration <= 0) return 1;
  return 1 - Math.min(1, Math.max(0, life / duration));
}

export function waveRadius(wave: { life: number; maxLife: number; maxRadius?: number; radius?: number }, reduced = false) {
  if (Number.isFinite(wave.radius)) return Math.max(0, wave.radius!);
  const max = Number.isFinite(wave.maxRadius) ? Math.max(0, wave.maxRadius!) : 60;
  if (reduced) return max;
  const remaining = 1 - waveProgress(wave.life, wave.maxLife);
  return max * (1 - .96 * remaining * remaining);
}

export function isPhaseWave(type: string) {
  return type === 'resonanceBurst' || type === 'perfectDodge' || type === 'yunaPulse' || type === 'characterTag';
}

export function phaseDashTrail(seconds: number, duration: number) {
  if (!(duration > 0 && seconds >= 0 && seconds < duration + .18)) return 0;
  const decay = Math.max(0, seconds - duration) / .18;
  return 1 - decay * decay;
}

// A switch opportunity draws two inward arrows. Once handed off, the same
// pair becomes an expiring pair of protective arcs around the recipient.
export function relaySignal(relay: { window: number; active: number } | undefined, canSwitch: boolean) {
  if (!relay) return null;
  if (relay.active > 0) return { active: true, fraction: Math.min(1, relay.active / 5) };
  if (canSwitch && relay.window > 0) return { active: false, fraction: Math.min(1, relay.window / 3) };
  return null;
}
