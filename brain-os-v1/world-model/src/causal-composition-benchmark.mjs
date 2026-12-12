import { generateCausalTrainingStream, generateCausalCompositionStream, CAUSAL_STATE_SIZE, TRUE_ACTION_EFFECTS } from './causal-composition-world.mjs';
import { OnlineLinearDynamics } from './causal-composition-learner.mjs';

const mean = values => values.reduce((sum,value) => sum+value,0)/values.length;
function ci(values) {
  const m=mean(values), sd=Math.sqrt(values.reduce((sum,value)=>sum+(value-m)**2,0)/Math.max(1,values.length-1));
  return {mean:m,ci95:[m-1.96*sd/Math.sqrt(values.length),m+1.96*sd/Math.sqrt(values.length)],n:values.length};
}
function evaluate(model, rows, actionMap=u=>u) {
  let absolute=0,squared=0,count=0;
  for (const row of rows) {
    const prediction=model.predict(row.x,actionMap(row.u));
    for (let i=0;i<row.y.length;i++) {
      const error=prediction[i]-row.y[i];
      absolute+=Math.abs(error); squared+=error*error; count++;
    }
  }
  return {mae:absolute/count,rmse:Math.sqrt(squared/count),values:count};
}
function rotateActions(u) { return [u[1],u[2],u[0]]; }

export function runCausalCompositionBenchmark(seedCount=20) {
  const perSeed=[];
  for(let seed=1;seed<=seedCount;seed++) {
    const training=generateCausalTrainingStream({seed:seed*31+7,steps:1600});
    const pair=generateCausalCompositionStream({seed:seed*37+11,steps:300,activeCount:2});
    const triple=generateCausalCompositionStream({seed:seed*41+13,steps:300,activeCount:3});
    const additive=new OnlineLinearDynamics({stateSize:CAUSAL_STATE_SIZE,actionSize:3,rate:0.25});
    const actionBlind=new OnlineLinearDynamics({stateSize:CAUSAL_STATE_SIZE,actionSize:0,rate:0.25});
    const shuffled=new OnlineLinearDynamics({stateSize:CAUSAL_STATE_SIZE,actionSize:3,rate:0.25});
    for(const row of training) {
      additive.learn(row);
      actionBlind.learn({...row,u:[]});
      shuffled.learn({...row,u:rotateActions(row.u)});
    }
    const metrics={
      pair:{additive:evaluate(additive,pair),actionBlind:evaluate(actionBlind,pair),shuffled:evaluate(shuffled,pair)},
      triple:{additive:evaluate(additive,triple),actionBlind:evaluate(actionBlind,triple),shuffled:evaluate(shuffled,triple)}
    };
    const effectError=additive.actionEffects.flatMap((row,i)=>row.map((v,j)=>Math.abs(v-TRUE_ACTION_EFFECTS[i][j]))).reduce((a,b)=>a+b,0)/(CAUSAL_STATE_SIZE*3);
    perSeed.push({seed,trainingRows:training.length,metrics,effectMae:effectError,updates:additive.updates,parameters:additive.parameterCount,retainedRows:additive.retainedObservationCount,learnedEffects:additive.actionEffects});
  }
  const summary={};
  for(const combination of ['pair','triple']) {
    summary[combination]={};
    for(const model of ['additive','actionBlind','shuffled']) summary[combination][model]=ci(perSeed.map(seed=>seed.metrics[combination][model].mae));
  }
  summary.actionEffectMae=ci(perSeed.map(seed=>seed.effectMae));
  summary.parameterCount=ci(perSeed.map(seed=>seed.parameters));
  return {
    experiment:'online action-effect learning and zero-shot composition of previously isolated interventions',
    seeds:seedCount,trainingRows:1600,heldOutRowsPerCondition:300,
    trainingProtocol:'Randomized sequence of no-action and isolated single-action interventions. The learner receives only current state, applied action and next state. No simultaneous multi-action combinations occur during training.',
    evaluationProtocol:'Evaluate on fresh two-action and three-action combinations. Prediction is measured before any evaluation outcome is learned. Action-blind and action-channel-shuffled controls use the same training data and model family. The learner receives no true effect matrix or causal-link labels.',
    perSeed,summary,
    limitations:['The environment is deliberately additive and low-dimensional; this tests compositional action-effect learning, not general causal discovery.','The model class is supplied as a linear state/action predictor; it does not autonomously invent the factorization.','Actions are randomized interventions in a fully observed synthetic environment; real-world confounding and partial observability are not addressed.','No held-out evaluation observations are used for learning.']
  };
}
if(import.meta.url===`file://${process.argv[1]}`) console.log(JSON.stringify(runCausalCompositionBenchmark(Number(process.env.SEEDS||20)),null,2));
