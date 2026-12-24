import { terminalShapeHits } from './terminalObjectives.js';
import { PARRY_BUFFER, PERFECT_PARRY } from './bossTiming.js';

const EPS = 1e-6;
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const launch = z => z.start+z.warning;
const end = z => launch(z)+z.duration;

// The echo is usually the first blast site. If the player's trail doubled
// back, find a nearby disc clear of every later mine and the boss hull.
function echoSite(zones, boss) {
  const origin=zones[0].shape;
  for (const radius of [0,70,135,200,260]) {
    for(let i=0;i<(radius?16:1);i++){
      const angle=i*Math.PI/8;
      const site={x:origin.x+Math.cos(angle)*radius,y:origin.y+Math.sin(angle)*radius,
        radius:70,label:'잔향 회수'};
      if(site.x<155 || site.x>1765 || site.y<155 || site.y>925 ||
        dist(site,boss)<boss.radius+site.radius+12) continue;
      if(zones.slice(1).every(z=>!terminalShapeHits(z.shape,site))) return site;
    }
  }
  return null;
}

// A ring is parried when its leading rim reaches the hull, not when the
// emitter ignites. Moving toward or away from the rim changes the estimate.
function impact(z,player) {
  const s=z.shape;
  if(s.kind!=='ring')return launch(z);
  const travel=dist(s,player)-s.origin-s.width/2-player.radius;
  return launch(z)+Math.max(0,travel)*z.duration/s.expand;
}

function hazardAt(z,player){
  const s=z.shape;
  if(s.kind!=='ring')return terminalShapeHits(s,player);
  const d=dist(s,player);
  if(d<s.origin-s.width/2-player.radius)return false;
  return terminalShapeHits({...s,radius:Math.max(s.origin,d)},player);
}

// A cleared echo can be safe while the path to it crosses a live mine.
// Flag the closest marked obstruction, never a mine the player cannot see.
function blockedApproach(p,player) {
  const h=p.chrono, goal=h.plannedGoal;
  if(!goal || p.hit || h.secured)return null;
  const dx=goal.x-player.x,dy=goal.y-player.y;
  const d2=dx*dx+dy*dy;
  if(d2<=goal.radius**2)return null;
  let nearest=null, range=1;
  for(const z of p.zones){
    if(z.order===1 || z.order===h.guardOrder || p.elapsed<z.start || p.elapsed>=end(z))continue;
    const s=z.shape;
    const t=((s.x-player.x)*dx+(s.y-player.y)*dy)/d2;
    if(t<=0 || t>=range)continue;
    const x=player.x+dx*t, y=player.y+dy*t;
    if(Math.hypot(s.x-x,s.y-y)>s.radius+player.radius)continue;
    nearest={order:z.order,x,y};
    range=t;
  }
  return nearest;
}

function nextBeat(p,player) {
  const h=p.chrono;
  const next=p.zones.find(z=>!z.resolved);
  h.phase=next?'warning':'active';
  h.order=next?.order??p.steps;
  const at=next?impact(next,player):p.duration;
  h.remaining=Math.max(0,at-p.elapsed);
  h.duration=next?at-next.start:Math.max(.1,p.duration-launch(p.zones.at(-1)));
  h.threatened=!!next && p.elapsed>=next.start && hazardAt(next,player);
  h.active=p.zones.some(z=>p.elapsed>=launch(z)&&p.elapsed<end(z)&&z.order!==h.guardOrder);
  h.danger=p.zones.some(z=>p.elapsed>=launch(z)&&p.elapsed<end(z)&&z.order!==h.guardOrder&&terminalShapeHits(z.shape,player));
  h.blocker=blockedApproach(p,player);
}

export function beginChrono(p,boss,player) {
  const mine=p.type==='wakeMines';
  const plannedGoal=mine?echoSite(p.zones,boss):null;
  const release=end(p.zones[0]);
  // Two mines can be only 0.55 s apart. Allow a real walk back *after*
  // detonation without advancing any of the subsequent attack deadlines.
  if(plannedGoal)p.duration=Math.max(p.duration,release+1.6);
  p.chrono={spent:false,queued:false,guardOrder:0,perfect:false,dashOrder:0,evaded:false,
    parryStart:.52,perfectStart:PERFECT_PARRY,earlyUntil:0,departed:false,railTolerance:55,
    passes:0,hold:0,required:.4,secured:false,plannedGoal,goal:null,release};
  nextBeat(p,player);
}

