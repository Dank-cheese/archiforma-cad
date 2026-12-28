import * as THREE from 'three';
import type { ArchEntity, ArchModel, LevelDefinition } from '../types/model';

/**
 * Photoreal / Realistic 3D Architectural Rendering Engine for ARCHIFORMA.
 * 100% client-side procedural atmospheric sky dome shader, lush site landscape textures,
 * warm interior bounce lighting, PBR material relief enhancement, and supersampled
 * filmic PNG render capture (works offline and on static hosting like GitHub Pages).
 */

export type RealisticMood = 'daylight' | 'golden' | 'twilight' | 'overcast' | 'studio';

export interface RealisticRenderSettings {
  enabled: boolean;
  mood: RealisticMood;
  /** Solar time of day in hours (5.5 .. 20.5). */
  timeOfDay: number;
  /** Sun compass azimuth offset in degrees (0 .. 360). */
  sunAzimuth: number;
  /** Tone-mapping exposure multiplier (0.7 .. 1.65). */
  exposure: number;
  /** Warm interior architectural room lights intensity multiplier (0 .. 2). */
  interiorGlow: number;
  /** Hide CAD drafting lines, reference grids, and axis helpers while rendering. */
  hideDrafting: boolean;
  /** Cloud cover factor in procedural sky dome (0 .. 1). */
  clouds: number;
}

export const DEFAULT_REALISTIC_SETTINGS: RealisticRenderSettings = {
  enabled: false,
  mood: 'daylight',
  timeOfDay: 14.5,
  sunAzimuth: 142,
  exposure: 1.12,
  interiorGlow: 1.0,
  hideDrafting: true,
  clouds: 0.42,
};

export interface RealisticMoodProfile {
  id: RealisticMood;
  label: string;
  shortLabel: string;
  defaultTimeOfDay: number;
  defaultAzimuth: number;
  defaultExposure: number;
  defaultClouds: number;
  zenithColor: number;
  horizonColor: number;
  groundColor: number;
  sunColor: number;
  sunHaloColor: number;
  cloudTint: number;
  fogColor: number;
  fogDensity: number;
  keyColor: number;
  keyIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  envIntensity: number;
  interiorLightIntensity: number;
  interiorLightColor: number;
}

