const entropy = probabilities => -probabilities.reduce((sum, p) => p > 0 ? sum + p * Math.log2(p) : sum, 0);
const sum = values => values.reduce((total, value) => total + value, 0);
const validDistribution = values => Array.isArray(values) && values.length > 0 && values.every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1) && Math.abs(sum(values) - 1) <= 1e-9;

/**
 * Computes expected information gain from a prior over hypotheses and a
 * likelihood matrix P(outcome | hypothesis). Proposes only; executes no action.
 */
export function selectInformativeProbe(candidates = []) {
  if (!Array.isArray(candidates)) throw new TypeError('candidates must be an array');
  const scored = candidates.map(candidate => {
    if (!candidate || typeof candidate.id !== 'string' || !candidate.id || !validDistribution(candidate.hypothesisPriors) || candidate.hypothesisPriors.length < 2 || !Array.isArray(candidate.outcomeLikelihoods) || candidate.outcomeLikelihoods.length !== candidate.hypothesisPriors.length) {
      throw new TypeError('each probe needs an id, at least two valid hypothesisPriors, and one likelihood row per hypothesis');
    }
    const outcomeCount = candidate.outcomeLikelihoods[0]?.length;
    if (!Number.isInteger(outcomeCount) || outcomeCount < 2) throw new TypeError('each probe needs at least two possible outcomes');
    for (const row of candidate.outcomeLikelihoods) {
      if (!validDistribution(row) || row.length !== outcomeCount) throw new RangeError('each hypothesis likelihood row must be a valid distribution with matching outcomes');
    }
    const priorEntropy = entropy(candidate.hypothesisPriors);
    const outcomeProbabilities = Array.from({ length: outcomeCount }, (_, outcome) =>
      candidate.hypothesisPriors.reduce((total, prior, hypothesis) => total + prior * candidate.outcomeLikelihoods[hypothesis][outcome], 0));
    const expectedPosteriorEntropy = outcomeProbabilities.reduce((total, probability, outcome) => {
      if (probability === 0) return total;
      const posterior = candidate.hypothesisPriors.map((prior, hypothesis) => prior * candidate.outcomeLikelihoods[hypothesis][outcome] / probability);
      return total + probability * entropy(posterior);
    }, 0);
    const informationGain = Math.max(0, priorEntropy - expectedPosteriorEntropy);
    return { id: candidate.id, priorEntropyBits: priorEntropy, expectedPosteriorEntropyBits: expectedPosteriorEntropy, expectedInformationGainBits: informationGain, outcomeProbabilities, rationale: candidate.rationale ?? 'Expected reduction in uncertainty over competing hypotheses' };
  });
  return scored.sort((a, b) => b.expectedInformationGainBits - a.expectedInformationGainBits || a.id.localeCompare(b.id))[0] ?? null;
}
