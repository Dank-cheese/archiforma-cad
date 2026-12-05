import * as THREE from 'three';

/**
 * Procedural Studio PBR Texture & Composite 3D Asset Generator for ARCHIFORMA.
 * Zero external image/HDR fetches — 100% deterministic offscreen canvas textures
 * with sRGB albedo colorSpace, linear bump/roughness maps, and anisotropic filtering.
 */

export type FloorMaterialKind = 'wood' | 'tile' | 'concrete' | 'stone';
export type StudioLightingPreset = 'daylight' | 'golden' | 'blue-hour' | 'clay';

interface PbrTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const pbrCache = new Map<string, PbrTexturePair>();
let contactShadowTex: THREE.CanvasTexture | null = null;
let studioGroundTex: THREE.CanvasTexture | null = null;

function seededRng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates paired Albedo (sRGB) + Bump (linear) 512x512 procedural PBR maps for floors & slabs.
 */
export function getFloorPbrTextures(
  kind: FloorMaterialKind,
  maxAnisotropy = 4
): PbrTexturePair | null {
  if (typeof document === 'undefined') return null;
  const key = `floor:${kind}`;
  const hit = pbrCache.get(key);
  if (hit) return hit;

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

  const r = seededRng(kind.length * 1337 + 41);

  if (kind === 'wood') {
    cg.fillStyle = '#c49664';
    cg.fillRect(0, 0, S, S);
    bg.fillStyle = '#b0b0b0';
    bg.fillRect(0, 0, S, S);

    const plankH = 64;
    for (let row = 0; row < S / plankH; row++) {
      const y = row * plankH;
      const jointOffset = ((row * 173) % 256) + 96;
      const segments = [
        [0, jointOffset],
        [jointOffset, S],
      ];
      for (const [x0, x1] of segments) {
        const tone = 0.88 + r() * 0.22;
        const R = Math.min(255, Math.round(194 * tone));
        const G = Math.min(255, Math.round(145 * tone));
        const B = Math.min(255, Math.round(96 * tone));
        cg.fillStyle = `rgb(${R},${G},${B})`;
        cg.fillRect(x0, y, x1 - x0, plankH);

        // Fine oak grain lines
        cg.strokeStyle = `rgba(92,56,28,0.16)`;
        bg.strokeStyle = `rgba(145,145,145,0.35)`;
        for (let g = 0; g < 16; g++) {
          const gy = y + 3 + (g / 16) * (plankH - 6);
          cg.beginPath();
          bg.beginPath();
          cg.moveTo(x0, gy);
          bg.moveTo(x0, gy);
          for (let gx = x0 + 32; gx <= x1; gx += 32) {
            const wy = gy + Math.sin((gx + row * 40) * 0.03) * 1.4;
            cg.lineTo(gx, wy);
            bg.lineTo(gx, wy);
          }
          cg.stroke();
          bg.stroke();
        }
      }
      // Plank bevel seam
      cg.fillStyle = 'rgba(65,42,22,0.45)';
      cg.fillRect(0, y, S, 2);
      cg.fillRect(jointOffset, y, 2, plankH);
      bg.fillStyle = '#404040';
      bg.fillRect(0, y, S, 2);
      bg.fillRect(jointOffset, y, 2, plankH);
    }
  } else if (kind === 'tile') {
    cg.fillStyle = '#e5e7eb';
    cg.fillRect(0, 0, S, S);
    bg.fillStyle = '#dcdcdc';
    bg.fillRect(0, 0, S, S);

    const tile = 128;
    for (let y = 0; y < S; y += tile) {
      for (let x = 0; x < S; x += tile) {
        const v = Math.round(224 + (r() - 0.5) * 16);
        cg.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
        cg.fillRect(x + 3, y + 3, tile - 6, tile - 6);
        bg.fillStyle = '#eaeaea';
        bg.fillRect(x + 3, y + 3, tile - 6, tile - 6);
      }
    }
    // Grout channels
    cg.fillStyle = '#9ca3af';
    bg.fillStyle = '#383838';
    for (let i = 0; i < S; i += tile) {
      cg.fillRect(i, 0, 4, S);
      cg.fillRect(0, i, S, 4);
      bg.fillRect(i, 0, 4, S);
      bg.fillRect(0, i, S, 4);
    }
  } else if (kind === 'stone') {
    cg.fillStyle = '#b8b2a6';
    cg.fillRect(0, 0, S, S);
    bg.fillStyle = '#b4b4b4';
    bg.fillRect(0, 0, S, S);

    const rowH = 128;
    for (let row = 0; row < 4; row++) {
      const off = (row % 2) * 128;
      for (let x = -128; x < S + 128; x += 256) {
        const k = 0.88 + r() * 0.22;
        cg.fillStyle = `rgb(${Math.round(186 * k)},${Math.round(180 * k)},${Math.round(168 * k)})`;
        cg.fillRect(x + off + 3, row * rowH + 3, 250, rowH - 6);
        bg.fillStyle = `rgb(${Math.round(180 * k)},${Math.round(180 * k)},${Math.round(180 * k)})`;
        bg.fillRect(x + off + 3, row * rowH + 3, 250, rowH - 6);
      }
    }
    for (let i = 0; i < 6500; i++) {
      const px = Math.floor(r() * S);
      const py = Math.floor(r() * S);
      const shade = r() > 0.5 ? 255 : 40;
      cg.fillStyle = `rgba(${shade},${shade},${shade},0.07)`;
      cg.fillRect(px, py, 2, 2);
      bg.fillStyle = `rgba(${shade},${shade},${shade},0.12)`;
      bg.fillRect(px, py, 2, 2);
    }
  } else {
    // Architectural troweled concrete
    cg.fillStyle = '#a3a3a0';
    cg.fillRect(0, 0, S, S);
    bg.fillStyle = '#909090';
    bg.fillRect(0, 0, S, S);
    for (let i = 0; i < 45; i++) {
      const cx = r() * S;
      const cy = r() * S;
      const rad = 28 + r() * 72;
      const grad = cg.createRadialGradient(cx, cy, 4, cx, cy, rad);
      const v = r() > 0.5 ? 185 : 135;
      grad.addColorStop(0, `rgba(${v},${v},${v - 2},0.12)`);
      grad.addColorStop(1, `rgba(${v},${v},${v - 2},0)`);
      cg.fillStyle = grad;
      cg.fillRect(0, 0, S, S);
    }
    for (let i = 0; i < 8000; i++) {
      const v = r() > 0.5 ? 235 : 65;
      const px = Math.floor(r() * S);
      const py = Math.floor(r() * S);
      cg.fillStyle = `rgba(${v},${v},${v},0.06)`;
      cg.fillRect(px, py, 2, 2);
      bg.fillStyle = `rgba(${v},${v},${v},0.14)`;
      bg.fillRect(px, py, 2, 2);
    }
    // Control joint score lines
    cg.fillStyle = 'rgba(70,70,70,0.32)';
    bg.fillStyle = '#444444';
    cg.fillRect(0, 0, S, 2);
    cg.fillRect(0, 0, 2, S);
    bg.fillRect(0, 0, S, 2);
    bg.fillRect(0, 0, 2, S);
  }

  const pair: PbrTexturePair = {
    map: finalizeTexture(colorCv, true, maxAnisotropy, 1 / 72, 1 / 72),
    bumpMap: finalizeTexture(bumpCv, false, maxAnisotropy, 1 / 72, 1 / 72),
  };
  pbrCache.set(key, pair);
  return pair;
}

