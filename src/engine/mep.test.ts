import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMepRunEntity,
  DEFAULT_MEP_TOOL,
  formatMepRunTag,
  getSystemsForDiscipline,
  isMepDeviceTool,
  isMepPathTool,
  isMepTool,
  mepDeviceBlocksForDiscipline,
  mepLayerForDiscipline,
  mepRunTotalLength,
} from './mep';
import { createLibraryBlocks } from './componentLibrary';

test('MEP tool guards and discipline layer routing', () => {
  assert.equal(isMepTool('pipe'), true);
  assert.equal(isMepTool('conduit'), true);
  assert.equal(isMepTool('duct'), true);
  assert.equal(isMepTool('plumbingfixture'), true);
  assert.equal(isMepTool('electricaldevice'), true);
  assert.equal(isMepTool('hvacunit'), true);
  assert.equal(isMepTool('wall'), false);

  assert.equal(isMepPathTool('pipe'), true);
  assert.equal(isMepPathTool('hvacunit'), false);
  assert.equal(isMepDeviceTool('electricaldevice'), true);
  assert.equal(isMepDeviceTool('duct'), false);

  assert.equal(mepLayerForDiscipline('plumbing'), 'P-PIPE');
  assert.equal(mepLayerForDiscipline('electrical'), 'E-POWR');
  assert.equal(mepLayerForDiscipline('hvac'), 'M-HVAC');
});

test('createMepRunEntity builds properly layered runs and computes total length', () => {
  const path = [
    { x: 0, y: 0 },
    { x: 120, y: 0 },
    { x: 120, y: 60 },
  ];
  const pipe = createMepRunEntity('pipe', path, 'level-1', {
    ...DEFAULT_MEP_TOOL,
    pipeSystem: 'hot-water',
    pipeDiameter: 2,
    pipeElevation: 18,
  }, 'pipe-1');

  assert.equal(pipe.type, 'meprun');
  assert.equal(pipe.layer, 'P-PIPE');
  assert.equal(pipe.discipline, 'plumbing');
  assert.equal(pipe.systemType, 'hot-water');
  assert.equal(pipe.shape, 'round');
  assert.equal(pipe.label, 'HW Ø2"');
  assert.equal(mepRunTotalLength(pipe), 180);

  const duct = createMepRunEntity('duct', path, 'level-2', {
    ...DEFAULT_MEP_TOOL,
    ductSystem: 'supply-air',
    ductShape: 'rectangular',
    ductWidth: 16,
    ductHeight: 10,
    ductElevation: 96,
  }, 'duct-1');

  assert.equal(duct.layer, 'M-HVAC');
  assert.equal(duct.shape, 'rectangular');
  assert.equal(duct.height, 10);
  assert.equal(duct.label, 'SA 16×10"');

  const conduit = createMepRunEntity('conduit', path, 'level-1', DEFAULT_MEP_TOOL, 'cond-1');
  assert.equal(conduit.layer, 'E-POWR');
  assert.equal(conduit.discipline, 'electrical');
  assert.equal(formatMepRunTag('power', 'round', 1), 'PWR Ø1"');
});

test('MEP systems catalog and equipment blocks cover plumbing, electrical, and HVAC', () => {
  assert.equal(getSystemsForDiscipline('plumbing').length, 4);
  assert.equal(getSystemsForDiscipline('electrical').length, 3);
  assert.equal(getSystemsForDiscipline('hvac').length, 3);

  const libBlocks = createLibraryBlocks();
  assert.ok(mepDeviceBlocksForDiscipline(libBlocks, 'plumbing').length >= 3);
  assert.ok(mepDeviceBlocksForDiscipline(libBlocks, 'electrical').length >= 4);
  assert.ok(mepDeviceBlocksForDiscipline(libBlocks, 'hvac').length >= 5);
});
