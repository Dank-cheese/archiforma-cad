import {
  BlockDefinition,
  MepDiscipline,
  MepRunEntity,
  MepSystemType,
  Point,
  ToolId,
} from '../types/model';

export const MEP_PATH_TOOLS: ToolId[] = ['pipe', 'conduit', 'duct'];
export const MEP_DEVICE_TOOLS: ToolId[] = ['plumbingfixture', 'electricaldevice', 'hvacunit'];
export const MEP_TOOLS: ToolId[] = [...MEP_PATH_TOOLS, ...MEP_DEVICE_TOOLS];

export function isMepTool(tool: ToolId): boolean {
  return MEP_TOOLS.includes(tool);
}

export function isMepPathTool(tool: ToolId): boolean {
  return MEP_PATH_TOOLS.includes(tool);
}

export function isMepDeviceTool(tool: ToolId): boolean {
  return MEP_DEVICE_TOOLS.includes(tool);
}

export function mepDisciplineForTool(tool: ToolId): MepDiscipline {
  if (tool === 'pipe' || tool === 'plumbingfixture') return 'plumbing';
  if (tool === 'conduit' || tool === 'electricaldevice') return 'electrical';
  return 'hvac';
}

export function mepLayerForDiscipline(discipline: MepDiscipline): string {
  if (discipline === 'plumbing') return 'P-PIPE';
  if (discipline === 'electrical') return 'E-POWR';
  return 'M-HVAC';
}

export interface MepSystemMeta {
  id: MepSystemType;
  discipline: MepDiscipline;
  label: string;
  shortCode: string;
  color: string;
  layer: string;
  defaultShape: 'round' | 'rectangular';
  defaultSize: number;
  defaultHeight?: number;
  defaultElevation: number;
}

export const MEP_SYSTEM_META: Record<MepSystemType, MepSystemMeta> = {
  'cold-water': {
    id: 'cold-water',
    discipline: 'plumbing',
    label: 'Domestic Cold Water',
    shortCode: 'CW',
    color: '#0284c7',
    layer: 'P-PIPE',
    defaultShape: 'round',
    defaultSize: 1.5,
    defaultElevation: 12,
  },
  'hot-water': {
    id: 'hot-water',
    discipline: 'plumbing',
    label: 'Domestic Hot Water',
    shortCode: 'HW',
    color: '#dc2626',
    layer: 'P-PIPE',
    defaultShape: 'round',
    defaultSize: 1.5,
    defaultElevation: 16,
  },
  sanitary: {
    id: 'sanitary',
    discipline: 'plumbing',
    label: 'Sanitary Drain / Waste',
    shortCode: 'SAN',
    color: '#16a34a',
    layer: 'P-PIPE',
    defaultShape: 'round',
    defaultSize: 4,
    defaultElevation: -8,
  },
  gas: {
    id: 'gas',
    discipline: 'plumbing',
    label: 'Natural Gas Pipe',
    shortCode: 'GAS',
    color: '#eab308',
    layer: 'P-PIPE',
    defaultShape: 'round',
    defaultSize: 1.25,
    defaultElevation: 18,
  },
  power: {
    id: 'power',
    discipline: 'electrical',
    label: 'Power Circuit Conduit',
    shortCode: 'PWR',
    color: '#f59e0b',
    layer: 'E-POWR',
    defaultShape: 'round',
    defaultSize: 1,
    defaultElevation: 100,
  },
  lighting: {
    id: 'lighting',
    discipline: 'electrical',
    label: 'Lighting Circuit',
    shortCode: 'LTG',
    color: '#a855f7',
    layer: 'E-POWR',
    defaultShape: 'round',
    defaultSize: 0.75,
    defaultElevation: 102,
  },
  data: {
    id: 'data',
    discipline: 'electrical',
    label: 'Low Voltage / Data',
    shortCode: 'DATA',
    color: '#06b6d4',
    layer: 'E-POWR',
    defaultShape: 'round',
    defaultSize: 1,
    defaultElevation: 98,
  },
  'supply-air': {
    id: 'supply-air',
    discipline: 'hvac',
    label: 'HVAC Supply Air Duct',
    shortCode: 'SA',
    color: '#2563eb',
    layer: 'M-HVAC',
    defaultShape: 'rectangular',
    defaultSize: 14,
    defaultHeight: 10,
    defaultElevation: 96,
  },
  'return-air': {
    id: 'return-air',
    discipline: 'hvac',
    label: 'HVAC Return Air Duct',
    shortCode: 'RA',
    color: '#ea580c',
    layer: 'M-HVAC',
    defaultShape: 'rectangular',
    defaultSize: 16,
    defaultHeight: 12,
    defaultElevation: 94,
  },
  exhaust: {
    id: 'exhaust',
    discipline: 'hvac',
    label: 'Exhaust Air Duct',
    shortCode: 'EXH',
    color: '#10b981',
    layer: 'M-HVAC',
    defaultShape: 'round',
    defaultSize: 8,
    defaultElevation: 98,
  },
};