export const REALISTIC_MOOD_PROFILES: Record<RealisticMood, RealisticMoodProfile> = {
  daylight: {
    id: 'daylight',
    label: 'Clear Daylight',
    shortLabel: 'Daylight',
    defaultTimeOfDay: 14.5,
    defaultAzimuth: 142,
    defaultExposure: 1.04,
    defaultClouds: 0.36,
    zenithColor: 0x2f6db5,
    horizonColor: 0xd6e8f8,
    groundColor: 0x8ea388,
    sunColor: 0xfffaf0,
    sunHaloColor: 0xffefd2,
    cloudTint: 0xffffff,
    fogColor: 0xd2e3f2,
    fogDensity: 0.00018,
    keyColor: 0xfff6e5,
    keyIntensity: 2.05,
    hemiSky: 0xc8e0fa,
    hemiGround: 0x6b685e,
    hemiIntensity: 0.72,
    rimColor: 0x93c5fd,
    rimIntensity: 0.38,
    envIntensity: 0.88,
    interiorLightIntensity: 0.35,
    interiorLightColor: 0xffe4b8,
  },
  golden: {
    id: 'golden',
    label: 'Golden Hour',
    shortLabel: 'Golden',
    defaultTimeOfDay: 17.6,
    defaultAzimuth: 242,
    defaultExposure: 1.06,
    defaultClouds: 0.44,
    zenithColor: 0x2d4e80,
    horizonColor: 0xefc79c,
    groundColor: 0x8c7c66,
    sunColor: 0xffe0a6,
    sunHaloColor: 0xf4ae72,
    cloudTint: 0xffe4c4,
    fogColor: 0xdfc4a6,
    fogDensity: 0.00022,
    keyColor: 0xffc078,
    keyIntensity: 2.15,
    hemiSky: 0xfde0be,
    hemiGround: 0x574c40,
    hemiIntensity: 0.62,
    rimColor: 0x93c5fd,
    rimIntensity: 0.42,
    envIntensity: 0.76,
    interiorLightIntensity: 1.15,
    interiorLightColor: 0xffcf88,
  },
  twilight: {
    id: 'twilight',
    label: 'Blue Hour Twilight',
    shortLabel: 'Twilight',
    defaultTimeOfDay: 19.6,
    defaultAzimuth: 268,
    defaultExposure: 1.1,
    defaultClouds: 0.32,
    zenithColor: 0x101c3a,
    horizonColor: 0x4b6396,
    groundColor: 0x2a354d,
    sunColor: 0xffa870,
    sunHaloColor: 0xc8745e,
    cloudTint: 0x8a9bc2,
    fogColor: 0x2c3d63,
    fogDensity: 0.00024,
    keyColor: 0x8eb4f0,
    keyIntensity: 0.78,
    hemiSky: 0x678ac7,
    hemiGround: 0x1f2937,
    hemiIntensity: 0.52,
    rimColor: 0xf59e0b,
    rimIntensity: 0.38,
    envIntensity: 0.48,
    interiorLightIntensity: 2.4,
    interiorLightColor: 0xffbe6b,
  },
  overcast: {
    id: 'overcast',
    label: 'Soft Overcast',
    shortLabel: 'Overcast',
    defaultTimeOfDay: 12.5,
    defaultAzimuth: 165,
    defaultExposure: 1.02,
    defaultClouds: 0.82,
    zenithColor: 0x96a6b8,
    horizonColor: 0xe3e9f0,
    groundColor: 0x9aa39a,
    sunColor: 0xf8fafc,
    sunHaloColor: 0xe2e8f0,
    cloudTint: 0xf1f5f9,
    fogColor: 0xdde4ec,
    fogDensity: 0.00022,
    keyColor: 0xf8fafc,
    keyIntensity: 1.25,
    hemiSky: 0xe2e8f0,
    hemiGround: 0x6b6b66,
    hemiIntensity: 0.96,
    rimColor: 0xcbd5e1,
    rimIntensity: 0.38,
    envIntensity: 0.85,
    interiorLightIntensity: 0.75,
    interiorLightColor: 0xffe8c2,
  },
  studio: {
    id: 'studio',
    label: 'Architectural Studio',
    shortLabel: 'Studio',
    defaultTimeOfDay: 13.5,
    defaultAzimuth: 135,
    defaultExposure: 1.0,
    defaultClouds: 0.05,
    zenithColor: 0xd8dfe8,
    horizonColor: 0xf4f5f7,
    groundColor: 0xdcd9d3,
    sunColor: 0xffffff,
    sunHaloColor: 0xf8fafc,
    cloudTint: 0xffffff,
    fogColor: 0xedeff2,
    fogDensity: 0.00015,
    keyColor: 0xfffcf5,
    keyIntensity: 1.75,
    hemiSky: 0xf1f5f9,
    hemiGround: 0x9c9690,
    hemiIntensity: 0.88,
    rimColor: 0xdbeafe,
    rimIntensity: 0.42,
    envIntensity: 0.85,
    interiorLightIntensity: 0.35,
    interiorLightColor: 0xfff0d4,
  },
};

export function getMoodProfile(mood: RealisticMood): RealisticMoodProfile {
  return REALISTIC_MOOD_PROFILES[mood] ?? REALISTIC_MOOD_PROFILES.daylight;
}

/**
 * Computes a normalized Three.js sun direction vector (toward sun) and elevation angle
 * from a solar time of day (5.5 .. 20.5) and compass azimuth (0 = North/-Z, 90 = East/+X, 180 = South/+Z).
 */
