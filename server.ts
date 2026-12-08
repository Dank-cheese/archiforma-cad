import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json({ limit: '1mb' }));

// Favicon route so direct browser requests to /favicon.ico never 404
const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#d97706"/><text x="16" y="21.5" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="800" fill="#ffffff">AF</text></svg>`;

app.get('/favicon.ico', (_req, res) => {
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.status(200).send(FAVICON_SVG);
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

const TRANSIENT_AI_ERROR_RE = /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|high demand|overloaded|try again/i;

function extractAiErrorInfo(err: unknown, fallbackMessage: string): { status: number; message: string } {
  let message = err instanceof Error ? err.message : fallbackMessage;
  let upstreamStatus = 0;

  try {
    const parsed = JSON.parse(message);
    if (parsed?.error?.message) {
      message = parsed.error.message;
    }
    if (typeof parsed?.error?.code === 'number') {
      upstreamStatus = parsed.error.code;
    }
  } catch {
    // Keep original message
  }

  if (upstreamStatus === 429 || /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(message)) {
    return {
      status: 429,
      message: 'AI service is temporarily rate-limited. Please wait a moment and try again.',
    };
  }
  if (upstreamStatus === 503 || /503|UNAVAILABLE|high demand|overloaded/i.test(message)) {
    return {
      status: 503,
      message: 'AI model is temporarily experiencing high demand. Please retry in a few seconds.',
    };
  }
  return { status: 500, message };
}

function parseJsonResponseText(raw: string): unknown {
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(unfenced);
}

async function generateStructuredJsonWithRetry(
  ai: GoogleGenAI,
  contents: string,
  config: Record<string, unknown>
): Promise<string> {
  const attempts: Array<{ model: string; delayMs: number }> = [
    { model: 'gemini-4-hydrogen', delayMs: 0 },
    { model: 'gemini-3.1-flash-lite', delayMs: 450 },
    { model: 'gemini-4-hydrogen', delayMs: 1200 },
    { model: 'gemini-3.1-flash-lite', delayMs: 2200 },
  ];

  let lastErr: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const { model, delayMs } = attempts[i];
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config,
      });
      if (response.text && response.text.trim().length > 0) {
        return response.text;
      }
      lastErr = new Error('AI returned an empty response.');
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!TRANSIENT_AI_ERROR_RE.test(msg)) {
        throw err;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('AI generation failed after retries.');
}

