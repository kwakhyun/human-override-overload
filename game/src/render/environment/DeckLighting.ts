import * as THREE from 'three';
import type { TerrainDefinition } from './buildRegionalEnvironment';
import { FLOOR_COS, FLOOR_SIN } from './projection.js';

type LightEvent = { x: number; y: number; born: number; duration: number; color: number; scale: number };
export type LightingFrame = {
  time: number; quality: string; player: { x: number; y: number; attackTimer?: number; hitFlash?: number };
  reducedMotion?: boolean; resonance?: {active: number; color: string}; hits?: LightEvent[];
};

// A small tileable height field. The channels hold four octaves of separate
// frequencies; LINEAR filtering supplies the interpolation on the GPU.
function lightField() {
  const pixels = new Uint8Array(256 * 256 * 4);
  let seed = 311311;
  for (let channel = 0; channel < 4; channel++) {
    const n = [8, 24, 80, 256][channel];
    const grid = new Uint8Array(n * n);
    for (let i = 0; i < grid.length; i++) {
      seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
      grid[i] = seed >>> 24;
    }
    for (let y = 0; y < 256; y++) {
      const fy = y * n / 256, row = Math.floor(fy);
      for (let x = 0; x < 256; x++) {
        const fx = x * n / 256, col = Math.floor(fx);
        const right = (col + 1) % n, bottom = (row + 1) % n;
        const topMix = THREE.MathUtils.lerp(grid[row * n + col], grid[row * n + right], fx - col);
        const bottomMix = THREE.MathUtils.lerp(grid[bottom * n + col], grid[bottom * n + right], fx - col);
        pixels[(x + y * 256) * 4 + channel] = THREE.MathUtils.lerp(topMix, bottomMix, fy - row);
      }
    }
  }
  const tex = new THREE.DataTexture(pixels, 256, 256, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Shadow direction, sweep speed, exposure and skylight saturation vary by
// location. The cold archive has caustics; solar panels cast slower shadows.
const exposure: Record<string, number[]> = {
  transit: [ .58, .021, .74, .97 ], glass: [ -.76,.045,.84, .68 ],
  archive: [ .23,.051,.96,1.3 ], foundry: [ -.32,.026,.96,1.1 ],
  storm: [ .92,.102,.95,1.04 ], gene: [ -.51,.014,.8,1.1 ],
  eclipse: [ .39,.009,.91,1.02 ], ark: [ -.14,.059,.95,.98 ], throne: [ -.67,.018,.92,1.05 ],
};

export class DeckLighting {
  readonly texture = lightField();
  readonly material: THREE.ShaderMaterial;
  readonly mesh: THREE.Mesh;
  private readonly hits = Array.from({ length: 4 }, () => new THREE.Vector4());
  private readonly colors = Array.from({ length: 4 }, () => new THREE.Color());
  private readonly eye = new THREE.Vector4();
  private readonly screen = new THREE.Vector2();
  private readonly tint = new THREE.Color();

  constructor(theme: TerrainDefinition) {
    const profile = exposure[theme.style] ?? exposure.transit;
    const cool = new THREE.Color(theme.accent).convertLinearToSRGB();
    const warm = new THREE.Color(theme.secondary).convertLinearToSRGB();
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      // One pass computes both darkening and additive light on the existing
      // floor. No scene capture, extra depth buffer or postprocess chain.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: {
        uSky: { value: cool }, uRim: { value: warm }, uGrain: { value: this.texture },
        uProfile: { value: new THREE.Vector4(...profile) }, uScreen: { value: this.screen },
        uTime: { value: 0 }, uEye: { value: this.eye }, uTint: { value: this.tint },
        uHits: { value: this.hits }, uColors: { value: this.colors }, uCount: { value: 0 },
        uDetail: { value: 1 }, uArchive: { value: theme.style === 'archive' ? 1 : 0 },
      },
      vertexShader: `
        varying vec2 deck;
        void main() {
          vec4 pt = modelMatrix * vec4(position, 1.);
          deck = vec2(pt.x, pt.z * ${FLOOR_SIN} - pt.y * ${FLOOR_COS});
          gl_Position = projectionMatrix * viewMatrix * pt;
        }
      `,
      fragmentShader: `
        varying vec2 deck;
        uniform sampler2D uGrain;
        uniform vec2 uScreen;
        uniform vec3 uSky, uRim, uTint;
        uniform vec4 uProfile, uEye;
        uniform float uTime, uDetail, uArchive;
        uniform vec4 uHits[4];
        uniform vec3 uColors[4];
        uniform int uCount;
        float falloff(vec2 p) {
          float d = max(0., 1. - dot(p,p));
          return d*d*d;
        }
        void main() {
          vec2 v = gl_FragCoord.xy / uScreen - .5;
          vec2 p = deck / 920.;
          vec4 noise = texture2D(uGrain, p);
          float field = dot(noise - .5, vec4(.42, .27, .12, .08));
          float drift = uTime * uProfile.y;
          float slat = p.x + p.y * uProfile.x + .1 + .042 * sin(drift);
          float bay = abs(fract(slat) - .5);
          float shade = .97 - .28 * smoothstep(.25, .32, bay)
                        - .13 * (1. - smoothstep(.009, .027, abs(bay - .215)));
          shade *= (1. + field) * uProfile.z;
          shade *= 1. - smoothstep(.04,.49,dot(v,v)) * .55;
          vec3 spill = vec3(.009,.017,.036);
          if (uDetail > .5) {
            vec4 air = texture2D(uGrain, p * .72 + vec2(drift, .32 * drift));
            float beam = 1. - smoothstep(.0,.125,abs(bay - .145));
            spill += uSky * (.027 + beam * .13) * (.19 + air.r * .53 + air.g * .28) * uProfile.w;
            spill += uRim * (.076 * smoothstep(.43,.51,bay)) * noise.r;
            if (uArchive > .5) {
              float ripple = sin((p.x + air.r * .4 + p.y * .42) * 42. + drift * 9.);
              spill += uSky * smoothstep(.76, 1., ripple) * air.r * .07;
            }
          }
          // Keep the target clear in the gloom. Hits bleed their actual
          // ability hue onto the steel below them as they decay.
          vec2 hero = deck - uEye.xy;
          float pool = falloff(hero / 330.);
          spill += uTint * (pool * .069 + falloff(hero / 132.) * uEye.z);
          shade += pool * .16;
          for (int i = 0; i < 4; ++i) {
            if (i >= uCount) break;
            spill += uColors[i] * falloff((deck - uHits[i].xy) * uHits[i].z) * uHits[i].w;
          }
          gl_FragColor = vec4(spill, clamp(shade - uEye.w, .12, 1.));
        }
      `,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(6600, 6600 / FLOOR_SIN), this.material);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(2048, 12, 2048 / FLOOR_SIN);
    this.mesh.renderOrder = 5;
  }

  update(frame: LightingFrame, width: number, height: number) {
    const { player, hits, resonance, reducedMotion, time } = frame;
    const detail = frame.quality !== 'performance';
    const active = (resonance?.active ?? 0) > 0;
    this.screen.set(width, height);
    this.tint.set(active ? resonance!.color : 0x54dbff).convertLinearToSRGB();
    const muzzle = reducedMotion ? 0 : Math.min(.12, player.attackTimer || 0);
    this.eye.set(player.x, player.y, active ? .37 : .073 + muzzle, active ? .09 : 0);
    const u = this.material.uniforms;
    u.uTime.value = reducedMotion ? 0 : time;
    u.uDetail.value = detail ? 1 : 0;
    let count = 0;
    if (hits && detail && !reducedMotion) {
      for (let i = hits.length - 1; i >= 0 && count < this.hits.length; i--) {
        const hit = hits[i];
        const strength = 1 - (time - hit.born) / hit.duration;
        if (!(strength > 0 && strength <= 1)) continue;
        this.hits[count].set(hit.x, hit.y, 1 / (66 + 110 * hit.scale), .39 * strength * strength);
        this.colors[count].setHex(hit.color).convertLinearToSRGB();
        count++;
      }
    }
    u.uCount.value = count;
  }
}
