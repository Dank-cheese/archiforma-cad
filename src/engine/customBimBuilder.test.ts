import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomBimEntity,
  layerForCustomBimCategory,
  normalizeCustomBimParts,
  type AiCustomBimSpec,
} from './customBimBuilder';
import {
  applyGripMove,
  createSampleProject,
  getEntityAnchorPoint,
  getEntityBoundingBox,
  getEntityGrips,
  getEntitySegments,
  isEntityInSelectionBox,
  mirrorEntity,
  moveEntity,
  rotateEntity,
  scaleEntityByBase,
} from './geometry';

describe('customBimBuilder & CustomEntity CAD geometry', () => {
  it('centers horizontally and grounds flush at minY = 0', () => {
    const res = normalizeCustomBimParts([
      {
        name: 'Post A',
        shape: 'box',
        x: 20,
        y: 60, // bottom = 12 (floating)
        z: 10,
        width: 6,
        height: 96,
        depth: 6,
        color: '#8b5e3c',
        material: 'wood',
      },
      {
        name: 'Post B',
        shape: 'box',
        x: 120,
        y: 60,
        z: 90,
        width: 6,
        height: 96,
        depth: 6,
        color: '#8b5e3c',
        material: 'wood',
      },
    ]);

    assert.equal(res.width, 106);
    assert.equal(res.depth, 86);
    assert.equal(res.height, 96);

    // Every part shifted down by 12 so lowest bottom is exactly 0
    for (const part of res.parts) {
      assert.equal(part.y - part.height / 2, 0);
    }
    // Centered on X and Z
    const avgX = (res.parts[0].x + res.parts[1].x) / 2;
    const avgZ = (res.parts[0].z + res.parts[1].z) / 2;
    assert.ok(Math.abs(avgX) < 0.01);
    assert.ok(Math.abs(avgZ) < 0.01);
  });

  it('maps BIM categories to appropriate architectural CAD layers', () => {
    assert.equal(layerForCustomBimCategory('structure'), 'S-BEAM');
    assert.equal(layerForCustomBimCategory('mep'), 'M-HVAC');
    assert.equal(layerForCustomBimCategory('site'), 'L-PLNT');
    assert.equal(layerForCustomBimCategory('architecture'), 'A-WALL');
    assert.equal(layerForCustomBimCategory('furniture'), 'A-FURN');
  });

  it('builds a sanitized, grounded CustomEntity on the active level with rooftop elevation support', () => {
    const model = createSampleProject();
    const spec: AiCustomBimSpec = {
      name: 'Commercial Rooftop HVAC Unit',
      description: 'Packaged rooftop chiller with twin fan shrouds',
      category: 'mep',
      placementHint: 'rooftop',
      overallWidthIn: 96,
      overallDepthIn: 60,
      overallHeightIn: 54,
      parts: [
        {
          name: 'Steel Roof Curb',
          shape: 'box',
          x: 0,
          y: 6,
          z: 0,
          width: 96,
          height: 12,
          depth: 60,
          color: '#3f3f46',
          material: 'steel',
        },
        {
          name: 'Main Cabinet',
          shape: 'box',
          x: 0,
          y: 30,
          z: 0,
          width: 92,
          height: 36,
          depth: 56,
          color: 'not-a-hex', // should sanitize to aluminum fallback
          material: 'aluminum',
        },
        {
          name: 'Fan Shroud 1',
          shape: 'cylinder',
          x: -22,
          y: 51,
          z: 0,
          width: 24,
          height: 6,
          depth: 24,
          color: '#1e293b',
          material: 'steel',
        },
      ],
    };

    const built = buildCustomBimEntity(model, spec, { levelId: 'level-1' });
    assert.equal(built.nextModel.entities.length, model.entities.length + 1);
    assert.equal(built.entity.type, 'custom');
    assert.equal(built.entity.customCategory, 'ai-3d-bim');
    assert.equal(built.entity.layer, 'M-HVAC');
    assert.equal(built.entity.levelId, 'level-1');
    assert.ok((built.entity.elevationOffset || 0) >= 108, 'rooftop hint should elevate to roof plate');
    assert.equal(built.stats.partCount, 3);
    assert.match(built.entity.parts![1].color, /^#[0-9a-fA-F]{6}$/);
  });

  it('supports Move, Rotate, Scale, Mirror, Grips, and Marquee Selection on CustomEntity', () => {
    const model = createSampleProject();
    const built = buildCustomBimEntity(
      model,
      {
        name: 'Cedar Pergola',
        description: 'Timber pergola',
        category: 'architecture',
        placementHint: 'exterior',
        overallWidthIn: 120,
        overallDepthIn: 96,
        overallHeightIn: 108,
        parts: [
          {
            name: 'Canopy Frame',
            shape: 'box',
            x: 0,
            y: 54,
            z: 0,
            width: 120,
            height: 108,
            depth: 96,
            color: '#9a6b3f',
            material: 'wood',
          },
        ],
      },
      { position: { x: 100, y: 200 } }
    );

    const ent = built.entity;
    assert.deepEqual(getEntityAnchorPoint(ent, [ent]), { x: 100, y: 200 });
    assert.equal(getEntitySegments(ent).length, 4);

    // Move
    const moved = moveEntity(ent, { x: 25, y: -50 });
    assert.equal(moved.type, 'custom');
    if (moved.type === 'custom') {
      assert.deepEqual(moved.position, { x: 125, y: 150 });
    }

    // Rotate 90 degrees about own center -> width/depth bounding box swaps
    const rotated = rotateEntity(ent, { x: 100, y: 200 }, 90);
    assert.equal(rotated.type, 'custom');
    if (rotated.type === 'custom') {
      const box = getEntityBoundingBox(rotated, [rotated]);
      assert.ok(Math.abs(box.maxX - box.minX - 96) < 0.01);
      assert.ok(Math.abs(box.maxY - box.minY - 120) < 0.01);
    }

    // Scale
    const scaled = scaleEntityByBase(ent, { x: 100, y: 200 }, 1.5);
    if (scaled.type === 'custom') {
      assert.equal(scaled.width, 180);
      assert.equal(scaled.depth, 144);
      assert.equal(scaled.height, 162);
    }

    // Mirror across X=0 line
    const mirrored = mirrorEntity(ent, { x: 0, y: 0 }, { x: 0, y: 100 });
    if (mirrored.type === 'custom') {
      assert.ok(Math.abs(mirrored.position.x - -100) < 0.01);
      assert.ok(Math.abs(mirrored.position.y - 200) < 0.01);
    }

    // Grips: center move + corner resize
    const grips = getEntityGrips(ent, [ent]);
    assert.equal(grips.length, 2);
    const resized = applyGripMove(ent, 'corner', { x: 180, y: 260 }, [ent]);
    if (resized.type === 'custom') {
      assert.equal(resized.width, 160);
      assert.equal(resized.depth, 120);
    }

    // Marquee selection (left-to-right = window, right-to-left = crossing)
    assert.equal(
      isEntityInSelectionBox(ent, [ent], { x: 30, y: 140 }, { x: 170, y: 260 }),
      true
    );
    assert.equal(
      isEntityInSelectionBox(ent, [ent], { x: 200, y: 190 }, { x: 150, y: 210 }),
      true
    );
  });
});