/**
 * Subtle studio architectural ground mat texture with warm travertine micro-grain.
 */
export function getStudioGroundTexture(darkMode: boolean, maxAnisotropy = 4): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (studioGroundTex && studioGroundTex.userData.darkMode === darkMode) {
    return studioGroundTex;
  }
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const g = cv.getContext('2d');
  if (!g) return null;

  g.fillStyle = darkMode ? '#1c1917' : '#dcd8d0';
  g.fillRect(0, 0, S, S);
  const r = seededRng(darkMode ? 881 : 223);
  for (let i = 0; i < 7000; i++) {
    const v = darkMode ? (r() > 0.5 ? 48 : 16) : r() > 0.5 ? 238 : 196;
    g.fillStyle = `rgba(${v},${v},${v},0.16)`;
    g.fillRect(Math.floor(r() * S), Math.floor(r() * S), 2, 2);
  }
  const tex = finalizeTexture(cv, true, maxAnisotropy, 14, 14);
  tex.userData.darkMode = darkMode;
  studioGroundTex = tex;
  return tex;
}

/**
 * Radial soft contact shadow texture used beneath the architectural mass to anchor it to the stage.
 */
export function getContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (contactShadowTex) return contactShadowTex;

  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const g = cv.getContext('2d');
  if (!g) return null;

  const grad = g.createRadialGradient(S / 2, S / 2, S * 0.12, S / 2, S / 2, S * 0.49);
  grad.addColorStop(0, 'rgba(12, 10, 9, 0.42)');
  grad.addColorStop(0.58, 'rgba(12, 10, 9, 0.22)');
  grad.addColorStop(0.82, 'rgba(12, 10, 9, 0.06)');
  grad.addColorStop(1, 'rgba(12, 10, 9, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);

  contactShadowTex = new THREE.CanvasTexture(cv);
  contactShadowTex.needsUpdate = true;
  return contactShadowTex;
}

