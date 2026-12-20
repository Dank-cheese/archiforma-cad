import type {
  ArchModel,
  CustomBimCategory,
  CustomBimMaterialKind,
  CustomBimPart,
  CustomBimShape,
  CustomEntity,
  LayerId,
  Point,
} from '../types/model';
import { computeModelExtents } from './geometry';
import { computePlacementOnWorkPlane, resolveActiveWorkPlane } from './refPlanes';

export interface AiCustomBimSpec {
  name: string;
  description: string;
  category: CustomBimCategory;
  placementHint?: 'center' | 'exterior' | 'rooftop';
  overallWidthIn: number;
  overallDepthIn: number;
  overallHeightIn: number;
  parts: Array<{
    name: string;
    shape: CustomBimShape;
    x: number;
    y: number;
    z: number;
    width: number;
    height: number;
    depth: number;
    rotX?: number;
    rotY?: number;
    rotZ?: number;
    color: string;
    material: CustomBimMaterialKind;
    roughness?: number;
    metalness?: number;
    opacity?: number;
    polygon?: Array<{ x: number; z: number }>;
  }>;
}

export interface BuiltCustomBim {
  nextModel: ArchModel;
  entity: CustomEntity;
  stats: {
    name: string;
    category: CustomBimCategory;
    partCount: number;
    widthIn: number;
    depthIn: number;
    heightIn: number;
  };
}

const VALID_SHAPES = new Set<CustomBimShape>([
  'box',
  'cylinder',
  'cone',
  'sphere',
  'torus',
  'capsule',
  'extruded-polygon',
]);

const VALID_MATERIALS = new Set<CustomBimMaterialKind>([
  'wood',
  'steel',
  'aluminum',
  'concrete',
  'brick',
  'stone',
  'glass',
  'fabric',
  'leather',
  'ceramic',
  'copper',
  'brass',
  'plastic',
  'paint-matte',
  'foliage',
]);

const VALID_CATEGORIES = new Set<CustomBimCategory>([
  'architecture',
  'structure',
  'mep',
  'furniture',
  'site',
  'equipment',
]);

const MATERIAL_PBR_DEFAULTS: Record<
  CustomBimMaterialKind,
  { roughness: number; metalness: number; opacity: number; fallbackColor: string }
> = {
  wood: { roughness: 0.64, metalness: 0.02, opacity: 1, fallbackColor: '#9a6b3f' },
  steel: { roughness: 0.28, metalness: 0.85, opacity: 1, fallbackColor: '#525b66' },
  aluminum: { roughness: 0.24, metalness: 0.88, opacity: 1, fallbackColor: '#c8d0d8' },
  concrete: { roughness: 0.88, metalness: 0.02, opacity: 1, fallbackColor: '#9ca3af' },
  brick: { roughness: 0.85, metalness: 0.02, opacity: 1, fallbackColor: '#9e4b3a' },
  stone: { roughness: 0.82, metalness: 0.04, opacity: 1, fallbackColor: '#7d7a72' },
  glass: { roughness: 0.08, metalness: 0.1, opacity: 0.36, fallbackColor: '#93c5fd' },
  fabric: { roughness: 0.92, metalness: 0.0, opacity: 1, fallbackColor: '#64748b' },
  leather: { roughness: 0.48, metalness: 0.05, opacity: 1, fallbackColor: '#6b4423' },
  ceramic: { roughness: 0.18, metalness: 0.05, opacity: 1, fallbackColor: '#f1f5f9' },
  copper: { roughness: 0.22, metalness: 0.92, opacity: 1, fallbackColor: '#b87333' },
  brass: { roughness: 0.2, metalness: 0.9, opacity: 1, fallbackColor: '#c5a059' },
  plastic: { roughness: 0.38, metalness: 0.04, opacity: 1, fallbackColor: '#e2e8f0' },
  'paint-matte': { roughness: 0.72, metalness: 0.04, opacity: 1, fallbackColor: '#d6d3d1' },
  foliage: { roughness: 0.86, metalness: 0.0, opacity: 1, fallbackColor: '#4d7c0f' },
};

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
    if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
      return (
        '#' +
        trimmed[1] +
        trimmed[1] +
        trimmed[2] +
        trimmed[2] +
        trimmed[3] +
        trimmed[3]
      );
    }
  }
  return fallback;
}

export function layerForCustomBimCategory(category: CustomBimCategory): LayerId {
  switch (category) {
    case 'structure':
      return 'S-BEAM';
    case 'mep':
      return 'M-HVAC';
    case 'site':
      return 'L-PLNT';
    case 'architecture':
      return 'A-WALL';
    case 'equipment':
    case 'furniture':
    default:
      return 'A-FURN';
  }
}

