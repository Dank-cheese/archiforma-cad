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

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Structured schema for AI-generated architectural floor plans
const floorPlanResponseSchema = {
  type: Type.OBJECT,
  properties: {
    projectName: {
      type: Type.STRING,
      description: 'Short architectural title for this floor plan, e.g. "Modern 3-Bedroom Ranch"',
    },
    summary: {
      type: Type.STRING,
      description: 'Brief 1-2 sentence architectural summary of the layout and spatial flow.',
    },
    roofStyle: {
      type: Type.STRING,
      enum: ['gable', 'hip', 'shed', 'flat'],
    },
    roofSlope: {
      type: Type.NUMBER,
      description: 'Roof pitch in degrees (0 for flat, 8-14 for shed, 18-32 for gable/hip).',
    },
    exteriorFinish: {
      type: Type.STRING,
      enum: ['lap-siding', 'brick', 'stucco', 'board-batten', 'wood-cladding', 'stone', 'fiber-cement'],
    },
    rooms: {
      type: Type.ARRAY,
      description:
        'Non-overlapping axis-aligned rectangular rooms packed tightly to form a coherent architectural floor plan. Adjacent rooms MUST share exact edges (no gaps, no overlaps). Coordinates in feet starting at xFt=0, yFt=0.',
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'Room label, e.g. Living Room, Primary Bedroom, Kitchen' },
          xFt: { type: Type.NUMBER, description: 'Left X coordinate in feet (non-negative integer or half-foot)' },
          yFt: { type: Type.NUMBER, description: 'Top Y coordinate in feet (non-negative integer or half-foot)' },
          widthFt: { type: Type.NUMBER, description: 'Room width along X in feet (minimum 5, maximum 40)' },
          depthFt: { type: Type.NUMBER, description: 'Room depth along Y in feet (minimum 5, maximum 40)' },
          floorMaterial: {
            type: Type.STRING,
            enum: ['wood', 'tile', 'concrete', 'stone'],
          },
          kind: {
            type: Type.STRING,
            enum: ['living', 'kitchen', 'dining', 'bedroom', 'bathroom', 'garage', 'office', 'hallway', 'porch'],
          },
        },
        required: ['name', 'xFt', 'yFt', 'widthFt', 'depthFt', 'floorMaterial', 'kind'],
      },
    },
    doors: {
      type: Type.ARRAY,
      description: 'Doors placed along room edges. Include main entry door(s) on exterior walls and interior doors connecting adjacent rooms.',
      items: {
        type: Type.OBJECT,
        properties: {
          roomIndex: { type: Type.INTEGER, description: '0-based index into the rooms array' },
          side: { type: Type.STRING, enum: ['north', 'south', 'east', 'west'] },
          offsetRatio: { type: Type.NUMBER, description: 'Position along that wall from 0.25 to 0.75' },
          widthIn: { type: Type.NUMBER, description: 'Door width in inches (30, 32, 36, 60, 72, or 108 for garage)' },
          kind: { type: Type.STRING, enum: ['single', 'double', 'sliding', 'garage'] },
        },
        required: ['roomIndex', 'side', 'offsetRatio', 'widthIn', 'kind'],
      },
    },
    windows: {
      type: Type.ARRAY,
      description: 'Exterior windows placed on outer walls of habitable rooms (living, kitchen, dining, bedroom, office).',
      items: {
        type: Type.OBJECT,
        properties: {
          roomIndex: { type: Type.INTEGER, description: '0-based index into the rooms array' },
          side: { type: Type.STRING, enum: ['north', 'south', 'east', 'west'] },
          offsetRatio: { type: Type.NUMBER, description: 'Position along that wall from 0.25 to 0.75' },
          widthIn: { type: Type.NUMBER, description: 'Window width in inches (36, 48, 60, or 72)' },
          heightIn: { type: Type.NUMBER, description: 'Window height in inches (36, 48, 54, or 60)' },
        },
        required: ['roomIndex', 'side', 'offsetRatio', 'widthIn', 'heightIn'],
      },
    },
    furniture: {
      type: Type.ARRAY,
      description: 'Key architectural fixtures & furniture placed cleanly inside each room.',
      items: {
        type: Type.OBJECT,
        properties: {
          roomIndex: { type: Type.INTEGER, description: '0-based index into the rooms array' },
          kind: {
            type: Type.STRING,
            enum: ['sofa', 'bed', 'table-chairs', 'kitchen-counter', 'fridge', 'stove', 'toilet', 'sink', 'bathtub', 'fireplace'],
          },
          relX: { type: Type.NUMBER, description: 'Normalized X inside room from 0.2 to 0.8' },
          relY: { type: Type.NUMBER, description: 'Normalized Y inside room from 0.2 to 0.8' },
          rotationDeg: { type: Type.NUMBER, description: 'Rotation in degrees: 0, 90, 180, or 270' },
        },
        required: ['roomIndex', 'kind', 'relX', 'relY', 'rotationDeg'],
      },
    },
  },
  required: ['projectName', 'summary', 'roofStyle', 'roofSlope', 'exteriorFinish', 'rooms', 'doors', 'windows', 'furniture'],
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
        ? Math.max(300, Math.min(8000, Math.round(req.body.targetSqFt)))
        : 1400;

    if (!rawPrompt || rawPrompt.length < 3) {
      res.status(400).json({ error: 'Please provide a floor plan description.' });
      return;
    }
    if (rawPrompt.length > 2000) {
      res.status(400).json({ error: 'Prompt is too long (maximum 2000 characters).' });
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

    const systemInstruction = `You are a licensed residential and commercial architectural space planner designing crisp, buildable CAD/BIM floor plans for ARCHIFORMA.

STRICT GEOMETRY RULES:
1. Every room is an axis-aligned rectangle defined by (xFt, yFt, widthFt, depthFt) in FEET, starting at origin (0, 0). +X is East, +Y is South.
2. Rooms MUST pack tightly with ZERO overlaps and ZERO empty interior gaps. Adjacent rooms MUST share exact integer foot coordinates (e.g. Room A ends at xFt + widthFt = 18, Room B starts at xFt = 18).
3. Overall footprint should roughly match the user's target square footage (~${targetSqFt} sq ft) unless the user specifies exact dimensions.
4. Keep room proportions realistic:
   - Living Room: 14-20 ft x 12-18 ft
   - Kitchen: 10-14 ft x 10-14 ft
   - Dining: 10-14 ft x 10-12 ft
   - Primary Bedroom: 12-16 ft x 12-15 ft
   - Secondary Bedroom / Office: 10-12 ft x 10-12 ft
   - Bathroom: 6-10 ft x 6-10 ft
   - Hallway: 4-5 ft wide
   - Garage: 12-22 ft x 20-22 ft
5. Place 1 main entry door (widthIn: 36) on an exterior wall (prefer south side), interior doors (widthIn: 32 or 30) between connected rooms so EVERY room is reachable without walking through a bathroom, and garage door (kind: "garage", widthIn: 108) if there is a garage.
6. Place generous exterior windows (only on outer building perimeter edges, never on interior shared walls) in living, kitchen, dining, bedrooms, and office.
7. Place 1-3 well-positioned furniture/fixture blocks per room (bed in bedrooms, sofa + fireplace in living, kitchen-counter + fridge + stove in kitchen, table-chairs in dining, toilet + sink + bathtub in bathrooms).
8. Choose exteriorFinish and roofStyle appropriate for the requested architectural style: "${style}".`;

    const promptContents = `Design an architectural floor plan for this brief:\n${rawPrompt}\n\nPreferred architectural style: ${style}\nTarget total area: approximately ${targetSqFt} sq ft.`;
    const generateConfig = {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: floorPlanResponseSchema,
    };

    let response;
    try {
      response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptContents,
        config: generateConfig,
      });
    } catch (primaryErr) {
      const primaryMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      if (/503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|high demand/i.test(primaryMsg)) {
        response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: promptContents,
          config: generateConfig,
        });
      } else {
        throw primaryErr;
      }
    }

    const text = response.text;
    if (!text) {
      res.status(502).json({ error: 'AI returned an empty response. Please try again.' });
      return;
    }

    const plan = JSON.parse(text);
    if (!Array.isArray(plan?.rooms) || plan.rooms.length === 0) {
      res.status(502).json({ error: 'AI did not return valid room geometry. Please refine your prompt.' });
      return;
    }

    res.json({ plan });
  } catch (err) {
    console.error('[AI Floor Plan] Generation failed:', err);
    let message =
      err instanceof Error ? err.message : 'Unexpected error while generating floor plan.';
    try {
      const parsed = JSON.parse(message);
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      // Keep original message
    }
    res.status(500).json({ error: message });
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
