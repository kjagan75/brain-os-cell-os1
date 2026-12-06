const CANDIDATES = [-1, 0, 1];
const HYPOTHESES = Object.freeze([
  { id: "positive_slope", predict: (x) => x },
  { id: "negative_slope", predict: (x) => -x }
]);
function rng(seed) {
  let state = seed >>> 0;
  return () => ((state = (1664525 * state + 1013904223) >>> 0) / 4294967296);
}
function normal(random) {
  const u = Math.max(1e-12, random()), v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
export class HypothesisExperimentAgent {
  constructor() { this.scores = new Map(HYPOTHESES.map((h) => [h.id, 0])); this.trace = []; }
  predictCandidates() {
    return CANDIDATES.map((x) => ({
      x,
      predictions: HYPOTHESES.map((h) => ({ hypothesis: h.id, outcome: h.predict(x) }))
    }));
  }
  selectDiscriminatingExperiment() {
    const candidates = this.predictCandidates().map((candidate) => ({
      ...candidate,
      disagreement: Math.max(...candidate.predictions.map(p => p.outcome)) -
        Math.min(...candidate.predictions.map(p => p.outcome))
    })).sort((a,b) => b.disagreement-a.disagreement || Math.abs(b.x)-Math.abs(a.x));
    return candidates[0];
  }
  observe(experiment, outcome) {
    for (const h of HYPOTHESES) this.scores.set(h.id, this.scores.get(h.id) + (outcome-h.predict(experiment.x))**2);
    const ranked = [...this.scores.entries()].sort((a,b)=>a[1]-b[1]);
    const record = {
      candidatePredictions: this.predictCandidates(),
      selectedExperiment: experiment,
      predictionMadeBeforeObservation: true,
      observedOutcome: outcome,
      updatedHypothesisScores: Object.fromEntries(this.scores),
      preferredHypothesis: ranked[0][0]
    };
    this.trace.push(record);
    return record;
  }
}
export function runHypothesisEpisode({seed=24001, noiseStd=0.35}={}) {
  if (!Number.isInteger(seed)) throw new Error("seed must be an integer");
  if (!Number.isFinite(noiseStd) || noiseStd<=0 || noiseStd>1) throw new Error("noiseStd must be in (0, 1]");
  const random=rng(seed);
  // Balance the preregistered seed set: even seeds use H+, odd seeds use H-.
  // The learner is not given the seed or hidden model label.
  const hidden = seed % 2 === 0 ? HYPOTHESES[0] : HYPOTHESES[1];
  const agent=new HypothesisExperimentAgent();
  const experiment=agent.selectDiscriminatingExperiment();
  const outcome=hidden.predict(experiment.x)+noiseStd*normal(random);
  const trace=agent.observe(experiment,outcome);
  const randomX=CANDIDATES[Math.floor(random()*CANDIDATES.length)];
  const randomOutcome=hidden.predict(randomX)+noiseStd*normal(random);
  const randomScores=HYPOTHESES.map(h=>({id:h.id,score:(randomOutcome-h.predict(randomX))**2})).sort((a,b)=>a.score-b.score);
  const fixedX=0;
  const fixedOutcome=hidden.predict(fixedX)+noiseStd*normal(random);
  const fixedScores=HYPOTHESES.map(h=>({id:h.id,score:(fixedOutcome-h.predict(fixedX))**2})).sort((a,b)=>a.score-b.score);
  return {
    seed, noiseStd, hiddenHypothesis:hidden.id,
    selectedExperiment:experiment.x, disagreement:experiment.disagreement,
    learnedCorrect:trace.preferredHypothesis===hidden.id,
    randomExperiment:randomX, randomCorrect:randomScores[0].id===hidden.id,
    fixedExperiment:fixedX, fixedCorrect:fixedScores[0].id===hidden.id,
    trace
  };
}
