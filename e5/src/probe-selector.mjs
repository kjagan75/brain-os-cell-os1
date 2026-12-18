const entropy = probabilities => -probabilities.reduce((sum, p) => p > 0 ? sum + p * Math.log2(p) : sum, 0);

/**
 * Selects an information-seeking question from explicitly supplied competing
 * hypotheses. It returns a proposal only; it does not execute actions.
 */
export function selectInformativeProbe(candidates = []) {
  if (!Array.isArray(candidates)) throw new TypeError("candidates must be an array");
  const scored = candidates.map(candidate => {
    if (!candidate || typeof candidate.id !== "string" || !candidate.id ||
        !Array.isArray(candidate.outcomeProbabilities) || candidate.outcomeProbabilities.length < 2) {
      throw new TypeError("each probe needs an id and at least two outcome probabilities");
    }
    const probabilities = candidate.outcomeProbabilities;
    if (probabilities.some(value => typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1)) {
      throw new RangeError("outcome probabilities must be in [0, 1]");
    }
    const total = probabilities.reduce((a, b) => a + b, 0);
    if (Math.abs(total - 1) > 1e-9) throw new RangeError("outcome probabilities must sum to 1");
    return { id: candidate.id, expectedInformationGainBits: entropy(probabilities), rationale: candidate.rationale ?? "Reduce uncertainty between competing hypotheses" };
  });
  return scored.sort((a, b) => b.expectedInformationGainBits - a.expectedInformationGainBits || a.id.localeCompare(b.id))[0] ?? null;
}
