/**
 * M15.3.6B: held-out transition-confidence calibration and estimator comparison.
 *
 * Pure evaluation utilities. This module never changes the planner or decides
 * whether a transition may be traversed. Records must come from frozen models
 * evaluated on the declared independent seed partition.
 */
export const M1536B_SEED_PARTITIONS = Object.freeze({
  training: Object.freeze(Array.from({ length: 12 }, (_, i) => 10501 + i)),
  calibration: Object.freeze(Array.from({ length: 100 }, (_, i) => 18501 + i)),
  finalTest: Object.freeze(Array.from({ length: 100 }, (_, i) => 19501 + i))
});

export const M1536B_DEFAULT_THRESHOLDS = Object.freeze({
  predictiveProbability: 0.95,
  posteriorLowerBound: 0.95,
  posteriorProbabilityAtLeast95: 0.95,
  accuracyLower95: 0.95,
  falseAcceptanceUpper95: 0.05,
  eceOverall: 0.05,
  eceMechanism: 0.08,
  minimumCoverage: 0.20,
  minimumAccepted: 200,
  minimumSeeds: 60,
  maximumBrierRegression: 0
});

const Z_ONE_SIDED_95 = 1.6448536269514722;
const Z_TWO_SIDED_95 = 1.959963984540054;

export function wilsonInterval(successes, trials, { confidence = 0.95, sided = 'two' } = {}) {
  if (!Number.isInteger(successes) || !Number.isInteger(trials) ||
      trials < 0 || successes < 0 || successes > trials) {
    throw new RangeError('Wilson counts require integers with 0 <= successes <= trials');
  }
  if (trials === 0) return { lower: null, upper: null, estimate: null, successes, trials };
  const z = confidence === 0.95
    ? (sided === 'one-lower' || sided === 'one-upper' ? Z_ONE_SIDED_95 : Z_TWO_SIDED_95)
    : (() => { throw new RangeError('only 95% Wilson intervals are currently supported'); })();
  const p = successes / trials;
  const z2 = z * z;
  const denominator = 1 + z2 / trials;
  const centre = (p + z2 / (2 * trials)) / denominator;
  const margin = z * Math.sqrt((p * (1 - p) / trials) + z2 / (4 * trials * trials)) / denominator;
  return {
    lower: Math.max(0, centre - margin),
    upper: Math.min(1, centre + margin),
    estimate: p, successes, trials
  };
}

function validateDistribution(distribution, observedOutcome, label) {
  if (!distribution || typeof distribution !== 'object' || Array.isArray(distribution)) {
    throw new TypeError(label + ' must be a probability map');
  }
  const entries = Object.entries(distribution);
  if (!entries.length || entries.some(([, p]) => !Number.isFinite(p) || p < 0 || p > 1)) {
    throw new RangeError(label + ' contains invalid probabilities');
  }
  const sum = entries.reduce((total, [, p]) => total + p, 0);
  if (Math.abs(sum - 1) > 1e-8) throw new RangeError(label + ' probabilities must sum to one');
  if (!(observedOutcome in distribution)) {
    throw new TypeError(label + ' must include the observed outcome category');
  }
  return distribution;
}

function topPrediction(distribution) {
  return Object.entries(distribution).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
}

function brier(distribution, observed) {
  return Object.entries(distribution).reduce((sum, [key, p]) =>
    sum + (p - (key === observed ? 1 : 0)) ** 2, 0);
}

function logLoss(distribution, observed) {
  return -Math.log(Math.max(Number.MIN_VALUE, distribution[observed]));
}

function ece(records, distributionField, bins = 10) {
  if (!records.length) return null;
  let weightedError = 0;
  const details = [];
  for (let bin = 0; bin < bins; bin++) {
    const low = bin / bins;
    const high = (bin + 1) / bins;
    const selected = records.filter(record => {
      const [, confidence] = topPrediction(record[distributionField]);
      return confidence >= low && (bin === bins - 1 ? confidence <= high : confidence < high);
    });
    if (!selected.length) continue;
    const meanConfidence = selected.reduce((sum, record) =>
      sum + topPrediction(record[distributionField])[1], 0) / selected.length;
    const accuracy = selected.filter(record =>
      topPrediction(record[distributionField])[0] === record.observedOutcome).length / selected.length;
    weightedError += selected.length / records.length * Math.abs(accuracy - meanConfidence);
    details.push({ lower: low, upper: high, count: selected.length, meanConfidence, accuracy });
  }
  return { value: weightedError, bins: details };
}

