import * as THREE from 'three';
import type { TerrainDefinition } from './buildRegionalEnvironment';

// One local texture per sortie, shared by the route and boss room. Keep the
// contrast away from the middle of the plate where the operative spawns.
const TAU = Math.PI * 2;
const petals: Record<string, number> = {
  transit: 8, glass: 5, archive: 12, foundry: 8, storm: 10, gene: 6, eclipse: 12, ark: 4, throne: 6,
};

export function makeLaunchPlate(theme: TerrainDefinition) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(512, 512);
  const shade = (a: number, b: number, strength: number) =>
    '#' + new THREE.Color(a).lerp(new THREE.Color(b), strength).getHexString();
  const base = shade(theme.dark, theme.floor, theme.style === 'glass' ? .76 : .47);
  const accent = shade(theme.accent, 0xd7ffff, .35);
  const light = shade(theme.trim, 0xfff6ed, .15);
  const edge = shade(theme.steel, theme.accent, .15);
  const oxide = shade(theme.dark, 0x000009, .62);
  const accentDim = shade(theme.dark, theme.accent, .24);
  const count = petals[theme.style] ?? 8;
  const pitch = TAU / count;
  const arc = (radius: number, start: number, end: number, width: number, color: string | CanvasGradient) => {
    ctx.strokeStyle = color;
    ctx.beginPath(); ctx.arc(0, 0, radius, start, end);
    ctx.lineWidth = width; ctx.stroke();
  };
  const circle = (radius: number, width: number, color: string | CanvasGradient) => arc(radius, 0, TAU, width, color);
  const casing = ctx.createLinearGradient(-380, -510, 330, 530);
  for (const [pos, color] of [[0, edge], [.19, base], [.48, oxide], [.65, base], [1, oxide]] as const) {
    casing.addColorStop(pos, color);
  }
  const steel = ctx.createLinearGradient(-380,-350, 335,420);
  for (const [pos, color] of [[0, light], [.12, edge], [.26, oxide], [.58, edge], [.9, oxide], [1, light]] as const) {
    steel.addColorStop(pos, color);
  }
  ctx.fillStyle = casing; ctx.fillRect(-512, -512, 1024, 1024);

  // Two rows of hydraulically locked leaves with recessed seams. The actual
  // floor remains level and the collision model is independent of the seal.
  for (let i = 0; i < count; i++) {
    ctx.save(); ctx.rotate(i * pitch);
    const blade = new Path2D();
    blade.arc(0, 0, 316, 0, pitch);
    blade.lineTo(Math.cos(pitch * 1.46) * 144, Math.sin(pitch * 1.46) * 144);
    blade.arc(0, 0, 144, pitch * 1.46, pitch * .46, true);
    blade.closePath();
    ctx.fillStyle = i % 2 ? base + 'c8' : base + '92'; ctx.fill(blade);
    ctx.lineWidth = 6; ctx.strokeStyle = oxide; ctx.stroke(blade);
    ctx.translate(0, 3); ctx.lineWidth = 2; ctx.strokeStyle = edge; ctx.stroke(blade);
    ctx.rotate(pitch * .6);
    ctx.fillStyle = oxide; ctx.fillRect(264,-8, 28,16);
    ctx.fillStyle = edge; ctx.fillRect(264,-6, 24,4);
    ctx.fillStyle = accentDim; ctx.fillRect(266,-2, 13,3);
    ctx.restore();
  }
  circle(147, 14, oxide); circle(144, 3, edge);
  circle(126, 4, oxide); circle(123, 1.8, edge);
  circle(324, 23, oxide); circle(318, 6, steel);
  circle(348, 14, steel); circle(378, 45, oxide);
  circle(405, 6, edge); circle(448, 65, casing);
  circle(478, 7, steel); circle(490, 12, oxide);
  circle(501, 7, steel); circle(510, 12, oxide);

  for (let i = 0; i < 144; i++) {
    ctx.save(); ctx.rotate(i * TAU / 144);
    ctx.fillStyle = i % 3 === 0 ? edge : base;
    ctx.fillRect(360, -3, 35, 8);
    ctx.fillStyle = oxide; ctx.fillRect(360,-3, 6, 8);
    ctx.fillStyle = edge; ctx.fillRect(331, -1.4, i % 6 === 0 ? 12 : 5, 2.8);
    ctx.restore();
  }
  for (let i = 0; i < count; i++) {
    ctx.save(); ctx.rotate(i * pitch);
    arc(438, .008, pitch - .008, 64, oxide);
    arc(437, .012, pitch - .012, 59, base);
    arc(454, .016, pitch - .014, 20, casing);
    arc(433, .022, pitch - .022, 4, edge);
    arc(452, .065, pitch - .065, 9, oxide);
    arc(420, .023, pitch - .023, 9, oxide);
    arc(420, .034, pitch * .48, 4, accentDim);
    for (let k = 0; k < 2; k++) {
      const a = k === 0 ? .034 : pitch - .034;
      const x = Math.cos(a) * 450, y = Math.sin(a) * 450;
      ctx.fillStyle = oxide; ctx.beginPath(); ctx.arc(x,y,7,0,TAU); ctx.fill();
      ctx.fillStyle = edge; ctx.fillRect(x-3,y-5,6,5);
    }
    ctx.shadowBlur = 19; ctx.shadowColor = accent;
    arc(451, pitch * .31, pitch * .69, 7, accent);
    arc(451, pitch * .31, pitch * .69, 2, '#edffff');
    ctx.shadowBlur = 0;
    ctx.rotate(pitch * .5);
    const tab = new Path2D('M308 -16 L322 -29 L397 -29 L410 -16 L410 16 L397 29 L322 29 L308 16 Z');
    ctx.fillStyle = oxide; ctx.fill(tab); ctx.lineWidth = 3; ctx.strokeStyle = edge; ctx.stroke(tab);
    ctx.fillStyle = base; ctx.fillRect(327, -22, 69, 44);
    ctx.fillStyle = edge; ctx.fillRect(327, -22, 65, 4);
    ctx.fillStyle = oxide; ctx.fillRect(344, -16, 51, 32);
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = k === 3 ? accentDim : edge; ctx.fillRect(348 + k * 12, -13, 5, 26);
    }
    ctx.restore();
  }

  // Directional machining and pitting. Seeded once on construction; nothing
  // here is uploaded on a frame tick or consumes gameplay randomness.
  let seed = count * 17;
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  for (let i = 0; i < 24000; i++) {
    ctx.fillStyle = i % 3 ? '#04091422' : '#f6f6f412';
    ctx.fillRect(rand() * 1024 - 512, rand() * 1024 - 512, 1 + rand() ** 6 * 41, 1 + rand());
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
