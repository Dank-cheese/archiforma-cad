import type {
  CustomBimCategory,
  CustomBimMaterialKind,
  ExteriorFinish,
  RoofMaterial,
  RoofStyle,
} from '../types/model';
import type {
  AiDoorSpec,
  AiExteriorWallAssemblySpec,
  AiFloorPlanSpec,
  AiFurnitureSpec,
  AiInteriorWallAssemblySpec,
  AiRoomSpec,
  AiWindowSpec,
} from './aiFloorPlanBuilder';
import type { AiCustomBimSpec } from './customBimBuilder';

/**
 * Returns true when an HTTP response indicates the app is running on a static host
 * (such as GitHub Pages, which responds with 405 Method Not Allowed or HTML 404 to POST /api/*)
 * rather than an Express backend.
 */
export function isStaticHostApiResponse(
  status: number,
  contentType: string | null | undefined
): boolean {
  if (status === 405 || status === 404 || status === 501) {
    return true;
  }
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('text/html')) {
    return true;
  }
  if (status >= 400 && ct.includes('text/plain')) {
    return true;
  }
  return false;
}

/**
 * Detects known static-only hosts (such as GitHub Pages) that cannot execute Express /api/* POST routes.
 */
export function isKnownStaticOnlyHost(
  hostname?: string,
  protocol?: string
): boolean {
  const host = (
    hostname ??
    (typeof window !== 'undefined' ? window.location.hostname : '')
  ).toLowerCase();
  const proto = (
    protocol ??
    (typeof window !== 'undefined' ? window.location.protocol : '')
  ).toLowerCase();
  if (proto === 'file:') return true;
  if (host === 'github.io' || host.endsWith('.github.io')) return true;
  return false;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function roundHalf(v: number): number {
  return Math.round(v * 2) / 2;
}

function parseWallAssemblies(
  prompt: string,
  style: string
): {
  exteriorFinish: ExteriorFinish;
  exteriorWallAssembly: AiExteriorWallAssemblySpec;
  interiorWallAssembly: AiInteriorWallAssemblySpec;
} {
  const lower = prompt.toLowerCase();
  const hasCmu = /\bcmu\b|concrete masonry|cinder\s*block/i.test(prompt);
  const hasBrick = /\bbrick\b/i.test(prompt);
  const hasMetalStud = /metal\s*stud|steel\s*stud/i.test(prompt);
  const hasConcrete = /\bconcrete\b|tilt[- ]?up/i.test(prompt);
  const hasLog = /\blog\b|\bcabin\b|\btimber\s*frame\b/i.test(prompt);
  const hasStucco = /\bstucco\b/i.test(prompt);
  const hasStone = /\bstone\b/i.test(prompt);
  const hasBoardBatten = /board[- ]?(?:and|&)[- ]?batten/i.test(prompt);
  const hasFiberCement = /fiber[- ]?cement|hardie/i.test(prompt);

  let exteriorFinish: ExteriorFinish = 'lap-siding';
  let exteriorWallAssembly: AiExteriorWallAssemblySpec = {
    name: 'Exterior 2x6 Wood Frame',
    preset: 'ext-2x6',
    thicknessIn: 6.5,
    structuralMaterial: 'wood',
  };

  if (hasCmu && (hasBrick || hasMetalStud)) {
    exteriorFinish = hasBrick ? 'brick' : 'concrete';
    exteriorWallAssembly = {
      name: hasBrick && hasMetalStud
        ? 'CMU Brick w/ Metal Studs'
        : hasBrick
        ? 'CMU Brick Masonry Wall'
        : 'CMU Block w/ Metal Studs',
      preset: 'cmu-brick-metal-stud',
      thicknessIn: 16.5,
      structuralMaterial: 'cmu',
    };
  } else if (hasCmu) {
    exteriorFinish = 'concrete';
    exteriorWallAssembly = {
      name: 'CMU 8" Grouted Block',
      preset: 'cmu-8',
      thicknessIn: 8,
      structuralMaterial: 'cmu',
    };
  } else if (hasConcrete) {
    exteriorFinish = 'concrete';
    exteriorWallAssembly = {
      name: 'Cast Concrete 8"',
      preset: 'concrete-8',
      thicknessIn: 8,
      structuralMaterial: 'concrete',
    };
  } else if (hasBrick) {
    exteriorFinish = 'brick';
    exteriorWallAssembly = {
      name: hasMetalStud ? 'Brick Veneer w/ Metal Studs' : 'Brick Veneer Exterior',
      preset: 'brick-veneer',
      thicknessIn: 10,
      structuralMaterial: hasMetalStud ? 'steel' : 'wood',
    };
  } else if (hasLog || /cabin|rustic/i.test(style)) {
    exteriorFinish = 'wood-cladding';
    exteriorWallAssembly = {
      name: 'Timber Log Exterior Wall',
      preset: 'cabin-log',
      thicknessIn: 10,
      structuralMaterial: 'wood',
    };
  } else {
    if (hasStucco || /mediterranean|modern/i.test(style)) {
      exteriorFinish = hasStucco ? 'stucco' : /mediterranean/i.test(style) ? 'stucco' : 'fiber-cement';
    } else if (hasStone) {
      exteriorFinish = 'stone';
    } else if (hasBoardBatten || /farmhouse/i.test(style)) {
      exteriorFinish = 'board-batten';
    } else if (hasFiberCement) {
      exteriorFinish = 'fiber-cement';
    } else if (/industrial/i.test(style)) {
      exteriorFinish = 'concrete';
    } else if (lower.includes('wood')) {
      exteriorFinish = 'wood-cladding';
    }
  }

  // Interior separating / partition wall thickness
  const partMatch = prompt.match(/(?:generic\s+)?(\d+(?:\.\d+)?)\s*(?:"|″|-?\s*inch(?:es)?)\s*(?:interior\s+|partition\s+|separating\s+)?wall/i);
  const parsedIntThickness = partMatch ? clamp(Number(partMatch[1]), 3.5, 12) : 4.5;
  const interiorWallAssembly: AiInteriorWallAssemblySpec = {
    name:
      parsedIntThickness === 6
        ? 'Generic 6" Partition Wall'
        : parsedIntThickness !== 4.5
        ? `Interior ${parsedIntThickness}" Partition Wall`
        : 'Interior 4-1/2" Partition',
    thicknessIn: parsedIntThickness,
    framing: hasMetalStud ? 'metal-stud' : 'wood-stud',
  };

  return { exteriorFinish, exteriorWallAssembly, interiorWallAssembly };
}

function parseRoofSpec(
  prompt: string,
  style: string,
  isIndustrial: boolean
): { roofStyle: RoofStyle; roofSlope: number; roofMaterial: RoofMaterial } {
  const hasCorrugated = /corrugated\s*metal|corrugated\s*sheet|metal\s*sheet/i.test(prompt);
  const hasStandingSeam = /standing[- ]?seam|metal\s*roof/i.test(prompt);
  const hasFlat = /\bflat\s*roof\b|\bparapet\b|\bmembrane\b/i.test(prompt);
  const hasShed = /\bshed\s*roof\b|\bmono[- ]?slope\b/i.test(prompt);
  const hasHip = /\bhip\s*roof\b/i.test(prompt);
  const hasGable = /\bgable\b/i.test(prompt);
  const hasTile = /\bclay\b|\bterracotta\b|\bspanish\s*tile\b/i.test(prompt);
  const hasSlate = /\bslate\b/i.test(prompt);
  const hasGreen = /\bgreen\s*roof\b/i.test(prompt);

  let roofMaterial: RoofMaterial = 'asphalt-shingle';
  if (hasCorrugated) roofMaterial = 'corrugated-metal';
  else if (hasStandingSeam) roofMaterial = 'standing-seam';
  else if (hasGreen) roofMaterial = 'green-roof';
  else if (hasTile || /mediterranean/i.test(style)) roofMaterial = 'clay-tile';
  else if (hasSlate) roofMaterial = 'slate';
  else if (hasFlat) roofMaterial = 'membrane';
  else if (isIndustrial || /industrial/i.test(style)) roofMaterial = 'corrugated-metal';
  else if (/modern|farmhouse|minimalist/i.test(style)) roofMaterial = 'standing-seam';

  let roofStyle: RoofStyle = 'gable';
  let roofSlope = 20;
  if (hasFlat) {
    roofStyle = 'flat';
    roofSlope = 0;
  } else if (hasShed) {
    roofStyle = 'shed';
    roofSlope = 12;
  } else if (hasHip) {
    roofStyle = 'hip';
    roofSlope = 22;
  } else if (hasGable) {
    roofStyle = 'gable';
    roofSlope = isIndustrial || hasCorrugated ? 14 : 22;
  } else if (isIndustrial || hasCorrugated) {
    roofStyle = 'gable';
    roofSlope = 14;
  } else if (/modern|minimalist/i.test(style)) {
    roofStyle = 'shed';
    roofSlope = 10;
  } else if (/mediterranean/i.test(style)) {
    roofStyle = 'hip';
    roofSlope = 18;
  }

  return { roofStyle, roofSlope, roofMaterial };
}

function buildWorkshopOfficePlan(
  prompt: string,
  style: string,
  targetSqFt: number
): AiFloorPlanSpec {
  const { exteriorFinish, exteriorWallAssembly, interiorWallAssembly } = parseWallAssemblies(
    prompt,
    style
  );
  const { roofStyle, roofSlope, roofMaterial } = parseRoofSpec(prompt, style, true);
  const hasOffice = /\boffice\b|\bdesk\b|\breception\b|\badmin\b/i.test(prompt);
  const hasRestroom = /\bbath|\brestroom\b|\btoilet\b/i.test(prompt);
  const hasLot = /\blot\b|\bparking\b|\bdriveway\b/i.test(prompt);
  const wantsPlentyCabinets = /cabinet|storage|shelv|tool|workbench/i.test(prompt);

  // Detect garage door specification: 1x 16' (192") vs 2x 9' (108")
  const mentionsTwoNine = /(?:2|two)\s*(?:separate\s+)?9(?:'|’|-?\s*f(?:ee)?t)/i.test(prompt);
  const mentionsSixteen = /16(?:'|’|-?\s*f(?:ee)?t)/i.test(prompt);
  const useTwoNineDoors = mentionsTwoNine || (!mentionsSixteen && /2\s*(?:garage|overhead)/i.test(prompt));

  const area = clamp(targetSqFt || 1800, 700, 6000);
  const scale = Math.sqrt(area / 1400);
  const depthFt = roundHalf(clamp(28 * scale, 22, 42));
  const shopWidthFt = roundHalf(clamp((useTwoNineDoors ? 30 : 28) * scale, 24, 52));
  const officeWidthFt = hasOffice ? roundHalf(clamp(16 * scale, 12, 26)) : 0;

  const rooms: AiRoomSpec[] = [];
  const doors: AiDoorSpec[] = [];
  const windows: AiWindowSpec[] = [];
  const furniture: AiFurnitureSpec[] = [];

  // Room 0: Workshop
  rooms.push({
    name: 'Workshop',
    xFt: 0,
    yFt: 0,
    widthFt: shopWidthFt,
    depthFt,
    floorMaterial: 'concrete',
    kind: 'workshop',
  });

  // Overhead garage doors on south wall (lot-facing)
  if (useTwoNineDoors) {
    doors.push(
      { roomIndex: 0, side: 'south', offsetRatio: 0.28, widthIn: 108, heightIn: 96, kind: 'garage' },
      { roomIndex: 0, side: 'south', offsetRatio: 0.72, widthIn: 108, heightIn: 96, kind: 'garage' }
    );
  } else {
    doors.push({
      roomIndex: 0,
      side: 'south',
      offsetRatio: 0.5,
      widthIn: mentionsSixteen ? 192 : 144,
      heightIn: 96,
      kind: 'garage',
    });
  }

  // Personnel side/rear door if no office
  if (!hasOffice) {
    doors.push({ roomIndex: 0, side: 'east', offsetRatio: 0.75, widthIn: 36, heightIn: 80, kind: 'single' });
  }

  // Workshop windows on west / north perimeter
  windows.push(
    { roomIndex: 0, side: 'north', offsetRatio: 0.3, widthIn: 48, heightIn: 42 },
    { roomIndex: 0, side: 'north', offsetRatio: 0.7, widthIn: 48, heightIn: 42 }
  );

  // Workshop cabinets, workbenches & shelving along walls
  const cabCount = wantsPlentyCabinets ? 4 : 2;
  for (let i = 0; i < cabCount; i++) {
    const rel = 0.16 + (i * 0.68) / Math.max(1, cabCount - 1);
    furniture.push({
      roomIndex: 0,
      kind: i % 2 === 0 ? 'storage-cabinet' : 'workbench',
      relX: Number(rel.toFixed(2)),
      relY: 0.1,
      rotationDeg: 0,
      wallSide: 'north',
    });
  }
  furniture.push(
    { roomIndex: 0, kind: 'storage-cabinet', relX: 0.1, relY: 0.28, rotationDeg: 90, wallSide: 'west' },
    { roomIndex: 0, kind: 'shelving-rack', relX: 0.1, relY: 0.56, rotationDeg: 90, wallSide: 'west' },
    { roomIndex: 0, kind: 'storage-cabinet', relX: 0.1, relY: 0.8, rotationDeg: 90, wallSide: 'west' }
  );
  if (hasOffice) {
    furniture.push(
      { roomIndex: 0, kind: 'storage-cabinet', relX: 0.9, relY: 0.24, rotationDeg: 270, wallSide: 'east' },
      { roomIndex: 0, kind: 'workbench', relX: 0.9, relY: 0.76, rotationDeg: 270, wallSide: 'east' }
    );
  }

  // Room 1: Office (separated by the requested partition wall at x = shopWidthFt)
  if (hasOffice) {
    const restroomDepth = hasRestroom ? Math.min(8, Math.max(6, Math.round(depthFt * 0.28))) : 0;
    const officeDepth = depthFt - restroomDepth;

    if (hasRestroom) {
      rooms.push({
        name: 'Restroom',
        xFt: shopWidthFt,
        yFt: 0,
        widthFt: officeWidthFt,
        depthFt: restroomDepth,
        floorMaterial: 'tile',
        kind: 'bathroom',
      });
      rooms.push({
        name: 'Office',
        xFt: shopWidthFt,
        yFt: restroomDepth,
        widthFt: officeWidthFt,
        depthFt: officeDepth,
        floorMaterial: 'wood',
        kind: 'office',
      });
      const offIdx = 2;
      doors.push(
        { roomIndex: offIdx, side: 'west', offsetRatio: 0.5, widthIn: 36, heightIn: 80, kind: 'single' },
        { roomIndex: offIdx, side: 'east', offsetRatio: 0.72, widthIn: 36, heightIn: 80, kind: 'single' },
        { roomIndex: 1, side: 'south', offsetRatio: 0.5, widthIn: 32, heightIn: 80, kind: 'single' }
      );
      windows.push(
        { roomIndex: offIdx, side: 'south', offsetRatio: 0.3, widthIn: 54, heightIn: 54 },
        { roomIndex: offIdx, side: 'south', offsetRatio: 0.7, widthIn: 54, heightIn: 54 },
        { roomIndex: offIdx, side: 'east', offsetRatio: 0.35, widthIn: 48, heightIn: 48 }
      );
      furniture.push(
        { roomIndex: 1, kind: 'toilet', relX: 0.28, relY: 0.35, rotationDeg: 0, wallSide: 'north' },
        { roomIndex: 1, kind: 'sink', relX: 0.74, relY: 0.35, rotationDeg: 0, wallSide: 'north' },
        { roomIndex: offIdx, kind: 'office-desk', relX: 0.52, relY: 0.55, rotationDeg: 0, wallSide: 'none' },
        { roomIndex: offIdx, kind: 'storage-cabinet', relX: 0.26, relY: 0.14, rotationDeg: 0, wallSide: 'north' },
        { roomIndex: offIdx, kind: 'storage-cabinet', relX: 0.74, relY: 0.14, rotationDeg: 0, wallSide: 'north' }
      );
    } else {
      rooms.push({
        name: 'Office',
        xFt: shopWidthFt,
        yFt: 0,
        widthFt: officeWidthFt,
        depthFt,
        floorMaterial: 'wood',
        kind: 'office',
      });
      // Connecting interior door through shared separating wall + exterior entry door
      doors.push(
        { roomIndex: 1, side: 'west', offsetRatio: 0.5, widthIn: 36, heightIn: 80, kind: 'single' },
        { roomIndex: 1, side: 'east', offsetRatio: 0.75, widthIn: 36, heightIn: 80, kind: 'single' }
      );
      // Generous lot-facing windows along south office wall
      windows.push(
        { roomIndex: 1, side: 'south', offsetRatio: 0.28, widthIn: 54, heightIn: 54 },
        { roomIndex: 1, side: 'south', offsetRatio: 0.72, widthIn: 54, heightIn: 54 },
        { roomIndex: 1, side: 'east', offsetRatio: 0.32, widthIn: 48, heightIn: 48 }
      );
      furniture.push(
        { roomIndex: 1, kind: 'office-desk', relX: 0.52, relY: 0.52, rotationDeg: 0, wallSide: 'none' },
        { roomIndex: 1, kind: 'storage-cabinet', relX: 0.28, relY: 0.12, rotationDeg: 0, wallSide: 'north' },
        { roomIndex: 1, kind: 'storage-cabinet', relX: 0.72, relY: 0.12, rotationDeg: 0, wallSide: 'north' },
        { roomIndex: 1, kind: 'shelving-rack', relX: 0.9, relY: 0.52, rotationDeg: 270, wallSide: 'east' }
      );
    }
  }

  const doorSummary = useTwoNineDoors
    ? 'two 9\'-wide overhead garage doors'
    : mentionsSixteen
    ? 'one 16\'-wide overhead garage door'
    : 'a wide overhead garage door';

  return {
    projectName: hasOffice
      ? `${exteriorWallAssembly.structuralMaterial === 'cmu' ? 'CMU ' : ''}Workshop & Office`
      : 'Custom Workshop Facility',
    summary: `${rooms.length}-room ${exteriorWallAssembly.name} layout with ${roofMaterial.replace(/-/g, ' ')} roof, ${doorSummary}, ${interiorWallAssembly.name.toLowerCase()}, lot-facing windows, and wall-aligned storage cabinetry.`,
    roofStyle,
    roofSlope,
    roofMaterial,
    wallHeightIn: 132,
    exteriorFinish,
    exteriorWallAssembly,
    interiorWallAssembly,
    lotSide: hasLot || hasOffice ? 'south' : 'south',
    includeParkingLot: hasLot || hasOffice,
    rooms,
    doors,
    windows,
    furniture,
  };
}

function buildResidentialPlan(
  prompt: string,
  style: string,
  targetSqFt: number
): AiFloorPlanSpec {
  const { exteriorFinish, exteriorWallAssembly, interiorWallAssembly } = parseWallAssemblies(
    prompt,
    style
  );
  const { roofStyle, roofSlope, roofMaterial } = parseRoofSpec(prompt, style, false);

  const bedMatch = prompt.match(/(\d+)\s*(?:-|\s)?(?:bed(?:room)?s?|br\b)/i);
  const bathMatch = prompt.match(/(\d+)\s*(?:-|\s)?(?:bath(?:room)?s?|ba\b)/i);
  const numBeds = clamp(bedMatch ? Number(bedMatch[1]) : 3, 1, 4);
  const numBaths = clamp(bathMatch ? Number(bathMatch[1]) : Math.min(2, numBeds), 1, 2);
  const hasGarage = /\bgarage\b/i.test(prompt);
  const hasOffice = /\boffice\b|\bstudy\b|\bden\b/i.test(prompt);
  const hasFireplace = /\bfireplace\b|\bhearth\b/i.test(prompt);

  const area = clamp(targetSqFt || 1600, 650, 4800);
  const scale = Math.sqrt(area / 1500);

  // Two-band tightly packed rectangular house:
  // North band (y = 0 .. topD): Living Room | Kitchen & Dining | (optional Garage on East)
  // South band (y = topD .. topD + botD): Bedrooms & Bathrooms (+ optional Office)
  const topD = roundHalf(clamp(16 * scale, 12, 24));
  const botD = roundHalf(clamp(14 * scale, 11, 20));
  const totalW = roundHalf(clamp(46 * scale, 32, 68));

  const rooms: AiRoomSpec[] = [];
  const doors: AiDoorSpec[] = [];
  const windows: AiWindowSpec[] = [];
  const furniture: AiFurnitureSpec[] = [];

  // North band rooms
  const livingW = roundHalf(totalW * (hasGarage ? 0.36 : 0.44));
  const kitchenW = roundHalf(totalW * (hasGarage ? 0.28 : 0.3));
  const eastTopW = roundHalf(totalW - livingW - kitchenW);

  rooms.push({
    name: 'Living Room',
    xFt: 0,
    yFt: 0,
    widthFt: livingW,
    depthFt: topD,
    floorMaterial: 'wood',
    kind: 'living',
  });
  rooms.push({
    name: 'Kitchen',
    xFt: livingW,
    yFt: 0,
    widthFt: kitchenW,
    depthFt: topD,
    floorMaterial: 'tile',
    kind: 'kitchen',
  });
  rooms.push({
    name: hasGarage ? 'Garage' : hasOffice ? 'Office' : 'Dining Room',
    xFt: livingW + kitchenW,
    yFt: 0,
    widthFt: eastTopW,
    depthFt: topD,
    floorMaterial: hasGarage ? 'concrete' : 'wood',
    kind: hasGarage ? 'garage' : hasOffice ? 'office' : 'dining',
  });

  // South band rooms: distribute bedrooms + bathrooms evenly across totalW
  const southSlots: Array<{ name: string; kind: AiRoomSpec['kind']; weight: number; floor: AiRoomSpec['floorMaterial'] }> = [];
  southSlots.push({ name: 'Primary Bedroom', kind: 'bedroom', weight: 1.3, floor: 'wood' });
  southSlots.push({ name: 'Primary Bath', kind: 'bathroom', weight: 0.72, floor: 'tile' });
  for (let b = 2; b <= numBeds; b++) {
    southSlots.push({ name: `Bedroom ${b}`, kind: 'bedroom', weight: 1.0, floor: 'wood' });
  }
  if (numBaths >= 2) {
    southSlots.push({ name: 'Bath 2', kind: 'bathroom', weight: 0.68, floor: 'tile' });
  }
  if (hasOffice && hasGarage) {
    southSlots.push({ name: 'Office', kind: 'office', weight: 0.9, floor: 'wood' });
  }

  const sumW = southSlots.reduce((s, r) => s + r.weight, 0);
  let curX = 0;
  for (let i = 0; i < southSlots.length; i++) {
    const slot = southSlots[i];
    const w =
      i === southSlots.length - 1
        ? roundHalf(totalW - curX)
        : roundHalf((slot.weight / sumW) * totalW);
    rooms.push({
      name: slot.name,
      xFt: curX,
      yFt: topD,
      widthFt: Math.max(6, w),
      depthFt: botD,
      floorMaterial: slot.floor,
      kind: slot.kind,
    });
    curX = roundHalf(curX + Math.max(6, w));
  }

  // Doors: main entry on north Living Room, connecting openings, garage door if present
  doors.push(
    { roomIndex: 0, side: 'north', offsetRatio: 0.25, widthIn: 36, heightIn: 80, kind: 'single' },
    { roomIndex: 0, side: 'east', offsetRatio: 0.5, widthIn: 60, heightIn: 80, kind: 'double' },
    { roomIndex: 1, side: 'east', offsetRatio: 0.5, widthIn: hasGarage ? 36 : 48, heightIn: 80, kind: 'single' }
  );
  if (hasGarage) {
    doors.push({ roomIndex: 2, side: 'north', offsetRatio: 0.5, widthIn: 108, heightIn: 84, kind: 'garage' });
  }

  // Connecting door from north band into every south-band room
  for (let i = 3; i < rooms.length; i++) {
    doors.push({
      roomIndex: i,
      side: 'north',
      offsetRatio: 0.5,
      widthIn: rooms[i].kind === 'bathroom' ? 30 : 32,
      heightIn: 80,
      kind: 'single',
    });
  }

  // Exterior windows
  windows.push(
    { roomIndex: 0, side: 'north', offsetRatio: 0.68, widthIn: 60, heightIn: 54 },
    { roomIndex: 0, side: 'west', offsetRatio: 0.5, widthIn: 54, heightIn: 48 },
    { roomIndex: 1, side: 'north', offsetRatio: 0.5, widthIn: 48, heightIn: 42 }
  );
  if (!hasGarage) {
    windows.push(
      { roomIndex: 2, side: 'north', offsetRatio: 0.5, widthIn: 54, heightIn: 48 },
      { roomIndex: 2, side: 'east', offsetRatio: 0.5, widthIn: 48, heightIn: 48 }
    );
  }
  for (let i = 3; i < rooms.length; i++) {
    const r = rooms[i];
    windows.push({
      roomIndex: i,
      side: 'south',
      offsetRatio: 0.5,
      widthIn: r.kind === 'bathroom' ? 30 : 48,
      heightIn: r.kind === 'bathroom' ? 36 : 48,
    });
  }

  // Furniture & Fixtures
  furniture.push(
    { roomIndex: 0, kind: 'sofa', relX: 0.48, relY: 0.55, rotationDeg: 0, wallSide: 'none' },
    { roomIndex: 1, kind: 'kitchen-counter', relX: 0.5, relY: 0.14, rotationDeg: 0, wallSide: 'north' },
    { roomIndex: 1, kind: 'fridge', relX: 0.84, relY: 0.2, rotationDeg: 0, wallSide: 'north' },
    { roomIndex: 1, kind: 'stove', relX: 0.22, relY: 0.2, rotationDeg: 0, wallSide: 'north' }
  );
  if (hasFireplace) {
    furniture.push({ roomIndex: 0, kind: 'fireplace', relX: 0.1, relY: 0.5, rotationDeg: 90, wallSide: 'west' });
  }
  if (!hasGarage) {
    furniture.push({
      roomIndex: 2,
      kind: hasOffice ? 'office-desk' : 'table-chairs',
      relX: 0.5,
      relY: 0.52,
      rotationDeg: 0,
      wallSide: 'none',
    });
  } else {
    furniture.push({
      roomIndex: 2,
      kind: 'storage-cabinet',
      relX: 0.88,
      relY: 0.5,
      rotationDeg: 270,
      wallSide: 'east',
    });
  }

  for (let i = 3; i < rooms.length; i++) {
    const r = rooms[i];
    if (r.kind === 'bedroom') {
      furniture.push({ roomIndex: i, kind: 'bed', relX: 0.5, relY: 0.62, rotationDeg: 180, wallSide: 'south' });
    } else if (r.kind === 'bathroom') {
      furniture.push(
        { roomIndex: i, kind: 'toilet', relX: 0.28, relY: 0.72, rotationDeg: 180, wallSide: 'south' },
        { roomIndex: i, kind: 'sink', relX: 0.72, relY: 0.72, rotationDeg: 180, wallSide: 'south' }
      );
    } else if (r.kind === 'office') {
      furniture.push({ roomIndex: i, kind: 'office-desk', relX: 0.5, relY: 0.55, rotationDeg: 0, wallSide: 'none' });
    }
  }

  return {
    projectName: `${style} ${numBeds}-Bedroom Home`,
    summary: `${numBeds}-bedroom, ${numBaths}-bath ${style.toLowerCase()} residence with open living/kitchen zone${hasGarage ? ', attached garage' : ''}${hasOffice ? ', dedicated office' : ''}, ${exteriorWallAssembly.name.toLowerCase()}, and ${roofMaterial.replace(/-/g, ' ')} roof.`,
    roofStyle,
    roofSlope,
    roofMaterial,
    wallHeightIn: 108,
    exteriorFinish,
    exteriorWallAssembly,
    interiorWallAssembly,
    lotSide: 'north',
    includeParkingLot: false,
    rooms,
    doors,
    windows,
    furniture,
  };
}

/**
 * Client-side parametric floor plan synthesizer used automatically when running on static
 * hosts (e.g. GitHub Pages) where POST /api/ai/floorplan is not available.
 */
export function synthesizeLocalFloorPlan(
  prompt: string,
  style = 'Modern',
  targetSqFt = 1600
): AiFloorPlanSpec {
  const isWorkshopOrCommercial =
    /\bworkshop\b|\bshop\b|\bwarehouse\b|\bcommercial\b|\bauto\s*bay\b|\bstorage\s*facility\b|\b16['’]?\s*garage\b|\b9['’]?[- ]?wide\s*garage\b/i.test(
      prompt
    ) && !/\bbedroom\b|\bmaster\s*suite\b|\b3-bed\b|\b2-bed\b/i.test(prompt);

  if (isWorkshopOrCommercial) {
    return buildWorkshopOfficePlan(prompt, style, targetSqFt);
  }
  return buildResidentialPlan(prompt, style, targetSqFt);
}

// ============================================================================================
// CLIENT-SIDE PARAMETRIC CUSTOM 3D BIM SYNTHESIZER (STATIC HOST FALLBACK)
// ============================================================================================

function parseFootOrInchDim(text: string, fallbackIn: number): number {
  const ftIn = text.match(/(\d+(?:\.\d+)?)\s*(?:'|’|ft|feet)/i);
  if (ftIn) return clamp(Math.round(Number(ftIn[1]) * 12), 12, 480);
  const inch = text.match(/(\d+(?:\.\d+)?)\s*(?:"|″|in(?:ch(?:es)?)?)/i);
  if (inch) return clamp(Math.round(Number(inch[1])), 8, 480);
  return fallbackIn;
}

function parseWxDxH(
  prompt: string,
  defaults: [number, number, number]
): [number, number, number] {
  const wMatch = prompt.match(/(\d+(?:\.\d+)?\s*(?:'|’|ft|feet|"|″|in(?:ch(?:es)?)?))\s*(?:wide|long)/i);
  const dMatch = prompt.match(/(\d+(?:\.\d+)?\s*(?:'|’|ft|feet|"|″|in(?:ch(?:es)?)?))\s*deep/i);
  const hMatch = prompt.match(/(\d+(?:\.\d+)?\s*(?:'|’|ft|feet|"|″|in(?:ch(?:es)?)?))\s*(?:tall|high)/i);
  if (wMatch || dMatch || hMatch) {
    return [
      wMatch ? parseFootOrInchDim(wMatch[1], defaults[0]) : defaults[0],
      dMatch ? parseFootOrInchDim(dMatch[1], defaults[1]) : defaults[1],
      hMatch ? parseFootOrInchDim(hMatch[1], defaults[2]) : defaults[2],
    ];
  }
  // Match unit-qualified patterns like "12'x10'", "12ft x 10ft x 9ft", "96\" x 48\""
  // (ignores bare lumber dimensions like "6x6" or "2x4")
  const triple = prompt.match(
    /(\d+(?:\.\d+)?)\s*('|’|ft|feet|"|″|in)\s*[x×]\s*(\d+(?:\.\d+)?)\s*('|’|ft|feet|"|″|in)?(?:\s*[x×]\s*(\d+(?:\.\d+)?)\s*('|’|ft|feet|"|″|in)?)?/i
  );
  if (triple) {
    const toIn = (val: string, unit?: string) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return 48;
      if (unit && /"|″|in/i.test(unit)) return clamp(Math.round(n), 8, 480);
      if (unit && /'|’|ft|feet/i.test(unit)) return clamp(Math.round(n * 12), 12, 480);
      return n <= 30 ? clamp(Math.round(n * 12), 12, 480) : clamp(Math.round(n), 12, 480);
    };
    const w = toIn(triple[1], triple[2]);
    const d = toIn(triple[3], triple[4] || triple[2]);
    const h = triple[5] ? toIn(triple[5], triple[6] || triple[2]) : defaults[2];
    return [w, d, h];
  }
  return defaults;
}

function detectPrimaryMaterial(
  prompt: string,
  fallback: { material: CustomBimMaterialKind; color: string }
): { material: CustomBimMaterialKind; color: string } {
  if (/walnut|mahogany/i.test(prompt)) return { material: 'wood', color: '#5c3a21' };
  if (/cedar|redwood/i.test(prompt)) return { material: 'wood', color: '#9c5a32' };
  if (/oak|maple|pine|timber|wood/i.test(prompt)) return { material: 'wood', color: '#b07d4f' };
  if (/copper/i.test(prompt)) return { material: 'copper', color: '#b87333' };
  if (/brass|gold/i.test(prompt)) return { material: 'brass', color: '#c5a059' };
  if (/steel|iron|metal/i.test(prompt)) return { material: 'steel', color: '#334155' };
  if (/aluminum|galvanized/i.test(prompt)) return { material: 'aluminum', color: '#cbd5e1' };
  if (/brick/i.test(prompt)) return { material: 'brick', color: '#9e4b3a' };
  if (/marble|quartz|granite|stone/i.test(prompt)) return { material: 'stone', color: '#d6d3d1' };
  if (/concrete/i.test(prompt)) return { material: 'concrete', color: '#9ca3af' };
  if (/glass/i.test(prompt)) return { material: 'glass', color: '#93c5fd' };
  if (/leather/i.test(prompt)) return { material: 'leather', color: '#6b4423' };
  return fallback;
}

/**
 * Client-side parametric Custom 3D BIM synthesizer used automatically on static hosts
 * (e.g. GitHub Pages) when POST /api/ai/custom-bim returns 405/404.
 */
export function synthesizeLocalCustomBim(
  prompt: string,
  categoryHint?: CustomBimCategory | 'auto'
): AiCustomBimSpec {
  const hint = categoryHint && categoryHint !== 'auto' ? categoryHint : undefined;

  // 1. Pergola / Gazebo / Canopy / Carport
  if (/pergola|gazebo|canopy|carport|shade|trellis|pavilion/i.test(prompt)) {
    const [w, d, h] = parseWxDxH(prompt, [144, 120, 108]);
    const wood = detectPrimaryMaterial(prompt, { material: 'wood', color: '#9c5a32' });
    const postW = 6;
    const postH = h - 14;
    const px = w / 2 - 8;
    const pz = d / 2 - 8;
    const parts: AiCustomBimSpec['parts'] = [];

    // 4 Corner posts + steel base shoes
    for (const [sx, sz, lbl] of [
      [-1, -1, 'NW'],
      [1, -1, 'NE'],
      [-1, 1, 'SW'],
      [1, 1, 'SE'],
    ] as const) {
      parts.push({
        name: `${lbl} Steel Base Plate`,
        shape: 'box',
        x: sx * px,
        y: 1.5,
        z: sz * pz,
        width: postW + 3,
        height: 3,
        depth: postW + 3,
        color: '#27272a',
        material: 'steel',
        roughness: 0.3,
        metalness: 0.85,
      });
      parts.push({
        name: `${lbl} Main Post`,
        shape: 'box',
        x: sx * px,
        y: 3 + postH / 2,
        z: sz * pz,
        width: postW,
        height: postH,
        depth: postW,
        color: wood.color,
        material: wood.material,
        roughness: 0.64,
        metalness: 0.04,
      });
    }
    // 2 Main Carry Beams
    const beamY = 3 + postH + 4;
    for (const [sz, lbl] of [[-1, 'North'], [1, 'South']] as const) {
      parts.push({
        name: `${lbl} Carry Beam`,
        shape: 'box',
        x: 0,
        y: beamY,
        z: sz * pz,
        width: w,
        height: 8,
        depth: 5,
        color: wood.color,
        material: wood.material,
        roughness: 0.62,
        metalness: 0.04,
      });
    }
    // 6 Overhead Rafters
    const rafterCount = 6;
    const rafterY = beamY + 4 + 3;
    for (let i = 0; i < rafterCount; i++) {
      const rx = -w / 2 + 10 + (i * (w - 20)) / (rafterCount - 1);
      parts.push({
        name: `Overhead Rafter ${i + 1}`,
        shape: 'box',
        x: rx,
        y: rafterY,
        z: 0,
        width: 2.5,
        height: 6,
        depth: d,
        color: wood.color,
        material: wood.material,
        roughness: 0.66,
        metalness: 0.02,
      });
    }
    // Top Shade Slats / Louvers
    const slatY = rafterY + 3 + 1;
    for (let i = 0; i < 4; i++) {
      const sz = -d / 2 + 12 + (i * (d - 24)) / 3;
      parts.push({
        name: `Shade Purlin ${i + 1}`,
        shape: 'box',
        x: 0,
        y: slatY,
        z: sz,
        width: w - 4,
        height: 2,
        depth: 3,
        color: '#b07d4f',
        material: wood.material,
        roughness: 0.6,
        metalness: 0.03,
      });
    }

    return {
      name: /canopy/i.test(prompt) ? 'Architectural Shade Canopy' : 'Custom Timber Pergola',
      description: `Multi-part ${Math.round(w / 12)}'×${Math.round(d / 12)}'×${Math.round(h / 12)}' shade assembly with 4 structural posts, steel base plates, carry beams, rafters, and top louvers.`,
      category: hint || 'architecture',
      placementHint: 'exterior',
      overallWidthIn: w,
      overallDepthIn: d,
      overallHeightIn: h,
      parts,
    };
  }

  // 2. Rooftop HVAC / Mechanical Unit / Chiller / Generator
  if (/hvac|rooftop|rtu|chiller|generator|mechanical|condenser|air\s*handler/i.test(prompt)) {
    const [w, d, h] = parseWxDxH(prompt, [96, 60, 52]);
    const curbH = 8;
    const bodyH = h - curbH - 8;
    const parts: AiCustomBimSpec['parts'] = [
      {
        name: 'Steel Roof Curb',
        shape: 'box',
        x: 0,
        y: curbH / 2,
        z: 0,
        width: w - 4,
        height: curbH,
        depth: d - 4,
        color: '#334155',
        material: 'steel',
        roughness: 0.35,
        metalness: 0.85,
      },
      {
        name: 'Insulated Sheet Metal Cabinet',
        shape: 'box',
        x: 0,
        y: curbH + bodyH / 2,
        z: 0,
        width: w,
        height: bodyH,
        depth: d,
        color: '#cbd5e1',
        material: 'aluminum',
        roughness: 0.28,
        metalness: 0.82,
      },
      {
        name: 'Top Drip Cap Flange',
        shape: 'box',
        x: 0,
        y: curbH + bodyH + 1,
        z: 0,
        width: w + 2,
        height: 2,
        depth: d + 2,
        color: '#94a3b8',
        material: 'aluminum',
        roughness: 0.24,
        metalness: 0.88,
      },
      {
        name: 'Left Condenser Fan Shroud',
        shape: 'cylinder',
        x: -w * 0.22,
        y: curbH + bodyH + 5,
        z: 0,
        width: Math.min(28, d * 0.48),
        height: 6,
        depth: Math.min(28, d * 0.48),
        color: '#1e293b',
        material: 'steel',
        roughness: 0.32,
        metalness: 0.88,
      },
      {
        name: 'Right Condenser Fan Shroud',
        shape: 'cylinder',
        x: w * 0.22,
        y: curbH + bodyH + 5,
        z: 0,
        width: Math.min(28, d * 0.48),
        height: 6,
        depth: Math.min(28, d * 0.48),
        color: '#1e293b',
        material: 'steel',
        roughness: 0.32,
        metalness: 0.88,
      },
      {
        name: 'Intake Louver Hood',
        shape: 'box',
        x: -w / 2 - 4,
        y: curbH + bodyH * 0.55,
        z: 0,
        width: 8,
        height: bodyH * 0.55,
        depth: d * 0.6,
        color: '#64748b',
        material: 'steel',
        roughness: 0.38,
        metalness: 0.8,
      },
      {
        name: 'Service Access Door Left',
        shape: 'box',
        x: -w * 0.24,
        y: curbH + bodyH * 0.5,
        z: d / 2 + 0.6,
        width: w * 0.36,
        height: bodyH * 0.78,
        depth: 1.2,
        color: '#e2e8f0',
        material: 'aluminum',
        roughness: 0.24,
        metalness: 0.84,
      },
      {
        name: 'Service Access Door Right',
        shape: 'box',
        x: w * 0.24,
        y: curbH + bodyH * 0.5,
        z: d / 2 + 0.6,
        width: w * 0.36,
        height: bodyH * 0.78,
        depth: 1.2,
        color: '#e2e8f0',
        material: 'aluminum',
        roughness: 0.24,
        metalness: 0.84,
      },
      {
        name: 'Control Disconnect Box',
        shape: 'box',
        x: w / 2 + 2.5,
        y: curbH + bodyH * 0.6,
        z: d * 0.2,
        width: 5,
        height: 14,
        depth: 10,
        color: '#475569',
        material: 'steel',
        roughness: 0.35,
        metalness: 0.82,
      },
      {
        name: 'Supply Duct Collar',
        shape: 'cylinder',
        x: w / 2 + 5,
        y: curbH + bodyH * 0.35,
        z: -d * 0.18,
        width: 14,
        height: 10,
        depth: 14,
        rotZ: 90,
        color: '#94a3b8',
        material: 'aluminum',
        roughness: 0.25,
        metalness: 0.9,
      },
    ];

    return {
      name: 'Packaged Rooftop HVAC Unit',
      description: `Commercial ${w}"×${d}"×${h}" packaged rooftop mechanical assembly with steel curb, dual fan shrouds, service access doors, and intake louver hood.`,
      category: hint || 'mep',
      placementHint: 'rooftop',
      overallWidthIn: w,
      overallDepthIn: d,
      overallHeightIn: h,
      parts,
    };
  }

  // 3. Reception Desk / Kitchen Island / Bar / Workbench / Cabinet
  if (/desk|reception|island|counter|bar|workbench|cabinet|credenza|shelf|shelving|bookcase/i.test(prompt)) {
    const [w, d, h] = parseWxDxH(prompt, [96, 34, 42]);
    const primary = detectPrimaryMaterial(prompt, { material: 'wood', color: '#7c4d2b' });
    const topMat = /marble|quartz|stone|concrete/i.test(prompt)
      ? { material: 'stone' as const, color: '#e7e5e4', roughness: 0.2, metalness: 0.05 }
      : /steel|metal/i.test(prompt)
      ? { material: 'steel' as const, color: '#64748b', roughness: 0.28, metalness: 0.85 }
      : { material: 'stone' as const, color: '#f5f5f4', roughness: 0.22, metalness: 0.04 };

    const toeH = 4;
    const bodyH = h - toeH - 2;
    const slatCount = 7;
    const parts: AiCustomBimSpec['parts'] = [
      {
        name: 'Recessed Toe Kick Plinth',
        shape: 'box',
        x: 0,
        y: toeH / 2,
        z: 0,
        width: w - 6,
        height: toeH,
        depth: d - 6,
        color: '#1e293b',
        material: 'steel',
        roughness: 0.4,
        metalness: 0.78,
      },
      {
        name: 'Main Casework Body',
        shape: 'box',
        x: 0,
        y: toeH + bodyH / 2,
        z: 0,
        width: w - 4,
        height: bodyH,
        depth: d - 4,
        color: primary.color,
        material: primary.material,
        roughness: 0.62,
        metalness: 0.03,
      },
      {
        name: 'Countertop Slab',
        shape: 'box',
        x: 0,
        y: h - 1,
        z: 0,
        width: w,
        height: 2,
        depth: d,
        color: topMat.color,
        material: topMat.material,
        roughness: topMat.roughness,
        metalness: topMat.metalness,
      },
      {
        name: 'Left Waterfall End Panel',
        shape: 'box',
        x: -w / 2 + 1,
        y: (h - 2) / 2,
        z: 0,
        width: 2,
        height: h - 2,
        depth: d,
        color: topMat.color,
        material: topMat.material,
        roughness: topMat.roughness,
        metalness: topMat.metalness,
      },
      {
        name: 'Right Waterfall End Panel',
        shape: 'box',
        x: w / 2 - 1,
        y: (h - 2) / 2,
        z: 0,
        width: 2,
        height: h - 2,
        depth: d,
        color: topMat.color,
        material: topMat.material,
        roughness: topMat.roughness,
        metalness: topMat.metalness,
      },
      {
        name: 'LED Under-Counter Accent Strip',
        shape: 'box',
        x: 0,
        y: h - 2.6,
        z: d / 2 - 1.5,
        width: w - 8,
        height: 1.2,
        depth: 1.2,
        color: '#fef08a',
        material: 'glass',
        roughness: 0.12,
        metalness: 0.1,
        opacity: 0.9,
      },
    ];

    for (let i = 0; i < slatCount; i++) {
      const sx = -(w - 16) / 2 + (i * (w - 16)) / (slatCount - 1);
      parts.push({
        name: `Front Fluted Slat ${i + 1}`,
        shape: 'box',
        x: sx,
        y: toeH + bodyH / 2,
        z: d / 2 - 1.2,
        width: 3,
        height: bodyH - 4,
        depth: 1.6,
        color: '#5c3a21',
        material: primary.material,
        roughness: 0.56,
        metalness: 0.04,
      });
    }

    return {
      name: /workbench/i.test(prompt)
        ? 'Heavy-Duty Shop Workbench'
        : /island/i.test(prompt)
        ? 'Architectural Kitchen Island'
        : /cabinet|shelv/i.test(prompt)
        ? 'Custom Storage Casework'
        : 'Custom Reception Desk',
      description: `Custom ${w}"×${d}"×${h}" architectural casework assembly with recessed toe-kick, fluted front slats, waterfall countertop, and under-counter LED strip.`,
      category: hint || 'furniture',
      placementHint: 'center',
      overallWidthIn: w,
      overallDepthIn: d,
      overallHeightIn: h,
      parts,
    };
  }

  // 4. Monument Sign / Entry Portal / Fireplace / Feature Element
  if (/monument|sign|portal|arch|fireplace|hearth|planter|bench|kiosk/i.test(prompt)) {
    const [w, d, h] = parseWxDxH(prompt, [96, 24, 72]);
    const baseMat = detectPrimaryMaterial(prompt, { material: 'stone', color: '#78716c' });
    const baseH = Math.round(h * 0.28);
    const bodyH = h - baseH - 4;
    const parts: AiCustomBimSpec['parts'] = [
      {
        name: 'Stone Plinth Base',
        shape: 'box',
        x: 0,
        y: baseH / 2,
        z: 0,
        width: w,
        height: baseH,
        depth: d,
        color: baseMat.color,
        material: baseMat.material,
        roughness: 0.84,
        metalness: 0.03,
      },
      {
        name: 'Left Architectural Pier',
        shape: 'box',
        x: -w / 2 + 7,
        y: baseH + bodyH / 2,
        z: 0,
        width: 10,
        height: bodyH,
        depth: d - 4,
        color: '#334155',
        material: 'steel',
        roughness: 0.3,
        metalness: 0.85,
      },
      {
        name: 'Right Architectural Pier',
        shape: 'box',
        x: w / 2 - 7,
        y: baseH + bodyH / 2,
        z: 0,
        width: 10,
        height: bodyH,
        depth: d - 4,
        color: '#334155',
        material: 'steel',
        roughness: 0.3,
        metalness: 0.85,
      },
      {
        name: 'Center Architectural Panel',
        shape: 'box',
        x: 0,
        y: baseH + bodyH / 2,
        z: 0,
        width: w - 24,
        height: bodyH - 4,
        depth: Math.max(8, d - 8),
        color: '#1e293b',
        material: 'aluminum',
        roughness: 0.26,
        metalness: 0.86,
      },
      {
        name: 'Illuminated Accent Band',
        shape: 'box',
        x: 0,
        y: baseH + bodyH * 0.62,
        z: Math.max(4, (d - 8) / 2) + 0.8,
        width: w - 34,
        height: 4,
        depth: 1.4,
        color: '#f59e0b',
        material: 'brass',
        roughness: 0.22,
        metalness: 0.9,
      },
      {
        name: 'Top Coping Cap',
        shape: 'box',
        x: 0,
        y: h - 2,
        z: 0,
        width: w + 2,
        height: 4,
        depth: d + 2,
        color: '#475569',
        material: 'steel',
        roughness: 0.28,
        metalness: 0.85,
      },
    ];

    return {
      name: /fireplace/i.test(prompt) ? 'Architectural Hearth Fireplace' : 'Architectural Monument Feature',
      description: `Custom ${w}"×${d}"×${h}" multi-material architectural feature with masonry plinth base, steel flanking piers, brushed metal center panel, and brass accent band.`,
      category: hint || 'site',
      placementHint: /fireplace/i.test(prompt) ? 'center' : 'exterior',
      overallWidthIn: w,
      overallDepthIn: d,
      overallHeightIn: h,
      parts,
    };
  }

  // 5. General Parametric Multi-Part Architectural Assembly (adapts to any custom brief)
  const [w, d, h] = parseWxDxH(prompt, [72, 36, 48]);
  const primary = detectPrimaryMaterial(prompt, { material: 'wood', color: '#9a6b3f' });
  const baseH = Math.max(4, Math.round(h * 0.12));
  const frameH = h - baseH - 4;
  const px = w / 2 - 5;
  const pz = d / 2 - 5;
  const shortTitle = prompt
    .replace(/^(?:design|build|create|make)\s+(?:a|an|the)?\s*/i, '')
    .split(/[.,;]/)[0]
    .trim()
    .slice(0, 38);

  const parts: AiCustomBimSpec['parts'] = [
    {
      name: 'Base Plinth',
      shape: 'box',
      x: 0,
      y: baseH / 2,
      z: 0,
      width: w,
      height: baseH,
      depth: d,
      color: '#475569',
      material: 'steel',
      roughness: 0.32,
      metalness: 0.85,
    },
    {
      name: 'Core Body',
      shape: 'box',
      x: 0,
      y: baseH + frameH / 2,
      z: 0,
      width: w - 8,
      height: frameH,
      depth: d - 8,
      color: primary.color,
      material: primary.material,
      roughness: 0.62,
      metalness: 0.05,
    },
    {
      name: 'Top Cap Deck',
      shape: 'box',
      x: 0,
      y: h - 2,
      z: 0,
      width: w + 2,
      height: 4,
      depth: d + 2,
      color: '#cbd5e1',
      material: 'aluminum',
      roughness: 0.26,
      metalness: 0.84,
    },
  ];
  for (const [sx, sz, lbl] of [
    [-1, -1, 'NW'],
    [1, -1, 'NE'],
    [-1, 1, 'SW'],
    [1, 1, 'SE'],
  ] as const) {
    parts.push({
      name: `${lbl} Corner Column`,
      shape: 'cylinder',
      x: sx * px,
      y: baseH + frameH / 2,
      z: sz * pz,
      width: 4,
      height: frameH,
      depth: 4,
      color: '#334155',
      material: 'steel',
      roughness: 0.28,
      metalness: 0.88,
    });
  }

  return {
    name: shortTitle ? shortTitle[0].toUpperCase() + shortTitle.slice(1) : 'Custom 3D BIM Assembly',
    description: `Parametric ${w}"×${d}"×${h}" multi-part 3D BIM assembly with steel plinth, structural corner columns, ${primary.material} body, and brushed aluminum cap.`,
    category: hint || 'architecture',
    placementHint: 'center',
    overallWidthIn: w,
    overallDepthIn: d,
    overallHeightIn: h,
    parts,
  };
}