/**
 * Builds composite 3-12 part procedural studio PBR 3D models for standard starter furniture & site trees.
 * Local coordinates: x = width (-w/2..w/2), z = depth (-d/2..d/2), y = up from floor (0..h).
 */
export function buildProceduralStarter3D(
  kind: string,
  w: number,
  d: number,
  h: number,
  color: string,
  opts: { selected: boolean; shadows: boolean }
): { group: THREE.Group; meshes: THREE.Mesh[] } {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const SEL = 0xf59e0b;

  const makeMat = (
    c: THREE.ColorRepresentation,
    extra: THREE.MeshStandardMaterialParameters = {}
  ) =>
    new THREE.MeshStandardMaterial({
      color: c,
      roughness: 0.72,
      metalness: 0.04,
      emissive: opts.selected ? SEL : 0x000000,
      emissiveIntensity: opts.selected ? 0.28 : 0,
      ...extra,
    });

  const woodMat = makeMat('#8d5b34', { roughness: 0.65 });
  const darkWoodMat = makeMat('#4e3422', { roughness: 0.7 });
  const fabricMat = makeMat(color || '#64748b', { roughness: 0.88 });
  const linenMat = makeMat('#f5f5f4', { roughness: 0.9 });
  const pillowMat = makeMat('#e7e5e4', { roughness: 0.92 });
  const ceramicMat = makeMat('#f8fafc', { roughness: 0.16, metalness: 0.04 });
  const steelMat = makeMat('#cbd5e1', { roughness: 0.26, metalness: 0.82 });
  const darkMetalMat = makeMat('#27272a', { roughness: 0.38, metalness: 0.7 });
  const counterMat = makeMat('#e2e0db', { roughness: 0.35, metalness: 0.05 });

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    ry = 0
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = opts.shadows;
    m.receiveShadow = true;
    group.add(m);
    meshes.push(m);
    return m;
  };

  const hw = w / 2;
  const hd = d / 2;

  switch (kind) {
    case 'bed': {
      // Frame base + 4 tapered legs + headboard + mattress + duvet + 2 pillows (9 parts)
      addMesh(new THREE.BoxGeometry(w, 6, d), woodMat, 0, 7, 0);
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        addMesh(
          new THREE.CylinderGeometry(1.4, 1.0, 5, 10),
          darkWoodMat,
          sx * (hw - 3),
          2.5,
          sz * (hd - 3)
        );
      }
      addMesh(new THREE.BoxGeometry(w + 2, h, 3.5), woodMat, 0, h / 2, -hd + 1.8);
      addMesh(new THREE.BoxGeometry(w - 3, 9, d - 5), linenMat, 0, 14.5, 1);
      addMesh(new THREE.BoxGeometry(w - 2.2, 5.5, d * 0.62), fabricMat, 0, 16.8, hd * 0.33);
      addMesh(new THREE.BoxGeometry(w * 0.38, 4, 14), pillowMat, -w * 0.22, 20.5, -hd + 12);
      addMesh(new THREE.BoxGeometry(w * 0.38, 4, 14), pillowMat, w * 0.22, 20.5, -hd + 12);
      break;
    }
    case 'sofa': {
      // Plinth + 4 wood legs + backrest + 2 armrests + 3 seat cushions + 3 back cushions (12 parts)
      addMesh(new THREE.BoxGeometry(w - 2, 7, d - 2), fabricMat, 0, 8.5, 0);
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        addMesh(
          new THREE.CylinderGeometry(1.3, 0.9, 5, 8),
          darkWoodMat,
          sx * (hw - 4),
          2.5,
          sz * (hd - 4)
        );
      }
      addMesh(new THREE.BoxGeometry(w, h - 6, 7), fabricMat, 0, 6 + (h - 6) / 2, -hd + 3.5);
      addMesh(new THREE.BoxGeometry(6.5, h * 0.62, d), fabricMat, -hw + 3.25, 5 + h * 0.31, 0);
      addMesh(new THREE.BoxGeometry(6.5, h * 0.62, d), fabricMat, hw - 3.25, 5 + h * 0.31, 0);
      const cw = (w - 14) / 3;
      for (let i = -1; i <= 1; i++) {
        addMesh(new THREE.BoxGeometry(cw - 1.2, 5.5, d - 9), fabricMat, i * cw, 14.5, 2.5);
        addMesh(new THREE.BoxGeometry(cw - 1.5, 11, 5.5), pillowMat, i * cw, 22, -hd + 9);
      }
      break;
    }
    case 'table-chairs': {
      // Table top + apron + 4 legs + 4 articulated dining chairs (12 parts)
      const tw = w * 0.66;
      const td = d * 0.56;
      addMesh(new THREE.BoxGeometry(tw, 2.4, td), woodMat, 0, h - 1.2, 0);
      addMesh(new THREE.BoxGeometry(tw - 6, 3.5, td - 6), darkWoodMat, 0, h - 4, 0);
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        addMesh(
          new THREE.CylinderGeometry(1.5, 1.1, h - 2.4, 10),
          darkWoodMat,
          sx * (tw / 2 - 4),
          (h - 2.4) / 2,
          sz * (td / 2 - 4)
        );
      }
      const chairOffsets: Array<[number, number, number]> = [
        [-tw * 0.24, -td / 2 - 7, 0],
        [tw * 0.24, -td / 2 - 7, 0],
        [-tw * 0.24, td / 2 + 7, Math.PI],
        [tw * 0.24, td / 2 + 7, Math.PI],
      ];
      for (const [cx, cz, rot] of chairOffsets) {
        const chair = new THREE.Group();
        chair.position.set(cx, 0, cz);
        chair.rotation.y = rot;
        const seat = new THREE.Mesh(new THREE.BoxGeometry(16, 2, 16), fabricMat);
        seat.position.set(0, 17.5, 0);
        seat.castShadow = opts.shadows;
        seat.receiveShadow = true;
        const back = new THREE.Mesh(new THREE.BoxGeometry(16, 15, 2), woodMat);
        back.position.set(0, 25, -7);
        back.castShadow = opts.shadows;
        const legBase = new THREE.Mesh(new THREE.BoxGeometry(14, 16.5, 14), darkWoodMat);
        legBase.position.set(0, 8.25, 0);
        chair.add(seat, back, legBase);
        group.add(chair);
        meshes.push(seat, back, legBase);
      }
      break;
    }
    case 'kitchen-counter': {
      // Base toe-kick + cabinet carcass + stone countertop + backsplash + inset steel sink + faucet (7 parts)
      addMesh(new THREE.BoxGeometry(w - 2, 4, d - 4), darkWoodMat, 0, 2, -1);
      addMesh(new THREE.BoxGeometry(w, h - 6, d - 1.5), woodMat, 0, 4 + (h - 6) / 2, 0);
      addMesh(new THREE.BoxGeometry(w + 1, 2, d + 1.5), counterMat, 0, h - 1, 0.5);
      addMesh(new THREE.BoxGeometry(w + 1, 5, 1.2), counterMat, 0, h + 2.5, -hd + 0.6);
      addMesh(new THREE.BoxGeometry(Math.min(26, w * 0.4), 0.8, 16), steelMat, 0, h + 0.2, 0.5);
      addMesh(new THREE.CylinderGeometry(0.7, 0.8, 10, 10), steelMat, 0, h + 5, -hd + 4.5);
      addMesh(new THREE.BoxGeometry(1.2, 1.2, 6), steelMat, 0, h + 9.5, -hd + 7.5);
      break;
    }
    case 'fridge': {
      // Main brushed-steel body + upper fridge doors + lower freezer drawer + 3 handles (6 parts)
      addMesh(new THREE.BoxGeometry(w, h, d - 3), steelMat, 0, h / 2, -1.5);
      addMesh(new THREE.BoxGeometry(w * 0.48, h * 0.62, 2.2), steelMat, -w * 0.25, h * 0.68, hd - 1.1);
      addMesh(new THREE.BoxGeometry(w * 0.48, h * 0.62, 2.2), steelMat, w * 0.25, h * 0.68, hd - 1.1);
      addMesh(new THREE.BoxGeometry(w - 1, h * 0.34, 2.2), steelMat, 0, h * 0.18, hd - 1.1);
      addMesh(new THREE.CylinderGeometry(0.5, 0.5, 22, 8), darkMetalMat, -3, h * 0.62, hd + 1);
      addMesh(new THREE.CylinderGeometry(0.5, 0.5, 22, 8), darkMetalMat, 3, h * 0.62, hd + 1);
      break;
    }
    case 'stove': {
      // Body + oven door window + backsplash + 4 burner rings + handle (8 parts)
      addMesh(new THREE.BoxGeometry(w, h, d), steelMat, 0, h / 2, 0);
      addMesh(new THREE.BoxGeometry(w - 4, h * 0.52, 1.5), darkMetalMat, 0, h * 0.42, hd + 0.4);
      addMesh(new THREE.BoxGeometry(w, 8, 2.5), steelMat, 0, h + 4, -hd + 1.25);
      addMesh(new THREE.CylinderGeometry(0.5, 0.5, w - 6, 8), steelMat, 0, h * 0.72, hd + 1.8);
      for (const [bx, bz] of [
        [-w * 0.24, -d * 0.22],
        [w * 0.24, -d * 0.22],
        [-w * 0.24, d * 0.22],
        [w * 0.24, d * 0.22],
      ]) {
        addMesh(new THREE.CylinderGeometry(3.8, 4.1, 0.8, 16), darkMetalMat, bx, h + 0.4, bz);
      }
      break;
    }
    case 'toilet': {
      // Pedestal + bowl + rim seat + tank + lid + chrome flush handle (6 parts)
      addMesh(new THREE.CylinderGeometry(5, 6.2, 12, 16), ceramicMat, 0, 6, 2);
      addMesh(new THREE.CylinderGeometry(7.5, 5.5, 6, 18), ceramicMat, 0, 14, 3);
      addMesh(new THREE.TorusGeometry(6.2, 1.2, 8, 20), ceramicMat, 0, 17, 3);
      addMesh(new THREE.BoxGeometry(w * 0.85, 16, 8), ceramicMat, 0, 22, -hd + 4.5);
      addMesh(new THREE.BoxGeometry(w * 0.9, 1.6, 8.8), ceramicMat, 0, 30.5, -hd + 4.5);
      addMesh(new THREE.BoxGeometry(3, 0.9, 1.2), steelMat, -w * 0.35, 27, -hd + 9);
      break;
    }
    case 'sink': {
      // Vanity cabinet + stone counter + porcelain basin + chrome faucet (5 parts)
      addMesh(new THREE.BoxGeometry(w - 2, h - 2, d - 2), woodMat, 0, (h - 2) / 2, 0);
      addMesh(new THREE.BoxGeometry(w, 2, d), counterMat, 0, h - 1, 0);
      addMesh(new THREE.CylinderGeometry(w * 0.32, w * 0.26, 2.2, 20), ceramicMat, 0, h + 0.5, 1);
      addMesh(new THREE.CylinderGeometry(0.6, 0.7, 6.5, 10), steelMat, 0, h + 3.2, -hd + 4);
      addMesh(new THREE.BoxGeometry(1.1, 1.1, 4.5), steelMat, 0, h + 6, -hd + 6);
      break;
    }
    case 'bathtub': {
      // Outer shell + inner recessed floor + 4 rim walls + chrome spout (6 parts)
      addMesh(new THREE.BoxGeometry(w, h * 0.28, d), ceramicMat, 0, h * 0.14, 0);
      addMesh(new THREE.BoxGeometry(w, h, 3), ceramicMat, 0, h / 2, -hd + 1.5);
      addMesh(new THREE.BoxGeometry(w, h, 3), ceramicMat, 0, h / 2, hd - 1.5);
      addMesh(new THREE.BoxGeometry(3, h, d), ceramicMat, -hw + 1.5, h / 2, 0);
      addMesh(new THREE.BoxGeometry(3, h, d), ceramicMat, hw - 1.5, h / 2, 0);
      addMesh(new THREE.CylinderGeometry(0.8, 0.8, 5, 10), steelMat, -hw + 4, h + 2.5, 0);
      break;
    }
    case 'tree': {
      // Tapered bark trunk + root flare + 5 organic multi-lobe foliage spheres (7 parts)
      const barkMat = makeMat('#5c4033', { roughness: 0.94 });
      const leafBase = new THREE.Color(color || '#3f7d47');
      const leafDark = makeMat(leafBase.clone().multiplyScalar(0.82), { roughness: 0.86 });
      const leafMid = makeMat(leafBase, { roughness: 0.84 });
      const leafLight = makeMat(leafBase.clone().offsetHSL(0.02, 0.04, 0.08), { roughness: 0.82 });

      const trunkH = h * 0.44;
      addMesh(new THREE.CylinderGeometry(w * 0.055, w * 0.095, trunkH, 10), barkMat, 0, trunkH / 2, 0);
      addMesh(new THREE.CylinderGeometry(w * 0.09, w * 0.14, trunkH * 0.2, 10), barkMat, 0, trunkH * 0.1, 0);
      const rMain = w * 0.36;
      addMesh(new THREE.IcosahedronGeometry(rMain, 2), leafMid, 0, trunkH + rMain * 0.72, 0);
      addMesh(new THREE.IcosahedronGeometry(rMain * 0.76, 2), leafDark, -rMain * 0.55, trunkH + rMain * 0.4, rMain * 0.3);
      addMesh(new THREE.IcosahedronGeometry(rMain * 0.72, 2), leafLight, rMain * 0.52, trunkH + rMain * 0.5, -rMain * 0.25);
      addMesh(new THREE.IcosahedronGeometry(rMain * 0.68, 2), leafMid, rMain * 0.22, trunkH + rMain * 0.35, rMain * 0.58);
      addMesh(new THREE.IcosahedronGeometry(rMain * 0.65, 2), leafLight, -rMain * 0.18, trunkH + rMain * 1.22, -rMain * 0.12);
      break;
    }
    default: {
      // Multi-part studio credenza/cabinet fallback (never a raw single box)
      addMesh(new THREE.BoxGeometry(w, h - 4, d), fabricMat, 0, 4 + (h - 4) / 2, 0);
      addMesh(new THREE.BoxGeometry(w + 1, 1.5, d + 1), woodMat, 0, h + 0.25, 0);
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        addMesh(
          new THREE.CylinderGeometry(1.1, 0.8, 4, 8),
          darkWoodMat,
          sx * (hw - 3),
          2,
          sz * (hd - 3)
        );
      }
      break;
    }
  }

  return { group, meshes };
}