// Structured schema for AI-generated architectural floor plans (residential, commercial & industrial/workshop)
const floorPlanResponseSchema = {
  type: Type.OBJECT,
  properties: {
    projectName: {
      type: Type.STRING,
      description: 'Short architectural title for this floor plan, e.g. "CMU Workshop & Office" or "Modern 3-Bedroom Ranch"',
    },
    summary: {
      type: Type.STRING,
      description: 'Concise 1-2 sentence architectural summary calling out rooms, wall assembly, roof material, doors, and storage.',
    },
    roofStyle: {
      type: Type.STRING,
      enum: ['gable', 'hip', 'shed', 'flat'],
    },
    roofSlope: {
      type: Type.NUMBER,
      description: 'Roof pitch in degrees (0 for flat, 8-14 for shed/industrial low-slope, 18-32 for gable/hip).',
    },
    roofMaterial: {
      type: Type.STRING,
      enum: ['asphalt-shingle', 'standing-seam', 'corrugated-metal', 'clay-tile', 'slate', 'membrane', 'green-roof'],
      description: 'Roofing material. Use "corrugated-metal" when corrugated metal sheets/panels are requested, "standing-seam" for standing-seam metal, "membrane" for flat roofs.',
    },
    wallHeightIn: {
      type: Type.NUMBER,
      description: 'Wall plate height in inches (108 for standard 9ft residential, 120-144 for 10ft-12ft workshops/commercial bays).',
    },
    exteriorFinish: {
      type: Type.STRING,
      enum: ['lap-siding', 'brick', 'stucco', 'board-batten', 'wood-cladding', 'stone', 'fiber-cement', 'concrete'],
      description: 'Primary exterior wall cladding finish. Use "brick" for CMU brick/brick veneer, "concrete" for bare CMU/concrete.',
    },
    exteriorWallAssembly: {
      type: Type.OBJECT,
      description: 'Exterior perimeter wall construction assembly matching the prompt.',
      properties: {
        name: {
          type: Type.STRING,
          description: 'Descriptive wall assembly name, e.g. "CMU Brick w/ Metal Studs" or "Exterior 2x6 Wood Frame"',
        },
        preset: {
          type: Type.STRING,
          enum: ['ext-2x6', 'cmu-brick-metal-stud', 'cmu-8', 'concrete-8', 'brick-veneer', 'cabin-log'],
          description: 'Use "cmu-brick-metal-stud" when CMU brick + metal studs are requested; "cmu-8" for bare CMU block; "brick-veneer" for brick over wood/metal frame; "concrete-8" for poured concrete.',
        },
        thicknessIn: {
          type: Type.NUMBER,
          description: 'Total exterior wall thickness in inches (e.g. 16.5 for CMU brick + metal studs, 8 for CMU-8, 6.5 for 2x6 wood frame).',
        },
        structuralMaterial: {
          type: Type.STRING,
          enum: ['cmu', 'wood', 'steel', 'concrete'],
        },
      },
      required: ['name', 'preset', 'thicknessIn', 'structuralMaterial'],
    },
    interiorWallAssembly: {
      type: Type.OBJECT,
      description: 'Interior partition wall assembly separating rooms.',
      properties: {
        name: {
          type: Type.STRING,
          description: 'e.g. "Generic 6\\" Partition Wall" or "Interior 4-1/2\\" Partition"',
        },
        thicknessIn: {
          type: Type.NUMBER,
          description: 'Total interior partition thickness in inches (e.g. 6 if a generic 6" wall is requested, otherwise 4.5).',
        },
        framing: {
          type: Type.STRING,
          enum: ['metal-stud', 'wood-stud', 'cmu'],
        },
      },
      required: ['name', 'thicknessIn', 'framing'],
    },
    lotSide: {
      type: Type.STRING,
      enum: ['north', 'south', 'east', 'west', 'none'],
      description: 'Which compass edge faces the street/parking lot (typically "south"). Set when prompt mentions a lot, driveway, or parking.',
    },
    includeParkingLot: {
      type: Type.BOOLEAN,
      description: 'True when the user mentions a parking lot, lot-facing windows, or commercial/workshop exterior parking apron.',
    },
    rooms: {
      type: Type.ARRAY,
      description:
        'Non-overlapping axis-aligned rectangular rooms packed tightly to form a coherent architectural floor plan. Adjacent rooms MUST share exact edges (no gaps, no overlaps). Coordinates in feet starting at xFt=0, yFt=0.',
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'Room label, e.g. Workshop, Office, Living Room, Kitchen' },
          xFt: { type: Type.NUMBER, description: 'Left X coordinate in feet (non-negative integer or half-foot)' },
          yFt: { type: Type.NUMBER, description: 'Top Y coordinate in feet (non-negative integer or half-foot)' },
          widthFt: { type: Type.NUMBER, description: 'Room width along X in feet (minimum 5, maximum 80)' },
          depthFt: { type: Type.NUMBER, description: 'Room depth along Y in feet (minimum 5, maximum 80)' },
          floorMaterial: {
            type: Type.STRING,
            enum: ['wood', 'tile', 'concrete', 'stone'],
          },
          kind: {
            type: Type.STRING,
            enum: [
              'living',
              'kitchen',
              'dining',
              'bedroom',
              'bathroom',
              'garage',
              'office',
              'hallway',
              'porch',
              'workshop',
              'storage',
              'utility',
              'lobby',
              'conference',
              'retail',
            ],
          },
        },
        required: ['name', 'xFt', 'yFt', 'widthFt', 'depthFt', 'floorMaterial', 'kind'],
      },
    },
    doors: {
      type: Type.ARRAY,
      description:
        'Doors placed along room edges. Include main entry door(s), interior connecting doors, and overhead/garage doors (widthIn: 192 for 16ft garage door, 108 for 9ft garage door, 120 for 10ft garage door).',
      items: {
        type: Type.OBJECT,
        properties: {
          roomIndex: { type: Type.INTEGER, description: '0-based index into the rooms array' },
          side: { type: Type.STRING, enum: ['north', 'south', 'east', 'west'] },
          offsetRatio: { type: Type.NUMBER, description: 'Position along that wall from 0.15 to 0.85' },
          widthIn: {
            type: Type.NUMBER,
            description: 'Door width in inches (30, 32, 36, 60, 72, 108 for 9ft garage door, 120 for 10ft, or 192 for 16ft wide garage door)',
          },
          heightIn: {
            type: Type.NUMBER,
            description: 'Optional door height in inches (80 standard interior/entry, 84-120 for garage/workshop overhead doors)',
          },
          kind: { type: Type.STRING, enum: ['single', 'double', 'sliding', 'garage'] },
        },
        required: ['roomIndex', 'side', 'offsetRatio', 'widthIn', 'kind'],
      },
    },
    windows: {
      type: Type.ARRAY,
      description:
        'Exterior windows placed strictly on outer building perimeter walls (never on interior shared walls). Place multiple windows on sides facing the lot/street when requested.',
      items: {
        type: Type.OBJECT,
        properties: {
          roomIndex: { type: Type.INTEGER, description: '0-based index into the rooms array' },
          side: { type: Type.STRING, enum: ['north', 'south', 'east', 'west'] },
          offsetRatio: { type: Type.NUMBER, description: 'Position along that wall from 0.15 to 0.85' },
          widthIn: { type: Type.NUMBER, description: 'Window width in inches (36, 48, 60, or 72)' },
          heightIn: { type: Type.NUMBER, description: 'Window height in inches (36, 48, 54, or 60)' },
        },
        required: ['roomIndex', 'side', 'offsetRatio', 'widthIn', 'heightIn'],
      },
    },
    furniture: {
      type: Type.ARRAY,
      description:
        'Key architectural fixtures, furniture, workbenches, desks, and wall-aligned storage cabinets/shelving placed cleanly inside each room.',
      items: {
        type: Type.OBJECT,
        properties: {
          roomIndex: { type: Type.INTEGER, description: '0-based index into the rooms array' },
          kind: {
            type: Type.STRING,
            enum: [
              'sofa',
              'bed',
              'table-chairs',
              'kitchen-counter',
              'fridge',
              'stove',
              'toilet',
              'sink',
              'bathtub',
              'fireplace',
              'storage-cabinet',
              'workbench',
              'office-desk',
              'shelving-rack',
            ],
          },
          relX: { type: Type.NUMBER, description: 'Normalized X inside room from 0.1 to 0.9' },
          relY: { type: Type.NUMBER, description: 'Normalized Y inside room from 0.1 to 0.9' },
          rotationDeg: { type: Type.NUMBER, description: 'Rotation in degrees: 0, 90, 180, or 270' },
          wallSide: {
            type: Type.STRING,
            enum: ['north', 'south', 'east', 'west', 'none'],
            description: 'Set to north/south/east/west to snap cabinets, workbenches, or shelving flush against that room wall facing inward.',
          },
        },
        required: ['roomIndex', 'kind', 'relX', 'relY', 'rotationDeg'],
      },
    },
  },
  required: [
    'projectName',
    'summary',
    'roofStyle',
    'roofSlope',
    'roofMaterial',
    'wallHeightIn',
    'exteriorFinish',
    'exteriorWallAssembly',
    'interiorWallAssembly',
    'lotSide',
    'includeParkingLot',
    'rooms',
    'doors',
    'windows',
    'furniture',
  ],
};

