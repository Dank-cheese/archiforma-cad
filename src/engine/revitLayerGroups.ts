import type { Layer } from '../types/model';

export type RevitLayerDiscipline = 'model' | 'annotation' | 'analytical' | 'general';

export type RevitLayerGroupId =
  | 'architecture'
  | 'structure'
  | 'mep'
  | 'site'
  | 'annotation'
  | 'analytical'
  | 'general';

export interface RevitLayerGroupMeta {
  id: RevitLayerGroupId;
  label: string;
  shortLabel: string;
  discipline: RevitLayerDiscipline;
  defaultPrefix: string;
}

export const REVIT_LAYER_GROUPS: readonly RevitLayerGroupMeta[] = [
  {
    id: 'architecture',
    label: 'Model — Architecture',
    shortLabel: 'Architecture',
    discipline: 'model',
    defaultPrefix: 'A-',
  },
  {
    id: 'structure',
    label: 'Model — Structure',
    shortLabel: 'Structure',
    discipline: 'model',
    defaultPrefix: 'S-',
  },
  {
    id: 'mep',
    label: 'Model — MEP Systems',
    shortLabel: 'MEP Systems',
    discipline: 'model',
    defaultPrefix: 'M-',
  },
  {
    id: 'site',
    label: 'Model — Site & Landscaping',
    shortLabel: 'Site & Landscape',
    discipline: 'model',
    defaultPrefix: 'L-',
  },
  {
    id: 'annotation',
    label: 'Annotation & Datums',
    shortLabel: 'Annotation',
    discipline: 'annotation',
    defaultPrefix: 'A-ANNO-',
  },
  {
    id: 'analytical',
    label: 'Analytical Model',
    shortLabel: 'Analytical',
    discipline: 'analytical',
    defaultPrefix: 'S-ANLY-',
  },
  {
    id: 'general',
    label: 'General & Custom',
    shortLabel: 'General',
    discipline: 'general',
    defaultPrefix: '',
  },
] as const;

const REVIT_CATEGORY_LABELS: Record<string, string> = {
  '0': 'General Drafting',
  'A-WALL': 'Walls',
  'A-DOOR': 'Doors',
  'A-GLAZ': 'Windows & Glazing',
  'A-FLOR': 'Floors',
  'A-ROOF': 'Roofs',
  'A-STRS': 'Stairs & Railings',
  'A-FURN': 'Furniture & Casework',
  'A-AREA': 'Rooms & Areas',
  'S-FNDN': 'Structural Foundations',
  'S-COLS': 'Structural Columns',
  'S-BEAM': 'Structural Framing',
  'S-SLAB': 'Structural Slabs',
  'S-REBAR': 'Structural Rebar',
  'P-PIPE': 'Plumbing & Piping',
  'E-POWR': 'Electrical & Lighting',
  'M-HVAC': 'Mechanical & HVAC',
  'L-SITE-PARK': 'Parking & Paving',
  'L-PLNT': 'Planting & Landscaping',
  'S-GRID': 'Grids & Datums',
  'A-ANNO': 'Dimensions & Notes',
  'A-CAMR': 'Cameras & Views',
  'S-ANLY': 'Analytical & Loads',
};

const EXPLICIT_GROUP_MAP: Record<string, RevitLayerGroupId> = {
  'A-WALL': 'architecture',
  'A-DOOR': 'architecture',
  'A-GLAZ': 'architecture',
  'A-FLOR': 'architecture',
  'A-ROOF': 'architecture',
  'A-STRS': 'architecture',
  'A-FURN': 'architecture',
  'A-AREA': 'architecture',
  'S-FNDN': 'structure',
  'S-COLS': 'structure',
  'S-BEAM': 'structure',
  'S-SLAB': 'structure',
  'S-REBAR': 'structure',
  'P-PIPE': 'mep',
  'E-POWR': 'mep',
  'M-HVAC': 'mep',
  'L-SITE-PARK': 'site',
  'L-PLNT': 'site',
  'S-GRID': 'annotation',
  'A-ANNO': 'annotation',
  'A-CAMR': 'annotation',
  'S-ANLY': 'analytical',
  '0': 'general',
};

