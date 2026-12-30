// One near miss indicator per volley. Test the pilot's *current* footprint:
// movement can clear the cue, and shots flying away never trigger it.
export function incomingShot(projectiles, player, onlyKind = "") {
  if (!player || player.dead || player.invulnerability > 0) return null;
  let nearest = null, best = .34;
  for (const b of projectiles) {
    if (b.dead || (onlyKind && b.kind !== onlyKind)) continue;
    if (b.kind !== 'rifleman' && b.kind !== 'sniper' && b.kind !== 'bossRage' && b.kind !== 'bossRadial') continue;
    const dx = player.x - b.x, dy = player.y - b.y;
    const speed2 = b.vx * b.vx + b.vy * b.vy;
    const t = (dx * b.vx + dy * b.vy) / speed2;
    if (!(t > 0 && t <= best && t <= b.life)) continue;
    const x = dx - t * b.vx, y = dy - t * b.vy;
    if (x*x + y*y > (player.radius + b.radius)**2) continue;
    nearest = b;
    best = t;
  }
  return nearest;
}
