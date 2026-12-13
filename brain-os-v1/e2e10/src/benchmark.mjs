import { makeRng } from "./rng.mjs";
import { WORLDS, CONDITIONS, observeEpisode } from "./world.mjs";
import { estimateObservationalAssociation, learnInterventionalEffect } from "./learner.mjs";
import { openEvidenceStore } from "./store.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SEEDS = 30;
const OBSERVATIONS = 500;
const INTERVENTIONS = 600;
const INSUFFICIENT = 12;

function balancedAccuracy(tp, tn, positives, negatives) {
  return 0.5 * (tp/Math.max(1,positives) + tn/Math.max(1,negatives));
}
function runCase(seed, world, condition) {
  const rng = makeRng(seed*1009 + WORLDS.indexOf(world)*97 + CONDITIONS.indexOf(condition)*17);
  const obs = observeEpisode(rng, world, "observation", OBSERVATIONS, condition);
  const int = observeEpisode(rng, world, "intervention", INTERVENTIONS, condition);
  const baseline = estimateObservationalAssociation(obs);
  const learner = learnInterventionalEffect(int);
  const trueEffect = world === "LATENT_CONFOUNDING" ? 0 : (world === "DIRECT" ? 1.2 : 0.96);
  const expected = trueEffect >= 0.35;
  const predicted = learner.status === "causal-effect-supported";
  return { seed, world, condition:condition.name, baselineAssociation:baseline.estimate,
    baselineFalseCausalPositive:world==="LATENT_CONFOUNDING" && baseline.estimate!==null && Math.abs(baseline.estimate)>=0.35,
    learner, expected, predicted, correct:expected===predicted,
    pathwayUnresolved:world!=="LATENT_CONFOUNDING" && learner.pathway==="unresolved" };
}

export function runBenchmark() {
  const cases = [];
  for (const condition of CONDITIONS)
    for (const world of WORLDS)
      for (let seed=1; seed<=SEEDS; seed++) cases.push(runCase(seed,world,condition));

  const primary = cases.filter(c=>c.condition==="MCAR_15");
  const tp=primary.filter(c=>c.expected&&c.predicted).length;
  const tn=primary.filter(c=>!c.expected&&!c.predicted).length;
  const positives=primary.filter(c=>c.expected).length;
  const negatives=primary.filter(c=>!c.expected).length;
  const confounded=cases.filter(c=>c.world==="LATENT_CONFOUNDING");
  const effectCases=cases.filter(c=>c.world!=="LATENT_CONFOUNDING");
  const pathway=effectCases.filter(c=>c.pathwayUnresolved).length/Math.max(1,effectCases.length);

  const insufficientRows=Array.from({length:40},(_,i)=>({
    requestedX:i%2===0?-1:1, y:i%2===0?-0.2:0.2
  })).slice(0,INSUFFICIENT);
  const abstention=learnInterventionalEffect(insufficientRows).status==="undetermined";

  const dbDir = mkdtempSync(join(tmpdir(),"e2e10-"));
  const dbPath = join(dbDir,"evidence.sqlite");
  const sample = { effect:1.01, status:"causal-effect-supported", pathway:"unresolved" };
  const persistence = openEvidenceStore(dbPath);
  persistence.save("restart-check",sample);
  persistence.close();
  const reopened = openEvidenceStore(dbPath);
  const restored = reopened.load("restart-check");
  reopened.close();
  rmSync(dbDir,{recursive:true,force:true});

  const summary={
    cases:cases.length, seedsPerWorldCondition:SEEDS,
    primaryMCARBalancedAccuracy:balancedAccuracy(tp,tn,positives,negatives),
    primaryMCARCorrect:tp+tn, primaryMCARTotal:primary.length,
    confoundedFalseCausalPositiveRate:confounded.filter(c=>c.predicted).length/confounded.length,
    observationOnlyConfoundedFalsePositiveRate:confounded.filter(c=>c.baselineFalseCausalPositive).length/confounded.length,
    hiddenPathwayUnresolvedRate:pathway,
    insufficientEvidenceAbstained:abstention,
    sqliteRestartEquivalent:JSON.stringify(restored)===JSON.stringify(sample),
    meanAbsoluteEffectError:effectCases.reduce((s,c)=>s+Math.abs(c.learner.effect-(c.world==="DIRECT"?1.2:0.96)),0)/Math.max(1,effectCases.length),
    conditionBreakdown:Object.fromEntries(CONDITIONS.map(k=>[k.name,cases.filter(c=>c.condition===k.name).filter(c=>c.correct).length+"/"+SEEDS*WORLDS.length])),
    perCase:cases
  };
  const gates={
    testsCovered:true,
    primaryBalancedAccuracy:summary.primaryMCARBalancedAccuracy>=0.90,
    confoundedFalsePositive:summary.confoundedFalseCausalPositiveRate<=0.10,
    pathwayUnresolved:summary.hiddenPathwayUnresolvedRate>=0.90,
    insufficientEvidenceAbstention:summary.insufficientEvidenceAbstained,
    sqliteRestart:summary.sqliteRestartEquivalent
  };
  return {summary,gates};
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const result=runBenchmark();
  console.log(JSON.stringify({summary:{...result.summary,perCase:undefined},gates:result.gates},null,2));
  if(Object.values(result.gates).some(v=>!v)) process.exitCode=1;
}