const GROUP_LAYER_ORDER: Record<RevitLayerGroupId, string[]> = {
  architecture: ['A-WALL', 'A-DOOR', 'A-GLAZ', 'A-FLOR', 'A-ROOF', 'A-STRS', 'A-FURN', 'A-AREA'],
  structure: ['S-FNDN', 'S-COLS', 'S-BEAM', 'S-SLAB', 'S-REBAR'],
  mep: ['P-PIPE', 'E-POWR', 'M-HVAC'],
  site: ['L-SITE-PARK', 'L-PLNT'],
  annotation: ['S-GRID', 'A-ANNO', 'A-CAMR'],
  analytical: ['S-ANLY'],
  general: ['0'],
};

export function getRevitCategoryLabel(layer: Pick<Layer, 'id' | 'name'>): string {
  const key = (layer.id || layer.name || '').toUpperCase();
  return REVIT_CATEGORY_LABELS[key] || layer.name;
}

export function getRevitLayerGroupId(layer: Pick<Layer, 'id' | 'name'>): RevitLayerGroupId {
  const key = (layer.id || layer.name || '').toUpperCase().trim();
  if (EXPLICIT_GROUP_MAP[key]) {
    return EXPLICIT_GROUP_MAP[key];
  }
  if (key.includes('ANLY') || key.includes('ANALYTIC') || key.includes('LOAD')) {
    return 'analytical';
  }
  if (
    key.includes('ANNO') ||
    key.includes('GRID') ||
    key.includes('DIM') ||
    key.includes('TEXT') ||
    key.includes('TAG') ||
    key.includes('CAMR') ||
    key.includes('NOTE')
  ) {
    return 'annotation';
  }
  if (
    key.startsWith('L-') ||
    key.includes('PARK') ||
    key.includes('PLNT') ||
    key.includes('PLANT') ||
    key.includes('LANDSCAPE') ||
    key.includes('PAVE')
  ) {
    return 'site';
  }
  if (
    key.startsWith('P-') ||
    key.startsWith('E-') ||
    key.startsWith('M-') ||
    key.includes('PIPE') ||
    key.includes('PLUMB') ||
    key.includes('ELEC') ||
    key.includes('POWR') ||
    key.includes('LIGHT') ||
    key.includes('HVAC') ||
    key.includes('DUCT') ||
    key.includes('MECH') ||
    key.includes('MEP')
  ) {
    return 'mep';
  }
  if (key.startsWith('S-')) {
    return 'structure';
  }
  if (key.startsWith('A-')) {
    return 'architecture';
  }
  return 'general';
}

export interface GroupedRevitLayers {
  group: RevitLayerGroupMeta;
  layers: Layer[];
}

export function groupLayersLikeRevit(layers: Layer[]): GroupedRevitLayers[] {
  const buckets = new Map<RevitLayerGroupId, Layer[]>();
  for (const g of REVIT_LAYER_GROUPS) {
    buckets.set(g.id, []);
  }

  for (const layer of layers) {
    const gid = getRevitLayerGroupId(layer);
    buckets.get(gid)!.push(layer);
  }

  const result: GroupedRevitLayers[] = [];
  for (const group of REVIT_LAYER_GROUPS) {
    const items = buckets.get(group.id) || [];
    if (items.length === 0) continue;
    const preferredOrder = GROUP_LAYER_ORDER[group.id];
    items.sort((a, b) => {
      const ia = preferredOrder.indexOf(a.id.toUpperCase());
      const ib = preferredOrder.indexOf(b.id.toUpperCase());
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.name.localeCompare(b.name);
    });
    result.push({ group, layers: items });
  }

  return result;
}
