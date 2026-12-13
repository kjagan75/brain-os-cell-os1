import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../src/rng.mjs";
import { WORLDS, CONDITIONS, observeEpisode } from "../src/world.mjs";
import { estimateObservationalAssociation, learnInterventionalEffect } from "../src/learner.mjs";
import { openEvidenceStore } from "../src/store.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runBenchmark } from "../src/benchmark.mjs";

test("simulator exposes only X/Y and keeps hidden causes out of observations",()=>{
  const rows=observeEpisode(makeRng(1),"LATENT_CONFOUNDING","observation",20,CONDITIONS[0]);
  assert.ok(rows.every(r=>Object.hasOwn(r,"x")&&Object.hasOwn(r,"y")));
  assert.ok(rows.every(r=>!Object.hasOwn(r,"u")&&!Object.hasOwn(r,"h")&&!Object.hasOwn(r,"world")));
});
test("all three hidden mechanism families are generated",()=>{
  assert.deepEqual(WORLDS,["DIRECT","LATENT_CONFOUNDING","HIDDEN_MEDIATION"]);
});
test("observation-only association is not treated as causal proof",()=>{
  const rows=observeEpisode(makeRng(7),"LATENT_CONFOUNDING","observation",1000,CONDITIONS[0]);
  const association=estimateObservationalAssociation(rows);
  assert.ok(Math.abs(association.estimate)>0.35);
});
test("randomised interventions distinguish confounding from causal effect",()=>{
  for(const world of WORLDS){
    const rows=observeEpisode(makeRng(9),world,"intervention",1200,CONDITIONS[0]);
    const result=learnInterventionalEffect(rows);
    if(world==="LATENT_CONFOUNDING") assert.equal(result.status,"no-causal-effect-detected");
    else { assert.equal(result.status,"causal-effect-supported"); assert.equal(result.pathway,"unresolved"); }
  }
});
test("insufficient evidence causes abstention",()=>{
  const rows=Array.from({length:12},(_,i)=>({requestedX:i%2?-1:1,y:i/10}));
  assert.equal(learnInterventionalEffect(rows).status,"undetermined");
});
test("SQLite evidence survives close and reopen",()=>{
  const dir=mkdtempSync(join(tmpdir(),"e2e10-test-"));
  const path=join(dir,"evidence.sqlite");
  const store=openEvidenceStore(path);
  store.save("k",{effect:0.8,status:"supported"}); store.close();
  const second=openEvidenceStore(path);
  assert.deepEqual(second.load("k"),{effect:0.8,status:"supported"}); second.close();
  rmSync(dir,{recursive:true,force:true});
});
test("paired-seed benchmark reports all gates and both missingness conditions",()=>{
  const result=runBenchmark();
  assert.equal(result.summary.cases,180);
  assert.ok(Object.hasOwn(result.summary.conditionBreakdown,"MCAR_15"));
  assert.ok(Object.hasOwn(result.summary.conditionBreakdown,"VALUE_DEPENDENT_15"));
  assert.ok(Object.values(result.gates).every(Boolean),JSON.stringify(result.gates));
});
