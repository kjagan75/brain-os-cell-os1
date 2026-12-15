export const ROBUST_EVALUATION_CONTRACT = Object.freeze({
  schema: 'm15.3.6g1e2-3-v1',
  contexts: Object.freeze([
    'standard-forward',
    'standard-side',
    'conveyor-forward',
    'conveyor-side'
  ]),
  regimes: Object.freeze([
    'subtle-abrupt',
    'moderate-abrupt',
    'gradual',
    'delayed-state',
    'recurring'
  ]),
  minimumDetectionLower95: Object.freeze({
    'subtle-abrupt': 0.20,
    'moderate-abrupt': 0.35,
    gradual: 0.25,
    'delayed-state': 0.20,
    recurring: 0.20
  }),
  maximumRestrictedDelayUpper95: 60,
  maximumStationaryFalseAlarmUpper95: 0.05,
  maximumPreShiftFalseAlarmUpper95: 0.05,
  maximumNearThresholdFraction: 0.10,
  minimumDelayedStateEvidence: 0.80,
  minimumPreviousActionEvidence: 0.80,
  inDomainRegressionTolerance: 0.03,
  minimumShiftedRegimeGain: 0.05
});

const finiteIn = (value, min, max) =>
  Number.isFinite(value) && value >= min && value <= max;

const keyOf = (context, regime) => `${context}|${regime}`;

function requireObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
}

function validateStratum(row, contract) {
  requireObject(row, 'stratum');
  if (!contract.contexts.includes(row.context)) {
    throw new RangeError(`unknown context: ${row.context}`);
  }
  if (!contract.regimes.includes(row.regime)) {
    throw new RangeError(`unknown regime: ${row.regime}`);
  }
  const required = [
    ['detection', 0, 1],
    ['detectionLower95', 0, 1],
    ['restrictedDelayUpper95', 0, Infinity],
    ['stationaryFalseAlarmUpper95', 0, 1],
    ['preShiftFalseAlarmUpper95', 0, 1],
    ['nearThresholdFraction', 0, 1],
    ['delayedStateEvidence', 0, 1],
    ['previousActionEvidence', 0, 1]
  ];
  for (const [field, min, max] of required) {
    if (!finiteIn(row[field], min, max)) {
      throw new TypeError(`${keyOf(row.context, row.regime)} requires finite ${field} in [${min}, ${max}]`);
    }
  }
  if (row.detectionLower95 > row.detection) {
    throw new RangeError(`${keyOf(row.context, row.regime)} detectionLower95 exceeds detection`);
  }
  if (row.requiresPreviousActionEvidence !== undefined &&
      typeof row.requiresPreviousActionEvidence !== 'boolean') {
    throw new TypeError('requiresPreviousActionEvidence must be boolean when supplied');
  }
  if (row.pairedDetectionGainLower95 !== undefined &&
      !finiteIn(row.pairedDetectionGainLower95, -1, 1)) {
    throw new TypeError('pairedDetectionGainLower95 must be finite in [-1, 1]');
  }
}

export function validateCandidate(candidate, contract = ROBUST_EVALUATION_CONTRACT) {
  requireObject(candidate, 'candidate');
  if (typeof candidate.id !== 'string' || !candidate.id.trim()) {
    throw new TypeError('candidate.id must be a non-empty string');
  }
  if (!Number.isFinite(candidate.threshold)) {
    throw new TypeError('candidate.threshold must be finite');
  }
  if (!Array.isArray(candidate.strata)) {
    throw new TypeError('candidate.strata must be an array');
  }

  const byKey = new Map();
  for (const row of candidate.strata) {
    validateStratum(row, contract);
    const key = keyOf(row.context, row.regime);
    if (byKey.has(key)) throw new Error(`duplicate stratum: ${key}`);
    byKey.set(key, row);
  }
  const missing = [];
  for (const context of contract.contexts) {
    for (const regime of contract.regimes) {
      const key = keyOf(context, regime);
      if (!byKey.has(key)) missing.push(key);
    }
  }
  return { byKey, missing };
}