app.post('/api/ai/floorplan', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const style = typeof req.body?.style === 'string' ? req.body.style.trim() : 'Modern';
    const targetSqFt =
      typeof req.body?.targetSqFt === 'number' && Number.isFinite(req.body.targetSqFt)
        ? Math.max(300, Math.min(15000, Math.round(req.body.targetSqFt)))
        : 1600;

    if (!rawPrompt || rawPrompt.length < 3) {
      res.status(400).json({ error: 'Please provide a floor plan description.' });
      return;
    }
    if (rawPrompt.length > 12000) {
      res.status(400).json({ error: 'Prompt is too long (maximum 12,000 characters).' });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = `You are a licensed residential, commercial, and industrial architectural BIM space planner designing crisp, buildable CAD/BIM floor plans for ARCHIFORMA.

PARSE EVERY DETAIL OF LONG DESCRIPTIVE BRIEFS:
Users may provide lengthy, multi-sentence architectural specifications covering building type (home, workshop, office, warehouse, studio, retail), exact room relationships, wall assemblies (e.g. CMU brick with metal studs), partition wall thickness (e.g. generic 6" wall separating two rooms), roof materials (e.g. corrugated metal sheets, standing-seam metal, clay tile, flat membrane), overhead/garage door counts and widths (e.g. 1x 16'-wide = 192" OR 2x 9'-wide = 108"), window orientations (e.g. office windows facing the parking lot), and abundant built-in storage cabinets/workbenches. Honor EVERY explicit detail in the brief!

STRICT GEOMETRY & BIM RULES:
1. Every room is an axis-aligned rectangle defined by (xFt, yFt, widthFt, depthFt) in FEET, starting at origin (0, 0). +X is East, +Y is South (so south = bottom/front facing the street/lot by default unless specified otherwise).
2. Rooms MUST pack tightly with ZERO overlaps and ZERO empty interior gaps. Adjacent rooms MUST share exact integer or half-foot coordinates (e.g. Workshop xFt=0..28, Office xFt=28..42 sharing x=28).
3. Overall footprint should roughly match the user's target square footage (~${targetSqFt} sq ft) unless the user specifies exact dimensions. For workshops with a 16' garage door or two 9' garage doors, ensure the garage-door wall is wide enough (at least 24'-32' wide so a 192" door or two 108" doors fit cleanly with jamb clearance).
4. Room proportions:
   - Workshop / Shop Bay: 22-40 ft x 20-34 ft (floorMaterial: "concrete", wallHeightIn: 120-144)
   - Office: 12-18 ft x 12-18 ft (floorMaterial: "wood" or "tile")
   - Storage / Utility: 8-14 ft x 6-12 ft
   - Living Room: 14-20 ft x 12-18 ft; Kitchen/Dining: 10-14 ft x 10-14 ft
   - Bedrooms: 10-16 ft x 10-15 ft; Bathrooms: 6-10 ft x 6-10 ft; Garage: 12-24 ft x 20-24 ft
5. Wall assemblies & thicknesses:
   - If the prompt mentions "CMU brick with metal studs" (or CMU + brick + metal stud furring), set exteriorWallAssembly = { name: "CMU Brick w/ Metal Studs", preset: "cmu-brick-metal-stud", thicknessIn: 16.5, structuralMaterial: "cmu" } and exteriorFinish = "brick".
   - If the prompt mentions a specific interior separating wall thickness (e.g. "generic 6\\" wall separating the two rooms"), set interiorWallAssembly.thicknessIn = 6 (and name = "Generic 6\\" Partition Wall"). Otherwise default to 4.5".
6. Roof material & style:
   - If the prompt mentions "corrugated metal" or "corrugated metal sheets", set roofMaterial = "corrugated-metal" (with gable or shed roofStyle, roofSlope ~12-18).
   - Otherwise pick the most fitting roofMaterial and roofStyle for "${style}".
7. Doors & overhead garage doors:
   - Place a main exterior personnel entry door (widthIn: 36, kind: "single") and interior connecting doors (widthIn: 32 or 36) between rooms so every room is reachable.
   - For garage/workshop overhead doors: use kind: "garage". If the user requests "1 large 16' garage door or 2 separate 9'-wide garage doors", choose a clean layout — e.g. either ONE 192" (16') garage door at offsetRatio: 0.5 OR TWO 108" (9') garage doors at offsetRatio: 0.28 and 0.72 on the workshop exterior wall facing the lot, with heightIn: 96 (or 84).
8. Windows & Lot Orientation:
   - Place exterior windows ONLY on outer building perimeter edges (never on interior shared walls).
   - If the user says "office should have windows facing the lot", set lotSide = "south" (matching the front/lot side), includeParkingLot = true, and place 2-3 generous windows (48"-60" wide) along the office's lot-facing wall (e.g. offsetRatio: 0.3 and 0.7).
9. Cabinets, Workbenches & Furniture:
   - If the user asks for "plenty of cabinets for storage" in a workshop/office, place multiple "storage-cabinet" blocks (4 to 10 units), "workbench" blocks (1-2 units), and "shelving-rack" blocks aligned cleanly along the non-door interior walls using wallSide ("north", "east", "west", or "south") with spaced relX/relY positions (e.g. 0.18, 0.38, 0.58, 0.78 along a wall).
   - In an office, include "office-desk" plus wall-aligned "storage-cabinet" units.
   - In residential rooms, place sofa, fireplace, bed, kitchen-counter, fridge, stove, table-chairs, toilet, sink, bathtub as appropriate.`;

    const promptContents = `Design a complete architectural BIM floor plan from this detailed brief:\n\n${rawPrompt}\n\nPreferred architectural style: ${style}\nTarget total area: approximately ${targetSqFt} sq ft.`;
    const generateConfig = {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: floorPlanResponseSchema,
    };

    const text = await generateStructuredJsonWithRetry(ai, promptContents, generateConfig);
    if (!text) {
      res.status(502).json({ error: 'AI returned an empty response. Please try again.' });
      return;
    }

    const plan = parseJsonResponseText(text) as { rooms?: unknown[] };
    if (!Array.isArray(plan?.rooms) || plan.rooms.length === 0) {
      res.status(502).json({ error: 'AI did not return valid room geometry. Please refine your prompt.' });
      return;
    }

    res.json({ plan });
  } catch (err) {
    console.error('[AI Helper / Floor Plan] Generation failed:', err);
    const { status, message } = extractAiErrorInfo(
      err,
      'Unexpected error while generating floor plan.'
    );
    res.status(status).json({ error: message });
  }
});

