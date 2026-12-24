import type Phaser from 'phaser';
import { STYLE, type Kit, type CrewPose } from './animation/crewAnimation';

type Ink = Phaser.GameObjects.Graphics;
const WHITE = 0xf5fbff, TAU = Math.PI*2;
function dash(g: Ink, x: number, y: number, a: number, from: number, to: number,
    side: number, width: number, tint: number, opacity: number) {
  const u = Math.cos(a), v = Math.sin(a);
  const sx = x-side*v, sy = y+side*u;
  g.lineStyle(width,tint,opacity).lineBetween(sx+from*u,sy+from*v,sx+to*u,sy+to*v);
}
function ribbon(g: Ink, x: number, y: number, r: number, a: number, span: number,
    color: number, alpha: number, width = 3) {
  // Short segments taper at the trailing end and finish with a bright bead.
  for (let i = 0; i < 6; i++) {
    const p = (i+1)/6;
    const start = a+span*(p-7/6), end = a+span*(p-1);
    g.lineStyle(width*p,color,p*alpha).lineBetween(x+Math.cos(start)*r,y+Math.sin(start)*r,
      x+Math.cos(end)*r,y+Math.sin(end)*r);
  }
  g.fillStyle(WHITE,alpha).fillCircle(x+r*Math.cos(a),y+r*Math.sin(a),width*.57);
}

// Draw a compact, player-local response. Only the simulation's telegraphs
// specify hit areas. The hand and weapon effects never indicate a safe zone.
export function drawCrewAction(g: Ink, pose: CrewPose, x: number, y: number,
    size: number, reduced: boolean, low: boolean) {
  const {kit, angle, shot, flash, casting, firing, muzzle, flipX} = pose;
  const {light,accent} = STYLE[kit];
  const k = size/88, mx = x+muzzle.x, my = y+muzzle.y;
  if (casting) {
    const t = pose.cast;
    const a = reduced ? .4 : Math.sin(Math.PI*t);
    const extent = size*(reduced ? .32 : .20+.24*t);
    const turn = reduced ? 0 : t*3.5*(flipX?-1:1);
    if (kit === 'aegis') {
      // EMP capacitor shutters open on the third cel.
      for (let i=0;i<6;i++) {
        const u = i*TAU/6;
        dash(g,mx,my,u,extent*.22,extent*.58,0,2.6*k,light,a);
      }
      g.fillStyle(WHITE,a*.85).fillCircle(mx,my,4*k);
    } else if (kit === 'mika') {
      ribbon(g,x,y,extent,turn,1.8,accent,a,4*k);
      ribbon(g,x,y,extent+6*k,turn+Math.PI,1.8,light,a,4*k);
    } else if (kit === 'vesper') {
      // Collapse the range rails over the shoulder, keeping the reticle free.
      for (const i of [-1,1]) {
        dash(g,mx,my,angle,-.56*size,extent*.22,i*extent*.32,1.8*k,light,a);
        dash(g,mx,my,angle,-.24*size,0,i*extent*.22,2.8*k,WHITE,a);
      }
    } else if (kit === 'nox') {
      for (let i=0;i<4;i++) {
        const u = Math.PI*.25+i*Math.PI*.5-turn;
        dash(g,mx,my,u,5*k,size*.23,0,2*k,i%2?accent:light,a);
      }
      g.fillStyle(0x250921,a).fillCircle(mx,my,6*k);
      g.lineStyle(1.5*k,light,a).strokeCircle(mx,my,7*k);
    } else {
      for (const i of [-1,1]) {
        const u = angle+i*(.55-.36*t);
        dash(g,x,y,u,size*.12,size*.59,0,5*k,accent,a*.55);
        dash(g,x,y,u,size*.12,size*.59,0,1.5*k,WHITE,a);
      }
    }
  }
  if (!firing || reduced) return;
  if (kit === 'sword') {
    const side = pose.odd ? 1 : -1;
    const a = angle+side*(pose.attack*2.65-1.1);
    const opacity = .84*Math.sin(Math.PI*pose.attack);
    ribbon(g,x,y,size*.52,a,1.25*side,light,opacity,4*k);
    if (!low) ribbon(g,x,y,size*.42,a-.12*side,1.1*side,accent,opacity*.7,3*k);
  } else if (kit === 'mika') {
    const r = size*.15;
    ribbon(g,mx,my,r,pose.attack*TAU,2.2,pose.odd?light:accent,1-pose.attack,3*k);
    if (!low) ribbon(g,mx,my,r*.75,pose.attack*TAU+Math.PI,1.9,WHITE,1-pose.attack,2*k);
  } else if (flash) {
    const t = shot/.085, alpha = 1-t;
    const length = (kit==='vesper'?41:kit==='nox'?26:21)*k*(1+.7*t);
    dash(g,mx,my,angle,0,length,0,2.2*k,WHITE,alpha);
    for (const side of [-1,1]) {
      const u = angle + side * (kit === 'vesper' ? .09 : kit === 'nox' ? .48 : .26);
      dash(g,mx,my,u,2*k,length*.74,side*1.5*k,2.8*k,light,alpha*.90);
    }
    // One brass streak ejected backward per pulse. Independent of shot count.
    if (kit==='aegis' && !low) {
      dash(g,x,y-12*k,flipX?3.9:-.76,-23*k*t,-23*k*t+4*k,0,2*k,0xffbf76,alpha);
    }
  }
}

