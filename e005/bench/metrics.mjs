export function scoreEpisode({ predictions, observations, evaluation }) {
  if (!Array.isArray(predictions) || !Array.isArray(observations) || !Array.isArray(evaluation?.truth)) {
    throw new Error("predictions, observations and evaluator truth are required");
  }
  if (predictions.length !== observations.length || observations.length !== evaluation.truth.length) {
    throw new Error("episode arrays must have equal lengths");
  }
  if (predictions.some(value => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new Error("predictions must be probabilities in [0, 1]");
  }

  let brierTotal = 0;
  let expectedBrierTotal = 0;
  let correct = 0;
  for (let i = 0; i < predictions.length; i += 1) {
    const p = predictions[i], observed = observations[i].value ? 1 : 0;
    const truthP = evaluation.truth[i].probability;
    brierTotal += (p - observed) ** 2;
    expectedBrierTotal += truthP * (1 - p) ** 2 + (1 - truthP) * p ** 2;
    if ((p >= 0.5) === observations[i].value) correct += 1;
  }

  const changes = new Set(evaluation.changePoints ?? []);
  const revisions = arguments[0].revisions ?? [];
  const validRevisions = revisions.filter(revision => {
    const truth = evaluation.truth[revision.index];
    return truth && ((revision.after >= 0.5) === (truth.probability >= 0.5));
  });
  const falseRevisions = revisions.length - validRevisions.length;
  const correctionEvents = [...changes].filter(index => {
    const revision = revisions.find(item => item.index >= index);
    return revision && ((revision.after >= 0.5) === (evaluation.truth[index].probability >= 0.5));
  }).length;

  return {
    observations: observations.length,
    accuracy: correct / observations.length,
    brierScore: brierTotal / observations.length,
    expectedBrierScore: expectedBrierTotal / observations.length,
    revisionCount: revisions.length,
    falseRevisionCount: falseRevisions,
    falseRevisionRate: revisions.length === 0 ? 0 : falseRevisions / revisions.length,
    detectedChangeCount: correctionEvents,
    changePointCount: changes.size
  };
}