// Structured schema for AI-generated Custom 3D BIM assemblies (multi-part procedural PBR geometry)
const customBimResponseSchema = {
  type: Type.OBJECT,
  properties: {
    name: {
      type: Type.STRING,
      description: 'Short BIM family/assembly name, e.g. "Cedar Shade Pergola" or "Packaged Rooftop HVAC Unit".',
    },
    description: {
      type: Type.STRING,
      description: 'Concise 1-2 sentence specification summarizing construction, materials, and key dimensions.',
    },
    category: {
      type: Type.STRING,
      enum: ['architecture', 'structure', 'mep', 'furniture', 'site', 'equipment'],
    },
    placementHint: {
      type: Type.STRING,
      enum: ['center', 'exterior', 'rooftop'],
      description: 'Use "exterior" for outdoor structures/pergolas/canopies/monuments/gazebos/site elements, "rooftop" for rooftop HVAC/solar/mechanical units, and "center" for interior furniture/casework/equipment.',
    },
    overallWidthIn: {
      type: Type.NUMBER,
      description: 'Overall width along X in inches.',
    },
    overallDepthIn: {
      type: Type.NUMBER,
      description: 'Overall depth along Z in inches.',
    },
    overallHeightIn: {
      type: Type.NUMBER,
      description: 'Overall height along Y in inches.',
    },
    parts: {
      type: Type.ARRAY,
      description:
        '8 to 26 distinct 3D sub-components assembled flush together in local inch coordinates (+X right, +Y up from 0 ground, +Z front). Every sub-component is positioned by its center (x, y, z) and sized by (width, height, depth).',
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'Part label, e.g. "Column Base Plinth", "Main Steel Beam", "Louvers"' },
          shape: {
            type: Type.STRING,
            enum: ['box', 'cylinder', 'cone', 'sphere', 'torus', 'capsule', 'extruded-polygon'],
          },
          x: { type: Type.NUMBER, description: 'Local center X in inches (0 = assembly center)' },
          y: { type: Type.NUMBER, description: 'Local center Y elevation in inches above base (y = bottomY + height/2; base rests at y=0)' },
          z: { type: Type.NUMBER, description: 'Local center Z in inches (0 = assembly center)' },
          width: { type: Type.NUMBER, description: 'Size along X in inches (or diameter for cylinder/cone/sphere/torus)' },
          height: { type: Type.NUMBER, description: 'Vertical size along Y in inches (or tube thickness for torus)' },
          depth: { type: Type.NUMBER, description: 'Size along Z in inches (or diameter for cylinder/cone/sphere/torus)' },
          rotX: { type: Type.NUMBER, description: 'Optional rotation around X axis in degrees (default 0)' },
          rotY: { type: Type.NUMBER, description: 'Optional rotation around Y axis in degrees (default 0)' },
          rotZ: { type: Type.NUMBER, description: 'Optional rotation around Z axis in degrees (default 0)' },
          color: { type: Type.STRING, description: 'Realistic architectural hex color, e.g. "#8b5a2b", "#475569", "#cbd5e1"' },
          material: {
            type: Type.STRING,
            enum: [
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
            ],
          },
          roughness: { type: Type.NUMBER, description: 'PBR roughness 0.05-0.95 (vary across adjacent parts for realism)' },
          metalness: { type: Type.NUMBER, description: 'PBR metalness 0.0-0.95' },
          opacity: { type: Type.NUMBER, description: 'Opacity 0.2-1.0 (use 0.35-0.55 for glass panels, 1.0 for opaque)' },
        },
        required: ['name', 'shape', 'x', 'y', 'z', 'width', 'height', 'depth', 'color', 'material'],
      },
    },
  },
  required: [
    'name',
    'description',
    'category',
    'placementHint',
    'overallWidthIn',
    'overallDepthIn',
    'overallHeightIn',
    'parts',
  ],
};

