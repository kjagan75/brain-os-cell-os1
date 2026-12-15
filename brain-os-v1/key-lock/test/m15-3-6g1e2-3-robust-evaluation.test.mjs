import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROBUST_EVALUATION_CONTRACT,
  validateCandidate,
  evaluateCandidate,
  compareCandidatePair
} from '../src/m15-3-6g1e2-3-robust-evaluation.mjs';

function makeCandidate(id, overrides = () => ({})) {
  const strata = [];
  for (const context of ROBUST_EVALUATION_CONTRACT.contexts) {
    for (const regime of ROBUST_EVALUATION_CONTRACT.regimes) {
      const detection = regime === 'moderate-abrupt' ? 0.65 : 0.52;
      strata.push({
        context,
        regime,
        detection,
        detectionLower95: detection - 0.04,
        restrictedDelayUpper95: 48,
        stationaryFalseAlarmUpper95: 0.04,
        preShiftFalseAlarmUpper95: 0.03,
        nearThresholdFraction: 0.04,
        delayedStateEvidence: regime === 'delayed-state' ? 0.92 : 0.85,
        previousActionEvidence: 0.9,
        requiresPreviousActionEvidence: false,
        ...overrides(context, regime)
      });
    }
  }
  return { id, threshold: 5, strata };
}

test('prospective acceptance contract is explicit and versioned', () => {
  assert.equal(ROBUST_EVALUATION_CONTRACT.schema, 'm15.3.6g1e2-3-v1');
  assert.equal(ROBUST_EVALUATION_CONTRACT.contexts.length, 4);
  assert.equal(ROBUST_EVALUATION_CONTRACT.regimes.length, 5);
  assert.equal(ROBUST_EVALUATION_CONTRACT.maximumStationaryFalseAlarmUpper95, 0.05);
  assert.equal(ROBUST_EVALUATION_CONTRACT.maximumPreShiftFalseAlarmUpper95, 0.05);
  assert.equal(ROBUST_EVALUATION_CONTRACT.minimumShiftedRegimeGain, 0.05);
});

test('candidate with complete strata and confidence-bound metrics is eligible for human review only', () => {
  const candidate = makeCandidate('candidate-a');
  const result = evaluateCandidate(candidate);
  assert.equal(result.eligibleForHumanReview, true);
  assert.equal(result.automaticPromotion, false);
  assert.equal(result.missingStrata.length, 0);
  assert.equal(result.strata.length, 20);
  assert.ok(result.strata.every(x => x.passed));
});

test('missing context/regime evidence fails closed', () => {
  const candidate = makeCandidate('missing');
  candidate.strata.pop();
  const result = evaluateCandidate(candidate);
  assert.equal(result.eligibleForHumanReview, false);
  assert.ok(result.failures.some(x => x.reason === 'missing-required-stratum'));
  assert.equal(validateCandidate(candidate).missing.length, 1);
});

test('false-alarm confidence upper bounds, not point estimates, control acceptance', () => {
  const candidate = makeCandidate('fa-fail', (context, regime) => ({
    stationaryFalseAlarmUpper95: context === 'standard-forward' && regime === 'subtle-abrupt' ? 0.051 : 0.04
  }));
  const result = evaluateCandidate(candidate);
  assert.equal(result.eligibleForHumanReview, false);
  assert.ok(result.failures.some(x => x.reason === 'stationaryFalseAlarm'));
});

test('threshold proximity and delayed-state evidence are explicit hard gates', () => {
  const candidate = makeCandidate('fragile', (context, regime) => ({
    nearThresholdFraction: context === 'standard-forward' && regime === 'gradual' ? 0.11 : 0.04,
    delayedStateEvidence: regime === 'delayed-state' ? 0.79 : 0.9
  }));
  const result = evaluateCandidate(candidate);
  assert.equal(result.eligibleForHumanReview, false);
  assert.ok(result.failures.some(x => x.reason === 'thresholdStability'));
  assert.ok(result.failures.some(x => x.reason === 'delayedStateEvidence'));
});

test('previous-action evidence is required when the stratum declares action conditioning', () => {
  const candidate = makeCandidate('action-evidence', (context, regime) => ({
    requiresPreviousActionEvidence: context === 'conveyor-forward' && regime === 'delayed-state',
    previousActionEvidence: context === 'conveyor-forward' && regime === 'delayed-state' ? 0.72 : 0.9
  }));
  const result = evaluateCandidate(candidate);
  assert.equal(result.eligibleForHumanReview, false);
  assert.ok(result.failures.some(x => x.reason === 'previousActionEvidence'));
});

test('pairwise guard blocks a small shifted-regime gain that sacrifices a strong in-domain result', () => {
  const incumbent = makeCandidate('incumbent');
  const candidate = makeCandidate('candidate', (context, regime) => ({
    detection: regime === 'subtle-abrupt' ? 0.47 : regime === 'gradual' ? 0.58 : 0.52,
    detectionLower95: regime === 'subtle-abrupt' ? 0.43 : regime === 'gradual' ? 0.54 : 0.48,
    pairedDetectionGainLower95: regime === 'gradual' ? 0.02 : 0.01
  }));
  const result = compareCandidatePair({ incumbent, candidate });
  assert.equal(result.switchAllowed, false);
  assert.equal(result.reason, 'strong-in-domain-incumbent-protected');
  assert.ok(result.inDomainRegressions.length > 0);
  assert.equal(result.automaticPromotion, false);
});

test('pairwise guard allows a switch only when shifted gain is paired and confidence-supported', () => {
  const incumbent = makeCandidate('incumbent');
  const candidate = makeCandidate('candidate', (context, regime) => ({
    detection: regime === 'gradual' ? 0.61 : 0.52,
    detectionLower95: regime === 'gradual' ? 0.57 : 0.48,
    pairedDetectionGainLower95: regime === 'gradual' ? 0.06 : 0.01
  }));
  const result = compareCandidatePair({ incumbent, candidate });
  assert.equal(result.switchAllowed, true);
  assert.equal(result.candidatePassesAcceptance, true);
  assert.equal(result.automaticPromotion, false);
});

test('paired point gain and confidence bound must come from the same stratum', () => {
  const incumbent = makeCandidate('incumbent');
  const candidate = makeCandidate('candidate', (context, regime) => ({
    detection: regime === 'subtle-abrupt' ? 0.47 : regime === 'gradual' ? 0.61 : regime === 'delayed-state' ? 0.54 : 0.52,
    detectionLower95: regime === 'subtle-abrupt' ? 0.43 : regime === 'gradual' ? 0.57 : regime === 'delayed-state' ? 0.50 : 0.48,
    pairedDetectionGainLower95: regime === 'gradual' ? 0.01 : regime === 'delayed-state' ? 0.06 : 0.01
  }));
  const result = compareCandidatePair({ incumbent, candidate });
  assert.equal(result.switchAllowed, false);
  assert.equal(result.reason, 'strong-in-domain-incumbent-protected');
});

test('invalid metric ranges and duplicate strata are rejected', () => {
  const invalid = makeCandidate('invalid', () => ({ detection: 1.2 }));
  assert.throws(() => evaluateCandidate(invalid), /detection/);
  const duplicate = makeCandidate('duplicate');
  duplicate.strata.push({ ...duplicate.strata[0] });
  assert.throws(() => evaluateCandidate(duplicate), /duplicate stratum/);
});
