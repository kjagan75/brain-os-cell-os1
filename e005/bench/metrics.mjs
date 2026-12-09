export function scoreEpisode({ predictions, observations, evaluation, revisions = [] }) {
  if (!Array.isArray(predictions) || !Array.isArray(observations) || !Array.isArray(evaluation?.truth)) {
    throw new Error("predictions, observations and evaluator truth are required");
  }
  if (predictions.length !== observations.length || observations.length !== evaluation.truth.length) {
    throw new Error("episode arrays must have equal lengths");
  }
  if (predictions.some(value => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new Error("predictions must be probabilities in [0, 1]");
  }
  if (evaluation.truth.some(item => !Number.isFinite(item.probability) || item.probability < 0 || item.probability > 1)) {
    throw new Error("evaluator truth probabilities must be in [0, 1]");
  }

  let brierTotal = 0;
  let expectedBrierTotal = 0;
  let correct = 0;
  let expectedCorrect = 0;
  let highConfidenceCount = 0;
  let highConfidenceErrors = 0;
  let regressionCount = 0;
  let regressionOpportunities = 0;
  const previousCorrectByContext = new Map();
  const calibration = Array.from({ length: 10 }, (_, index) => ({
    bin: index,
    count: 0,
    predictedTotal: 0,
    observedTotal: 0,
    expectedOutcomeTotal: 0
  }));

  for (let i = 0; i < predictions.length; i += 1) {
    const p = predictions[i];
    const observed = observations[i].value ? 1 : 0;
    const truthP = evaluation.truth[i].probability;
    const predictedPositive = p >= 0.5;
    const truthPositive = truthP >= 0.5;
    const isCorrect = predictedPositive === truthPositive;
    const expectedAccuracy = predictedPositive ? truthP : 1 - truthP;

    brierTotal += (p - observed) ** 2;
    expectedBrierTotal += truthP * (1 - p) ** 2 + (1 - truthP) * p ** 2;
    if ((predictedPositive) === observations[i].value) correct += 1;
    expectedCorrect += expectedAccuracy;

    const confidence = Math.max(p, 1 - p);
    if (confidence >= 0.8) {
      highConfidenceCount += 1;
      if (!isCorrect) highConfidenceErrors += 1;
    }

    const context = observations[i].context ?? "__default__";
    if (previousCorrectByContext.has(context)) {
      regressionOpportunities += 1;
      if (previousCorrectByContext.get(context) && !isCorrect) regressionCount += 1;
    }
    previousCorrectByContext.set(context, isCorrect);

    const binIndex = Math.min(9, Math.floor(p * 10));
    const bin = calibration[binIndex];
    bin.count += 1;
    bin.predictedTotal += p;
    bin.observedTotal += observed;
    bin.expectedOutcomeTotal += truthP;
  }

  const calibrationBins = calibration.filter(bin => bin.count > 0).map(bin => ({
    bin: bin.bin,
    count: bin.count,
    meanPredicted: bin.predictedTotal / bin.count,
    observedFrequency: bin.observedTotal / bin.count,
    expectedFrequency: bin.expectedOutcomeTotal / bin.count
  }));

  const changePoints = evaluation.changePoints ?? [];
  const validRevisions = revisions.filter(revision => {
    const truth = evaluation.truth[revision.index];
    return truth
      && truth.context === revision.context
      && ((revision.after >= 0.5) === (truth.probability >= 0.5));
  });
  const falseRevisionCount = revisions.length - validRevisions.length;
  const detectedChanges = changePoints.map(changePoint => {
    const index = typeof changePoint === "number" ? changePoint : changePoint.index;
    const context = typeof changePoint === "number" ? undefined : changePoint.context;
    const revision = revisions.find(item =>
      item.index >= index
      && (context === undefined || item.context === context)
      && evaluation.truth[item.index]
      && ((item.after >= 0.5) === (evaluation.truth[item.index].probability >= 0.5))
    );
    return revision ? { changePoint: index, detectionIndex: revision.index, delay: revision.index - index } : null;
  }).filter(Boolean);

  const auditFields = ["sourceId", "lineageId", "quality", "integrity", "observedAt"];
  const completeAuditRecords = observations.filter(observation =>
    auditFields.every(field => observation[field] !== undefined && observation[field] !== null)
  ).length;

  return {
    observations: observations.length,
    accuracy: correct / observations.length,
    expectedAccuracy: expectedCorrect / observations.length,
    brierScore: brierTotal / observations.length,
    expectedBrierScore: expectedBrierTotal / observations.length,
    expectedDecisionUtility: (2 * expectedCorrect / observations.length) - 1,
    calibrationBins,
    highConfidencePredictionCount: highConfidenceCount,
    highConfidenceErrorRate: highConfidenceCount === 0 ? null : highConfidenceErrors / highConfidenceCount,
    regressionCount,
    regressionRate: regressionOpportunities === 0 ? 0 : regressionCount / regressionOpportunities,
    revisionCount: revisions.length,
    falseRevisionCount,
    falseRevisionRate: revisions.length === 0 ? 0 : falseRevisionCount / revisions.length,
    correctionPrecision: revisions.length === 0 ? null : validRevisions.length / revisions.length,
    detectedChangeCount: detectedChanges.length,
    changePointCount: changePoints.length,
    correctionRecall: changePoints.length === 0 ? null : detectedChanges.length / changePoints.length,
    meanDetectionDelay: detectedChanges.length === 0
      ? null
      : detectedChanges.reduce((sum, item) => sum + item.delay, 0) / detectedChanges.length,
    independentLineageCount: new Set(observations.map(item => item.lineageId).filter(Boolean)).size,
    auditCompletenessRate: observations.length === 0 ? 1 : completeAuditRecords / observations.length
  };
}
