import { CANDIDATE_CENTRES, INTERVENTIONS, response } from "./world.mjs";

const SIGMA = 0.15;
const GRID_STEP = 0.025;

function entropy(probabilities) {
  return -probabilities.reduce((sum, p) => sum + (p > 0 ? p * Math.log(p) : 0), 0);
}

function normalize(values) {
  const total = values.reduce((a, b) => a + b, 0);
  return values.map(value => value / total);
}

function likelihood(observed, expected) {
  const z = (observed - expected) / SIGMA;
  return Math.exp(-0.5 * z * z);
}

export class MechanismIdentifier {
  constructor() {
    this.posterior = CANDIDATE_CENTRES.map(() => 1 / CANDIDATE_CENTRES.length);
    this.observations = 0;
  }

  update(intervention, observed) {
    this.posterior = normalize(this.posterior.map((prior, i) =>
      prior * likelihood(observed, response(CANDIDATE_CENTRES[i], intervention))));
    this.observations++;
  }

  expectedInformationGain(intervention) {
    const priorEntropy = entropy(this.posterior);
    let expectedPosteriorEntropy = 0;
    for (let y = -0.5; y <= 4.5; y += GRID_STEP) {
      const likelihoods = CANDIDATE_CENTRES.map(c => likelihood(y, response(c, intervention)));
      const predictive = this.posterior.reduce((sum, p, i) => sum + p * likelihoods[i], 0);
      if (predictive < 1e-14) continue;
      const next = normalize(this.posterior.map((p, i) => p * likelihoods[i]));
      expectedPosteriorEntropy += predictive * entropy(next);
    }
    const normalizer = Array.from({ length: Math.round(5 / GRID_STEP) + 1 }, (_, i) => {
      const y = -0.5 + i * GRID_STEP;
      return this.posterior.reduce((sum, p, j) =>
        sum + p * likelihood(y, response(CANDIDATE_CENTRES[j], intervention)), 0);
    }).reduce((sum, value) => sum + value, 0);
    return priorEntropy - expectedPosteriorEntropy / Math.max(normalizer, 1e-12);
  }

  selectIntervention() {
    return INTERVENTIONS.reduce((best, action) =>
      this.expectedInformationGain(action) > this.expectedInformationGain(best) ? action : best,
    INTERVENTIONS[0]);
  }

  prediction() {
    return CANDIDATE_CENTRES[this.posterior.indexOf(Math.max(...this.posterior))];
  }

  confidence() {
    return Math.max(...this.posterior);
  }
}
