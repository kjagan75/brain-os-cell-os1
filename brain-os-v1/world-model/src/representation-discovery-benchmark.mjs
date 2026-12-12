import {OnlineFeatureDiscovery,candidateFeatures} from './representation-discovery.mjs';
import {generateRows} from './representation-discovery-world.mjs';

function mean(a){return a.reduce((s,v)=>s+v,0)/a.length;}
function ci(values){const m=mean(values),sd=Math.sqrt(values.reduce((s,v)=>s+(v-m)**2,0)/Math.max(1,values.length-1));return {mean:m,sd,ci95:[m-1.96*sd/Math.sqrt(values.length),m+1.96*sd/Math.sqrt(values.length)]};}
function fitLinear(rows,includeActions=true){
 const indices=includeActions?Array.from({length:11},(_,i)=>i):Array.from({length:9},(_,i)=>i);
 const model=new OnlineFeatureDiscovery();
 for(const r of rows)model.accumulate(r.x,r.action,r.y);
 const weights=model.fitSelected(indices);
 return {predict:r=>{const f=candidateFeatures(r.x,r.action);return indices.reduce((s,k,i)=>s+f[k]*weights[i],0);},indices,weights};
}
function evaluate(predict,rows){return mean(rows.map(r=>Math.abs(r.y-predict(r))));}
function shuffle(values,seed){let s=seed>>>0;const rand=()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296;};const out=values.slice();for(let i=out.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;}
export function runDiscoveryBenchmark(seedCount=20){
 const perSeed=[];
 for(let seed=1;seed<=seedCount;seed++){
  const mapSeed=seed*101+1;
  const warm=generateRows({seed:seed*101+3,mapSeed,count:700,actionMode:'isolated'});
  const discovery=generateRows({seed:seed*101+7,mapSeed,count:40,actionMode:'joint'});
  const train=[...warm,...discovery];
  const held=generateRows({seed:seed*101+11,mapSeed,count:500,actionMode:'joint'});
  const adaptive=new OnlineFeatureDiscovery();
  let prequential=0;
  for(const row of train){const p=adaptive.predict(row.x,row.action);prequential+=Math.abs(row.y-p);adaptive.observe(row.x,row.action,row.y);}
  const linear=fitLinear(train,true),actionBlind=fitLinear(train,false);
  const randomSelected=[...Array(53).keys()].map(i=>i+11);
  const randomOrder=shuffle(randomSelected,seed*991);
  const randomFeatures=fitFixedFeatures(train,[...Array(11).keys(),...randomOrder.slice(0,Math.max(1,adaptive.selected.length-11))]);
  const shuffledY=shuffle(train.map(x=>x.y),seed*31);
  const shuffledRows=train.map((r,i)=>({...r,y:shuffledY[i]}));
  const shuffled=fitLinear(shuffledRows,true);
  const nullMapSeed=seed*101+2;
  const nullRows=generateRows({seed:seed*101+17,mapSeed:nullMapSeed,count:700,gamma:0,actionMode:'isolated'}).concat(generateRows({seed:seed*101+19,mapSeed:nullMapSeed,count:40,gamma:0,actionMode:'joint'}));
  const nullModel=new OnlineFeatureDiscovery();for(const r of nullRows)nullModel.accumulate(r.x,r.action,r.y);nullModel.refit();
  const interactionSelected=adaptive.selected.some(i=>i>=11);
  const actionPairSelected=adaptive.selected.includes(63);
  const nullNonlinearSelected=nullModel.selected.some(i=>i>=11);
  const nullActionPairSelected=nullModel.selected.includes(63);
  const nullHeld=generateRows({seed:seed*101+23,mapSeed:nullMapSeed,count:300,gamma:0,actionMode:'joint'});
  const nullLinear=fitLinear(nullRows,true);
  perSeed.push({
   seed,prequentialMae:prequential/train.length,heldOutMae:{
    adaptive:evaluate(r=>adaptive.predict(r.x,r.action),held),
    linear:evaluate(linear.predict,held),
    randomFeatures:evaluate(randomFeatures.predict,held),
    shuffledOutcome:evaluate(shuffled.predict,held),
    actionBlind:evaluate(actionBlind.predict,held)
   },
   selectedFeatures:adaptive.selected.filter(i=>i>=11),selectedCount:adaptive.selected.length,
   nonlinearFeatureSelected:interactionSelected,actionPairFeatureSelected:actionPairSelected,
   nullNonlinearFeatureSelected:nullNonlinearSelected,nullActionPairFeatureSelected:nullActionPairSelected,
   updates:adaptive.updates,parameterCount:adaptive.parameterCount,retainedObservationRows:adaptive.retainedObservationRows,
   nullHeldOutMae:evaluate(r=>nullModel.predict(r.x,r.action),nullHeld),
   nullLinearHeldOutMae:evaluate(nullLinear.predict,nullHeld)
  });
 }
 const names=['adaptive','linear','randomFeatures','shuffledOutcome','actionBlind'];
 const aggregates={};for(const name of names)aggregates[name]=ci(perSeed.map(r=>r.heldOutMae[name]));
 aggregates.nullNonlinearFeatureSelectionRate=mean(perSeed.map(r=>Number(r.nullNonlinearFeatureSelected)));
 aggregates.nonlinearFeatureSelectionRate=mean(perSeed.map(r=>Number(r.nonlinearFeatureSelected)));
 aggregates.actionPairFeatureSelectionRate=mean(perSeed.map(r=>Number(r.actionPairFeatureSelected)));
 aggregates.nullActionPairFeatureSelectionRate=mean(perSeed.map(r=>Number(r.nullActionPairFeatureSelected)));
 aggregates.selectedFeatures=ci(perSeed.map(r=>r.selectedCount));
 aggregates.nullHeldOutMae=ci(perSeed.map(r=>r.nullHeldOutMae));
 aggregates.nullLinearHeldOutMae=ci(perSeed.map(r=>r.nullLinearHeldOutMae));
 aggregates.nullRelativeDegradation=ci(perSeed.map(r=>(r.nullHeldOutMae-r.nullLinearHeldOutMae)/r.nullLinearHeldOutMae));
 const paired={};for(const name of names.filter(n=>n!=='adaptive')){
  const differences=perSeed.map(r=>r.heldOutMae[name]-r.heldOutMae.adaptive);
  paired[name]=ci(differences);
  paired[name].relativeMaeReduction=mean(differences)/mean(perSeed.map(r=>r.heldOutMae[name]));
 }
 const acceptance={
  improvesLinearByAtLeast20Percent:paired.linear.relativeMaeReduction>=.20&&paired.linear.ci95[0]>0,
  beatsRandomFeatures:paired.randomFeatures.ci95[0]>0,
  beatsShuffledOutcomes:paired.shuffledOutcome.ci95[0]>0,
  beatsActionBlind:paired.actionBlind.ci95[0]>0,
  boundedFeatureBudget:perSeed.every(r=>r.selectedCount<=16),
  noRawRowsRetained:perSeed.every(r=>r.retainedObservationRows===0),
  nullWorldWithinFivePercent:aggregates.nullRelativeDegradation.ci95[1]<=.05
 };
 return {experiment:'bounded online feature and relationship discovery from hidden mixed sensors',seeds:seedCount,protocol:{warmupTransitions:700,discoveryTransitions:40,heldOutTransitions:500,sensorCount:8,candidateFeatureCount:64,maxSelectedFeatures:16,rawRowsRetained:0},aggregates,pairedComparisons:paired,acceptance,perSeed};
}
function fitFixedFeatures(rows,indices){
 const m=new OnlineFeatureDiscovery();for(const r of rows)m.accumulate(r.x,r.action,r.y);
 const weights=m.fitSelected(indices);
 return {predict:r=>{const f=candidateFeatures(r.x,r.action);return indices.reduce((s,k,i)=>s+f[k]*weights[i],0);}};
}
if(import.meta.url===`file://${process.argv[1]}`)console.log(JSON.stringify(runDiscoveryBenchmark(Number(process.env.SEEDS||20)),null,2));
