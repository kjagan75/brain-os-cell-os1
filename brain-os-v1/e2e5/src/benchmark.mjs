import {CausalLearner} from "./learner.mjs";
import {createCausalWorld,EXPERIMENT_ACTIONS,RANDOM_ACTIONS,makeRandom} from "./world.mjs";
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const rmse=(a,b)=>Math.sqrt(a.reduce((s,v,i)=>s+(v-b[i])**2,0)/a.length);
function runSeed(seed){const world=createCausalWorld({seed}),learner=new CausalLearner(),rw=createCausalWorld({seed:seed+10000}),rl=new CausalLearner(),rng=makeRandom(seed+20000);
for(let i=0;i<600;i++){learner.observe(world.step(learner.chooseExperiment()));rl.observe(rw.step(RANDOM_ACTIONS[Math.floor(rng()*9)]));}
const target=[.62,.24,-.16,.58],c=learner.causalLinks,rc=rl.causalLinks;
const activeError=rmse([c.xToX,c.yToX,c.xToY,c.yToY],target),randomError=rmse([rc.xToX,rc.yToX,rc.xToY,rc.yToY],target);
const counts=EXPERIMENT_ACTIONS.slice(0,4).map(a=>learner.actionCounts.get(a.join(","))||0);
const tw=createCausalWorld({seed:seed+30000,mechanism:"B"}),warm=learner.clone(),cold=new CausalLearner(),adapt=[];
for(let i=0;i<60;i++)adapt.push(tw.step(EXPERIMENT_ACTIONS[Math.floor(rng()*4)]));
for(const row of adapt){warm.observe(row);cold.observe(row);}
const hw=createCausalWorld({seed:seed+40000,mechanism:"B"}),held=[];for(let i=0;i<200;i++)held.push(hw.step(EXPERIMENT_ACTIONS[Math.floor(rng()*4)]));
const warmMae=mean(held.map(r=>rmse(warm.predict(r.x,r.action),r.y))),coldMae=mean(held.map(r=>rmse(cold.predict(r.x,r.action),r.y)));
return{seed,activeCausalCoefficientRmse:activeError,randomCausalCoefficientRmse:randomError,interventionCounts:counts,minimumInterventionCount:Math.min(...counts),transferWarmMae:warmMae,transferColdMae:coldMae,learnedLinks:c};}
export function runE2E5Benchmark(n=20){const rows=Array.from({length:n},(_,i)=>runSeed(i+1)),active=mean(rows.map(r=>r.activeCausalCoefficientRmse)),random=mean(rows.map(r=>r.randomCausalCoefficientRmse)),warm=mean(rows.map(r=>r.transferWarmMae)),cold=mean(rows.map(r=>r.transferColdMae));return{experiment:"E2E-5 active causal experiment selection and mechanism transfer",protocol:{seeds:n,trainingTransitions:600,heldOutTransitions:200,transferAdaptationTransitions:60,latentVariables:2,permittedInterventions:EXPERIMENT_ACTIONS,baseline:"uniform random over nine actions",learnerInput:"observed state, intervention and next state only",transfer:"mechanism B changes only x-to-y coefficient; warm and cold models receive equal adaptation data"},perSeed:rows,summary:{activeCausalCoefficientRmse:active,randomCausalCoefficientRmse:random,transferWarmMae:warm,transferColdMae:cold,meanMinimumInterventionCount:mean(rows.map(r=>r.minimumInterventionCount))},acceptance:{activeExperimentBeatsRandom:active<random,interventionCoverage:rows.every(r=>r.minimumInterventionCount>=100),transferWarmStartBeatsCold:warm<cold,counts:{activeWins:rows.filter(r=>r.activeCausalCoefficientRmse<r.randomCausalCoefficientRmse).length,transferWins:rows.filter(r=>r.transferWarmMae<r.transferColdMae).length}}};}
if(import.meta.url===`file://${process.argv[1]}`)console.log(JSON.stringify(runE2E5Benchmark(Number(process.env.SEEDS||20)),null,2));