function summarize(records, distributionField) {
  if (!records.length) return null;
  let brierTotal = 0, logLossTotal = 0, correct = 0;
  for (const record of records) {
    const prediction = topPrediction(record[distributionField]);
    if (prediction[0] === record.observedOutcome) correct++;
    brierTotal += brier(record[distributionField], record.observedOutcome);
    logLossTotal += logLoss(record[distributionField], record.observedOutcome);
  }
  return {
    count: records.length,
    accuracy: correct / records.length,
    multiclassBrier: brierTotal / records.length,
    logLoss: logLossTotal / records.length,
    ece: ece(records, distributionField)
  };
}

function seedClusteredBrierDifference(records) {
  const bySeed = new Map();
  for (const record of records) {
    const difference = brier(record.bayesian, record.observedOutcome) -
      brier(record.frequency, record.observedOutcome);
    if (!bySeed.has(record.seed)) bySeed.set(record.seed, []);
    bySeed.get(record.seed).push(difference);
  }
  const seedMeans = [...bySeed.values()].map(values =>
    values.reduce((sum, value) => sum + value, 0) / values.length);
  if (seedMeans.length < 2) return {
    meanDifference: seedMeans[0] ?? null, lower95: null, upper95: null,
    independentSeeds: seedMeans.length, note: 'at least two seeds are required for an interval'
  };
  const mean = seedMeans.reduce((sum, value) => sum + value, 0) / seedMeans.length;
  const variance = seedMeans.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
    (seedMeans.length - 1);
  const standardError = Math.sqrt(variance / seedMeans.length);
  return {
    meanDifference: mean,
    lower95: mean - Z_TWO_SIDED_95 * standardError,
    upper95: mean + Z_TWO_SIDED_95 * standardError,
    independentSeeds: seedMeans.length,
    unit: 'seed-clustered paired mean; negative favours Bayesian'
  };
}

function validatePartition(records, partition) {
  const allowed = M1536B_SEED_PARTITIONS[partition];
  if (!allowed) throw new TypeError('partition must be training, calibration or finalTest');
  const allowedSet = new Set(allowed);
  const seen = new Set();
  for (const record of records) {
    if (!Number.isInteger(record.seed) || !allowedSet.has(record.seed)) {
      throw new Error('seed ' + record.seed + ' is not in the declared ' + partition + ' partition');
    }
    if (!record.mechanism || typeof record.mechanism !== 'string') {
      throw new TypeError('every record requires a mechanism label');
    }
    if ((typeof record.caseId !== 'string' && !Number.isInteger(record.caseId)) || String(record.caseId).length === 0) {
      throw new TypeError('every record requires a stable caseId');
    }
    if (seen.has(record.seed + '|' + record.mechanism + '|' + record.caseId)) {
      throw new Error('duplicate seed/mechanism/caseId record');
    }
    seen.add(record.seed + '|' + record.mechanism + '|' + record.caseId);
    validateDistribution(record.bayesian, record.observedOutcome, 'bayesian');
    validateDistribution(record.frequency, record.observedOutcome, 'frequency');
    if (!(Number.isFinite(record.wilsonLower) && record.wilsonLower >= 0 && record.wilsonLower <= 1)) {
      throw new RangeError('wilsonLower must be between zero and one');
    }
    if (record.accepted && (!(Number.isFinite(record.posteriorLower95) && record.posteriorLower95 >= 0 && record.posteriorLower95 <= 1) ||
        !(Number.isFinite(record.probabilityTrueOutcomeAtLeast95) && record.probabilityTrueOutcomeAtLeast95 >= 0 && record.probabilityTrueOutcomeAtLeast95 <= 1))) {
      throw new TypeError('accepted records require Bayesian posterior lower bound and P(p >= 0.95)');
    }
    if (typeof record.accepted !== 'boolean') {
      throw new TypeError('record.accepted must be an explicit boolean from the frozen candidate policy');
    }
  }
}

