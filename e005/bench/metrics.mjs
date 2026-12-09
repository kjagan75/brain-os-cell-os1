export function scoreEpisode({ predictions, observations, evaluation, revisions = [] }) {
  if (!Array.isArray(predictions) || !Array.isArray(observations) || !Array.isArray(evaluation?.truth)) throw new Error("predictions, observations and evaluator truth are required");
  if (predictions.length !== observations.length || observations.length !== evaluation.truth.length) throw new Error("episode arrays must have equal lengths");
  if (predictions.some(value => !Number.isFinite(value) || value < 0 || value > 1)) throw new Error("predictions must be probabilities in [0, 1]");
  if (evaluation.truth.some(item => !Number.isFinite(item.probability) || item.probability < 0 || item.probability > 1)) throw new Error("evaluator truth probabilities must be in [0, 1]");

  let brierTotal = 0, expectedBrierTotal = 0, correct = 0, expectedCorrect = 0;
  let highConfidenceCount = 0, highConfidenceErrors = 0;
  const calibration = Array.from({ length: 10 }, (_, index) => ({ bin: index, count: 0, predictedTotal: 0, observedTotal: 0, expectedOutcomeTotal: 0 }));

  for (let i = 0; i < predictions.length; i += 1) {
    const p = predictions[i], observed = observations[i].value ? 1 : 0, truthP = evaluation.truth[i].probability;
    const predictedPositive = p >= 0.5, isCorrect = predictedPositive === (truthP >= 0.5);
    expectedCorrect += predictedPositive ? truthP : 1 - truthP;
    brierTotal += (p - observed) ** 2;
    expectedBrierTotal += truthP * (1 - p) ** 2 + (1 - truthP) * p ** 2;
    if (predictedPositive === observations[i].value) correct += 1;
    if (Math.max(p, 1 - p) >= 0.8) { highConfidenceCount += 1; if (!isCorrect) highConfidenceErrors += 1; }
    const bin = calibration[Math.min(9, Math.floor(p * 10))];
    bin.count += 1; bin.predictedTotal += p; bin.observedTotal += observed; bin.expectedOutcomeTotal += truthP;
  }

  const calibrationBins = calibration.filter(bin => bin.count > 0).map(bin => ({
    bin: bin.bin, count: bin.count, meanPredicted: bin.predictedTotal / bin.count,
    observedFrequency: bin.observedTotal / bin.count, expectedFrequency: bin.expectedOutcomeTotal / bin.count
  }));

  // Count revision-caused harm, not ordinary changes in adjacent prediction correctness.
  const revisionOutcomes = revisions.map(revision => {
    const truth = evaluation.truth[revision.index];
    if (!Number.isInteger(revision.index) || !truth || truth.context !== revision.context) throw new Error("revision index/context must align with evaluator truth");
    if (![revision.before, revision.after].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) throw new Error("revision before/after must be probabilities in [0, 1]");
    const expectedPositive = truth.probability >= 0.5;
    const beforeCorrect = (revision.before >= 0.5) === expectedPositive;
    const afterCorrect = (revision.after >= 0.5) === expectedPositive;
    return { beforeCorrect, afterCorrect, regression: beforeCorrect && !afterCorrect };
  });
  const falseRevisionCount = revisionOutcomes.filter(item => !item.afterCorrect).length;
  const regressionCount = revisionOutcomes.filter(item => item.regression).length;

  const changePoints = evaluation.changePoints ?? [];
  const detectedChanges = changePoints.map(changePoint => {
    const index = typeof changePoint === "number" ? changePoint : changePoint.index;
    const context = typeof changePoint === "number" ? undefined : changePoint.context;
    const revision = revisions.find(item => item.index >= index && (context === undefined || item.context === context)
      && evaluation.truth[item.index] && ((item.after >= 0.5) === (evaluation.truth[item.index].probability >= 0.5)));
    return revision ? { changePoint: index, detectionIndex: revision.index, delay: revision.index - index } : null;
  }).filter(Boolean);

  const auditFields = ["sourceId", "lineageId", "quality", "integrity", "observedAt"];
  const completeAuditRecords = observations.filter(observation => auditFields.every(field => observation[field] !== undefined && observation[field] !== null)).length;
  return {
    observations: observations.length, accuracy: correct / observations.length, expectedAccuracy: expectedCorrect / observations.length,
    brierScore: brierTotal / observations.length, expectedBrierScore: expectedBrierTotal / observations.length,
    expectedDecisionUtility: (2 * expectedCorrect / observations.length) - 1, calibrationBins,
    highConfidencePredictionCount: highConfidenceCount, highConfidenceErrorRate: highConfidenceCount === 0 ? null : highConfidenceErrors / highConfidenceCount,
    regressionCount, regressionOpportunities: revisions.length, regressionRate: revisions.length === 0 ? 0 : regressionCount / revisions.length,
    revisionCount: revisions.length, falseRevisionCount, falseRevisionRate: revisions.length === 0 ? 0 : falseRevisionCount / revisions.length,
    correctionPrecision: revisions.length === 0 ? null : (revisions.length - falseRevisionCount) / revisions.length,
    detectedChangeCount: detectedChanges.length, changePointCount: changePoints.length,
    correctionRecall: changePoints.length === 0 ? null : detectedChanges.length / changePoints.length,
    meanDetectionDelay: detectedChanges.length === 0 ? null : detectedChanges.reduce((sum, item) => sum + item.delay, 0) / detectedChanges.length,
    independentLineageCount: new Set(observations.map(item => item.lineageId).filter(Boolean)).size,
    auditCompletenessRate: observations.length === 0 ? 1 : completeAuditRecords / observations.length
  };
}
