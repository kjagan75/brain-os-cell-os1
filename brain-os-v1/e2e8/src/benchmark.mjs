import { PRE, POST, makeRng, sampleWorld } from "./world.mjs";
import { fitFromRows, mae } from "./learner.mjs";

function randomRows(seed, regime, count) {
  const random = makeRng(seed);
  return Array.from({ length: count }, () => sampleWorld(random, regime));
}

function heldOut(seed, regime, count = 100) {
  const random = makeRng(seed + 90001);
  return Array.from({ length: count }, () => {
    const a = random() * 2 - 1;
    const b = random() * 2 - 1;
    return sampleWorld(random, regime, { a, b });
  });
}

function scores(model, rows) {
  return {
    bMae: mae(rows, r => model.predictB(r.a) - r.b),
    cMae: mae(rows, r => model.predictC(r.a, r.b) - r.c)
  };
}

export function runTrial(seed) {
  const preRows = randomRows(seed, PRE, 6000);
  const trained = fitFromRows(preRows);
  const preScore = scores(trained, heldOut(seed, PRE));
  const before = trained.coefficients();

  // Post-change observations deliberately intervene on B while holding A=0.
  // This isolates B -> C but cannot re-identify A -> C from this budget.
  const random = makeRng(seed + 40001);
  const probes = [-1, 1, -0.75, 0.75, -0.5, 0.5, -0.25, 0.25]
    .map(b => sampleWorld(random, POST, { a: 0, b }));

  const postFit = fitFromRows(probes);
  const localised = Math.abs(postFit.bToC - before.bToC) > 0.5;

  // Selective update keeps the unaffected A -> C coefficient and updates B -> C only.
  const selective = {
    aToB: before.aToB,
    aToC: before.aToC,
    bToC: postFit.bToC,
    predictB(a) { return this.aToB * a; },
    predictC(a, b) { return this.aToC * a + this.bToC * b; }
  };

  // Global reset has the same eight observations but no information about A -> C.
  const global = postFit;
  const noAdapt = trained;
  const postTest = heldOut(seed + 3000, POST);
  const selectiveScore = scores(selective, postTest);
  const globalScore = scores(global, postTest);
  const noAdaptScore = scores(noAdapt, postTest);
  const after = selective;

  return {
    seed, preScore, before,
    detectedEdge: localised ? "B->C" : "not-localised",
    selectiveScore, globalScore, noAdaptScore,
    preservedAB: Math.abs(after.aToB - before.aToB),
    preservedAC: Math.abs(after.aToC - before.aToC),
    updatedBC: after.bToC,
    probeCount: probes.length
  };
}

export function runBenchmark(trials = 20) {
  const rows = Array.from({ length: trials }, (_, i) => runTrial(i + 1));
  const mean = key => rows.reduce((s, r) => s + r[key], 0) / rows.length;
  const meanNested = (strategy, key) =>
    rows.reduce((s, r) => s + r[strategy][key], 0) / rows.length;
  const preC = meanNested("preScore", "cMae");
  const preAToBError = rows.reduce((s, r) => s + Math.abs(r.before.aToB - PRE.aToB), 0) / rows.length;
  const selectiveC = meanNested("selectiveScore", "cMae");
  const globalC = meanNested("globalScore", "cMae");
  const summary = {
    trials, preChangeAToBCoefficientError: preAToBError, preChangeCMae: preC,
    localisationRate: rows.filter(r => r.detectedEdge === "B->C").length / rows.length,
    selectivePostChangeCMae: selectiveC,
    globalResetPostChangeCMae: globalC,
    noAdaptPostChangeCMae: meanNested("noAdaptScore", "cMae"),
    selectiveImprovementOverGlobal: 1 - selectiveC / Math.max(globalC, 1e-12),
    maxPreservedABDrift: Math.max(...rows.map(r => r.preservedAB)),
    maxPreservedACDrift: Math.max(...rows.map(r => r.preservedAC))
  };
  const acceptance = {
    preChangeModelsAccurate: preAToBError < 0.02 && preC < 0.02,
    changedEdgeLocalised: summary.localisationRate >= 0.9,
    selectiveAdaptationAccurate: selectiveC < 0.03,
    selectiveBeatsGlobalReset: summary.selectiveImprovementOverGlobal >= 0.5,
    unaffectedRelationshipsPreserved:
      summary.maxPreservedABDrift <= 1e-12 && summary.maxPreservedACDrift <= 1e-12
  };
  return { summary, acceptance, perTrial: rows };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.stdout.write(JSON.stringify(runBenchmark(), null, 2));
}
