import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateClmV012Freeze,
  CLM_V012_CONFIRMATORY_INTERACTION_SEEDS,
  CLM_V012_CONFIRMATORY_NULL_SEEDS
} from '../src/clm-v012-confirmatory.mjs';

const commit = '0123456789abcdef0123456789abcdef01234567';
function calibrationFreeze() {
  return {
    experiment: 'CLM v0.1.2 calibration-only configuration selection',
    protocol: { trainingRowsPerSeed: 740, calibrationBlocksPerSeed: 5, rowsPerCalibrationBlock: 60 },
    freezeRecord: {
      protocolId: 'CLM-V0.1.2-FROZEN-VALIDATION-PROTOCOL',
      sourceCommit: commit,
      candidateA: { key: 'A:kappa=2', options: { kappa: 2 } },
      candidateB: { key: 'B:rho=0.75:alphaIndex=4', options: { rho: 0.75, alphaFraction: 0.1 } }
    },
    selection: {
      candidateA: { selected: { key: 'A:kappa=2', options: { kappa: 2 } } },
      candidateB: { selected: { key: 'B:rho=0.75:alphaIndex=4', options: { rho: 0.75, alphaFraction: 0.1 } } }
    }
  };
}

test('confirmatory evaluator recognises exactly the frozen seed partitions without generating data', () => {
  assert.deepEqual(CLM_V012_CONFIRMATORY_INTERACTION_SEEDS, Array.from({ length: 20 }, (_, i) => 3001 + i));
  assert.deepEqual(CLM_V012_CONFIRMATORY_NULL_SEEDS, Array.from({ length: 20 }, (_, i) => 4001 + i));
});

test('confirmatory evaluator accepts a valid calibration freeze and returns immutable settings', () => {
  const freeze = calibrationFreeze();
  const result = validateClmV012Freeze(freeze, commit);
  assert.deepEqual(result.candidateA, { kappa: 2 });
  assert.deepEqual(result.candidateB, { rho: 0.75, alphaFraction: 0.1 });
  assert.equal(result.calibrationSourceCommit, commit);
  assert.match(result.calibrationFreezeHash, /^[0-9a-f]{64}$/);
});

test('confirmatory evaluator rejects missing source commit and mismatched expected commit', () => {
  const missing = calibrationFreeze();
  missing.freezeRecord.sourceCommit = null;
  assert.throws(() => validateClmV012Freeze(missing), /sourceCommit/);
  assert.throws(() => validateClmV012Freeze(calibrationFreeze(), 'ffffffffffffffffffffffffffffffffffffffff'), /does not match/);
});

test('confirmatory evaluator rejects malformed protocol and candidate settings', () => {
  const wrongProtocol = calibrationFreeze();
  wrongProtocol.protocol.rowsPerCalibrationBlock = 59;
  assert.throws(() => validateClmV012Freeze(wrongProtocol), /protocol metadata/);
  const wrongCandidate = calibrationFreeze();
  wrongCandidate.selection.candidateB.selected.options.alphaFraction = 0.0001;
  assert.throws(() => validateClmV012Freeze(wrongCandidate), /Candidate B/);
  const wrongVersion = calibrationFreeze();
  wrongVersion.freezeRecord.protocolId = 'other';
  assert.throws(() => validateClmV012Freeze(wrongVersion), /protocol identifier/);
});