// The returning prism's cyan edge and warm core rotate at different rates.
// This shares the projectile layer and its per-device drawing budget.
export function drawHaloBlade(g: Ink, x: number, y: number, angle: number, age: number,
    prism: boolean, low: boolean, reduced: boolean) {
  const radius = prism ? 16 : 13;
  const rotation = reduced ? angle : angle + age * 12;
  const {light,accent} = STYLE.mika;
  g.lineStyle(2.5,light,.83).strokeCircle(x,y,radius);
  if (!low && !reduced) {
    ribbon(g,x,y,radius+3,rotation,1.75,accent,.94,3);
    ribbon(g,x,y,radius-2,rotation+Math.PI,2.15,prism?0xffdc82:WHITE,.88,2);
  }
  for (const side of [-1,1]) {
    dash(g,x,y,rotation,radius*side,(radius+4)*side,0,2.5,side>0?accent:WHITE,.94);
    if (!reduced) dash(g,x,y,angle,-Math.min(47,age*690),-9,side*7,1.8,side>0?accent:light,.6);
  }
}

// Tiny directional accents on confirmed contact. The caller limits the count
// per render pass so a high-level area skill doesn't generate a particle storm.
export function drawCrewHit(g: Ink, kit: Kit, x: number, y: number, angle: number,
    progress: number, scale: number, seed: number) {
  const {light,accent} = STYLE[kit];
  const r = (8+progress*29)*Math.min(1.5,scale);
  const a = (1-progress)**2, w = 1.2+2.4*a;
  if (kit==='sword') {
    const u = angle+((seed&1)?1.15:-1.15);
    dash(g,x,y,u,-r*1.7,r*1.7,0,w+3,accent,a*.55);
    dash(g,x,y,u,-r*1.62,r*1.62,0,w*.66,WHITE,a);
    dash(g,x,y,u,-r*.82,r*.45,6,w*.52,light,a);
  } else if (kit==='mika') {
    ribbon(g,x,y,r*.84,angle+progress*4,1.85,light,a,w);
    ribbon(g,x,y,r*.84,angle+progress*4+Math.PI,1.85,accent,a,w);
  } else if (kit==='vesper') {
    dash(g,x,y,angle,-r*.48,r*2.3,0,w+2,light,a*.68);
    dash(g,x,y,angle,-r*.68,r*2.1,0,w*.5,WHITE,a);
    for (const i of [-1,1]) dash(g,x,y,angle+i*.35,r*.32,r*1.36,0,w*.54,accent,a);
  } else if (kit==='nox') {
    for (let i=0;i<4;i++) {
      const u = angle+Math.PI*(.25+.5*i);
      dash(g,x,y,u,r*.29,r,0,w,i%2?accent:light,a);
    }
  } else {
    for (const i of [-1,0,1]) dash(g,x,y,angle+i*.61,r*.32,r*(i===0?1.57:1),0,w*.78,i?light:WHITE,a);
  }
}
