import { terminalShapeHits } from './terminalObjectives.js';
import { PARRY_BUFFER, PERFECT_PARRY } from './bossTiming.js';

const EPS = 1e-6;
const PARRY = .52;

// The leading edge of a volley is the only input deadline. A sweep is one
// volley even while its segment moves. The first commitment spends the cast.
export function beginHelio(p) {
  const first = p.zones[0];
  p.helio = {
    order: 1, phase: 'warning', remaining: first.warning, duration: first.warning,
    parryStart: PARRY, perfectStart: PERFECT_PARRY, queued: false, spent: false,
    guardOrder: 0, guardUntil: 0, perfect: false, evadeOrder: 0, evadeSuccess: false,
    earlyUntil: 0, committed: 0,
  };
}

// Test the painted arc, not just the first position of the rotating beam.
// The dash must start in danger and actually clear the sweep by ignition.
function threatens(shape, player) {
  if (terminalShapeHits(shape,player)) return true;
  if (!shape.sweep) return false;
  const dx = player.x-shape.ox, dy = player.y-shape.oy;
  const d = Math.hypot(dx,dy);
  const delta = Math.atan2(dy,dx)-shape.angle;
  const angle = Math.atan2(Math.sin(delta),Math.cos(delta)) * Math.sign(shape.sweep);
  if (angle >= 0 && angle <= Math.abs(shape.sweep)) return d + player.radius >= shape.inner - shape.width/2;
  const end = shape.angle + shape.sweep;
  return terminalShapeHits({...shape, x:shape.ox+shape.inner*Math.cos(end), y:shape.oy+shape.inner*Math.sin(end),
    x2:shape.ox+2000*Math.cos(end),y2:shape.oy+2000*Math.sin(end)},player);
}

function inDanger(p, order, player) {
  return p.zones.some(z => z.order === order && threatens(z.shape,player));
}

export function noteHelioDash(state) {
  const p = state.boss?.activePattern, h = p?.helio;
  if (!h || h.phase !== 'warning' || h.remaining > PARRY+EPS || h.evadeSuccess || p.hit) return;
  if (inDanger(p,h.order,state.player)) h.evadeOrder = h.order;
}

// Use the strike's real start/end and its existing immunity. No damage,
// cooldown reset or extra invulnerability is granted on the return leg.
export function beginHelioReturn(state, x, y) {
  const {player:p,boss:b} = state;
  const docked = state.regionId==='ark-transit' && (b.arkRoute==='fast' || b.arkRoute==='safe');
  if ((state.regionId!=='eclipse-relay' && !docked) || state.phase!=='boss' || !(b.weakness>0) ||
      p.dashTimer>0 || p.helioReturn || p.stunTimer>0) return false;
  const dx=b.x-x, dy=b.y-y;
  const speed=Math.hypot(p.vx,p.vy);
  if (speed<1 || p.vx*dx+p.vy*dy>-.5*speed*Math.hypot(dx,dy)) return false;
  const path={kind:'line',x,y,x2:p.x,y2:p.y,width:2*p.radius};
  if (!terminalShapeHits(path,b)) return false;
  p.helioReturn={x,y,fromX:p.x,fromY:p.y,time:0,duration:.2,actor:p.characterId};
  return true;
}

export function stepHelioReturn(state,dt) {
  const p=state.player, r=p.helioReturn;
  if (!r) return false;
  if (p.dashTimer>0 || p.stunTimer>0 || r.actor!==p.characterId || state.phase!=='boss') {
    p.helioReturn=null;
    return false;
  }
  r.time+=dt;
  const t=Math.min(1,r.time/r.duration);
  const ease=t*t*(3-2*t);
  const x=r.fromX+(r.x-r.fromX)*ease, y=r.fromY+(r.y-r.fromY)*ease;
  p.vx=(x-p.x)/dt;
  p.vy=(y-p.y)/dt;
  if (r.time+EPS>=r.duration) p.helioReturn=null;
  return true;
}

export function pressHelioParry(state) {
  const p = state.boss?.activePattern, h = p?.helio;
  if (!h || h.phase !== 'warning' || h.spent || h.queued || state.player.stunTimer > 0) return;
  if (h.remaining > PARRY + PARRY_BUFFER + EPS) {
    h.earlyUntil = Math.min(p.elapsed+.42,p.elapsed+h.remaining-PARRY-PARRY_BUFFER);
    return;
  }
  // Never upgrade an early press to perfect by waiting or mashing.
  h.queued = true;
  h.perfect = h.remaining <= PERFECT_PARRY + EPS;
}

export function advanceHelio(p) {
  const h = p.helio;
  if (!h) return;
  const z = p.zones.find(zone => p.elapsed < zone.start + zone.warning + zone.duration);
  if (!z) return;
  const fire = z.start+z.warning;
  if (p.pockets && h.order!==z.order) {
    const next = p.pockets[z.order-1];
    // A completed breach stays banked until hit. Partial hold time never
    // carries across the dark gap between attacks.
    next.secured = p.counter.secured && !p.hit;
    next.hold = next.secured ? next.required : 0;
    p.counter = next;
  }
  h.order = z.order;
  h.phase = p.elapsed < z.start ? 'rest' : p.elapsed < fire ? 'warning' : 'active';
  h.remaining = (h.phase === 'active' ? fire+z.duration : fire) - p.elapsed;
  h.duration = h.phase === 'active' ? z.duration : z.warning;
  if (h.queued && h.remaining <= PARRY+EPS && h.phase === 'warning') {
    h.committed = z.order;
    h.spent = true;
    h.queued = false;
  }
}

export function onHelioFire(state,p,z,emit) {
  const h = p.helio;
  if (!h) return;
  if (h.committed === z.order || h.queued) {
    h.spent = true;
    h.queued = false;
    h.guardOrder = z.order;
    h.guardUntil = z.start + z.warning + z.duration;
    emit('bossParrySuccess',{terminal:true,pattern:p.type,order:z.order,perfect:h.perfect,
      playerX:state.player.x,playerY:state.player.y,x:p.x,y:p.y,duration:z.duration});
  } else if (h.evadeOrder === z.order && !p.hit && !inDanger(p,z.order,state.player)) {
    h.evadeSuccess = true;
    emit('helioEvade',{pattern:p.type,order:z.order});
  }
}

export function finishHelio(state,p,emit) {
  const {boss} = state, h = p.helio;
  const precise = !p.hit && (h.evadeSuccess || (h.guardOrder && h.perfect));
  const linked = !p.hit && (precise || boss.breach) && boss.relayCharges > 0;
  if (precise) boss.weakness += .6;
  if (linked) {
    boss.relayCharges--;
    for (const ability of Object.values(state.manualAbilities)) {
      ability.cooldown = Math.max(0,ability.cooldown-1.5);
    }
  }
  boss.helioOpening = {precise:!!precise,linked:!!linked,evaded:h.evadeSuccess};
  boss.exposureDuration = boss.weakness;
  emit('helioOpening',{pattern:p.type,duration:boss.weakness,breach:boss.breach,
    precise:!!precise,linked:!!linked,remaining:boss.relayCharges||0});
}