app.post('/api/ai/custom-bim', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const rawCategory =
      typeof req.body?.categoryHint === 'string'
        ? req.body.categoryHint
        : typeof req.body?.category === 'string'
          ? req.body.category
          : 'auto';
    const preferredCategory =
      rawCategory && rawCategory.trim() !== '' && rawCategory.trim() !== 'auto'
        ? rawCategory.trim()
        : 'auto';

    if (!rawPrompt || rawPrompt.length < 3) {
      res.status(400).json({ error: 'Please describe the custom 3D BIM object or assembly you want to create.' });
      return;
    }
    if (rawPrompt.length > 12000) {
      res.status(400).json({ error: 'Prompt is too long (maximum 12,000 characters).' });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = `You are a master architectural & mechanical 3D BIM family designer building high-detail procedural 3D BIM components for ARCHIFORMA (in INCHES).

CORE 3D MODELING RULES:
1. Build every custom 3D BIM object as a cohesive, realistic multi-part assembly of 10 to 26 parts across 3 scales:
   - Primary silhouette (main structural posts, cabinet body, frame, base plinth, canopy deck, table slab).
   - Secondary framing & functional elements (rafters, cross-beams, legs, louvers, shelving, armrests, fan shroud, counter waterfall sides, mullions).
   - Accent details (steel base plates, fasteners/brackets, handles, trim bands, LED light strip, glass panels, cushions, caps, hardware).
2. Coordinate system (strictly in INCHES):
   - Origin (0, 0, 0) is bottom-center on the floor/ground plane.
   - +X is right, +Y is UP (vertical elevation), +Z is front.
   - Every part's (x, y, z) is the CENTER of that part. A part sitting on the ground with height H MUST have y = H / 2.
   - Stacked parts MUST meet flush: if a plinth is height 24" (y=12) and a post of height 84" sits on top of it, the post MUST have y = 24 + 42 = 66! ZERO floating or disconnected parts!
3. Realistic real-world architectural scale in inches:
   - Desk/counter height: 30"-42"; Reception desk width: 72"-120".
   - Pergola / Gazebo / Canopy: 96"-168" wide, 96"-144" deep, 96"-114" tall.
   - Commercial Rooftop HVAC unit: 72"-120" wide, 48"-72" deep, 44"-60" tall.
   - Industrial lift / gantry / equipment: realistic full-scale dimensions.
   - Furniture / casework / fixtures: realistic ergonomic dimensions.
4. Rich PBR material contrast:
   - Vary roughness by >= 0.25 and metalness between adjacent parts (e.g. dark matte stone plinth roughness 0.85, warm cedar timber roughness 0.62, dark powder-coated steel brackets metalness 0.85 roughness 0.28, architectural glass opacity 0.36 roughness 0.08).
   - Use refined, realistic architectural hex colors (avoid garish neon colors unless explicitly requested).
5. Use the right primitive shapes: "box" for beams/slabs/cabinets/plates/slats, "cylinder" for round columns/pipes/fan rings/legs/bollards (use rotX=90 or rotZ=90 for horizontal pipes/bars), "cone" for pitched caps/pendant shades, "sphere" for finials/globes/foliage clusters, "torus" for rings/handles/flanges, "capsule" for rounded bolsters/rails.`;

    const promptContents = `Design a detailed, multi-part custom 3D BIM component from this brief:\n\n${rawPrompt}${
      preferredCategory !== 'auto' ? `\n\nPreferred BIM category: ${preferredCategory}` : ''
    }`;

    const generateConfig = {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: customBimResponseSchema,
    };

    const text = await generateStructuredJsonWithRetry(ai, promptContents, generateConfig);
    if (!text) {
      res.status(502).json({ error: 'AI returned an empty response. Please try again.' });
      return;
    }

    const bim = parseJsonResponseText(text) as { parts?: unknown[] };
    if (!Array.isArray(bim?.parts) || bim.parts.length === 0) {
      res.status(502).json({ error: 'AI did not return valid 3D BIM geometry. Please refine your prompt.' });
      return;
    }

    res.json({ bim });
  } catch (err) {
    console.error('[AI Helper / Custom 3D BIM] Generation failed:', err);
    const { status, message } = extractAiErrorInfo(
      err,
      'Unexpected error while generating custom 3D BIM.'
    );
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ARCHIFORMA server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ARCHIFORMA server:', err);
  process.exit(1);
});