export function pressChronoParry(state) {
  const p=state.boss?.activePattern,h=p?.chrono;
  if (!h || h.spent || h.queued || h.phase!=='warning' || state.player.stunTimer>0 || !h.threatened) return;
  if(h.remaining>h.parryStart+PARRY_BUFFER+EPS){
    h.earlyUntil=Math.min(p.elapsed+.38,p.elapsed+h.remaining-h.parryStart-PARRY_BUFFER);
    return;
  }
  h.queued=true;
  h.target=h.order;
  h.perfect=h.remaining<=h.perfectStart+EPS;
}

export function noteChronoDash(state) {
  const p=state.boss?.activePattern,h=p?.chrono;
  if(!h || p.hit || h.evaded || h.phase!=='warning' || !h.threatened || h.remaining>h.parryStart+EPS)return;
  h.dashOrder=h.order;
}

// Resolve only this order. Mines and expanding rings may still be live
// when the next attack arrives. A reflection never cancels those hazards.
export function chronoContact(state,p,z,emit) {
  const h=p.chrono;
  if(!h || z.resolved || p.elapsed+EPS<impact(z,state.player))return;
  const player=state.player, ring=z.shape.kind==='ring';
  z.resolved=true;
  const unsafe=hazardAt(z,player);
  if(h.queued && h.target===z.order){
    h.queued=false;
    h.spent=true;
    h.guardOrder=z.order;
    emit('bossParrySuccess',{terminal:true,pattern:p.type,order:z.order,perfect:h.perfect,
      playerX:player.x,playerY:player.y,x:p.x,y:p.y,duration:end(z)-p.elapsed});
  }else if(h.dashOrder===z.order && !p.hit && !unsafe && (!ring || dist(player,z.shape)>z.shape.origin)){
    h.evaded=true;
    emit('chronoEvade',{pattern:p.type,order:z.order});
  }
}

function crossRing(z,player,h){
  if(!z.resolved || z.crossed || z.order===h.guardOrder)return;
  const s=z.shape,d=dist(player,s);
  if(d<s.radius-s.width/2-player.radius) {
    z.crossed=true;
    if(z.inGap && !z.clipped)h.passes++;
  }else if(d<=s.radius+s.width/2+player.radius){
    if(terminalShapeHits(s,player))z.clipped=true;
    else z.inGap=true;
  }
}

export function advanceChrono(state,p,dt,emit){
  const h=p.chrono,player=state.player;
  if(!h)return;
  const first=p.zones[0];
  if(p.railExit && first.fired && p.elapsed<h.release && !terminalShapeHits(first.shape,player))h.departed=true;
  if(p.elapsed>=h.release)h.goal=h.plannedGoal;
  if(p.type==='gravityWake')for(const z of p.zones)crossRing(z,player,h);
  if(p.hit){
    h.hold=0; h.secured=false;
  }else if(!h.secured){
    const inRail=p.railExit?.returned && h.departed && Math.abs(player.y-p.railExit.y)<=h.railTolerance;
    const inEcho=h.goal && dist(h.goal,player)+player.radius<=h.goal.radius;
    const valid=Math.min(dt,Math.max(0,p.elapsed-h.release));
    h.hold=inRail||inEcho?Math.min(h.required,h.hold+valid):0;
    if(h.hold+EPS>=h.required || h.passes>=2){
      h.secured=true;
      h.hold=h.required;
      emit('chronoRewind',{pattern:p.type,order:h.order,x:player.x,y:player.y});
    }
  }
  nextBeat(p,player);
}

export function finishChrono(state,p,emit) {
  const b=state.boss,h=p.chrono;
  const precise=!p.hit && (h.evaded || (h.guardOrder>0 && h.perfect));
  const linked=b.breach && b.arkCharges>0;
  if(precise)b.weakness+=.6;
  if(linked){
    b.arkCharges--;
    if(b.arkRoute==='fast')b.weakness+=.7;
    else for(const skill of Object.values(state.manualAbilities))skill.cooldown=Math.max(0,skill.cooldown-2);
  }
  b.weakness=Math.round(b.weakness*10)/10;
  b.exposureDuration=b.weakness;
  b.chronoOpening={precise,linked,rewind:b.breach,route:b.arkRoute};
  emit('chronoOpening',{...b.chronoOpening,pattern:p.type,duration:b.weakness,remaining:b.arkCharges||0});
}
