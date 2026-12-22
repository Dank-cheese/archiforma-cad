import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleProject } from './geometry';
import { buildModelFromAiFloorPlan } from './aiFloorPlanBuilder';
import { buildCustomBimEntity } from './customBimBuilder';
import {
  isKnownStaticOnlyHost,
  isStaticHostApiResponse,
  synthesizeLocalCustomBim,
  synthesizeLocalFloorPlan,
} from './localAiFallback';

test('isStaticHostApiResponse and isKnownStaticOnlyHost detect GitHub Pages 405 and static HTML errors', () => {
  assert.equal(isStaticHostApiResponse(405, 'text/html; charset=utf-8'), true);
  assert.equal(isStaticHostApiResponse(404, 'text/html'), true);
  assert.equal(isStaticHostApiResponse(200, 'text/html; charset=utf-8'), true);
  assert.equal(isStaticHostApiResponse(501, null), true);
  assert.equal(isStaticHostApiResponse(500, 'application/json'), false);
  assert.equal(isStaticHostApiResponse(400, 'application/json'), false);
  assert.equal(isStaticHostApiResponse(200, 'application/json'), false);

  assert.equal(isKnownStaticOnlyHost('username.github.io', 'https:'), true);
  assert.equal(isKnownStaticOnlyHost('localhost', 'http:'), false);
  assert.equal(isKnownStaticOnlyHost('my-app.run.app', 'https:'), false);
  assert.equal(isKnownStaticOnlyHost('', 'file:'), true);
});

test('synthesizeLocalFloorPlan handles descriptive workshop + office prompt and builds cleanly', () => {
  const prompt =
    'Design a workshop with an office. The office should have windows facing the lot, and the workshop should have 1 large 16\' garage door or 2 separate 9\'-wide garage doors. The walls should have plenty of cabinets for storage, and there should be a generic 6" wall separating the two rooms. The walls should be CMU brick with metal studs, and the roof should be corrugated metal sheets.';

  const spec = synthesizeLocalFloorPlan(prompt, 'Industrial', 1600);
  assert.equal(spec.exteriorWallAssembly?.preset, 'cmu-brick-metal-stud');
  assert.equal(spec.interiorWallAssembly?.thicknessIn, 6);
  assert.equal(spec.roofMaterial, 'corrugated-metal');
  assert.equal(spec.includeParkingLot, true);
  assert.ok(spec.rooms.some((r) => r.kind === 'workshop'));
  assert.ok(spec.rooms.some((r) => r.kind === 'office'));
  assert.ok(spec.doors.some((d) => d.kind === 'garage'));
  assert.ok(spec.furniture.filter((f) => f.kind === 'storage-cabinet').length >= 4);

  const built = buildModelFromAiFloorPlan(createSampleProject(), spec, {
    mode: 'replace',
    levelId: 'level-1',
  });
  assert.ok(built.stats.rooms >= 2);
  assert.ok(built.stats.walls >= 5);
  assert.ok(built.stats.garageDoors >= 1);
  assert.ok(built.stats.windows >= 2);
});

test('synthesizeLocalFloorPlan handles residential multi-bedroom prompt and builds cleanly', () => {
  const spec = synthesizeLocalFloorPlan(
    'Design a 3-bedroom, 2-bath modern home with an open living room, kitchen, attached garage, and office.',
    'Modern',
    2000
  );
  assert.ok(spec.rooms.length >= 6);
  assert.ok(spec.rooms.some((r) => r.kind === 'garage'));
  const built = buildModelFromAiFloorPlan(createSampleProject(), spec, {
    mode: 'replace',
    levelId: 'level-1',
  });
  assert.ok(built.stats.rooms >= 6);
  assert.ok(built.stats.doors >= 4);
});

test('synthesizeLocalCustomBim builds multi-part PBR assemblies for pergola, HVAC, desk, and generic briefs', () => {
  const model = createSampleProject();
  for (const prompt of [
    '12\'x10\' cedar shade pergola with steel base plates',
    'Commercial rooftop packaged HVAC unit with dual fans',
    '96" curved walnut reception desk with marble waterfall counter',
    'Outdoor stone and steel monument sign',
    'Custom architectural pavilion sculpture 8\'x6\'',
  ]) {
    const spec = synthesizeLocalCustomBim(prompt, 'auto');
    assert.ok(spec.parts.length >= 6, `Expected multi-part assembly for: ${prompt}`);
    const built = buildCustomBimEntity(model, spec, { levelId: 'level-1' });
    assert.ok(built.stats.partCount >= 6);
  }

  const pergola = synthesizeLocalCustomBim(
    "Modern cedar timber pergola (14' wide × 10' deep × 9' tall) with sturdy 6x6 cedar posts",
    'architecture'
  );
  const builtPergola = buildCustomBimEntity(model, pergola, { levelId: 'level-1' });
  assert.ok(builtPergola.stats.widthIn >= 160 && builtPergola.stats.widthIn <= 176);
  assert.ok(builtPergola.stats.depthIn >= 112 && builtPergola.stats.depthIn <= 128);
});
