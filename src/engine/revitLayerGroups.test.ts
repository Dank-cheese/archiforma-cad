import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultLayers } from './geometry';
import {
  getRevitCategoryLabel,
  getRevitLayerGroupId,
  groupLayersLikeRevit,
} from './revitLayerGroups';

test('groupLayersLikeRevit classifies all default layers into Revit discipline categories', () => {
  const layers = createDefaultLayers();
  const grouped = groupLayersLikeRevit(layers);

  const byId = new Map(grouped.map((g) => [g.group.id, g.layers.map((l) => l.id)]));

  assert.deepEqual(byId.get('architecture'), [
    'A-WALL',
    'A-DOOR',
    'A-GLAZ',
    'A-FLOR',
    'A-ROOF',
    'A-STRS',
    'A-FURN',
    'A-AREA',
  ]);
  assert.deepEqual(byId.get('structure'), [
    'S-FNDN',
    'S-COLS',
    'S-BEAM',
    'S-SLAB',
    'S-REBAR',
  ]);
  assert.deepEqual(byId.get('mep'), ['P-PIPE', 'E-POWR', 'M-HVAC']);
  assert.deepEqual(byId.get('site'), ['L-SITE-PARK', 'L-PLNT']);
  assert.deepEqual(byId.get('annotation'), ['S-GRID', 'A-ANNO', 'A-CAMR']);
  assert.deepEqual(byId.get('analytical'), ['S-ANLY']);
  assert.deepEqual(byId.get('general'), ['0']);

  const totalGrouped = grouped.reduce((acc, g) => acc + g.layers.length, 0);
  assert.equal(totalGrouped, layers.length);
});

test('getRevitLayerGroupId and labels handle custom user layers sensibly', () => {
  assert.equal(getRevitCategoryLabel({ id: 'A-WALL', name: 'A-WALL' }), 'Walls');
  assert.equal(getRevitCategoryLabel({ id: 'S-BEAM', name: 'S-BEAM' }), 'Structural Framing');
  assert.equal(getRevitCategoryLabel({ id: 'P-PIPE', name: 'P-PIPE' }), 'Plumbing & Piping');
  assert.equal(getRevitCategoryLabel({ id: 'E-POWR', name: 'E-POWR' }), 'Electrical & Lighting');
  assert.equal(getRevitCategoryLabel({ id: 'M-HVAC', name: 'M-HVAC' }), 'Mechanical & HVAC');
  assert.equal(getRevitCategoryLabel({ id: 'L-SITE-PARK', name: 'L-SITE-PARK' }), 'Parking & Paving');
  assert.equal(getRevitCategoryLabel({ id: 'L-PLNT', name: 'L-PLNT' }), 'Planting & Landscaping');
  assert.equal(getRevitLayerGroupId({ id: 'A-MILLWORK', name: 'A-MILLWORK' }), 'architecture');
  assert.equal(getRevitLayerGroupId({ id: 'S-TRUSS', name: 'S-TRUSS' }), 'structure');
  assert.equal(getRevitLayerGroupId({ id: 'P-SANITARY', name: 'P-SANITARY' }), 'mep');
  assert.equal(getRevitLayerGroupId({ id: 'E-LIGHTING', name: 'E-LIGHTING' }), 'mep');
  assert.equal(getRevitLayerGroupId({ id: 'M-DUCT-SUPPLY', name: 'M-DUCT-SUPPLY' }), 'mep');
  assert.equal(getRevitLayerGroupId({ id: 'L-PARKING-LOT', name: 'L-PARKING-LOT' }), 'site');
  assert.equal(getRevitLayerGroupId({ id: 'A-ANNO-CALLOUT', name: 'A-ANNO-CALLOUT' }), 'annotation');
  assert.equal(getRevitLayerGroupId({ id: 'S-ANLY-LOADS', name: 'S-ANLY-LOADS' }), 'analytical');
  assert.equal(getRevitLayerGroupId({ id: 'CUSTOM-SITE', name: 'CUSTOM-SITE' }), 'general');
});