function sanitizePart(raw: AiCustomBimSpec['parts'][number], idx: number): CustomBimPart {
  const shape: CustomBimShape = VALID_SHAPES.has(raw.shape) ? raw.shape : 'box';
  const material: CustomBimMaterialKind = VALID_MATERIALS.has(raw.material)
    ? raw.material
    : 'paint-matte';
  const pbr = MATERIAL_PBR_DEFAULTS[material];
  const width = clampNum(raw.width, 0.5, 600, 12);
  const height = clampNum(raw.height, 0.5, 480, 12);
  const depth = clampNum(raw.depth, 0.5, 600, 12);

  let polygon: Array<{ x: number; z: number }> | undefined;
  if (shape === 'extruded-polygon' && Array.isArray(raw.polygon) && raw.polygon.length >= 3) {
    polygon = raw.polygon
      .slice(0, 32)
      .map((pt) => ({
        x: clampNum(pt?.x, -360, 360, 0),
        z: clampNum(pt?.z, -360, 360, 0),
      }));
  }

  return {
    name: (typeof raw.name === 'string' && raw.name.trim()) || `Part ${idx + 1}`,
    shape: shape === 'extruded-polygon' && !polygon ? 'box' : shape,
    x: clampNum(raw.x, -400, 400, 0),
    y: clampNum(raw.y, -120, 480, height / 2),
    z: clampNum(raw.z, -400, 400, 0),
    width,
    height,
    depth,
    rotX: clampNum(raw.rotX, -360, 360, 0),
    rotY: clampNum(raw.rotY, -360, 360, 0),
    rotZ: clampNum(raw.rotZ, -360, 360, 0),
    color: sanitizeHexColor(raw.color, pbr.fallbackColor),
    material,
    roughness: clampNum(raw.roughness, 0.04, 1, pbr.roughness),
    metalness: clampNum(raw.metalness, 0, 1, pbr.metalness),
    opacity: clampNum(raw.opacity, 0.1, 1, pbr.opacity),
    ...(polygon ? { polygon } : {}),
  };
}

/**
 * Normalizes part coordinates so the assembly is centered horizontally on (0, 0)
 * and sits flush on the ground plane (minY === 0) with nothing floating.
 */
export function normalizeCustomBimParts(parts: CustomBimPart[]): {
  parts: CustomBimPart[];
  width: number;
  depth: number;
  height: number;
} {
  if (parts.length === 0) {
    const fallback: CustomBimPart = {
      name: 'Body',
      shape: 'box',
      x: 0,
      y: 18,
      z: 0,
      width: 36,
      height: 36,
      depth: 36,
      color: '#6366f1',
      material: 'paint-matte',
      roughness: 0.65,
      metalness: 0.08,
      opacity: 1,
    };
    return { parts: [fallback], width: 36, depth: 36, height: 36 };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const p of parts) {
    let pMinX = p.x - p.width / 2;
    let pMaxX = p.x + p.width / 2;
    let pMinZ = p.z - p.depth / 2;
    let pMaxZ = p.z + p.depth / 2;
    if (p.shape === 'extruded-polygon' && p.polygon && p.polygon.length >= 3) {
      pMinX = Math.min(...p.polygon.map((q) => p.x + q.x));
      pMaxX = Math.max(...p.polygon.map((q) => p.x + q.x));
      pMinZ = Math.min(...p.polygon.map((q) => p.z + q.z));
      pMaxZ = Math.max(...p.polygon.map((q) => p.z + q.z));
    }
    const pMinY = p.y - p.height / 2;
    const pMaxY = p.y + p.height / 2;

    if (pMinX < minX) minX = pMinX;
    if (pMaxX > maxX) maxX = pMaxX;
    if (pMinY < minY) minY = pMinY;
    if (pMaxY > maxY) maxY = pMaxY;
    if (pMinZ < minZ) minZ = pMinZ;
    if (pMaxZ > maxZ) maxZ = pMaxZ;
  }

  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const shiftY = -minY;

  const normalized = parts.map((p) => ({
    ...p,
    x: Number((p.x - cx).toFixed(2)),
    y: Number((p.y + shiftY).toFixed(2)),
    z: Number((p.z - cz).toFixed(2)),
  }));

  const width = Math.max(6, Math.round(maxX - minX));
  const depth = Math.max(6, Math.round(maxZ - minZ));
  const height = Math.max(6, Math.round(maxY - minY));

  return { parts: normalized, width, depth, height };
}

/**
 * Picks a sensible placement point on the active level so newly generated custom 3D BIM
 * objects appear cleanly visible right beside or inside the structure without overlapping prior ones.
 */