export function sunDirFromTimeAndAzimuth(
  timeOfDay: number,
  azimuthDeg: number
): { dir: THREE.Vector3; altitudeDeg: number } {
  const clampedHour = Math.max(5.0, Math.min(21.0, Number.isFinite(timeOfDay) ? timeOfDay : 14.5));
  // Smooth solar arc peaking at 13:00 (64 deg) and dropping near horizon around 6:00 & 20:00
  const dayFrac = (clampedHour - 6.0) / 14.0; // 0 at 6 AM, 0.5 at 1 PM, 1 at 8 PM
  const sinArc = Math.sin(Math.max(0, Math.min(1, dayFrac)) * Math.PI);
  const altitudeDeg = Math.max(3, Math.min(68, 3 + sinArc * 61));
  const altRad = (altitudeDeg * Math.PI) / 180;
  const azRad = (((Number.isFinite(azimuthDeg) ? azimuthDeg : 142) % 360) * Math.PI) / 180;

  const cosAlt = Math.cos(altRad);
  const x = Math.sin(azRad) * cosAlt;
  const y = Math.sin(altRad);
  const z = -Math.cos(azRad) * cosAlt;
  const dir = new THREE.Vector3(x, y, z).normalize();
  return { dir, altitudeDeg };
}

export function formatHour12(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  const hh = (m === 60 ? h + 1 : h) % 24;
  const mm = m === 60 ? 0 : m;
  const ap = hh < 12 ? 'AM' : 'PM';
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${ap}`;
}

// ---------------- PROCEDURAL ATMOSPHERIC SKY DOME ----------------

export interface RealisticSkyDome {
  mesh: THREE.Mesh;
  uniforms: {
    uSunDir: { value: THREE.Vector3 };
    uZenithColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGroundColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uSunHaloColor: { value: THREE.Color };
    uCloudTint: { value: THREE.Color };
    uCloudiness: { value: number };
    uSunVisibility: { value: number };
  };
  dispose: () => void;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;
  varying vec3 vWorldDir;

  uniform vec3 uSunDir;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunHaloColor;
  uniform vec3 uCloudTint;
  uniform float uCloudiness;
  uniform float uSunVisibility;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = p * 2.04 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y + 0.03;

    // Upper hemisphere sky gradient with Rayleigh curve + soft atmospheric mist
    float hFactor = pow(clamp(1.0 - max(y, 0.0), 0.0, 1.0), 1.85);
    vec3 sky = mix(uZenithColor, uHorizonColor, hFactor);

    // Lower hemisphere soft atmospheric haze blend (matches distance fog cleanly)
    if (y < 0.0) {
      float gFactor = pow(clamp(-y, 0.0, 1.0), 0.72);
      sky = mix(uHorizonColor, uGroundColor, gFactor);
    }

    // Mie atmospheric solar halo + crisp sun disc
    vec3 sunDir = normalize(uSunDir);
    float sunDot = max(dot(dir, sunDir), 0.0);
    float wideGlow = pow(sunDot, 5.0) * 0.26 * uSunVisibility;
    float tightHalo = pow(sunDot, 48.0) * 0.45 * uSunVisibility;
    float sunDisc = smoothstep(0.9991, 0.9997, sunDot) * 1.9 * uSunVisibility;
    float horizonWarmth = pow(1.0 - abs(y), 5.0) * pow(sunDot, 2.0) * 0.2 * uSunVisibility;

    sky += uSunHaloColor * (wideGlow + horizonWarmth);
    sky += uSunColor * (tightHalo + sunDisc);

    // Procedural architectural cloud wisps in upper sky dome
    if (y > 0.025 && uCloudiness > 0.02) {
      vec2 cloudUv = dir.xz / (y + 0.18) * 1.45;
      float n = fbm(cloudUv + vec2(2.4, -1.7));
      float detail = fbm(cloudUv * 2.6 - vec2(4.2, 3.1));
      float cloudField = n * 0.72 + detail * 0.28;
      float thresh = mix(0.68, 0.34, clamp(uCloudiness, 0.0, 1.0));
      float cloudMask = smoothstep(thresh, thresh + 0.24, cloudField);
      float horizonFade = smoothstep(0.025, 0.22, y);
      vec3 litCloud = mix(uCloudTint * 0.88, uCloudTint + uSunHaloColor * 0.18, pow(sunDot, 2.0));
      sky = mix(sky, litCloud, cloudMask * horizonFade * clamp(uCloudiness * 0.85, 0.0, 0.8));
    }

    gl_FragColor = vec4(sky, 1.0);
  }
`;

export function createRealisticSkyDome(): RealisticSkyDome {
  const uniforms = {
    uSunDir: { value: new THREE.Vector3(0.5, 0.65, 0.45).normalize() },
    uZenithColor: { value: new THREE.Color(0x2f6db5) },
    uHorizonColor: { value: new THREE.Color(0xd6e8f8) },
    uGroundColor: { value: new THREE.Color(0x8ea388) },
    uSunColor: { value: new THREE.Color(0xfffaf0) },
    uSunHaloColor: { value: new THREE.Color(0xffefd2) },
    uCloudTint: { value: new THREE.Color(0xffffff) },
    uCloudiness: { value: 0.36 },
    uSunVisibility: { value: 1.0 },
  };
  const geo = new THREE.SphereGeometry(4200, 32, 20);
  const mat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = '__realistic_sky_dome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  mesh.visible = false;

  return {
    mesh,
    uniforms,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

export function updateRealisticSkyDome(
  sky: RealisticSkyDome,
  settings: RealisticRenderSettings,
  sunDir: THREE.Vector3
): void {
  const profile = getMoodProfile(settings.mood);
  sky.uniforms.uSunDir.value.copy(sunDir).normalize();
  sky.uniforms.uZenithColor.value.setHex(profile.zenithColor);
  sky.uniforms.uHorizonColor.value.setHex(profile.horizonColor);
  sky.uniforms.uGroundColor.value.setHex(profile.groundColor);
  sky.uniforms.uSunColor.value.setHex(profile.sunColor);
  sky.uniforms.uSunHaloColor.value.setHex(profile.sunHaloColor);
  sky.uniforms.uCloudTint.value.setHex(profile.cloudTint);
  sky.uniforms.uCloudiness.value = settings.clouds;
  sky.uniforms.uSunVisibility.value =
    settings.mood === 'overcast' ? 0.25 : settings.mood === 'studio' ? 0.35 : 1.0;
}

// ---------------- PROCEDURAL REALISTIC LANDSCAPE GROUND TEXTURE ----------------

let realisticGrassPair: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;

function seededRng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates a realistic architectural lawn & natural landscape surround texture pair (albedo + bump)
 * used when Realistic Render mode is enabled.
 */
export function getRealisticGroundTextures(
  maxAnisotropy = 4
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null {
  if (typeof document === 'undefined') return null;
  if (realisticGrassPair) return realisticGrassPair;

  const S = 512;
  const colorCv = document.createElement('canvas');
  colorCv.width = S;
  colorCv.height = S;
  const cg = colorCv.getContext('2d');

  const bumpCv = document.createElement('canvas');
  bumpCv.width = S;
  bumpCv.height = S;
  const bg = bumpCv.getContext('2d');
  if (!cg || !bg) return null;

  const r = seededRng(70491);

  // Muted natural architectural lawn base (never neon green)
  cg.fillStyle = '#5c734d';
  cg.fillRect(0, 0, S, S);
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, S, S);

  // Broad organic tonal patches (clover, sun-dappled turf, soil warmth)
  for (let i = 0; i < 60; i++) {
    const cx = r() * S;
    const cy = r() * S;
    const rad = 28 + r() * 78;
    const grad = cg.createRadialGradient(cx, cy, 4, cx, cy, rad);
    const warm = r() > 0.45;
    grad.addColorStop(0, warm ? 'rgba(112, 130, 82, 0.22)' : 'rgba(66, 86, 56, 0.22)');
    grad.addColorStop(1, 'rgba(92, 115, 77, 0)');
    cg.fillStyle = grad;
    cg.fillRect(0, 0, S, S);
  }

  // Fine blade & soil micro-texture
  for (let i = 0; i < 14000; i++) {
    const px = Math.floor(r() * S);
    const py = Math.floor(r() * S);
    const tone = r();
    if (tone > 0.65) {
      cg.fillStyle = 'rgba(138, 156, 102, 0.22)';
      bg.fillStyle = 'rgba(220, 220, 220, 0.24)';
    } else if (tone < 0.3) {
      cg.fillStyle = 'rgba(54, 70, 44, 0.26)';
      bg.fillStyle = 'rgba(48, 48, 48, 0.26)';
    } else {
      cg.fillStyle = 'rgba(104, 114, 76, 0.18)';
      bg.fillStyle = 'rgba(148, 148, 148, 0.18)';
    }
    cg.fillRect(px, py, 2, 3);
    bg.fillRect(px, py, 2, 3);
  }

  const map = new THREE.CanvasTexture(colorCv);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(44, 44);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.max(1, maxAnisotropy);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCv);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(44, 44);
  bumpMap.anisotropy = Math.max(1, maxAnisotropy);
  bumpMap.needsUpdate = true;

  realisticGrassPair = { map, bumpMap };
  return realisticGrassPair;
}

// ---------------- INTERIOR ARCHITECTURAL WARM LIGHTING ----------------

export interface InteriorLightPos {
  x: number;
  y: number;
  z: number;
}

/**
 * Computes up to 3 warm architectural interior light positions from rooms (or building extents).
 * Placed near ceiling height so rooms feel warmly lit during WASD interior walkthroughs
 * and glow naturally through windows during Golden Hour and Twilight renders.
 */
export function computeInteriorLightPositions(
  model: Pick<ArchModel, 'entities' | 'levels'>
): InteriorLightPos[] {
  const levels = new Map<string, LevelDefinition>((model.levels ?? []).map((l) => [l.id, l]));
  const elevOf = (levelId?: string) => levels.get(levelId || 'level-1')?.elevation ?? 0;

  const rooms = model.entities.filter(
    (e): e is Extract<ArchEntity, { type: 'room' }> => e.type === 'room' && e.polygon.length >= 3
  );

  const out: InteriorLightPos[] = [];
  if (rooms.length > 0) {
    // Sort rooms by approximate area descending so largest primary spaces get fixtures
    const ranked = rooms
      .map((rm) => {
        let sx = 0;
        let sy = 0;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const p of rm.polygon) {
          sx += p.x;
          sy += p.y;
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
        const n = rm.polygon.length;
        return {
          x: sx / n,
          z: sy / n,
          y: elevOf(rm.levelId) + 86,
          area: (maxX - minX) * (maxY - minY),
        };
      })
      .sort((a, b) => b.area - a.area);

    for (const r of ranked) {
      if (out.length >= 3) break;
      const tooClose = out.some((o) => Math.hypot(o.x - r.x, o.z - r.z, o.y - r.y) < 110);
      if (!tooClose) out.push({ x: r.x, y: r.y, z: r.z });
    }
  }

  if (out.length === 0) {
    // Fallback to wall extents center
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const e of model.entities) {
      if (e.type === 'wall') {
        minX = Math.min(minX, e.start.x, e.end.x);
        maxX = Math.max(maxX, e.start.x, e.end.x);
        minY = Math.min(minY, e.start.y, e.end.y);
        maxY = Math.max(maxY, e.start.y, e.end.y);
      }
    }
    if (Number.isFinite(minX) && Number.isFinite(maxX)) {
      out.push({ x: (minX + maxX) / 2, y: 86, z: (minY + maxY) / 2 });
    } else {
      out.push({ x: 168, y: 86, z: 108 });
    }
  }
  return out;
}

/**
 * Enhances PBR material response across the BIM group when Realistic Mode is active,
 * storing original values in userData so toggling off restores the drafting appearance cleanly.
 */
export function applyRealisticMaterialPass(
  root: THREE.Object3D,
  enabled: boolean,
  hideDrafting: boolean
): void {
  root.traverse((obj) => {
    // Hide CAD line overlays / grid bubbles / reference lines during clean photoreal presentation
    const isDraftingOverlay =
      (obj as THREE.Line).isLine ||
      (obj as THREE.LineSegments).isLineSegments ||
      obj.userData?.isDraftingOverlay === true;

    if (isDraftingOverlay && !obj.userData?.isSectionCap) {
      if (obj.userData.__origVisible === undefined) {
        obj.userData.__origVisible = obj.visible;
      }
      obj.visible = enabled && hideDrafting ? false : Boolean(obj.userData.__origVisible);
      return;
    }

    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial && !(m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
        continue;
      }
      if (std.userData.__realOrig === undefined) {
        std.userData.__realOrig = {
          envMapIntensity: std.envMapIntensity ?? 1,
          roughness: std.roughness,
          bumpScale: std.bumpScale ?? 1,
        };
      }
      const orig = std.userData.__realOrig as {
        envMapIntensity: number;
        roughness: number;
        bumpScale: number;
      };
      if (enabled) {
        const isGlass = std.transparent && std.opacity < 0.72;
        if (isGlass) {
          std.envMapIntensity = Math.max(orig.envMapIntensity, 1.85);
          std.roughness = Math.min(orig.roughness, 0.07);
        } else {
          std.envMapIntensity = Math.max(orig.envMapIntensity, 1.15);
          if (std.bumpMap) {
            std.bumpScale = Math.max(orig.bumpScale, 1.35);
          }
        }
      } else {
        std.envMapIntensity = orig.envMapIntensity;
        std.roughness = orig.roughness;
        if (std.bumpMap) {
          std.bumpScale = orig.bumpScale;
        }
      }
    }
  });
}

