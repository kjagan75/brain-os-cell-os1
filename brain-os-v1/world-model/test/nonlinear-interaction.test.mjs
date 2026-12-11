import test from 'node:test';
import assert from 'node:assert/strict';
import {generateCausalTrainingStream,CAUSAL_STATE_SIZE} from '../src/causal-composition-world.mjs';
import {OnlineLinearDynamics} from '../src/causal-composition-learner.mjs';
import {generateInteractionStream,generateSingleActionRetentionStream,INTERACTION_STRENGTH} from '../src/nonlinear-interaction-world.mjs';
import {InteractionResidualLearner} from '../src/interaction-residual-learner.mjs';
import {runNonlinearInteractionBenchmark} from '../src/nonlinear-interaction-benchmark.mjs';

test('nonlinear world adds an interaction only when actions 0 and 1 are jointly active',()=>{
 const rows=generateInteractionStream({seed:3,steps:80,activeActions:[0,1]});
 assert.ok(rows.every(r=>r.u[0]!==0&&r.u[1]!==0&&r.u[2]===0));
 const singles=generateSingleActionRetentionStream({seed:4,steps:80});
 assert.ok(singles.every(r=>r.u.filter(v=>v!==0).length<=1));
 assert.equal(INTERACTION_STRENGTH,0.11);
});
test('interaction learner freezes additive base and stores no observations',()=>{
 const base=new OnlineLinearDynamics({stateSize:CAUSAL_STATE_SIZE,actionSize:3});
 for(const row of generateCausalTrainingStream({seed:5,steps:1600}))base.learn(row);
 const before=JSON.stringify(base.weights);
 const learner=new InteractionResidualLearner({base});
 for(const row of generateInteractionStream({seed:6,steps:40,activeActions:[0,1]}))learner.learn(row);
 assert.equal(JSON.stringify(base.weights),before);
 assert.equal(learner.updates,40);
 assert.equal(learner.retainedObservationCount,0);
 assert.equal(learner.parameterCount,12);
});
test('interaction head learns the missing effect and beats frozen additive baseline',()=>{
 const result=runNonlinearInteractionBenchmark(5);
 assert.ok(result.summary[40].pairMae.mean < result.summary[40].additivePairMae.mean);
 assert.ok(Math.abs(result.summary[40].interactionCoefficient.mean-INTERACTION_STRENGTH)<0.04);
 assert.ok(result.summary[40].singleActionMae.mean < 0.02);
});