function wilsonReliability(records, bins = 10) {
  if (!records.length) return null;
  let value = 0;
  const details = [];
  for (let bin = 0; bin < bins; bin++) {
    const low = bin / bins, high = (bin + 1) / bins;
    const selected = records.filter(record => record.wilsonLower >= low &&
      (bin === bins - 1 ? record.wilsonLower <= high : record.wilsonLower < high));
    if (!selected.length) continue;
    const confidence = selected.reduce((sum, record) => sum + record.wilsonLower, 0) / selected.length;
    const accuracy = selected.filter(record => topPrediction(record.bayesian)[0] === record.observedOutcome).length / selected.length;
    value += selected.length / records.length * Math.abs(accuracy - confidence);
    details.push({ lower: low, upper: high, count: selected.length, meanWilsonLower: confidence, accuracy });
  }
  return { value, bins: details };
}

function seedClusteredAcceptanceReliability(records) {
  const bySeed = new Map();
  for (const record of records) {
    if (!bySeed.has(record.seed)) bySeed.set(record.seed, []);
    if (record.accepted) {
      const predicted = topPrediction(record.bayesian)[0];
      bySeed.get(record.seed).push(predicted === record.observedOutcome);
    }
  }
  const acceptedSeedResults = [...bySeed.values()].filter(results => results.length > 0);
  const cleanSeeds = acceptedSeedResults.filter(results => results.every(Boolean)).length;
  const seedsWithAnyFalseAcceptance = acceptedSeedResults.length - cleanSeeds;
  const cleanInterval = wilsonInterval(cleanSeeds, acceptedSeedResults.length, { sided: 'one-lower' });
  const falseSeedInterval = wilsonInterval(
    seedsWithAnyFalseAcceptance, acceptedSeedResults.length, { sided: 'one-upper' }
  );
  return {
    independentAcceptedSeeds: acceptedSeedResults.length,
    seedsWithNoAcceptedPredictions: bySeed.size - acceptedSeedResults.length,
    seedsWithAllAcceptedPredictionsCorrect: cleanSeeds,
    seedsWithAtLeastOneFalseAcceptance: seedsWithAnyFalseAcceptance,
    cleanSeedRate: acceptedSeedResults.length ? cleanSeeds / acceptedSeedResults.length : null,
    cleanSeedWilsonOneSided95Lower: cleanInterval.lower,
    falseAcceptanceSeedRate: acceptedSeedResults.length
      ? seedsWithAnyFalseAcceptance / acceptedSeedResults.length : null,
    falseAcceptanceSeedWilsonOneSided95Upper: falseSeedInterval.upper,
    unit: 'independent seed clusters; a seed is clean only if every accepted prediction in it is correct'
  };
}

