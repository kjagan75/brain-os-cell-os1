import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateClmV013Freeze, CLM_V013_CONFIRMATORY_INTERACTION_SEEDS,
  CLM_V013_CONFIRMATORY_NULL_SEEDS
} from '../src/clm-v013-confirmatory.mjs';

const commit = '0123456789abcdef0123456789abcdef01234567';
function calibrationFreeze() {
  const solver = { coefficientChangeTolerance: 1e-7, kktTolerance: 1e-7, maxIterations: 20000, zeroCoefficientEpsilon: 1e-10 };
  return {
    experiment: 'CLM v0.1.3 calibration-only configuration selection',
    protocol: { seeds: Array.from({ length: 20 }, (_, i) => 5101 + i), solver, trainingRowsPerSeed: 740, calibrationBlocksPerSeed: 5, rowsPerCalibrationBlock: 60 },
    freezeRecord: {
      protocolId: 'CLM-V0.1.3-FRESH-VALIDATION-PROTOCOL', sourceCommit: commit, solver,
      candidateA: { key: 'A:kappa=2', options: { kappa: 2 } },
      candidateB: { key: 'B:rho=0.75:alphaIndex=4', options: { rho: 0.75, alphaFraction: 0.1 } }
    },
    selection: {
      candidateA: { selected: { key: 'A:kappa=2', options: { kappa: 2 } } },
      candidateB: { selected: { key: 'B:rho=0.75:alphaIndex=4', options: { rho: 0.75, alphaFraction: 0.1 } } }
    }
  };
}

test('confirmatory partitions are the fresh v0.1.3 seed ranges', () => {
  assert.deepEqual(CLM_V013_CONFIRMATORY_INTERACTION_SEEDS, Array.from({ length: 20 }, (_, i) => 6001 + i));
  assert.deepEqual(CLM_V013_CONFIRMATORY_NULL_SEEDS, Array.from({ length: 20 }, (_, i) => 7001 + i));
  assert.ok(!CLM_V013_CONFIRMATORY_INTERACTION_SEEDS.some(seed => seed >= 3001 && seed <= 3020));
  assert.ok(!CLM_V013_CONFIRMATORY_NULL_SEEDS.some(seed => seed >= 4001 && seed <= 4020));
});

test('confirmatory accepts valid v0.1.3 freeze and pins solver tolerances', () => {
  const result = validateClmV013Freeze(calibrationFreeze(), commit);
  assert.deepEqual(result.candidateA, { kappa: 2 });
  assert.deepEqual(result.candidateB, { rho: 0.75, alphaFraction: 0.1 });
  assert.equal(result.calibrationSourceCommit, commit);
  assert.deepEqual(result.solver, { coefficientChangeTolerance: 1e-7, kktTolerance: 1e-7, maxIterations: 20000, zeroCoefficientEpsilon: 1e-10 });
  assert.match(result.calibrationFreezeHash, /^[0-9a-f]{64}$/);
});

test('confirmatory rejects wrong source commit, protocol and solver tolerance', () => {
  assert.throws(() => validateClmV013Freeze(calibrationFreeze(), 'ffffffffffffffffffffffffffffffffffffffff'), /does not match/);
  const wrongProtocol = calibrationFreeze(); wrongProtocol.freezeRecord.protocolId = 'wrong';
  assert.throws(() => validateClmV013Freeze(wrongProtocol), /protocol identifier/);
  const wrongSolver = calibrationFreeze(); wrongSolver.freezeRecord.solver.kktTolerance = 1e-5;
  assert.throws(() => validateClmV013Freeze(wrongSolver), /solver tolerances/);
  const malformed = calibrationFreeze(); malformed.selection.candidateB.selected.options.alphaFraction = 0.0001;
  assert.throws(() => validateClmV013Freeze(malformed), /Candidate B/);
  const wrongSeeds = calibrationFreeze(); wrongSeeds.protocol.seeds[0] = 2101;
  assert.throws(() => validateClmV013Freeze(wrongSeeds), /fresh seed partition/);
});
