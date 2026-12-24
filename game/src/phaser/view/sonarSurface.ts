import type Phaser from 'phaser';

const TAU = Math.PI * 2;
const frames = {
  ping: [0, 0, 512, 512],
  whale: [512, 0, 512, 256],
  buoy: [512, 256, 128, 128],
  bolt: [512, 384, 128, 64],
  flare: [512, 448, 128, 64],
  shield: [640, 256, 256, 256],
  spray: [896, 256, 128, 128],
} as const;
export type SonarFrame = keyof typeof frames;

// Bake the optical layers once per equipped sortie. The scene owns a private
// texture (no HTTP requests) and all sprites reference subframes of it.
export function createSonarSurface(scene: Phaser.Scene, low: boolean) {
  const canvas = document.createElement('canvas');
  const scale = low ? .5 : 1;
  canvas.width = 1024 * scale; canvas.height = 512 * scale;
  const c = canvas.getContext('2d')!;
  c.scale(scale, scale);
  const ink = '#041d33', foam = '#efffff', mint = '#66ffe4', deep = '#0086b3', amber = '#ffc578';
  function paint(name: SonarFrame, draw: () => void) {
    const [x,y,w,h] = frames[name];
    c.save(); c.translate(x, y);
    c.beginPath(); c.rect(2, 2, w - 4, h - 4); c.clip();
    c.lineJoin = 'round'; c.lineCap = 'round';
    draw();
    c.restore();
  }
  const glow = (color: string, width: number) => { c.shadowColor = color; c.shadowBlur = width * scale; };
  const arc = (x: number, y: number, r: number, width: number, color: string, a = 0, b = TAU) => {
    c.strokeStyle = color; c.lineWidth = width;
    c.beginPath(); c.arc(x, y, r, a, b); c.stroke();
  };
  const path = (d: string, color: string, width = 1) => {
    c.strokeStyle = color; c.lineWidth = width; c.stroke(new Path2D(d));
  };
  const fill = (d: string, color: string | CanvasGradient) => {
    c.fillStyle = color; c.fill(new Path2D(d));
  };
  const wash = (x: number, y: number, r: number, color: string) => {
    const grd = c.createRadialGradient(x,y,0,x,y,r);
    grd.addColorStop(0, color); grd.addColorStop(1, color.slice(0, 7) + '00');
    c.fillStyle = grd; c.fillRect(x - r, y - r, r*2, r*2);
  };

  paint('ping', () => {
    c.translate(256,256);
    const wave = c.createRadialGradient(0,0,136,0,0,254);
    for (const [at,color] of [[0, '#07709000'],[.58,'#11aac317'],[.8,'#4effdc68'],[.864,'#abfff4a8'],[.92,'#47f8ff52'],[1,'#098dcb00']] as const) wave.addColorStop(at,color);
    c.fillStyle = wave; c.fillRect(-256,-256,512,512);
    glow(mint, 9);
    arc(0,0,237,2.8,'#affff5d8');
    glow(mint, 0);
    arc(0,0,219,1.8,'#63c9ed8a');
    for (let i = 0; i < 96; i++) {
      c.rotate(TAU/96);
      if (i % 8 === 0) {
        arc(0,0,231,3.5,foam,-.085,.085);
        arc(0,0,212,1.8,'#93fffac2',-.15,.15);
        fill('M227 0 L218 -4 L218 4 Z',foam);
      } else {
        c.fillStyle = i % 2 ? '#caf4ff88' : mint;
        c.fillRect(224,-.9,i % 2 ? 4 : 7,1.8);
      }
    }
  });
  paint('buoy', () => {
    wash(64,66,61,'#18e9e5ab');
    c.translate(64,64);
    for (let i = 0; i < 3; i++) {
      c.rotate(TAU/3);
      fill('M-18 -21 L-13 -47 L0 -51 L13 -47 L18 -21 L9 -9 H-9 Z',ink);
      fill('M-12 -25 L-9 -43 L0 -47 L9 -43 L12 -25 Z','#a5d8e9');
      fill('M-10 -25 L0 -42 L11 -25 Z','#54819c');
      path('M-8 -40 L0 -43 L8 -40',amber,5);
    }
    arc(0,0,25,13,ink); arc(0,0,24,4,mint); arc(0,0,16,6,deep);
    glow(mint,15); arc(0,0,10,6,foam);
    c.fillStyle = foam; c.fillRect(-3,-3,6,6);
  });
  paint('shield', () => {
    c.translate(128,128);
    const border = c.createRadialGradient(0,0,36,0,0,123);
    border.addColorStop(0,'#7dffff00'); border.addColorStop(.66,'#50d9ff20');
    border.addColorStop(.86,'#6bffd8a3'); border.addColorStop(1,'#39b9fb00');
    c.fillStyle = border; c.fillRect(-124,-124,248,248);
    c.save(); c.beginPath(); c.arc(0,0,109,0,TAU); c.clip();
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      const x = i * 30, y = j * 34.64 + (i % 2) * 17.32;
      const r = Math.hypot(x,y);
      if (r < 58 || r > 130) continue;
      c.save(); c.translate(x,y); c.globalAlpha = Math.min(.6,(r-57)/94);
      path('M20 0 L10 17.32 L-10 17.32 L-20 0 L-10 -17.32 L10 -17.32 Z',mint,1.6);
      c.restore();
    }
    c.restore();
    for(let i = 0; i < 6; i++) {
      c.rotate(TAU/6);
      glow(mint,10); arc(0,0,107,3.5,foam,-.41,.41);
      glow(mint,0); arc(0,0,115,4,amber,-.14,.14);
      path('M96 -7 L100 0 L96 7',foam,3);
    }
  });
  paint('bolt', () => {
    c.translate(0,32);
    glow(mint,10);
    fill('M3 0 L89 -7 L79 -17 L124 0 L79 17 L89 7 Z',deep);
    fill('M15 0 L91 -5 L83 -13 L124 0 L83 13 L91 5 Z',mint);
    glow(mint,0); fill('M20 0 L96 -3 L89 -9 L122 0 L89 9 L96 3 Z',foam);
    for (const v of [45,58,71]) path('M'+v+' -9 l8 9 -8 9',amber,3);
  });
  paint('flare', () => {
    wash(64,32,30,'#6bfff6e8'); glow(mint,8);
    fill('M4 32 L55 29 L47 17 L61 26 L64 4 L67 26 L82 16 L73 29 L124 32 L72 35 L81 48 L67 39 L64 60 L61 39 L47 49 L56 35 Z',foam);
  });
  paint('spray', () => {
    c.translate(64,64); glow(mint,6);
    for(let i=0;i<21;i++) {
      c.rotate(2.4);
      const z = 30+(i*7)%27;
      c.fillStyle = i%4===0 ? amber : mint; c.beginPath();
      c.ellipse(z,0,2 + (i%5)*.88,1.6,0,0,TAU); c.fill();
    }
  });

  // A luminous humpback silhouette with throat pleats, a paired fluke,
  // translucent pectoral fins and acoustic contour lines. It travels through
  // the outer wave once and leaves the central character unobstructed.
  paint('whale', () => {
    const crest = 'M41 155 C72 156 117 122 165 102 Q182 94 183 78 Q195 75 223 86 C268 70 342 47 433 62 Q493 70 494 94 C488 136 412 158 340 151 C233 148 153 167 85 166 L43 175 C56 192 45 220 18 236 Q19 196 9 177 Q4 154 33 115 Q59 68 98 62 Q79 82 67 111 Z';
    const fin = 'M329 125 C283 151 249 197 186 222 Q205 227 231 222 C271 212 319 182 354 139';
    const body = c.createLinearGradient(230,51,260,198);
    body.addColorStop(0,'#75fff5a8'); body.addColorStop(.31,'#0d99bfbb');
    body.addColorStop(.57,'#1563acbf'); body.addColorStop(.8,'#4eeedfaa'); body.addColorStop(1,'#86fbe900');
    glow('#0b9adf',14);
    fill('M280 88 Q254 15 169 12 Q231 38 236 99 Z',body);
    path('M280 88 Q254 15 169 12 Q231 38 236 99',mint,2);
    fill(crest,body);
    path(crest,mint,3.9); glow(mint,0);
    c.save(); c.clip(new Path2D(crest));
    for (let k=0;k<15;k++) {
      const y=69+k*5;
      path('M9 '+(y+66)+' C169 '+(y+89)+' 223 '+(y-13)+' 505 '+(y+7),'#8cfff56e',1.3);
    }
    for (let i=0; i<190; i++) {
      c.fillStyle = i % 9 === 0 ? amber : '#d6fffaaf';
      c.beginPath(); c.arc(i * 97 % 500, 64 + (i * i * 71) % 92, i%5===0?2:1, 0, TAU); c.fill();
    }
    for(let i=0;i<10;i++) path('M'+(371+i*12)+' 97 Q'+(374+i*14)+' 144 '+(310+i*9)+' 161','#b9fff5bf',2);
    c.restore();
    path('M359 111 Q430 82 493 94',foam,3);
    fill(fin,body); path(fin,mint,3);
    path('M318 144 Q263 202 208 217','#b3fff4ba',1.8);
    glow(amber,9); arc(369,104,4,4,amber); arc(369,104,1,2,foam);
    glow(mint,10); path('M196 85 C260 81 335 44 422 60',foam,3);
  });
  const sheet = scene.textures.addCanvas('yuna-local-sonar', canvas)!;
  for (const [id,[x,y,w,h]] of Object.entries(frames)) sheet.add(id, 0, x*scale, y*scale, w*scale, h*scale);
  const release = () => {
    scene.events.off('shutdown', release); scene.events.off('destroy', release);
    sheet.destroy();
  };
  scene.events.once('shutdown', release); scene.events.once('destroy', release);
  return sheet;
}