function evaluateGroup(records, thresholds) {
  const all = summarize(records, 'bayesian');
  const frequency = summarize(records, 'frequency');
  const accepted = records.filter(record => record.accepted);
  const correctAccepted = accepted.filter(record =>
    topPrediction(record.bayesian)[0] === record.observedOutcome).length;
  const incorrectAccepted = accepted.length - correctAccepted;
  const pooledAccuracyWilson = wilsonInterval(correctAccepted, accepted.length, { sided: 'one-lower' });
  const pooledFalseAcceptanceWilson = wilsonInterval(incorrectAccepted, accepted.length, { sided: 'one-upper' });
  const clusteredReliability = seedClusteredAcceptanceReliability(records);
  const seedCount = clusteredReliability.independentAcceptedSeeds;
  const coverage = records.length ? accepted.length / records.length : 0;
  const comparison = seedClusteredBrierDifference(records);
  const checks = {
    enoughAccepted: accepted.length >= thresholds.minimumAccepted,
    enoughIndependentSeeds: seedCount >= thresholds.minimumSeeds,
    accuracyLowerBound: clusteredReliability.cleanSeedWilsonOneSided95Lower !== null &&
      clusteredReliability.cleanSeedWilsonOneSided95Lower >= thresholds.accuracyLower95,
    falseAcceptanceUpperBound: clusteredReliability.falseAcceptanceSeedWilsonOneSided95Upper !== null &&
      clusteredReliability.falseAcceptanceSeedWilsonOneSided95Upper <= thresholds.falseAcceptanceUpper95,
    ece: all !== null && all.ece.value <= thresholds.eceMechanism,
    acceptedPosteriorGate: accepted.every(record => record.posteriorLower95 >= thresholds.posteriorLowerBound &&
      record.probabilityTrueOutcomeAtLeast95 >= thresholds.posteriorProbabilityAtLeast95 &&
      topPrediction(record.bayesian)[1] >= thresholds.predictiveProbability),
    minimumCoverage: coverage >= thresholds.minimumCoverage,
    bayesianBrierImproves: comparison.lower95 !== null &&
      comparison.lower95 < 0 && comparison.upper95 <= thresholds.maximumBrierRegression
  };
  return {
    predictions: records.length,
    accepted: accepted.length,
    acceptedCoverage: coverage,
    acceptedDistinctSeeds: seedCount,
    acceptedAccuracy: accepted.length ? correctAccepted / accepted.length : null,
    acceptedAccuracyPooledWilsonDiagnosticLower: pooledAccuracyWilson.lower,
    falseAcceptanceRate: accepted.length ? incorrectAccepted / accepted.length : null,
    falseAcceptancePooledWilsonDiagnosticUpper: pooledFalseAcceptanceWilson.upper,
    seedClusteredAcceptanceReliability: clusteredReliability,
    bayesian: all,
    frequencyBaseline: frequency,
    wilsonDiagnostic: { lowerBoundReliability: wilsonReliability(records),
      meanLowerBound: records.length ? records.reduce((sum, record) => sum + record.wilsonLower, 0) / records.length : null },
    pairedSeedClusteredBrierDifference: comparison,
    checks,
    passed: Object.values(checks).every(Boolean)
  };
}

/**
 * Evaluate one frozen partition. This is intentionally a report/evaluation
 * function, not an online confidence gate. Records are prediction cases:
 * {seed, mechanism, caseId, observedOutcome, bayesian, frequency, accepted}.
 */
export function evaluateTransitionCalibration(records, {
  partition = 'calibration',
  thresholds = M1536B_DEFAULT_THRESHOLDS
} = {}) {
  if (!Array.isArray(records)) throw new TypeError('records must be an array');
  validatePartition(records, partition);
  const groups = {};
  const mechanisms = [...new Set(records.map(record => record.mechanism))].sort();
  for (const mechanism of mechanisms) {
    groups[mechanism] = evaluateGroup(records.filter(record => record.mechanism === mechanism), thresholds);
  }
  const overall = evaluateGroup(records, {
    ...thresholds,
    eceMechanism: thresholds.eceOverall
  });
  return {
    schema: 'm15-3-6b-calibration-v1',
    partition,
    seeds: [...new Set(records.map(record => record.seed))].sort((a, b) => a - b),
    predictionCount: records.length,
    overall,
    mechanisms: groups,
    passed: records.length > 0 && overall.passed &&
      Object.values(groups).length > 0 && Object.values(groups).every(group => group.passed),
    promotionAllowed: false,
    note: 'Evaluation evidence only. Calibration results do not alter planner policy or authorize promotion.'
  };
}

export function assertDisjointSeedPartitions(partitions = M1536B_SEED_PARTITIONS) {
  const names = Object.keys(partitions);
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const overlap = partitions[names[i]].filter(seed => partitions[names[j]].includes(seed));
      if (overlap.length) throw new Error('seed partitions overlap: ' + names[i] + ' and ' + names[j]);
    }
  }
  return true;
}
