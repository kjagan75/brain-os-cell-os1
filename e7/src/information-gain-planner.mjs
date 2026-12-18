const EPSILON = 1e-9;

function validateDistribution(distribution, name) {
  if (!Array.isArray(distribution) || distribution.length < 1) {
    throw new TypeError(`${name} must be a non-empty probability distribution`);
  }
  const seen = new Set();
  let total = 0;
  for (const item of distribution) {
    if (!item || Object.keys(item).some(key => !["hypothesis", "probability"].includes(key)) || typeof item.hypothesis !== "string" || !item.hypothesis ||
      typeof item.probability !== "number" || !Number.isFinite(item.probability) ||
      item.probability < 0 || item.probability > 1 || seen.has(item.hypothesis)) {
      throw new TypeError(`${name} contains an invalid or duplicate hypothesis`);
    }
    seen.add(item.hypothesis);
    total += item.probability;
  }
  if (Math.abs(total - 1) > EPSILON) throw new RangeError(`${name} probabilities must sum to 1`);
}

function entropy(distribution) {
  return -distribution.reduce((sum, item) =>
    item.probability === 0 ? sum : sum + item.probability * Math.log2(item.probability), 0
  );
}

function scoreCandidate(candidate) {
  if (!candidate || Object.keys(candidate).some(key => !["id", "cost", "prior", "outcomes"].includes(key))) {
    throw new TypeError("candidate contains undeclared fields");
  }
  if (typeof candidate.id !== "string" || !candidate.id.trim()) {
    throw new TypeError("candidate id must be a non-empty string");
  }
  if (typeof candidate.cost !== "number" || !Number.isFinite(candidate.cost) || candidate.cost <= 0) {
    throw new RangeError("candidate cost must be a positive finite number");
  }
  validateDistribution(candidate.prior, `candidate ${candidate.id} prior`);
  if (!Array.isArray(candidate.outcomes) || candidate.outcomes.length < 1) {
    throw new TypeError(`candidate ${candidate.id} requires predicted outcomes`);
  }
  let outcomeTotal = 0;
  let expectedPosteriorEntropy = 0;
  const outcomeIds = new Set();
  const priorMass = new Map(candidate.prior.map(item => [item.hypothesis, item.probability]));
  const expectedMass = new Map(candidate.prior.map(item => [item.hypothesis, 0]));
  for (const outcome of candidate.outcomes) {
    if (!outcome || Object.keys(outcome).some(key => !["id", "probability", "posterior"].includes(key)) ||
      typeof outcome.id !== "string" || !outcome.id || outcomeIds.has(outcome.id) ||
      typeof outcome.probability !== "number" || !Number.isFinite(outcome.probability) ||
      outcome.probability < 0 || outcome.probability > 1) {
      throw new TypeError(`candidate ${candidate.id} contains an invalid outcome`);
    }
    outcomeIds.add(outcome.id);
    validateDistribution(outcome.posterior, `candidate ${candidate.id} posterior ${outcome.id}`);
    for (const item of outcome.posterior) {
      if (!priorMass.has(item.hypothesis)) throw new RangeError(`candidate ${candidate.id} posterior introduces an unmodelled hypothesis`);
      expectedMass.set(item.hypothesis, expectedMass.get(item.hypothesis) + outcome.probability * item.probability);
    }
    outcomeTotal += outcome.probability;
    expectedPosteriorEntropy += outcome.probability * entropy(outcome.posterior);
  }
  if (Math.abs(outcomeTotal - 1) > EPSILON) {
    throw new RangeError(`candidate ${candidate.id} outcome probabilities must sum to 1`);
  }
  for (const [hypothesis, probability] of priorMass) {
    if (Math.abs(expectedMass.get(hypothesis) - probability) > EPSILON) {
      throw new RangeError(`candidate ${candidate.id} posterior probabilities must average back to the prior`);
    }
  }
  const informationGain = entropy(candidate.prior) - expectedPosteriorEntropy;
  if (informationGain < -EPSILON) {
    throw new RangeError(`candidate ${candidate.id} has an inconsistent expected posterior`);
  }
  const gain = Math.max(0, informationGain);
  return {
    id: candidate.id,
    cost: candidate.cost,
    priorEntropy: entropy(candidate.prior),
    expectedPosteriorEntropy,
    informationGain: gain,
    informationGainPerCost: gain / candidate.cost
  };
}

/**
 * Rank declared observation requests using model-predicted expected entropy
 * reduction. The planner receives no environment state or evaluator labels.
 */
export function rankObservations(candidates) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new TypeError("candidates must be a non-empty array");
  }
  const ids = new Set();
  const ranked = candidates.map(candidate => {
    const score = scoreCandidate(candidate);
    if (ids.has(score.id)) throw new TypeError("candidate IDs must be unique");
    ids.add(score.id);
    return score;
  });
  return ranked.sort((a, b) =>
    b.informationGainPerCost - a.informationGainPerCost ||
    b.informationGain - a.informationGain ||
    a.id.localeCompare(b.id)
  );
}

export function chooseObservation(candidates) {
  const ranked = rankObservations(candidates);
  const best = ranked[0];
  if (best.informationGain <= EPSILON) {
    return { selected: null, reason: "no-positive-expected-information-gain", ranking: ranked };
  }
  return { selected: best.id, reason: "highest-expected-information-gain-per-cost", ranking: ranked };
}