export function evaluateCandidate(candidate, contract = ROBUST_EVALUATION_CONTRACT) {
  const { byKey, missing } = validateCandidate(candidate, contract);
  const failures = missing.map(key => ({ key, reason: 'missing-required-stratum' }));
  const strata = [];

  for (const context of contract.contexts) {
    for (const regime of contract.regimes) {
      const key = keyOf(context, regime);
      const row = byKey.get(key);
      if (!row) continue;
      const checks = {
        detection: row.detectionLower95 >= contract.minimumDetectionLower95[regime],
        restrictedDelay: row.restrictedDelayUpper95 <= contract.maximumRestrictedDelayUpper95,
        stationaryFalseAlarm: row.stationaryFalseAlarmUpper95 <= contract.maximumStationaryFalseAlarmUpper95,
        preShiftFalseAlarm: row.preShiftFalseAlarmUpper95 <= contract.maximumPreShiftFalseAlarmUpper95,
        thresholdStability: row.nearThresholdFraction <= contract.maximumNearThresholdFraction,
        delayedStateEvidence: regime !== 'delayed-state' ||
          row.delayedStateEvidence >= contract.minimumDelayedStateEvidence,
        previousActionEvidence: !row.requiresPreviousActionEvidence ||
          row.previousActionEvidence >= contract.minimumPreviousActionEvidence
      };
      for (const [gate, passed] of Object.entries(checks)) {
        if (!passed) failures.push({ key, reason: gate, observed: gate === 'detection'
          ? row.detectionLower95
          : gate === 'restrictedDelay'
            ? row.restrictedDelayUpper95
            : gate === 'stationaryFalseAlarm'
              ? row.stationaryFalseAlarmUpper95
              : gate === 'preShiftFalseAlarm'
                ? row.preShiftFalseAlarmUpper95
                : gate === 'thresholdStability'
                  ? row.nearThresholdFraction
                  : gate === 'delayedStateEvidence'
                    ? row.delayedStateEvidence
                    : row.previousActionEvidence });
      }
      strata.push({
        key,
        context,
        regime,
        checks,
        thresholdProximity: {
          nearThresholdFraction: row.nearThresholdFraction,
          maximumAllowed: contract.maximumNearThresholdFraction
        },
        delayedStateEvidence: {
          support: row.delayedStateEvidence,
          required: regime === 'delayed-state',
          minimum: contract.minimumDelayedStateEvidence
        },
        previousActionEvidence: {
          support: row.previousActionEvidence,
          required: row.requiresPreviousActionEvidence === true,
          minimum: contract.minimumPreviousActionEvidence
        },
        passed: Object.values(checks).every(Boolean)
      });
    }
  }

  return {
    schema: contract.schema,
    candidateId: candidate.id,
    threshold: candidate.threshold,
    eligibleForHumanReview: missing.length === 0 && failures.length === 0,
    automaticPromotion: false,
    missingStrata: missing,
    failures,
    strata
  };
}

export function compareCandidatePair({
  incumbent,
  candidate,
  inDomainRegimes = ['subtle-abrupt', 'moderate-abrupt'],
  shiftedRegimes = ['gradual', 'delayed-state', 'recurring'],
  contract = ROBUST_EVALUATION_CONTRACT
}) {
  const incumbentIndex = validateCandidate(incumbent, contract).byKey;
  const candidateIndex = validateCandidate(candidate, contract).byKey;
  const candidateGate = evaluateCandidate(candidate, contract);
  const inDomainRegressions = [];
  const shiftedGains = [];

  for (const context of contract.contexts) {
    for (const regime of inDomainRegimes) {
      const key = keyOf(context, regime);
      const base = incumbentIndex.get(key);
      const next = candidateIndex.get(key);
      if (!base || !next) continue;
      const incumbentIsStrong = base.detectionLower95 >= contract.minimumDetectionLower95[regime];
      const loss = base.detection - next.detection;
      if (incumbentIsStrong && loss > contract.inDomainRegressionTolerance) {
        inDomainRegressions.push({ key, incumbentDetection: base.detection, candidateDetection: next.detection, loss });
      }
    }
    for (const regime of shiftedRegimes) {
      const key = keyOf(context, regime);
      const base = incumbentIndex.get(key);
      const next = candidateIndex.get(key);
      if (!base || !next) continue;
      const gain = next.detection - base.detection;
      const lower95 = next.pairedDetectionGainLower95;
      shiftedGains.push({ key, gain, lower95: Number.isFinite(lower95) ? lower95 : null });
    }
  }

  const minimumPointGain = shiftedGains.length
    ? Math.max(...shiftedGains.map(x => x.gain))
    : -Infinity;
  const minimumSupportedGain = shiftedGains
    .map(x => x.lower95)
    .filter(Number.isFinite)
    .reduce((max, value) => Math.max(max, value), -Infinity);
  const hasRegression = inDomainRegressions.length > 0;
  // Point gain and its paired lower confidence bound must belong to the same stratum.
  const shiftedGainJustifiesRegression = shiftedGains.some(x =>
    x.gain >= contract.minimumShiftedRegimeGain &&
    Number.isFinite(x.lower95) &&
    x.lower95 >= contract.minimumShiftedRegimeGain
  );
  const switchAllowed = candidateGate.eligibleForHumanReview &&
    (!hasRegression || shiftedGainJustifiesRegression);

  return {
    schema: contract.schema,
    incumbentId: incumbent.id,
    candidateId: candidate.id,
    inDomainRegressions,
    shiftedGains,
    minimumObservedShiftedGain: Number.isFinite(minimumPointGain) ? minimumPointGain : null,
    minimumSupportedShiftedGain: Number.isFinite(minimumSupportedGain) ? minimumSupportedGain : null,
    candidatePassesAcceptance: candidateGate.eligibleForHumanReview,
    switchAllowed,
    automaticPromotion: false,
    reason: !candidateGate.eligibleForHumanReview
      ? 'candidate-fails-prospective-acceptance-contract'
      : hasRegression && !shiftedGainJustifiesRegression
        ? 'strong-in-domain-incumbent-protected'
        : 'pairwise-guard-passed-candidate-still-requires-human-review'
  };
}
