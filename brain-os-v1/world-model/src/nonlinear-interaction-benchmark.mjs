import {generateCausalTrainingStream,CAUSAL_STATE_SIZE} from './causal-composition-world.mjs';
import {OnlineLinearDynamics} from './causal-composition-learner.mjs';
import {generateInteractionStream,generateSingleActionRetentionStream,INTERACTION_STRENGTH} from './nonlinear-interaction-world.mjs';
import {InteractionResidualLearner} from './interaction-residual-learner.mjs';
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
function ci(a){const m=mean(a),sd=Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/Math.max(1,a.length-1));return{mean:m,ci95:[m-1.96*sd/Math.sqrt(a.length),m+1.96*sd/Math.sqrt(a.length)],n:a.length};}
function evaluate(model,rows){let sum=0,count=0;for(const r of rows){const p=model.predict(r.x,r.u);for(let i=0;i<r.y.length;i++){sum+=Math.abs(p[i]-r.y[i]);count++;}}return sum/count;}
export function runNonlinearInteractionBenchmark(seedCount=20){
 const all=[];
 for(let seed=1;seed<=seedCount;seed++){
  const train=generateCausalTrainingStream({seed:seed*53+5,steps:1600});
  const base=new OnlineLinearDynamics({stateSize:CAUSAL_STATE_SIZE,actionSize:3,rate:0.25});
  for(const row of train)base.learn(row);
  const learner=new InteractionResidualLearner({base,rate:0.45});
  const adaptation=generateInteractionStream({seed:seed*59+7,steps:40,activeActions:[0,1]});
  const evalPair=generateInteractionStream({seed:seed*61+9,steps:300,activeActions:[0,1]});
  const evalTriple=generateInteractionStream({seed:seed*67+11,steps:300,activeActions:[0,1,2]});
  const single=generateSingleActionRetentionStream({seed:seed*71+13,steps:300});
  const checkpoints={};
  for(let i=0;i<adaptation.length;i++){
    const row=adaptation[i];learner.learn(row);
    const n=i+1;
    if([5,10,20,40].includes(n)){
      checkpoints[n]={
        pairMae:evaluate(learner,evalPair),
        tripleMae:evaluate(learner,evalTriple),
        singleActionMae:evaluate(learner,single),
        additivePairMae:evaluate(base,evalPair),
        interactionCoefficient:learner.weights[2][0]
      };
    }
  }
  all.push({seed,checkpoints,updates:learner.updates,interactionParameters:learner.parameterCount,retainedRows:learner.retainedObservationCount,baseParameters:base.parameterCount,baseUpdates:base.updates});
 }
 const summary={};
 for(const n of [5,10,20,40]){
  summary[n]={};
  for(const key of ['pairMae','tripleMae','singleActionMae','additivePairMae','interactionCoefficient']){
   const values=all.map(s=>s.checkpoints[n][key]);summary[n][key]=ci(values);
  }
 }
 return{
  experiment:'online discovery and adaptation of an action-pair interaction after isolated-action pretraining',
  seeds:seedCount,trainingRows:1600,interactionAdaptationRows:40,evaluationRowsPerCondition:300,
  protocol:'Train a frozen additive predictor only on no-op and isolated single-action interventions. Then expose a separate three-pair interaction residual head to 40 outcomes involving actions 0 and 1 together. Predict held-out pair, triple and single-action streams without updating on evaluation data. Report prequential checkpoint metrics.',
  trueInteractionStrength:INTERACTION_STRENGTH,summary,perSeed:all,
  limitations:['The additive predictor and pairwise interaction feature family are supplied by the experiment design; the learner does not invent these representations.','Only one selected interaction is present, in a fully observed synthetic world.','This tests adaptation to a known class of nonlinear interaction, not general nonlinear causal discovery.','Held-out streams are evaluation-only; the 40 interaction observations are the only adaptation data.']
 };
}
if(import.meta.url===`file://${process.argv[1]}`)console.log(JSON.stringify(runNonlinearInteractionBenchmark(Number(process.env.SEEDS||20)),null,2));