/**
 * Builds surrounding architectural studio landscape context (plinth + procedural multi-part trees)
 * scaled automatically around the current building's bounding box.
 */
export function buildStudioSiteContext(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  shadows: boolean
): THREE.Group {
  const group = new THREE.Group();
  const cx = (minX + maxX) / 2;
  const cz = (minY + maxY) / 2;
  const spanX = Math.max(240, maxX - minX);
  const spanZ = Math.max(200, maxY - minY);

  // Subtle architectural presentation plinth / lawn apron just beneath grade
  const plinthW = spanX + 260;
  const plinthD = spanZ + 260;
  const plinthGeo = new THREE.BoxGeometry(plinthW, 3, plinthD);
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x6b8e5a,
    roughness: 0.94,
    metalness: 0.02,
  });
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.set(cx, -1.8, cz);
  plinth.receiveShadow = true;
  group.add(plinth);

  // Subtle architectural stone border frame
  const curbGeo = new THREE.BoxGeometry(plinthW + 14, 3.2, plinthD + 14);
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3d1,
    roughness: 0.88,
    metalness: 0.04,
  });
  const curb = new THREE.Mesh(curbGeo, curbMat);
  curb.position.set(cx, -2.0, cz);
  curb.receiveShadow = true;
  group.add(curb);

  // Place 4 grounded procedural deciduous/evergreen trees cleanly outside the building footprint
  const treeCoords: Array<[number, number, number, string]> = [
    [minX - 78, minY - 64, 155, '#3b7a4a'],
    [maxX + 82, minY - 58, 175, '#2f6b43'],
    [minX - 88, maxY + 66, 138, '#4e8a4e'],
    [maxX + 76, maxY + 72, 162, '#3a7247'],
  ];

  for (const [tx, tz, th, col] of treeCoords) {
    const built = buildProceduralStarter3D('tree', th * 0.56, th * 0.56, th, col, {
      selected: false,
      shadows,
    });
    built.group.position.set(tx, -0.3, tz);
    group.add(built.group);
  }

  return group;
}