function pickPlacementPoint(
  model: ArchModel,
  width: number,
  depth: number,
  placementHint: 'center' | 'exterior' | 'rooftop' | undefined,
  explicitPosition?: Point
): { position: Point; elevationOffset: number } {
  if (explicitPosition) {
    return { position: explicitPosition, elevationOffset: 0 };
  }

  const existingCustomCount = model.entities.filter(
    (e) => e.type === 'custom' && e.customCategory === 'ai-3d-bim'
  ).length;
  const staggerX = (existingCustomCount % 3) * (Math.max(48, width) + 24);
  const staggerY = Math.floor(existingCustomCount / 3) * (Math.max(48, depth) + 24);

  const nonCam = model.entities.filter((e) => e.type !== 'camera');
  if (nonCam.length === 0) {
    return {
      position: { x: 120 + staggerX, y: 120 + staggerY },
      elevationOffset: 0,
    };
  }

  const ext = computeModelExtents(nonCam);
  const cx = (ext.minX + ext.maxX) / 2;
  const cy = (ext.minY + ext.maxY) / 2;

  if (placementHint === 'rooftop') {
    const walls = model.entities.filter((e) => e.type === 'wall');
    const maxWallH = walls.reduce((acc, w) => Math.max(acc, w.type === 'wall' ? w.height : 0), 108);
    return {
      position: { x: Math.round(cx + staggerX * 0.5), y: Math.round(cy + staggerY * 0.5) },
      elevationOffset: maxWallH,
    };
  }

  if (placementHint === 'exterior') {
    return {
      position: {
        x: Math.round(cx + staggerX),
        y: Math.round(ext.maxY + depth / 2 + 48 + staggerY),
      },
      elevationOffset: 0,
    };
  }

  // Interior / center placement (offset gently if multiple custom BIM items exist)
  return {
    position: {
      x: Math.round(cx + (existingCustomCount > 0 ? staggerX * 0.45 : 0)),
      y: Math.round(cy + (existingCustomCount > 0 ? staggerY * 0.45 : 0)),
    },
    elevationOffset: 0,
  };
}

export function buildCustomBimEntity(
  model: ArchModel,
  spec: AiCustomBimSpec,
  options?: {
    levelId?: string;
    position?: Point;
    elevationOffset?: number;
    rotation?: number;
    workPlaneId?: string | null;
  }
): BuiltCustomBim {
  const category: CustomBimCategory = VALID_CATEGORIES.has(spec.category)
    ? spec.category
    : 'architecture';
  const rawParts = Array.isArray(spec.parts) ? spec.parts.slice(0, 48) : [];
  const sanitized = rawParts.map((p, i) => sanitizePart(p, i));
  const { parts, width, depth, height } = normalizeCustomBimParts(sanitized);

  const effectivePlaneId =
    options?.workPlaneId !== undefined ? options.workPlaneId : model.activeWorkPlaneId;
  const resolvedPlane = resolveActiveWorkPlane(model, effectivePlaneId);
  const planeHost = !resolvedPlane.isDefaultLevel
    ? computePlacementOnWorkPlane(model, resolvedPlane, width, depth)
    : null;

  const placement = pickPlacementPoint(
    model,
    width,
    depth,
    spec.placementHint,
    options?.position ?? planeHost?.position
  );

  const levelId = options?.levelId || model.activeLevelId || 'level-1';
  const primaryColor = parts[0]?.color || '#6366f1';
  const entity: CustomEntity = {
    id: `custom-bim-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type: 'custom',
    customCategory: 'ai-3d-bim',
    name: (spec.name || 'Custom 3D BIM').trim().slice(0, 80),
    description: (spec.description || '').trim().slice(0, 320),
    bimCategory: category,
    layer: layerForCustomBimCategory(category),
    levelId,
    position: placement.position,
    rotation: options?.rotation ?? planeHost?.rotation ?? 0,
    width,
    depth,
    height,
    baseWidth: width,
    baseDepth: depth,
    baseHeight: height,
    elevationOffset:
      options?.elevationOffset ??
      (planeHost ? planeHost.elevationOffset : placement.elevationOffset),
    workPlaneId: !resolvedPlane.isDefaultLevel ? resolvedPlane.id : undefined,
    boxColor: primaryColor,
    parts,
  };

  const nextModel: ArchModel = {
    ...model,
    entities: [...model.entities, entity],
  };

  return {
    nextModel,
    entity,
    stats: {
      name: entity.name || 'Custom 3D BIM',
      category,
      partCount: parts.length,
      widthIn: width,
      depthIn: depth,
      heightIn: height,
    },
  };
}