/**
 * Applies a subtle architectural filmic polish (gentle contrast, highlight bloom warmth,
 * subtle lens vignette) onto an offscreen 2D canvas from a captured WebGL data URL.
 */
export function postProcessRenderCanvas(
  sourceCanvas: HTMLCanvasElement,
  mood: RealisticMood,
  options?: { vignette?: boolean; watermark?: string }
): string {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas.toDataURL('image/png');

  // Subtle photographic color grade
  const filterMap: Record<RealisticMood, string> = {
    daylight: 'contrast(1.05) saturate(1.07)',
    golden: 'contrast(1.07) saturate(1.12)',
    twilight: 'contrast(1.08) saturate(1.10)',
    overcast: 'contrast(1.04) saturate(1.02)',
    studio: 'contrast(1.04) saturate(1.03)',
  };
  ctx.filter = filterMap[mood] || 'contrast(1.04) saturate(1.05)';
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  ctx.filter = 'none';

  // Subtle natural architectural camera vignette (darkens only far corners by ~14%)
  if (options?.vignette !== false) {
    const cx = w / 2;
    const cy = h / 2;
    const rInner = Math.min(w, h) * 0.44;
    const rOuter = Math.hypot(cx, cy) * 1.05;
    const vig = ctx.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(0.75, 'rgba(0,0,0,0.04)');
    vig.addColorStop(1, 'rgba(10,12,18,0.22)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  if (options?.watermark) {
    const pad = Math.max(14, Math.round(w * 0.015));
    const fontSize = Math.max(11, Math.round(h * 0.016));
    ctx.font = `600 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillText(options.watermark, w - pad + 1, h - pad + 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText(options.watermark, w - pad, h - pad);
  }

  return out.toDataURL('image/png');
}