export function getSystemsForDiscipline(discipline: MepDiscipline): MepSystemMeta[] {
  return Object.values(MEP_SYSTEM_META).filter((m) => m.discipline === discipline);
}

export interface MepToolState {
  pipeSystem: 'cold-water' | 'hot-water' | 'sanitary' | 'gas';
  pipeDiameter: number;
  pipeElevation: number;
  conduitSystem: 'power' | 'lighting' | 'data';
  conduitSize: number;
  conduitElevation: number;
  ductSystem: 'supply-air' | 'return-air' | 'exhaust';
  ductShape: 'rectangular' | 'round';
  ductWidth: number;
  ductHeight: number;
  ductElevation: number;
}

export const DEFAULT_MEP_TOOL: MepToolState = {
  pipeSystem: 'cold-water',
  pipeDiameter: 2,
  pipeElevation: 12,
  conduitSystem: 'power',
  conduitSize: 1,
  conduitElevation: 100,
  ductSystem: 'supply-air',
  ductShape: 'rectangular',
  ductWidth: 14,
  ductHeight: 10,
  ductElevation: 96,
};

export function createMepRunEntity(
  tool: 'pipe' | 'conduit' | 'duct',
  path: Point[],
  levelId: string,
  state: MepToolState,
  id?: string
): MepRunEntity {
  const discipline = mepDisciplineForTool(tool);
  const systemType: MepSystemType =
    tool === 'pipe'
      ? state.pipeSystem
      : tool === 'conduit'
      ? state.conduitSystem
      : state.ductSystem;
  const meta = MEP_SYSTEM_META[systemType];
  const shape: 'round' | 'rectangular' =
    tool === 'duct' ? state.ductShape : 'round';
  const size =
    tool === 'pipe'
      ? Math.max(0.5, state.pipeDiameter)
      : tool === 'conduit'
      ? Math.max(0.5, state.conduitSize)
      : Math.max(4, state.ductWidth);
  const height =
    shape === 'rectangular' ? Math.max(4, state.ductHeight) : undefined;
  const elevationOffset =
    tool === 'pipe'
      ? state.pipeElevation
      : tool === 'conduit'
      ? state.conduitElevation
      : state.ductElevation;

  return {
    id: id || `mep-${tool}-${Date.now()}`,
    type: 'meprun',
    layer: meta.layer,
    levelId,
    discipline,
    systemType,
    path: path.map((p) => ({ x: p.x, y: p.y })),
    shape,
    size,
    height,
    elevationOffset,
    label: formatMepRunTag(systemType, shape, size, height),
  };
}

export function formatMepRunTag(
  systemType: MepSystemType,
  shape: 'round' | 'rectangular',
  size: number,
  height?: number
): string {
  const meta = MEP_SYSTEM_META[systemType];
  if (shape === 'rectangular') {
    return `${meta.shortCode} ${Math.round(size)}×${Math.round(height ?? size)}"`;
  }
  const diaStr = Number.isInteger(size) ? String(size) : size.toFixed(1);
  return `${meta.shortCode} Ø${diaStr}"`;
}

export function mepRunTotalLength(run: Pick<MepRunEntity, 'path'>): number {
  let total = 0;
  for (let i = 0; i + 1 < run.path.length; i++) {
    const dx = run.path[i + 1].x - run.path[i].x;
    const dy = run.path[i + 1].y - run.path[i].y;
    total += Math.hypot(dx, dy);
  }
  return total;
}

export function mepDeviceBlocksForDiscipline(
  blocks: BlockDefinition[],
  discipline: MepDiscipline
): BlockDefinition[] {
  if (discipline === 'plumbing') {
    return blocks.filter(
      (b) =>
        b.category === 'Plumbing' ||
        b.libKind?.startsWith('mep-water') ||
        b.libKind?.startsWith('mep-manifold') ||
        b.libKind?.startsWith('mep-floor-drain') ||
        b.kind === 'toilet' ||
        b.kind === 'sink' ||
        b.kind === 'bathtub'
    );
  }
  if (discipline === 'electrical') {
    return blocks.filter(
      (b) =>
        b.category === 'Electrical' ||
        b.libKind?.startsWith('mep-elec') ||
        b.libKind?.startsWith('mep-outlet') ||
        b.libKind?.startsWith('mep-switch') ||
        b.libKind?.startsWith('mep-recessed')
    );
  }
  return blocks.filter(
    (b) =>
      b.category === 'HVAC' ||
      b.libKind?.startsWith('mep-air-handler') ||
      b.libKind?.startsWith('mep-condenser') ||
      b.libKind?.startsWith('mep-supply-diffuser') ||
      b.libKind?.startsWith('mep-return-grille') ||
      b.libKind?.startsWith('mep-thermostat')
  );
}
