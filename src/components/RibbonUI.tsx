import React, { useMemo, useState } from 'react';
import { LIBRARY_CATEGORIES, searchBlocks } from '../engine/componentLibrary';
import {
  Anchor,
  RectangleHorizontal,
  Tally4,
  SquareDashed,
  AlignVerticalSpaceAround,
  Link2,
  ArrowDownToLine,
  Slash,
  Grid2x2,
  ScanLine,
  Rows4,
  MousePointer,
  Minus,
  Waypoints,
  Square,
  Circle,
  Spline,
  BrickWall,
  DoorOpen,
  AppWindow,
  LayoutGrid,
  Move,
  Copy,
  RotateCw,
  Trash2,
  Ruler,
  Type,
  UnfoldHorizontal,
  Scissors,
  ArrowUpRight,
  CornerDownRight,
  Maximize2,
  FlipHorizontal,
  Scale,
  BoxSelect,
  Grid3X3,
  Split,
  Boxes,
  Ungroup,
  AlignVerticalJustifyCenter,
  Paintbrush,
  Shapes,
  Tag as TagIcon,
  PaintBucket,
  Compass,
  CircleDot,
  Milestone,
  PackagePlus,
  Sofa,
  PencilRuler,
  Layers,
  Home,
  Columns3,
  Hash,
  TrendingUp,
  Grid3x3,
  SquareSplitVertical,
  SeparatorHorizontal,
  Rows3,
  Fence,
  Sun,
  Tent,
  PanelTop,
  Frame,
  Merge,
  Triangle,
  Warehouse,
  Droplets,
  Zap,
  Plug,
  Wind,
  Fan,
  Camera,
  Box as BoxIcon3d,
  ChevronDown,
  ChevronUp,
  Eye,
  FileSpreadsheet,
  FileText,
  Table2,
  LayoutTemplate,
  Compass as ElevationIcon,
  Search,
  Wrench,
  X,
  Car,
  Trees,
} from 'lucide-react';
import {
  BlockDefinition,
  ElevationDirection,
  ToolId,
  UnitSystem,
  ViewMode,
} from '../types/model';
import { describeSvgArc, formatLength } from '../engine/geometry';

export type RibbonTabId =
  | 'draw'
  | 'build'
  | 'structure'
  | 'library'
  | 'views';

