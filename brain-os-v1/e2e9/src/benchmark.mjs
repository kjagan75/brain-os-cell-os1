import { CANDIDATES, EDGES_PRE, EDGES_POST, makeRng, intervenePair } from "./world.mjs";
import { RelationshipDiscoverer, estimatePair } from "./discoverer.mjs";

function runDiscovery(seed, edges) {
  const random = makeRng(seed);
  const learner = new RelationshipDiscoverer(seed);
  let selected = 0;
  while (true) {
    const pair = learner.chooseNextPair();
    if (!pair) break;
    const estimate = estimatePair(random, (rng, source, target, value) =>
      intervenePair(rng, edges, source, target, value), pair, 8);
    learner.observePair(pair.key, estimate);
    selected++;
  }
  return { learner, selected };
}

function graphMetrics(estimated, truth) {
  const expected = new Set(Object.keys(truth));
  const actual = new Set(Object.keys(estimated));
  const tp = [...actual].filter(k => expected.has(k)).length;
  const precision = tp / Math.max(1, actual.size);
  const recall = tp / expected.size;
  const coefficientMae = [...expected].reduce((s, k) =>
    s + Math.abs(estimated[k] - truth[k]), 0) / expected.size;
  return { precision, recall, coefficientMae };
}

export function runTrial(seed) {
  const initial = runDiscovery(seed, EDGES_PRE);
  const initialGraph = initial.learner.graph();
  const initialMetrics = graphMetrics(initialGraph, EDGES_PRE);

  const random = makeRng(seed + 50000);
  const changed = new RelationshipDiscoverer(seed + 70000);
  // Re-probe the same 12 candidate pairs after the shift.
  for (const pair of CANDIDATES) {
    const estimate = estimatePair(random, (rng, source, target, value) =>
      intervenePair(rng, EDGES_POST, source, target, value), pair, 8);
    changed.observePair(pair.key, estimate);
  }

  const before = initial.learner.estimates;
  const after = { ...before };
  let changedEdge = null;
  for (const pair of CANDIDATES) {
    const delta = Math.abs(changed.estimates[pair.key] - before[pair.key]);
    if (delta > 0.25) changedEdge = pair.key;
  }
  if (changedEdge) after[changedEdge] = changed.estimates[changedEdge];
  const afterGraph = Object.fromEntries(Object.entries(after)
    .filter(([, coefficient]) => Math.abs(coefficient) >= 0.08));
  const postMetrics = graphMetrics(afterGraph, EDGES_POST);
  const unchangedDrift = Object.keys(EDGES_PRE)
    .filter(k => k !== "B->D")
    .map(k => Math.abs(after[k] - before[k]));
  return {
    seed, selectedPairs: initial.selected,
    initialMetrics, detectedChangedEdge: changedEdge,
    postCoefficientMae: postMetrics.coefficientMae,
    postPrecision: postMetrics.precision,
    postRecall: postMetrics.recall,
    maxUnchangedEdgeDrift: Math.max(...unchangedDrift)
  };
}

export function runBenchmark(trials = 20) {
  const perTrial = Array.from({ length: trials }, (_, i) => runTrial(i + 1));
  const mean = key => perTrial.reduce((s, r) => s + r[key], 0) / trials;
  const summary = {
    trials,
    meanInitialPrecision: perTrial.reduce((s, r) => s + r.initialMetrics.precision, 0) / trials,
    meanInitialRecall: perTrial.reduce((s, r) => s + r.initialMetrics.recall, 0) / trials,
    meanInitialCoefficientMae: perTrial.reduce((s, r) => s + r.initialMetrics.coefficientMae, 0) / trials,
    changedEdgeLocalisationRate: perTrial.filter(r => r.detectedChangedEdge === "B->D").length / trials,
    meanPostCoefficientMae: mean("postCoefficientMae"),
    meanPostPrecision: mean("postPrecision"),
    meanPostRecall: mean("postRecall"),
    maxUnchangedEdgeDrift: Math.max(...perTrial.map(r => r.maxUnchangedEdgeDrift)),
    allPairsTested: perTrial.every(r => r.selectedPairs === 12)
  };
  const acceptance = {
    initialGraphPrecision: summary.meanInitialPrecision >= 0.95,
    initialGraphRecall: summary.meanInitialRecall >= 0.95,
    initialCoefficientAccuracy: summary.meanInitialCoefficientMae < 0.03,
    changedEdgeLocalisation: summary.changedEdgeLocalisationRate >= 0.9,
    postChangeCoefficientAccuracy: summary.meanPostCoefficientMae < 0.03,
    unaffectedEdgesPreserved: summary.maxUnchangedEdgeDrift <= 1e-12,
    fullCandidateCoverage: summary.allPairsTested
  };
  return { summary, acceptance, perTrial };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.stdout.write(JSON.stringify(runBenchmark(), null, 2));
}
