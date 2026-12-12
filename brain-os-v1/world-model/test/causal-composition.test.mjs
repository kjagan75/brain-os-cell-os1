import test from 'node:test';
import assert from 'node:assert/strict';
import { generateCausalTrainingStream, generateCausalCompositionStream, TRUE_ACTION_EFFECTS } from '../src/causal-composition-world.mjs';
import { OnlineLinearDynamics } from '../src/causal-composition-learner.mjs';
import { runCausalCompositionBenchmark } from '../src/causal-composition-benchmark.mjs';

test('training contains only no-op and isolated interventions',()=>{
  const rows=generateCausalTrainingStream({seed:4,steps:400});
  assert.equal(rows.length,400);
  for(const row of rows) assert.ok(row.u.filter(value=>value!==0).length<=1);
});
test('composition evaluation contains simultaneous actions unseen in training',()=>{
  for(const activeCount of [2,3]) {
    const rows=generateCausalCompositionStream({seed:9,steps:50,activeCount});
    assert.ok(rows.every(row=>row.u.filter(value=>value!==0).length===activeCount));
  }
});
test('online dynamics learner updates from experience without retaining observations',()=>{
  const rows=generateCausalTrainingStream({seed:7,steps:1000});
  const model=new OnlineLinearDynamics({stateSize:4,actionSize:3});
  for(const row of rows) model.learn(row);
  assert.equal(model.updates,1000);
  assert.equal(model.retainedObservationCount,0);
  assert.equal(model.parameterCount,32);
  assert.equal(model.actionEffects.length,TRUE_ACTION_EFFECTS.length);
});
test('five-seed causal composition smoke benchmark beats action-blind and shuffled controls',()=>{
  const result=runCausalCompositionBenchmark(5);
  assert.equal(result.perSeed.length,5);
  assert.ok(result.summary.pair.additive.mean < result.summary.pair.actionBlind.mean);
  assert.ok(result.summary.triple.additive.mean < result.summary.triple.actionBlind.mean);
  assert.ok(result.summary.pair.additive.mean < result.summary.pair.shuffled.mean);
  assert.ok(result.summary.triple.additive.mean < result.summary.triple.shuffled.mean);
  assert.equal(result.summary.parameterCount.mean,32);
  assert.ok(result.perSeed.every(seed=>seed.retainedRows===0));
});
