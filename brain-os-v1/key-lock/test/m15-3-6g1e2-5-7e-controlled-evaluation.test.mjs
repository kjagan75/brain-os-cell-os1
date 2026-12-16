import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESIGN, scoreObservationStream, m15ControlledGeneratorStream,
  M15_CONTROLLED_NUISANCE_FAMILIES, M15_CONTROLLED_RECALL_FLOORS
} from '../src/m15-3-6g1e2-5-2-nuisance-adaptive.mjs';

test('controlled generator adapter is deterministic and preserves the frozen stream contract', () => {
  const a=m15ControlledGeneratorStream(94001,'standard-forward','stationary','clean');
  const b=m15ControlledGeneratorStream(94001,'standard-forward','stationary','clean');
  assert.deepEqual(a,b);
  assert.equal(a.length,DESIGN.horizon);
  assert.ok(a.every(x=>x===null||['expected','degraded','hazard'].includes(x)));
});

test('generator adapter rejects detector-side access to unknown labels or nuisance inputs', () => {
  assert.throws(()=>m15ControlledGeneratorStream(94001,'standard-forward','not-a-regime','clean'),/unknown regime/);
  assert.throws(()=>m15ControlledGeneratorStream(94001,'standard-forward','stationary','compoundBlind'),/unknown nuisance/);
  assert.deepEqual(M15_CONTROLLED_NUISANCE_FAMILIES,['clean','autocorrelation','missingness','sensorNoise','classShift','drift']);
});

test('control detector scores are deterministic on the same supplied observation sequence', () => {
  const stream=m15ControlledGeneratorStream(95001,'conveyor-side','gradual','autocorrelation');
  const a=scoreObservationStream(stream,'adaptive-dirichlet','conveyor-side');
  const b=scoreObservationStream(stream,'adaptive-dirichlet','conveyor-side');
  assert.deepEqual(a,b);
  assert.equal(a.length,stream.length);
});

test('frozen event acceptance floors and calibration partitions remain unchanged', () => {
  assert.equal(DESIGN.calibrationSeeds.length,128);
  assert.equal(DESIGN.confirmationSeeds.length,64);
  assert.equal(DESIGN.blindSeeds.length,64);
  assert.equal(new Set([...DESIGN.calibrationSeeds,...DESIGN.confirmationSeeds,...DESIGN.blindSeeds]).size,256);
  assert.deepEqual(M15_CONTROLLED_RECALL_FLOORS,{
    'subtle-abrupt':.20,'moderate-abrupt':.35,gradual:.25,'delayed-state':.20,recurring:.20
  });
  assert.equal(DESIGN.reservedFinalTestRange[0],19501);
  assert.equal(DESIGN.reservedFinalTestRange[1],19600);
});
