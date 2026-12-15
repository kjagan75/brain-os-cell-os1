import test from 'node:test';
import assert from 'node:assert/strict';
import {
  M1536B_SEED_PARTITIONS, M1536B_DEFAULT_THRESHOLDS,
  wilsonInterval, evaluateTransitionCalibration, assertDisjointSeedPartitions
} from '../src/m15-3-6b-calibration.mjs';

function passingRecords() {
  const records = [];
  for (const seed of M1536B_SEED_PARTITIONS.calibration.slice(0, 60)) {
    for (const mechanism of ['ordinary-move', 'conveyor']) {
      for (let caseIndex = 0; caseIndex < 2; caseIndex++) {
        records.push({
          seed, mechanism, caseId: mechanism + '-' + caseIndex,
          observedOutcome: 'move',
          bayesian: { move: 0.99, blocked: 0.01 },
          frequency: { move: 0.8, blocked: 0.2 },
          wilsonLower: 0.90,
          accepted: true,
          posteriorLower95: 0.96,
          probabilityTrueOutcomeAtLeast95: 0.96
        });
      }
    }
  }
  return records;
}

const testThresholds = {
  ...M1536B_DEFAULT_THRESHOLDS,
  minimumAccepted: 100,
  minimumSeeds: 60,
  eceOverall: 0.05,
  eceMechanism: 0.08
};

test('M15.3.6B Wilson one-sided interval is conservative at small sample sizes', () => {
  const one = wilsonInterval(1, 1, { sided: 'one-lower' });
  assert.ok(Math.abs(one.lower - 0.269865948784054) < 1e-10);
  const none = wilsonInterval(0, 100, { sided: 'one-upper' });
  assert.ok(none.upper > 0 && none.upper < 0.03);
  assert.equal(wilsonInterval(0, 0).lower, null);
});

test('M15.3.6B seed partitions are fixed and disjoint', () => {
  assert.equal(M1536B_SEED_PARTITIONS.training.length, 12);
  assert.equal(M1536B_SEED_PARTITIONS.calibration.length, 100);
  assert.equal(M1536B_SEED_PARTITIONS.finalTest.length, 100);
  assertDisjointSeedPartitions();
  assert.throws(() => assertDisjointSeedPartitions({
    first: [1, 2], second: [2, 3]
  }), /overlap/);
});

test('M15.3.6B evaluates Bayesian, frequency and Wilson diagnostics on held-out records', () => {
  const report = evaluateTransitionCalibration(passingRecords(), {
    partition: 'calibration', thresholds: testThresholds
  });
  assert.equal(report.schema, 'm15-3-6b-calibration-v1');
  assert.equal(report.predictionCount, 240);
  assert.equal(report.overall.accepted, 240);
  assert.equal(report.overall.acceptedDistinctSeeds, 60);
  assert.equal(report.overall.bayesian.accuracy, 1);
  assert.ok(report.overall.bayesian.multiclassBrier < report.overall.frequencyBaseline.multiclassBrier);
  assert.ok(report.overall.wilsonDiagnostic.lowerBoundReliability.value > 0);
  assert.equal(report.passed, true);
  assert.equal(report.promotionAllowed, false);
});


test('M15.3.6B uses independent seed clusters for acceptance gates, not pooled transition counts', () => {
  const report = evaluateTransitionCalibration(passingRecords(), {
    partition: 'calibration', thresholds: testThresholds
  });
  const clustered = report.overall.seedClusteredAcceptanceReliability;
  assert.equal(clustered.independentAcceptedSeeds, 60);
  assert.equal(clustered.seedsWithAllAcceptedPredictionsCorrect, 60);
  assert.equal(clustered.seedsWithAtLeastOneFalseAcceptance, 0);
  assert.ok(clustered.cleanSeedWilsonOneSided95Lower < report.overall.acceptedAccuracyPooledWilsonDiagnosticLower);
  assert.ok(clustered.cleanSeedWilsonOneSided95Lower >= 0.95);
  assert.ok(clustered.falseAcceptanceSeedWilsonOneSided95Upper <= 0.05);
});

test('M15.3.6B reports calibration separately by mechanism', () => {
  const report = evaluateTransitionCalibration(passingRecords(), {
    partition: 'calibration', thresholds: testThresholds
  });
  assert.deepEqual(Object.keys(report.mechanisms), ['conveyor', 'ordinary-move']);
  assert.equal(report.mechanisms.conveyor.predictions, 120);
  assert.equal(report.mechanisms['ordinary-move'].acceptedDistinctSeeds, 60);
});

test('M15.3.6B rejects any calibration record drawn from training or final-test seeds', () => {
  const records = passingRecords();
  records[0].seed = M1536B_SEED_PARTITIONS.training[0];
  assert.throws(() => evaluateTransitionCalibration(records, {
    partition: 'calibration', thresholds: testThresholds
  }), /not in the declared calibration partition/);
});

test('M15.3.6B rejects malformed probability vectors and duplicate cases', () => {
  const malformed = passingRecords();
  malformed[0].bayesian = { move: 0.7, blocked: 0.2 };
  assert.throws(() => evaluateTransitionCalibration(malformed, {
    partition: 'calibration', thresholds: testThresholds
  }), /sum to one/);
  const duplicate = passingRecords();
  duplicate[1].caseId = duplicate[0].caseId;
  assert.throws(() => evaluateTransitionCalibration(duplicate, {
    partition: 'calibration', thresholds: testThresholds
  }), /duplicate/);
});

test('M15.3.6B does not accept a prediction without the declared posterior evidence gate', () => {
  const records = passingRecords();
  delete records[0].posteriorLower95;
  assert.throws(() => evaluateTransitionCalibration(records, {
    partition: 'calibration', thresholds: testThresholds
  }), /accepted records require Bayesian posterior/);
});

test('M15.3.6B fails closed when acceptance accuracy or posterior conditions fail', () => {
  const records = passingRecords();
  for (let i = 0; i < 30; i++) {
    records[i].observedOutcome = 'blocked';
    records[i].bayesian = { move: 0.99, blocked: 0.01 };
    records[i].frequency = { move: 0.8, blocked: 0.2 };
  }
  records[30].posteriorLower95 = 0.4;
  const report = evaluateTransitionCalibration(records, {
    partition: 'calibration', thresholds: testThresholds
  });
  assert.equal(report.passed, false);
  assert.equal(report.overall.checks.acceptedPosteriorGate, false);
  assert.equal(report.overall.checks.accuracyLowerBound, false);
});

test('M15.3.6B reports inconclusive for empty held-out data, never a pass', () => {
  const report = evaluateTransitionCalibration([], {
    partition: 'calibration', thresholds: testThresholds
  });
  assert.equal(report.passed, false);
  assert.equal(report.overall.predictions, 0);
});

test('M15.3.6B requires explicit acceptance decisions and Wilson diagnostics', () => {
  const records = passingRecords();
  delete records[0].accepted;
  assert.throws(() => evaluateTransitionCalibration(records, {
    partition: 'calibration', thresholds: testThresholds
  }), /explicit boolean/);
  const missingWilson = passingRecords();
  delete missingWilson[0].wilsonLower;
  assert.throws(() => evaluateTransitionCalibration(missingWilson, {
    partition: 'calibration', thresholds: testThresholds
  }), /wilsonLower/);
});