export interface RibbonUIProps {
  activeTab: RibbonTabId;
  onChangeTab: (tab: RibbonTabId) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  compact?: boolean;
  onToggleCompact?: () => void;
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  onDeleteAction: () => void;
  blocks: BlockDefinition[];
  activeInsertBlockId: string;
  onSelectInsertBlock: (blockId: string) => void;
  insertRotation: number;
  onChangeInsertRotation: (deg: number) => void;
  insertScale: number;
  onChangeInsertScale: (scale: number) => void;
  onOpenBlockEditor: (blockId?: string) => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  elevationDir?: ElevationDirection;
  onOpenElevation: (dir: ElevationDirection) => void;
  onOpenRoofPlan: () => void;
  onOpenStructuralView: (
    kind: 'foundationplan' | 'framingplan' | 'stsection',
    sectionId?: string
  ) => void;
  sections: Array<{ id: string; name: string }>;
  activeScheduleTab: string;
  onOpenScheduleTab: (scheduleTab: string) => void;
  onExportPdf?: () => void;
  onOpenLevelModal?: () => void;
  onOpenPlanesModal?: () => void;
  onOpenVisibilityModal?: () => void;
  viewCubeOn?: boolean;
  onToggleViewCube?: () => void;
  units: UnitSystem;
  darkMode: boolean;
  uiMode?: 'beginner' | 'pro';
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

interface RibbonToolConfig {
  id: ToolId;
  label: string;
  alias: string;
  tooltip: string;
  icon: React.ComponentType<{ className?: string }>;
  isImmediateErase?: boolean;
  customAction?: 'open-library' | 'open-bedit';
}

interface RibbonGroupConfig {
  heading: string;
  tools: RibbonToolConfig[];
}

const RIBBON_TOOL_TABS: Record<
  Exclude<RibbonTabId, 'library' | 'views'>,
  RibbonGroupConfig[]
> = {
  draw: [
    {
      heading: 'Select & Transform',
      tools: [
        {
          id: 'select',
          label: 'Select',
          alias: 'ESC',
          tooltip: 'Select (SELECT / Esc) — Click or box-select objects & drag grips',
          icon: MousePointer,
        },
        {
          id: 'move',
          label: 'Move',
          alias: 'M',
          tooltip: 'Move (M / MV) — Move objects from base point to target point',
          icon: Move,
        },
        {
          id: 'copy',
          label: 'Copy',
          alias: 'CO',
          tooltip: 'Copy (CO) — Duplicate selected objects to one or more points',
          icon: Copy,
        },
        {
          id: 'rotate',
          label: 'Rotate',
          alias: 'RO',
          tooltip: 'Rotate (RO) — Rotate objects around a base point',
          icon: RotateCw,
        },
        {
          id: 'mirror',
          label: 'Mirror',
          alias: 'MI',
          tooltip: 'Mirror (MI) — Reflect objects across a 2-point axis line',
          icon: FlipHorizontal,
        },
        {
          id: 'scale',
          label: 'Scale',
          alias: 'SC',
          tooltip: 'Scale (SC) — Enlarge or shrink objects by factor',
          icon: Scale,
        },
        {
          id: 'stretch',
          label: 'Stretch',
          alias: 'S',
          tooltip: 'Stretch (S) — Displace endpoints inside a crossing window',
          icon: BoxSelect,
        },
        {
          id: 'array',
          label: 'Array',
          alias: 'AR',
          tooltip: 'Array (AR) — Duplicate objects in rectangular or polar pattern',
          icon: Grid3X3,
        },
        {
          id: 'erase',
          label: 'Delete',
          alias: 'E',
          tooltip: 'Delete (E / DE / Del) — Erase selected objects or pick to erase',
          icon: Trash2,
          isImmediateErase: true,
        },
      ],
    },
    {
      heading: '2D Drafting',
      tools: [
        {
          id: 'line',
          label: 'Line',
          alias: 'L',
          tooltip: 'Line (L / LINE) — Draw straight line segment',
          icon: Minus,
        },
        {
          id: 'polyline',
          label: 'Polyline',
          alias: 'PL',
          tooltip: 'Polyline (PL / PLINE) — Draw connected multi-segment line',
          icon: Waypoints,
        },
        {
          id: 'rectangle',
          label: 'Rect',
          alias: 'REC',
          tooltip: 'Rectangle (REC / RECTANG) — Draw rectangle by two corners',
          icon: Square,
        },
        {
          id: 'circle',
          label: 'Circle',
          alias: 'C',
          tooltip: 'Circle (C / CIRCLE) — Draw circle by center and radius',
          icon: Circle,
        },
        {
          id: 'arc',
          label: 'Arc',
          alias: 'A',
          tooltip: 'Arc (A / ARC) — Draw 3-point circular arc',
          icon: Spline,
        },
      ],
    },
    {
      heading: 'Modify & Clean',
      tools: [
        {
          id: 'offset',
          label: 'Offset',
          alias: 'O',
          tooltip: 'Offset (O) — Parallel copy of line, wall, arc, or circle',
          icon: UnfoldHorizontal,
        },
        {
          id: 'trim',
          label: 'Trim',
          alias: 'TR',
          tooltip: 'Trim (TR) — Cut objects cleanly at intersecting cutting edges',
          icon: Scissors,
        },
        {
          id: 'extend',
          label: 'Extend',
          alias: 'EX',
          tooltip: 'Extend (EX) — Extend lines or walls to meet boundary edges',
          icon: ArrowUpRight,
        },
        {
          id: 'fillet',
          label: 'Fillet',
          alias: 'F',
          tooltip: 'Fillet (F) — Connect lines or walls with arc or clean corner',
          icon: CornerDownRight,
        },
        {
          id: 'chamfer',
          label: 'Chamfer',
          alias: 'CHA',
          tooltip: 'Chamfer (CHA) — Bevel the corner between two lines or walls',
          icon: Maximize2,
        },
        {
          id: 'break',
          label: 'Break',
          alias: 'BR',
          tooltip: 'Break (BR) — Split object at point or cut out segment',
          icon: Split,
        },
        {
          id: 'join',
          label: 'Join',
          alias: 'J',
          tooltip: 'Join (J) — Merge collinear lines/walls or connect into polyline',
          icon: Boxes,
        },
        {
          id: 'walljoin',
          label: 'Wall Join',
          alias: 'WJ',
          tooltip: 'Wall Join (WJ) — Cycle corner join mode (Miter / Butt / Square / Disallow)',
          icon: Merge,
        },
        {
          id: 'explode',
          label: 'Explode',
          alias: 'X',
          tooltip: 'Explode (X) — Break block, polyline, wall, or rectangle into lines',
          icon: Ungroup,
        },
        {
          id: 'align',
          label: 'Align',
          alias: 'AL',
          tooltip: 'Align (AL) — Move and rotate object to match reference line',
          icon: AlignVerticalJustifyCenter,
        },
        {
          id: 'matchprop',
          label: 'Match',
          alias: 'MA',
          tooltip: 'Match Properties (MA / MATCHPROP)',
          icon: Paintbrush,
        },
      ],
    },
    {
      heading: 'Dimensions & Annotate',
      tools: [
        {
          id: 'dimension',
          label: 'Aligned',
          alias: 'DAL',
          tooltip: 'Aligned Dimension (DAL / DI)',
          icon: Ruler,
        },
        {
          id: 'dli',
          label: 'Linear',
          alias: 'DLI',
          tooltip: 'Linear Dimension (DLI)',
          icon: Ruler,
        },
        {
          id: 'dan',
          label: 'Angular',
          alias: 'DAN',
          tooltip: 'Angular Dimension (DAN)',
          icon: Compass,
        },
        {
          id: 'dra',
          label: 'Radius',
          alias: 'DRA',
          tooltip: 'Radius Dimension (DRA)',
          icon: CircleDot,
        },
        {
          id: 'ddi',
          label: 'Diameter',
          alias: 'DDI',
          tooltip: 'Diameter Dimension (DDI)',
          icon: Circle,
        },
        {
          id: 'dco',
          label: 'Continue',
          alias: 'DCO',
          tooltip: 'Continue Dimension (DCO)',
          icon: Milestone,
        },
        {
          id: 'dba',
          label: 'Baseline',
          alias: 'DBA',
          tooltip: 'Baseline Dimension (DBA)',
          icon: Milestone,
        },
        {
          id: 'leader',
          label: 'Leader',
          alias: 'LE',
          tooltip: 'Leader Note (LE / MLEADER)',
          icon: ArrowUpRight,
        },
        {
          id: 'hatch',
          label: 'Hatch',
          alias: 'H',
          tooltip: 'Hatch (H) — Fill enclosed area with architectural pattern',
          icon: PaintBucket,
        },
        {
          id: 'tag',
          label: 'Tag',
          alias: 'TG',
          tooltip: 'Tag by Category (TG) — Tag doors, windows, rooms',
          icon: TagIcon,
        },
        {
          id: 'text',
          label: 'Text',
          alias: 'TX',
          tooltip: 'Text Note (TX / T / MTEXT)',
          icon: Type,
        },
        {
          id: 'dist',
          label: 'Distance',
          alias: 'DIST',
          tooltip: 'Distance (DIST) — Measure distance between two points',
          icon: Ruler,
        },
        {
          id: 'area',
          label: 'Area',
          alias: 'AA',
          tooltip: 'Area (AA) — Measure area and perimeter',
          icon: Shapes,
        },
      ],
    },
  ],
  build: [
    {
      heading: 'Select',
      tools: [
        {
          id: 'select',
          label: 'Select',
          alias: 'ESC',
          tooltip: 'Select (SELECT / Esc) — Click or box-select objects & drag grips',
          icon: MousePointer,
        },
        {
          id: 'move',
          label: 'Move',
          alias: 'M',
          tooltip: 'Move (M / MV) — Move objects from base point to target point',
          icon: Move,
        },
        {
          id: 'copy',
          label: 'Copy',
          alias: 'CO',
          tooltip: 'Copy (CO) — Duplicate selected objects to one or more points',
          icon: Copy,
        },
        {
          id: 'rotate',
          label: 'Rotate',
          alias: 'RO',
          tooltip: 'Rotate (RO) — Rotate objects around a base point',
          icon: RotateCw,
        },
        {
          id: 'erase',
          label: 'Delete',
          alias: 'E',
          tooltip: 'Delete (E / DE / Del) — Erase selected objects or pick to erase',
          icon: Trash2,
          isImmediateErase: true,
        },
      ],
    },
    {
      heading: 'Architecture',
      tools: [
        {
          id: 'wall',
          label: 'Wall',
          alias: 'WA',
          tooltip: 'Wall (WA) — Draw 2D/3D architectural wall with compound layers & corner auto-join',
          icon: BrickWall,
        },
        {
          id: 'door',
          label: 'Door',
          alias: 'DR',
          tooltip: 'Door (DR) — Embedded in a wall: snaps in, cuts the wall in plan & 3D',
          icon: DoorOpen,
        },
        {
          id: 'window',
          label: 'Window',
          alias: 'WN',
          tooltip: 'Window (WN) — Embedded in a wall: real hole with frame, glass & sill',
          icon: AppWindow,
        },
        {
          id: 'wallopening',
          label: 'Opening',
          alias: 'WO',
          tooltip: 'Wall Opening (WO) — Empty rectangular or arched hole through a wall',
          icon: Frame,
        },
        {
          id: 'room',
          label: 'Room',
          alias: 'RM',
          tooltip: 'Room (RM) — Click inside enclosed walls to tag room & area',
          icon: LayoutGrid,
        },
        {
          id: 'floor',
          label: 'Floor',
          alias: 'SB',
          tooltip: 'Floor Slab (SB / FLOOR) — Sketch boundary or pick enclosed walls',
          icon: Layers,
        },
        {
          id: 'roof',
          label: 'Roof',
          alias: 'RF',
          tooltip: 'Roof by Footprint (RF / ROOF) — Flat, Shed, Gable, Hip or Mansard roof',
          icon: Home,
        },
        {
          id: 'stair',
          label: 'Stair',
          alias: 'ST',
          tooltip: 'Stairs (ST / STAIR) — Multi-run stair with automatic landings & railings',
          icon: TrendingUp,
        },
        {
          id: 'column',
          label: 'Column',
          alias: 'CL',
          tooltip: 'Column (CL / COLUMN) — Concrete, steel or wood column',
          icon: Columns3,
        },
        {
          id: 'grid',
          label: 'Grid',
          alias: 'GR',
          tooltip: 'Grid (GR / GRID) — Draw datum grid lines with auto A, B, C / 1, 2, 3 bubbles',
          icon: Hash,
        },
        {
          id: 'refplane',
          label: 'Ref Plane',
          alias: 'RP',
          tooltip: 'Reference Plane (RP) — Draw dashed green alignment & datum reference plane in 2D/3D',
          icon: SquareDashed,
        },
        {
          id: 'camera',
          label: 'Camera',
          alias: 'CAM',
          tooltip: 'Camera (CAM) — Save a 3D perspective camera view',
          icon: Camera,
        },
        {
          id: 'wallsection',
          label: 'Wall Detail',
          alias: 'WSEC',
          tooltip: 'Detailed Wall Section (WSEC) — Cut a full architectural & structural wall section from footing to roof / parapet',
          icon: Scissors,
        },
      ],
    },
    {
      heading: 'Facade & Roof Details',
      tools: [
        {
          id: 'paint',
          label: 'Paint',
          alias: 'PT',
          tooltip: 'Paint (PT) — Apply an exterior finish (Brick, Siding, Stucco, Stone…)',
          icon: Paintbrush,
        },
        {
          id: 'curtainwall',
          label: 'Curtain Wall',
          alias: 'CW',
          tooltip: 'Curtain Wall (CW) — Glass grid wall with mullions',
          icon: Grid3x3,
        },
        {
          id: 'splitface',
          label: 'Split Face',
          alias: 'SF',
          tooltip: 'Split Face (SF) — Divide a facade horizontally in an elevation',
          icon: SquareSplitVertical,
        },
        {
          id: 'sweep',
          label: 'Sweep',
          alias: 'SWP',
          tooltip: 'Sweep (SWP) — Horizontal trim band, cornice or base along a wall',
          icon: SeparatorHorizontal,
        },
        {
          id: 'reveal',
          label: 'Reveal',
          alias: 'RVL',
          tooltip: 'Reveal (RVL) — Recessed horizontal groove along a wall',
          icon: Rows3,
        },
        {
          id: 'balcony',
          label: 'Balcony',
          alias: 'BAL',
          tooltip: 'Balcony (BAL) — Slab with railing attached to a wall at a level',
          icon: PanelTop,
        },
        {
          id: 'railing',
          label: 'Railing',
          alias: 'RAIL',
          tooltip: 'Railing (RAIL) — Pick a path; top rail with balusters or glass panels',
          icon: Fence,
        },
        {
          id: 'skylight',
          label: 'Skylight',
          alias: 'SKY',
          tooltip: 'Skylight (SKY) — Place a skylight on a roof face',
          icon: Sun,
        },
        {
          id: 'dormer',
          label: 'Dormer',
          alias: 'DMR',
          tooltip: 'Dormer (DMR) — Gable dormer with a window on a sloped roof face',
          icon: Tent,
        },
      ],
    },
    {
      heading: 'Components',
      tools: [
        {
          id: 'insert',
          label: 'Library',
          alias: 'CM',
          tooltip: 'Component Library (CM / I / INSERT) — Place 2D/3D furniture, fixtures, trees',
          icon: Sofa,
          customAction: 'open-library',
        },
        {
          id: 'block',
          label: 'Block',
          alias: 'B',
          tooltip: 'Make Block (B / BLOCK) — Select objects + base point to save as a block',
          icon: PackagePlus,
        },
        {
          id: 'bedit',
          label: 'Edit Blk',
          alias: 'BE',
          tooltip: 'Edit Block (BE / BEDIT) — Edit block definition',
          icon: PencilRuler,
          customAction: 'open-bedit',
        },
      ],
    },
    {
      heading: 'Parking & Landscaping',
      tools: [
        {
          id: 'parkinglot',
          label: 'Parking',
          alias: 'PK',
          tooltip: 'Parking Lot & Stalls (PK) — Place stalls, ADA spaces, drive aisles, EV chargers, islands, or generate a full parking lot',
          icon: Car,
        },
        {
          id: 'landscape',
          label: 'Landscape',
          alias: 'LS',
          tooltip: 'Landscaping & Hardscape (LS) — Place trees, hedges, flower beds, walkways, lawn turf, or auto-landscape site',
          icon: Trees,
        },
      ],
    },
  ],
  structure: [
    {
      heading: 'Foundations',
      tools: [
        {
          id: 'footing',
          label: 'Footing',
          alias: 'FT',
          tooltip: 'Isolated Footing (FT) — Pad under a column',
          icon: Anchor,
        },
        {
          id: 'wallfooting',
          label: 'Wall Ftg',
          alias: 'WF',
          tooltip: 'Wall Footing (WF) — Strip footing under a wall',
          icon: Rows4,
        },
        {
          id: 'foundationslab',
          label: 'Fdn Slab',
          alias: 'FS',
          tooltip: 'Foundation Slab / Slab on Grade (FS)',
          icon: SquareDashed,
        },
        {
          id: 'pilecap',
          label: 'Pile Cap',
          alias: 'PC',
          tooltip: 'Pile Cap + Piles (PC)',
          icon: CircleDot,
        },
      ],
    },
    {
      heading: 'Framing & Steel',
      tools: [
        {
          id: 'column',
          label: 'Column',
          alias: 'CL',
          tooltip: 'Structural Column (CL)',
          icon: Columns3,
        },
        {
          id: 'beam',
          label: 'Beam',
          alias: 'BM',
          tooltip: 'Beam (BM) — Column to column or grid to grid',
          icon: RectangleHorizontal,
        },
        {
          id: 'beamsystem',
          label: 'Beam Sys',
          alias: 'BS',
          tooltip: 'Beam System (BS) — Fill a bay with joists at spacing',
          icon: AlignVerticalSpaceAround,
        },
        {
          id: 'brace',
          label: 'Brace',
          alias: 'BRC',
          tooltip: 'Diagonal Brace (BRC)',
          icon: Slash,
        },
        {
          id: 'connection',
          label: 'Connect',
          alias: 'CN',
          tooltip: 'Steel Connection (CN)',
          icon: Link2,
        },
        {
          id: 'sjoint',
          label: 'Joint',
          alias: 'CJ',
          tooltip: 'Construction / Expansion Joint (CJ)',
          icon: ScanLine,
        },
      ],
    },
    {
      heading: 'Rebar & Analysis',
      tools: [
        {
          id: 'rebar',
          label: 'Rebar',
          alias: 'RB',
          tooltip: 'Rebar (RB) — Reinforce footing, column, beam, slab or wall',
          icon: Tally4,
        },
        {
          id: 'areareinf',
          label: 'Area Reinf',
          alias: 'ARN',
          tooltip: 'Area Reinforcement (ARN) — Two-way mat for slab, wall or footing',
          icon: Grid2x2,
        },
        {
          id: 'load',
          label: 'Load',
          alias: 'LD',
          tooltip: 'Load (LD) — Point, line or area structural load',
          icon: ArrowDownToLine,
        },
        {
          id: 'section',
          label: 'Section',
          alias: 'SEC',
          tooltip: 'Structural Section (SEC) — Draw a cut line in plan',
          icon: Scissors,
        },
        {
          id: 'wallsection',
          label: 'Wall Detail',
          alias: 'WSEC',
          tooltip: 'Detailed Wall Section (WSEC) — Full assembly detail from foundation to roof eave or parapet',
          icon: Rows3,
        },
      ],
    },
    {
      heading: 'Cabin Timber',
      tools: [
        {
          id: 'truss',
          label: 'Truss',
          alias: 'TRS',
          tooltip: 'Timber Truss (TRS) — King Post / Queen Post / Hammerbeam / Scissor',
          icon: Triangle,
        },
        {
          id: 'kneebrace',
          label: 'Knee Brc',
          alias: 'KB',
          tooltip: 'Knee Brace (KB) — Straight or curved timber braces',
          icon: CornerDownRight,
        },
        {
          id: 'roofframing',
          label: 'Roof Frm',
          alias: 'TRF',
          tooltip: 'Timber Roof Framing (TRF) — Ridge beam, purlins and rafters',
          icon: Warehouse,
        },
      ],
    },
    {
      heading: 'Plumbing',
      tools: [
        {
          id: 'pipe',
          label: 'Pipe',
          alias: 'PI',
          tooltip: 'Plumbing Pipe (PI) — Cold water, hot water, sanitary drain, or gas piping run',
          icon: Droplets,
        },
        {
          id: 'plumbingfixture',
          label: 'Plumb Eq',
          alias: 'PFX',
          tooltip: 'Plumbing Equipment (PFX) — Water heater, manifold, floor drain & plumbing fixtures',
          icon: Wrench,
        },
      ],
    },
    {
      heading: 'Electrical',
      tools: [
        {
          id: 'conduit',
          label: 'Conduit',
          alias: 'EW',
          tooltip: 'Electrical Conduit / Wire (EW) — Power, lighting, or low-voltage data run',
          icon: Zap,
        },
        {
          id: 'electricaldevice',
          label: 'Elec Dev',
          alias: 'ELP',
          tooltip: 'Electrical Device (ELP) — 200A panel, duplex outlet, wall switch & recessed LED',
          icon: Plug,
        },
      ],
    },
    {
      heading: 'HVAC',
      tools: [
        {
          id: 'duct',
          label: 'Duct',
          alias: 'DT',
          tooltip: 'HVAC Ductwork (DT) — Rectangular or round supply, return, and exhaust ducts',
          icon: Wind,
        },
        {
          id: 'hvacunit',
          label: 'HVAC Unit',
          alias: 'HVU',
          tooltip: 'HVAC Equipment (HVU) — Air handler, outdoor condenser, diffuser, grille & thermostat',
          icon: Fan,
        },
      ],
    },
  ],
};

const RIBBON_TABS: Array<{ id: RibbonTabId; label: string }> = [
  { id: 'draw', label: 'Draw' },
  { id: 'build', label: 'Build' },
  { id: 'structure', label: 'Structure' },
  { id: 'library', label: 'Library' },
  { id: 'views', label: 'Views' },
];

const BlockSvgThumbnail: React.FC<{ block: BlockDefinition; size?: 'sm' | 'md' }> = ({
  block,
  size = 'sm',
}) => {
  const halfSpan = Math.max(block.width, block.depth, 24) * 0.62;
  const sw = halfSpan * 0.055;
  const dimClass = size === 'sm' ? 'w-8 h-8' : 'w-10 h-10';
  return (
    <svg
      viewBox={`${-halfSpan} ${-halfSpan} ${halfSpan * 2} ${halfSpan * 2}`}
      className={`${dimClass} shrink-0 rounded border border-stone-200 dark:border-stone-700 bg-[#f8f7f4] dark:bg-stone-950 p-0.5`}
    >
      {block.entities.map((ent) => {
        if (ent.type === 'rectangle') {
          const x = Math.min(ent.p1.x, ent.p2.x);
          const y = Math.min(ent.p1.y, ent.p2.y);
          const w = Math.abs(ent.p2.x - ent.p1.x);
          const h = Math.abs(ent.p2.y - ent.p1.y);
          return (
            <rect
              key={ent.id}
              x={x}
              y={y}
              width={w}
              height={h}
              fill={`${block.color}26`}
              stroke={block.color}
              strokeWidth={sw}
            />
          );
        }
        if (ent.type === 'line') {
          return (
            <line
              key={ent.id}
              x1={ent.start.x}
              y1={ent.start.y}
              x2={ent.end.x}
              y2={ent.end.y}
              stroke={block.color}
              strokeWidth={sw}
            />
          );
        }
        if (ent.type === 'circle') {
          return (
            <circle
              key={ent.id}
              cx={ent.center.x}
              cy={ent.center.y}
              r={ent.radius}
              fill={`${block.color}24`}
              stroke={block.color}
              strokeWidth={sw}
            />
          );
        }
        if (ent.type === 'polyline') {
          return (
            <polyline
              key={ent.id}
              points={ent.points.map((p) => `${p.x},${p.y}`).join(' ')}
              fill={ent.closed ? `${block.color}24` : 'none'}
              stroke={block.color}
              strokeWidth={sw}
            />
          );
        }
        if (ent.type === 'arc') {
          return (
            <path
              key={ent.id}
              d={describeSvgArc(
                ent.center,
                ent.radius,
                ent.startAngle,
                ent.endAngle
              )}
              fill="none"
              stroke={block.color}
              strokeWidth={sw}
            />
          );
        }
        return null;
      })}
    </svg>
  );
};

export const RibbonUI: React.FC<RibbonUIProps> = ({
  activeTab,
  onChangeTab,
  collapsed,
  onToggleCollapsed,
  compact = false,
  onToggleCompact,
  activeTool,
  onSelectTool,
  onDeleteAction,
  blocks,
  activeInsertBlockId,
  onSelectInsertBlock,
  insertRotation,
  onChangeInsertRotation,
  insertScale,
  onChangeInsertScale,
  onOpenBlockEditor,
  viewMode,
  onChangeViewMode,
  elevationDir,
  onOpenElevation,
  onOpenRoofPlan,
  onOpenStructuralView,
  sections,
  activeScheduleTab,
  onOpenScheduleTab,
  onExportPdf,
  onOpenLevelModal,
  onOpenPlanesModal,
  onOpenVisibilityModal,
  viewCubeOn = true,
  onToggleViewCube,
  units,
  darkMode,
  uiMode = 'beginner',
  mobileOpen = false,
  onMobileClose,
}) => {
  const [libQuery, setLibQuery] = useState('');
  const [libCat, setLibCat] = useState('All');
  const [galleryOpen, setGalleryOpen] = useState(false);

  const isPro = uiMode === 'pro';

  const shownBlocks = useMemo(() => {
    const order = LIBRARY_CATEGORIES;
    return searchBlocks(blocks, libQuery, libCat).sort(
      (a, b) => order.indexOf(a.category) - order.indexOf(b.category)
    );
  }, [blocks, libQuery, libCat]);

  const handleToolClick = (tool: RibbonToolConfig) => {
    if (tool.isImmediateErase) {
      onDeleteAction();
      onMobileClose?.();
    } else if (tool.customAction === 'open-library') {
      onChangeTab('library');
      if (collapsed) onToggleCollapsed();
      onSelectTool('insert');
    } else if (tool.customAction === 'open-bedit') {
      onOpenBlockEditor(activeInsertBlockId);
      onMobileClose?.();
    } else {
      onSelectTool(tool.id);
      onMobileClose?.();
    }
  };

  const renderGroupDivider = () => (
    <div
      className={`w-px self-stretch my-1.5 shrink-0 ${
        darkMode ? 'bg-stone-800' : 'bg-stone-200'
      }`}
    />
  );

  const renderActionBtn = (
    key: string,
    label: string,
    sublabel: string | undefined,
    Icon: React.ComponentType<{ className?: string }>,
    active: boolean,
    onClick: () => void,
    tooltip?: string
  ) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      title={tooltip || label}
      aria-label={tooltip || label}
      aria-pressed={active}
      className={`group flex items-center justify-center rounded-md transition-colors cursor-pointer shrink-0 ${
        compact
          ? 'flex-row gap-1.5 px-2 py-1 min-h-[28px]'
          : isPro
          ? 'flex-col px-2 py-1.5 min-w-[40px]'
          : 'flex-col px-2 py-1.5 min-w-[52px]'
      } ${
        active
          ? 'bg-amber-600 text-white shadow-xs'
          : darkMode
          ? 'hover:bg-stone-800 text-stone-200'
          : 'hover:bg-stone-100 text-stone-700'
      }`}
    >
      <Icon
        className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0 ${
          active
            ? 'text-white'
            : 'text-stone-600 dark:text-stone-300 group-hover:text-amber-600 dark:group-hover:text-amber-400'
        }`}
      />
      {compact ? (
        !isPro && (
          <span className="text-[11px] font-medium leading-none whitespace-nowrap">
            {label}
          </span>
        )
      ) : (
        <>
          {!isPro && (
            <span className="text-[10px] font-medium leading-tight mt-1 whitespace-nowrap">
              {label}
            </span>
          )}
          {!isPro && sublabel && (
            <span
              className={`text-[9px] font-mono leading-none mt-0.5 ${
                active ? 'text-amber-100' : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              {sublabel}
            </span>
          )}
        </>
      )}
    </button>
  );

  const isDocsOrElevView =
    viewMode === 'elevation' ||
    viewMode === 'roofplan' ||
    viewMode === 'wallsection' ||
    viewMode === 'schedules' ||
    viewMode === 'sheets' ||
    viewMode === 'foundationplan' ||
    viewMode === 'framingplan' ||
    viewMode === 'stsection';

  const ribbonContent = (
    <div
      data-testid="ribbon-content"
      data-compact={compact ? 'true' : 'false'}
      className={`flex items-stretch gap-2 px-3 overflow-x-auto ${
        compact ? 'py-1 min-h-[40px]' : 'py-1.5 min-h-[76px]'
      } ${
        darkMode ? 'bg-stone-900/95 text-stone-100' : 'bg-white text-stone-800'
      }`}
    >
      {/* DEDICATED MEP SYSTEMS SPACE IN STRUCTURE TAB (Electrical · Plumbing · HVAC) */}
      {activeTab === 'structure' && (
        <>
          <div
            data-testid="structure-mep-space"
            className={`flex flex-col justify-between shrink-0 rounded-lg border px-2 py-1 ${
              darkMode
                ? 'bg-stone-950/90 border-amber-500/40'
                : 'bg-amber-50/50 border-amber-300/90'
            }`}
          >
            <div className="flex items-center gap-1.5 my-auto">
              {/* Electrical Systems Card */}
              <div
                data-testid="mep-space-electrical"
                className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded border ${
                  darkMode
                    ? 'bg-amber-950/35 border-amber-700/50'
                    : 'bg-amber-100/60 border-amber-300'
                }`}
              >
                {renderActionBtn(
                  'mep-conduit-EW',
                  'Conduit',
                  'EW',
                  Zap,
                  activeTool === 'conduit',
                  () => {
                    onSelectTool('conduit');
                    onMobileClose?.();
                  },
                  'Electrical Conduit / Wire (EW) — Power, lighting, or low-voltage data run (E-POWR)'
                )}
                {renderActionBtn(
                  'mep-elecdev-ELP',
                  'Elec Dev',
                  'ELP',
                  Plug,
                  activeTool === 'electricaldevice',
                  () => {
                    onSelectTool('electricaldevice');
                    onMobileClose?.();
                  },
                  'Electrical Device (ELP) — 200A panel, duplex outlet, wall switch & recessed LED (E-LITE)'
                )}
              </div>

              {/* Plumbing Systems Card */}
              <div
                data-testid="mep-space-plumbing"
                className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded border ${
                  darkMode
                    ? 'bg-sky-950/35 border-sky-700/50'
                    : 'bg-sky-100/60 border-sky-300'
                }`}
              >
                {renderActionBtn(
                  'mep-pipe-PI',
                  'Pipe',
                  'PI',
                  Droplets,
                  activeTool === 'pipe',
                  () => {
                    onSelectTool('pipe');
                    onMobileClose?.();
                  },
                  'Plumbing Pipe (PI) — Cold water, hot water, sanitary drain, or gas piping run (P-PIPE)'
                )}
                {renderActionBtn(
                  'mep-plumbeq-PFX',
                  'Plumb Eq',
                  'PFX',
                  Wrench,
                  activeTool === 'plumbingfixture',
                  () => {
                    onSelectTool('plumbingfixture');
                    onMobileClose?.();
                  },
                  'Plumbing Equipment (PFX) — Water heater, manifold, floor drain & plumbing fixtures (P-FIXT)'
                )}
              </div>

              {/* HVAC Systems Card */}
              <div
                data-testid="mep-space-hvac"
                className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded border ${
                  darkMode
                    ? 'bg-emerald-950/35 border-emerald-700/50'
                    : 'bg-emerald-100/60 border-emerald-300'
                }`}
              >
                {renderActionBtn(
                  'mep-duct-DT',
                  'Duct',
                  'DT',
                  Wind,
                  activeTool === 'duct',
                  () => {
                    onSelectTool('duct');
                    onMobileClose?.();
                  },
                  'HVAC Ductwork (DT) — Rectangular or round supply, return, and exhaust ducts (M-HVAC)'
                )}
                {renderActionBtn(
                  'mep-hvacunit-HVU',
                  'HVAC Unit',
                  'HVU',
                  Fan,
                  activeTool === 'hvacunit',
                  () => {
                    onSelectTool('hvacunit');
                    onMobileClose?.();
                  },
                  'HVAC Equipment (HVU) — Air handler, outdoor condenser, diffuser, grille & thermostat (M-EQPM)'
                )}
              </div>
            </div>
            {!compact && (
              <div className="text-[10px] font-bold text-center text-amber-700 dark:text-amber-300 pt-0.5 leading-none select-none">
                Electrical · Plumbing · HVAC Systems
              </div>
            )}
          </div>
          {renderGroupDivider()}
        </>
      )}

      {/* TOOL TABS */}
      {activeTab !== 'library' &&
        activeTab !== 'views' &&
        RIBBON_TOOL_TABS[activeTab]
          .filter(
            (group) =>
              activeTab !== 'structure' ||
              (group.heading !== 'Plumbing' &&
                group.heading !== 'Electrical' &&
                group.heading !== 'HVAC')
          )
          .map((group, gIdx) => (
          <React.Fragment key={group.heading}>
            {gIdx > 0 && renderGroupDivider()}
            <div className="flex flex-col justify-between shrink-0">
              <div className="flex items-center gap-0.5 my-auto">
                {group.tools.map((tool) =>
                  renderActionBtn(
                    `${tool.id}-${tool.alias}`,
                    tool.label,
                    tool.alias,
                    tool.icon,
                    activeTool === tool.id,
                    () => handleToolClick(tool),
                    tool.tooltip
                  )
                )}
              </div>
              {!compact && (
                <div className="text-[10px] font-medium text-center text-stone-500 dark:text-stone-400 pt-0.5 leading-none select-none">
                  {group.heading}
                </div>
              )}
            </div>
          </React.Fragment>
        ))}

      {/* COMBINED LIBRARY TAB */}
      {activeTab === 'library' && (
        <div className="flex items-stretch gap-3 w-full min-w-0">
          {/* Block Actions */}
          <div className="flex flex-col justify-between shrink-0">
            <div className="flex items-center gap-1">
              {renderActionBtn(
                'make-block',
                'Make Blk',
                'B',
                PackagePlus,
                activeTool === 'block',
                () => {
                  onSelectTool('block');
                  onMobileClose?.();
                },
                'Make Block (B / BLOCK) — Select objects + base point'
              )}
              {renderActionBtn(
                'edit-block',
                'Edit Blk',
                'BE',
                PencilRuler,
                false,
                () => {
                  onOpenBlockEditor(activeInsertBlockId);
                  onMobileClose?.();
                },
                'Edit Block Definition (BE / BEDIT)'
              )}
            </div>
            <div className="text-[10px] font-medium text-center text-stone-500 dark:text-stone-400 pt-0.5 leading-none">
              Blocks
            </div>
          </div>

          {renderGroupDivider()}

          {/* Placement Angle & Scale */}
          <div className="flex flex-col justify-between shrink-0">
            <div className="flex flex-col gap-1 py-0.5">
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-stone-500 dark:text-stone-400 w-9">
                  Angle
                </span>
                <div className="flex items-center gap-0.5">
                  {[0, 90, 180, 270].map((ang) => (
                    <button
                      key={ang}
                      type="button"
                      onClick={() => onChangeInsertRotation(ang)}
                      aria-label={`Set insert angle to ${ang} degrees`}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                        insertRotation === ang
                          ? 'bg-amber-600 border-amber-600 text-white font-bold'
                          : darkMode
                          ? 'border-stone-700 hover:bg-stone-800 text-stone-300'
                          : 'border-stone-200 hover:bg-stone-100 text-stone-700'
                      }`}
                    >
                      {ang}°
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-stone-500 dark:text-stone-400 w-9">
                  Scale
                </span>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="10"
                  aria-label="Component insert scale"
                  value={insertScale}
                  onChange={(e) =>
                    onChangeInsertScale(
                      Math.max(0.1, parseFloat(e.target.value) || 1)
                    )
                  }
                  className={`w-16 px-1.5 py-0.5 text-[11px] font-mono text-right rounded border ${
                    darkMode
                      ? 'bg-stone-950 border-stone-700 text-stone-100'
                      : 'bg-stone-50 border-stone-300 text-stone-900'
                  }`}
                />
                <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                  R = rotate
                </span>
              </div>
            </div>
            <div className="text-[10px] font-medium text-center text-stone-500 dark:text-stone-400 pt-0.5 leading-none">
              Placement (I)
            </div>
          </div>

          {renderGroupDivider()}

          {/* Search & Category Filter */}
          <div className="flex flex-col justify-between shrink-0 w-52">
            <div className="flex flex-col gap-1 py-0.5">
              <div className="relative flex items-center">
                <Search className="w-3 h-3 text-stone-400 absolute left-2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Search components"
                  placeholder="Search furniture, fixtures…"
                  value={libQuery}
                  onChange={(e) => setLibQuery(e.target.value)}
                  className={`w-full pl-6 pr-2 py-0.5 text-[11px] rounded border ${
                    darkMode
                      ? 'bg-stone-950 border-stone-700 text-stone-100'
                      : 'bg-stone-50 border-stone-300 text-stone-900'
                  }`}
                />
              </div>
              <div className="flex items-center gap-1">
                <select
                  aria-label="Filter component category"
                  value={libCat}
                  onChange={(e) => setLibCat(e.target.value)}
                  className={`flex-1 px-1.5 py-0.5 text-[11px] rounded border cursor-pointer ${
                    darkMode
                      ? 'bg-stone-950 border-stone-700 text-stone-100'
                      : 'bg-stone-50 border-stone-300 text-stone-900'
                  }`}
                >
                  {LIBRARY_CATEGORIES.filter(
                    (c) => c === 'All' || blocks.some((b) => b.category === c)
                  ).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setGalleryOpen((o) => !o)}
                  className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                    galleryOpen
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : darkMode
                      ? 'border-stone-700 text-stone-200 hover:bg-stone-800'
                      : 'border-stone-300 text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  All ({shownBlocks.length})
                </button>
              </div>
            </div>
            <div className="text-[10px] font-medium text-center text-stone-500 dark:text-stone-400 pt-0.5 leading-none">
              Filter Library
            </div>
          </div>

          {renderGroupDivider()}

          {/* Scrollable Component Cards Strip */}
          <div className="flex flex-col justify-between flex-1 min-w-[260px]">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {shownBlocks.map((block) => {
                const isSelected =
                  activeTool === 'insert' && activeInsertBlockId === block.id;
                return (
                  <div
                    key={block.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Insert component ${block.name}`}
                    onClick={() => {
                      onSelectInsertBlock(block.id);
                      onSelectTool('insert');
                      onMobileClose?.();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectInsertBlock(block.id);
                        onSelectTool('insert');
                        onMobileClose?.();
                      }
                    }}
                    title={`Insert "${block.name}" (${formatLength(
                      block.width,
                      units
                    )} × ${formatLength(block.depth, units)})`}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-md border shrink-0 transition-colors cursor-pointer ${
                      isSelected
                        ? darkMode
                          ? 'bg-amber-950/50 border-amber-500 text-amber-100'
                          : 'bg-amber-50 border-amber-500 text-stone-900'
                        : darkMode
                        ? 'bg-stone-950/60 border-stone-800 hover:border-stone-600 text-stone-200'
                        : 'bg-stone-50/80 border-stone-200 hover:border-stone-300 text-stone-800'
                    }`}
                  >
                    <BlockSvgThumbnail block={block} size="sm" />
                    <div className="min-w-0 max-w-[100px]">
                      <div className="text-[11px] font-semibold truncate">
                        {block.name}
                      </div>
                      <div className="text-[9px] font-mono text-stone-500 dark:text-stone-400 truncate">
                        {formatLength(block.width, units)} ×{' '}
                        {formatLength(block.depth, units)}
                      </div>
                    </div>
                  </div>
                );
              })}
              {shownBlocks.length === 0 && (
                <div className="text-xs text-stone-500 px-2">
                  No components match &ldquo;{libQuery}&rdquo;
                </div>
              )}
            </div>
            <div className="text-[10px] font-medium text-stone-500 dark:text-stone-400 pt-0.5 leading-none">
              2D/3D Components ({shownBlocks.length} available) — click any component then click plan to place
            </div>
          </div>
        </div>
      )}

      {/* VIEWS, SCHEDULES, SHEETS & ELEVATIONS TAB */}
      {activeTab === 'views' && (
        <>
          {/* Elevations & Roof Plan */}
          <div className="flex flex-col justify-between shrink-0">
            <div className="flex items-center gap-0.5">
              {(['north', 'south', 'east', 'west'] as ElevationDirection[]).map(
                (dir) =>
                  renderActionBtn(
                    `elev-${dir}`,
                    `${dir[0].toUpperCase()}${dir.slice(1)}`,
                    'ELEV',
                    ElevationIcon,
                    viewMode === 'elevation' && elevationDir === dir,
                    () => {
                      onOpenElevation(dir);
                      onMobileClose?.();
                    },
                    `Open ${dir[0].toUpperCase()}${dir.slice(1)} Elevation`
                  )
              )}
              {renderActionBtn(
                'roof-plan',
                'Roof Plan',
                'RF',
                Home,
                viewMode === 'roofplan',
                () => {
                  onOpenRoofPlan();
                  onMobileClose?.();
                },
                'Open Roof Plan'
              )}
            </div>
            {!compact && (
              <div className="text-[10px] font-medium text-center text-stone-500 dark:text-stone-400 pt-0.5 leading-none">
                Elevations &amp; Roof
              </div>
            )}
          </div>

          {renderGroupDivider()}

          {/* Schedules */}
          <div className="flex flex-col justify-between shrink-0">
            <div className="flex items-center gap-0.5">
              {(
                [
                  { id: 'rooms', label: 'Rooms', alias: 'SCH', icon: LayoutGrid },
                  { id: 'doors', label: 'Doors', alias: 'DR', icon: DoorOpen },
                  { id: 'windows', label: 'Windows', alias: 'WN', icon: AppWindow },
                  { id: 'footings', label: 'Footings', alias: 'FT', icon: Table2 },
                  { id: 'columns', label: 'Columns', alias: 'CL', icon: Columns3 },
                  { id: 'beams', label: 'Beams', alias: 'BM', icon: FileSpreadsheet },
                  { id: 'rebar', label: 'Rebar', alias: 'RB', icon: Tally4 },
                ] as const
              ).map((sch) =>
                renderActionBtn(
                  `sch-${sch.id}`,
                  sch.label,
                  sch.alias,
                  sch.icon,
                  viewMode === 'schedules' && activeScheduleTab === sch.id,
                  () => {
                    onOpenScheduleTab(sch.id);
                    onMobileClose?.();
                  },
                  `Open ${sch.label} Schedule (editable + CSV export)`
                )
              )}
            </div>
            {!compact && (
              <div className="text-[10px] font-medium text-center text-stone-500 dark:text-stone-400 pt-0.5 leading-none">
                Schedules
              </div>
            )}
          </div>

          {renderGroupDivider()}

          {/* Sheets & Printing */}
          <div className="flex flex-col justify-between shrink-0">
            <div className="flex items-center gap-0.5">
              {renderActionBtn(
                'sheets-view',
                'Sheets',
                'SHT',
                LayoutTemplate,
                viewMode === 'sheets',
                () => {
                  onChangeViewMode('sheets');
                  onMobileClose?.();
                },
                'Open Sheet Composer (A3 / Tabloid / A1 title blocks & views)'
              )}
              {onExportPdf &&
                renderActionBtn(
                  'sheets-pdf',
                  'Print PDF',
                  'PDF',
                  FileText,
                  false,
                  () => {
                    onExportPdf();
                    onMobileClose?.();
                  },
                  'Export Multi-Page PDF Sheets'
                )}
            </div>
            {!compact && (
              <div className="text-[10px] font-medium text-center text-stone-500 dark:text-stone-400 pt-0.5 leading-none">
                Sheets
              </div>
            )}
          </div>

          {renderGroupDivider()}

          {/* Structural Plans & Sections */}
          <div className="flex flex-col justify-between shrink-0">
            <div className="flex items-center gap-0.5">
              {renderActionBtn(
                'fdn-plan',
                'Foundation',
                'FDN',
                Anchor,
                viewMode === 'foundationplan',
                () => {
                  onOpenStructuralView('foundationplan');
                  onMobileClose?.();
                },
                'Open Foundation Plan'
              )}
              {renderActionBtn(
                'frm-plan',
                'Framing',
                'FRM',
                Grid3X3,
                viewMode === 'framingplan',
                () => {
                  onOpenStructuralView('framingplan');
                  onMobileClose?.();
                },
                'Open Framing Plan'
              )}
              {sections.map((sec) =>
                renderActionBtn(
                  `sec-${sec.id}`,
                  sec.name,
                  'SEC',
                  Scissors,
                  viewMode === 'stsection',
                  () => {
                    onOpenStructuralView('stsection', sec.id);
                    onMobileClose?.();
                  },
                  `Open ${sec.name}`
                )
              )}
              {renderActionBtn(
                'new-sec',
                'New Sec',
                'SEC',
                Scissors,
                activeTool === 'section',
                () => {
                  onChangeViewMode('2d');
                  onSelectTool('section');
                  onMobileClose?.();
                },
                'Draw a new Structural Section cut line (SEC)'
              )}
            </div>
            {!compact && (
              <div className="text-[10px] font-medium text-center text-stone-500 dark:text-stone-400 pt-0.5 leading-none">
                Structural Views
              </div>
            )}
          </div>

          {renderGroupDivider()}

          {/* Viewport & Graphics */}
          <div className="flex flex-col justify-between shrink-0">
            <div className="flex items-center gap-0.5">
              {onToggleViewCube &&
                renderActionBtn(
                  'viewcube-toggle',
                  'ViewCube',
                  viewCubeOn ? 'ON' : 'OFF',
                  BoxIcon3d,
                  !!viewCubeOn,
                  onToggleViewCube,
                  `Toggle 3D ViewCube (currently ${viewCubeOn ? 'ON' : 'OFF'})`
                )}
              {onOpenVisibilityModal &&
                renderActionBtn(
                  'vis-graphics',
                  'Visibility',
                  'VV',
                  Eye,
                  false,
                  () => {
                    onOpenVisibilityModal();
                    onMobileClose?.();
                  },
                  'Visibility & Graphics Overrides (VV)'
                )}
              {onOpenLevelModal &&
                renderActionBtn(
                  'manage-levels',
                  'Levels',
                  'LL',
                  Layers,
                  false,
                  () => {
                    onOpenLevelModal();
                    onMobileClose?.();
                  },
                  'Manage Building Levels & Elevations (LL)'
                )}
              {onOpenPlanesModal &&
                renderActionBtn(
                  'manage-planes',
                  'Planes',
                  'RP',
                  SquareDashed,
                  false,
                  () => {
                    onOpenPlanesModal();
                    onMobileClose?.();
                  },
                  'Add & Manage Reference / Work Planes (RP)'
                )}
            </div>
            {!compact && (
              <div className="text-[10px] font-medium text-center text-stone-500 dark:text-stone-400 pt-0.5 leading-none">
                Display
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      {/* DESKTOP RIBBON BAR */}
      <section
        aria-label="ARCHIFORMA Command Ribbon"
        data-testid="ribbon-ui"
        className={`hidden md:flex flex-col border-b select-none shrink-0 z-20 ${
          darkMode
            ? 'bg-stone-900 border-stone-800 text-stone-100'
            : 'bg-white border-stone-200 text-stone-900'
        }`}
      >
        {/* Ribbon Tab Strip */}
        <div
          className={`flex items-center justify-between px-3 border-b ${
            darkMode
              ? 'bg-stone-950/80 border-stone-800'
              : 'bg-stone-50 border-stone-200'
          }`}
        >
          <div role="tablist" aria-label="Ribbon Categories" className="flex items-center gap-0.5 overflow-x-auto">
            {RIBBON_TABS.map((tab) => {
              const isActive = activeTab === tab.id && !collapsed;
              const isViewsHighlight =
                tab.id === 'views' && isDocsOrElevView && !isActive;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  data-testid={`ribbon-tab-${tab.id}`}
                  aria-selected={activeTab === tab.id}
                  onClick={() => {
                    if (activeTab === tab.id && !collapsed) {
                      onToggleCollapsed();
                    } else {
                      onChangeTab(tab.id);
                      if (collapsed) onToggleCollapsed();
                    }
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? darkMode
                        ? 'border-amber-500 text-amber-400 bg-stone-900'
                        : 'border-amber-600 text-amber-700 bg-white'
                      : isViewsHighlight
                      ? darkMode
                        ? 'border-transparent text-amber-300 hover:text-amber-200'
                        : 'border-transparent text-amber-700 hover:text-amber-800'
                      : darkMode
                      ? 'border-transparent text-stone-400 hover:text-stone-100 hover:bg-stone-900/50'
                      : 'border-transparent text-stone-600 hover:text-stone-900 hover:bg-stone-100/70'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onToggleCompact && !collapsed && (
              <button
                type="button"
                data-testid="ribbon-compact-toggle"
                onClick={onToggleCompact}
                aria-pressed={compact}
                aria-label={compact ? 'Switch Ribbon to Standard Height' : 'Switch Ribbon to Compact Mode'}
                title={compact ? 'Switch Ribbon to Standard Height' : 'Compact Ribbon Mode'}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  compact
                    ? 'bg-amber-600 text-white'
                    : darkMode
                    ? 'text-stone-400 hover:text-stone-100 hover:bg-stone-800'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/70'
                }`}
              >
                {compact ? 'Compact' : 'Standard'}
              </button>
            )}
            <button
              type="button"
              data-testid="ribbon-collapse-toggle"
              onClick={onToggleCollapsed}
              aria-label={collapsed ? 'Expand Command Ribbon' : 'Collapse Command Ribbon'}
              title={collapsed ? 'Expand Ribbon' : 'Minimize Ribbon'}
              className={`p-1 rounded transition-colors cursor-pointer shrink-0 ${
                darkMode
                  ? 'text-stone-400 hover:text-stone-100 hover:bg-stone-800'
                  : 'text-stone-500 hover:text-stone-900 hover:bg-stone-200/70'
              }`}
            >
              {collapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Ribbon Content Panel */}
        {!collapsed && ribbonContent}
      </section>

      {/* EXPANDED LIBRARY GALLERY POPOVER */}
      {galleryOpen && activeTab === 'library' && !collapsed && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/20"
            onClick={() => setGalleryOpen(false)}
          />
          <div
            role="dialog"
            aria-label="Full Component Library Gallery"
            className={`fixed left-6 right-6 top-36 max-h-[65vh] z-50 rounded-xl border shadow-2xl flex flex-col overflow-hidden ${
              darkMode
                ? 'bg-stone-900 border-stone-700 text-stone-100'
                : 'bg-white border-stone-200 text-stone-900'
            }`}
          >
            <div
              className={`flex items-center justify-between px-4 py-2.5 border-b ${
                darkMode ? 'border-stone-800' : 'border-stone-200'
              }`}
            >
              <div className="flex items-center gap-2">
                <Sofa className="w-4 h-4 text-amber-600" />
                <span className="text-sm font-semibold">
                  Component &amp; Block Library ({shownBlocks.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setGalleryOpen(false)}
                aria-label="Close Component Gallery"
                className="p-1 rounded hover:bg-stone-200 dark:hover:bg-stone-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
              {shownBlocks.map((block) => {
                const isSelected =
                  activeTool === 'insert' && activeInsertBlockId === block.id;
                return (
                  <div
                    key={block.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      onSelectInsertBlock(block.id);
                      onSelectTool('insert');
                      setGalleryOpen(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectInsertBlock(block.id);
                        onSelectTool('insert');
                        setGalleryOpen(false);
                      }
                    }}
                    className={`p-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSelected
                        ? darkMode
                          ? 'bg-amber-950/40 border-amber-500'
                          : 'bg-amber-50 border-amber-500'
                        : darkMode
                        ? 'bg-stone-950/60 border-stone-800 hover:border-stone-600'
                        : 'bg-stone-50 border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <BlockSvgThumbnail block={block} size="md" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          {block.name}
                        </div>
                        <div className="text-[10px] font-mono text-stone-500 dark:text-stone-400">
                          {formatLength(block.width, units)} ×{' '}
                          {formatLength(block.depth, units)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setGalleryOpen(false);
                        onOpenBlockEditor(block.id);
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                        darkMode
                          ? 'border-stone-700 hover:bg-stone-800 text-stone-300'
                          : 'border-stone-200 hover:bg-stone-200 text-stone-700'
                      }`}
                    >
                      BE
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* MOBILE RIBBON DRAWER */}
      {mobileOpen && (
        <aside
          aria-label="Mobile Ribbon Commands and Library"
          data-testid="commands-panel"
          className={`md:hidden fixed inset-x-0 top-12 bottom-[88px] z-40 w-full flex flex-col shadow-2xl select-none ${
            darkMode
              ? 'bg-stone-900 text-stone-100'
              : 'bg-white text-stone-900'
          }`}
        >
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-stone-200 dark:border-stone-800 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Wrench className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="text-xs font-bold tracking-wider truncate">
                Ribbon · {activeTool.toUpperCase()}
              </span>
            </div>
            {onMobileClose && (
              <button
                type="button"
                onClick={onMobileClose}
                aria-label="Collapse Ribbon Tab"
                data-testid="collapse-commands-mobile"
                className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  darkMode
                    ? 'bg-stone-800 border-stone-700 text-stone-100'
                    : 'bg-stone-100 border-stone-300 text-stone-800'
                }`}
              >
                <span>Collapse</span>
                <ChevronDown className="w-4 h-4" />
              </button>
            )}
          </div>

          <div
            className={`flex items-center gap-1 px-2 py-1.5 overflow-x-auto border-b shrink-0 ${
              darkMode
                ? 'bg-stone-950 border-stone-800'
                : 'bg-stone-50 border-stone-200'
            }`}
          >
            {RIBBON_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-amber-600 text-white'
                    : darkMode
                    ? 'text-stone-300 hover:bg-stone-800'
                    : 'text-stone-700 hover:bg-stone-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {activeTab !== 'library' &&
              activeTab !== 'views' &&
              RIBBON_TOOL_TABS[activeTab].map((group) => (
                <div key={group.heading} className="space-y-1.5">
                  <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                    {group.heading}
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {group.tools.map((tool) => {
                      const Icon = tool.icon;
                      const isActive = activeTool === tool.id;
                      return (
                        <button
                          key={`${tool.id}-${tool.alias}`}
                          type="button"
                          onClick={() => handleToolClick(tool)}
                          className={`flex flex-col items-center justify-center min-h-[52px] p-2 rounded-lg border text-center cursor-pointer ${
                            isActive
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : darkMode
                              ? 'bg-stone-950 border-stone-800 text-stone-200'
                              : 'bg-stone-50 border-stone-200 text-stone-800'
                          }`}
                        >
                          <Icon className="w-4 h-4 mb-1" />
                          <span className="text-[11px] font-medium leading-tight">
                            {tool.label}
                          </span>
                          <span className="text-[9px] font-mono opacity-70">
                            {tool.alias}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

            {activeTab === 'library' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input
                    type="search"
                    placeholder="Search components…"
                    value={libQuery}
                    onChange={(e) => setLibQuery(e.target.value)}
                    className={`flex-1 px-2.5 py-2 text-xs rounded-lg border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  />
                  <select
                    value={libCat}
                    onChange={(e) => setLibCat(e.target.value)}
                    className={`px-2 py-2 text-xs rounded-lg border ${
                      darkMode
                        ? 'bg-stone-950 border-stone-700 text-stone-100'
                        : 'bg-stone-50 border-stone-300 text-stone-900'
                    }`}
                  >
                    {LIBRARY_CATEGORIES.filter(
                      (c) => c === 'All' || blocks.some((b) => b.category === c)
                    ).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {shownBlocks.map((block) => {
                    const isSelected =
                      activeTool === 'insert' && activeInsertBlockId === block.id;
                    return (
                      <button
                        key={block.id}
                        type="button"
                        onClick={() => {
                          onSelectInsertBlock(block.id);
                          onSelectTool('insert');
                          onMobileClose?.();
                        }}
                        className={`p-2 rounded-lg border flex items-center gap-2 text-left cursor-pointer ${
                          isSelected
                            ? 'bg-amber-600/15 border-amber-500'
                            : darkMode
                            ? 'bg-stone-950 border-stone-800'
                            : 'bg-stone-50 border-stone-200'
                        }`}
                      >
                        <BlockSvgThumbnail block={block} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {block.name}
                          </div>
                          <div className="text-[10px] font-mono text-stone-500">
                            {formatLength(block.width, units)} ×{' '}
                            {formatLength(block.depth, units)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'views' && (
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-stone-500 mb-1.5">
                    Elevations &amp; Roof
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['north', 'south', 'east', 'west'] as ElevationDirection[]).map(
                      (dir) => (
                        <button
                          key={dir}
                          type="button"
                          onClick={() => {
                            onOpenElevation(dir);
                            onMobileClose?.();
                          }}
                          className={`py-2.5 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                            viewMode === 'elevation' && elevationDir === dir
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : darkMode
                              ? 'bg-stone-950 border-stone-800'
                              : 'bg-stone-50 border-stone-200'
                          }`}
                        >
                          {dir[0].toUpperCase() + dir.slice(1)} Elev.
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onOpenRoofPlan();
                        onMobileClose?.();
                      }}
                      className={`py-2.5 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                        viewMode === 'roofplan'
                          ? 'bg-amber-600 border-amber-600 text-white'
                          : darkMode
                          ? 'bg-stone-950 border-stone-800'
                          : 'bg-stone-50 border-stone-200'
                      }`}
                    >
                      Roof Plan
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-stone-500 mb-1.5">
                    Schedules
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['rooms', 'Rooms'],
                        ['doors', 'Doors'],
                        ['windows', 'Windows'],
                        ['footings', 'Footings'],
                        ['columns', 'Columns'],
                        ['beams', 'Beams'],
                        ['rebar', 'Rebar'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          onOpenScheduleTab(id);
                          onMobileClose?.();
                        }}
                        className={`py-2.5 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                          viewMode === 'schedules' && activeScheduleTab === id
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : darkMode
                            ? 'bg-stone-950 border-stone-800'
                            : 'bg-stone-50 border-stone-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-stone-500 mb-1.5">
                    Sheets &amp; Structural Views
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onChangeViewMode('sheets');
                        onMobileClose?.();
                      }}
                      className={`py-2.5 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                        viewMode === 'sheets'
                          ? 'bg-amber-600 border-amber-600 text-white'
                          : darkMode
                          ? 'bg-stone-950 border-stone-800'
                          : 'bg-stone-50 border-stone-200'
                      }`}
                    >
                      Sheet Composer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenStructuralView('foundationplan');
                        onMobileClose?.();
                      }}
                      className={`py-2.5 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                        viewMode === 'foundationplan'
                          ? 'bg-amber-600 border-amber-600 text-white'
                          : darkMode
                          ? 'bg-stone-950 border-stone-800'
                          : 'bg-stone-50 border-stone-200'
                      }`}
                    >
                      Foundation Plan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenStructuralView('framingplan');
                        onMobileClose?.();
                      }}
                      className={`py-2.5 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                        viewMode === 'framingplan'
                          ? 'bg-amber-600 border-amber-600 text-white'
                          : darkMode
                          ? 'bg-stone-950 border-stone-800'
                          : 'bg-stone-50 border-stone-200'
                      }`}
                    >
                      Framing Plan
                    </button>
                    {sections.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => {
                          onOpenStructuralView('stsection', sec.id);
                          onMobileClose?.();
                        }}
                        className={`py-2.5 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                          darkMode
                            ? 'bg-stone-950 border-stone-800'
                            : 'bg-stone-50 border-stone-200'
                        }`}
                      >
                        {sec.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      )}
    </>
  );
};