/**
 * Returns balanced 3-point architectural lighting & atmosphere settings per studio preset.
 */
export function getStudioLightingConfig(
  preset: StudioLightingPreset,
  darkMode: boolean
) {
  switch (preset) {
    case 'golden':
      return {
        bgHex: darkMode ? 0x1c1412 : 0xf4e3cf,
        fogDensity: 0.00024,
        keyColor: 0xffb86c,
        keyIntensity: 2.1,
        keyPos: [620, 290, 480] as [number, number, number],
        hemiSky: 0xffe4c4,
        hemiGround: 0x574238,
        hemiIntensity: 0.72,
        rimColor: 0x93c5fd,
        rimIntensity: 0.55,
        exposure: 1.12,
        envIntensity: 0.75,
      };
    case 'blue-hour':
      return {
        bgHex: 0x0f172a,
        fogDensity: 0.00032,
        keyColor: 0x93c5fd,
        keyIntensity: 0.95,
        keyPos: [-420, 460, -340] as [number, number, number],
        hemiSky: 0x60a5fa,
        hemiGround: 0x1e293b,
        hemiIntensity: 0.62,
        rimColor: 0xfbbf24,
        rimIntensity: 0.75,
        exposure: 1.05,
        envIntensity: 0.55,
      };
    case 'clay':
      return {
        bgHex: darkMode ? 0x18181b : 0xf4f4f5,
        fogDensity: 0.00018,
        keyColor: 0xffffff,
        keyIntensity: 1.55,
        keyPos: [440, 660, 420] as [number, number, number],
        hemiSky: 0xf8fafc,
        hemiGround: 0xa1a1aa,
        hemiIntensity: 0.95,
        rimColor: 0xe2e8f0,
        rimIntensity: 0.45,
        exposure: 1.04,
        envIntensity: 0.65,
      };
    case 'daylight':
    default:
      return {
        bgHex: darkMode ? 0x141210 : 0xe6e9ef,
        fogDensity: 0.00022,
        keyColor: 0xfff7e6,
        keyIntensity: 1.75,
        keyPos: [440, 680, 390] as [number, number, number],
        hemiSky: 0xdbeafe,
        hemiGround: 0x9c8f80,
        hemiIntensity: 0.9,
        rimColor: 0xbae6fd,
        rimIntensity: 0.48,
        exposure: 1.1,
        envIntensity: 0.85,
      };
  }
}
