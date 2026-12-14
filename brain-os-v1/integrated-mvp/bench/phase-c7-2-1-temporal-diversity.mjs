import fs from "node:fs";
import {AdaptiveTemporalWorldModel} from "../src/adaptive-temporal-world-model.mjs";
import {FAMILIES,FOLD_COUNT,seedPartition} from "./phase-c7-2-1-seed-protocol.mjs";

function rng(seed){let x=seed>>>0;return()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296;};}
function make(seed,family,shift=false){
  const random=rng(seed);let x=.18+random()*.08,prev=.12,prevAction=0;const out=[];
  for(let i=0;i<260;i++){
    const a=[(random()*2-1)*(shift?1.8:1)];let y;
    if(family==="delayed-memory") y=(shift?.48:.55)*x+(shift?.48:.32)*prev+.25*a[0];
    else if(family==="threshold-switch") y=.58*x+.24*a[0]+(x>(shift?.35:.5)?(shift?.17:.08):(shift?-.16:-.07));
    else y=(shift?.42:.55)*x+(shift?.38:.22)*prev+(shift?.16:.09)*prevAction+.22*a[0]+(x>(shift?.4:.52)?.09:0);
    y+=(random()-.5)*.018;
    out.push({state:[x],action:a,previousState:[prev],previousAction:[prevAction],nextState:[y]});
    prev=x;prevAction=a[0];x=y;
  }
  return out;
}
function singleRoll(fn,start,actions){
  let s=[...start.state],p=[...start.previousState],pa=[...start.previousAction];const out=[];
  for(const a of actions){const n=fn({state:s,action:a,previousState:p,previousAction:pa});out.push(n);p=s;s=n;pa=a;}
  return out;
}
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
const root=a=>Math.sqrt(avg(a));
const horizons=[1,2,4,8];
function scoreSeed(model,data){
  const one={ensemble:[],current:[],temporal:[]};
  const multi=Object.fromEntries(horizons.map(h=>[h,{ensemble:[],current:[],temporal:[]}]));
  const covered=Object.fromEntries(horizons.map(h=>[h,[]]));
  for(let i=0;i<=data.length-8;i++){
    const row=data[i],prediction=model.predict(row);
    one.ensemble.push((prediction.mean[0]-row.nextState[0])**2);
    one.current.push((model.predictBestCurrent(row)[0]-row.nextState[0])**2);
    one.temporal.push((model.predictBestTemporal(row)[0]-row.nextState[0])**2);
    for(const h of horizons){
      const actions=data.slice(i,i+h).map(x=>x.action),truth=data[i+h-1].nextState[0];
      const ensemble=model.rollout(row,actions)[h-1].state[0];
      const current=singleRoll(model.predictBestCurrent,row,actions)[h-1][0];
      const temporal=singleRoll(model.predictBestTemporal,row,actions)[h-1][0];
      for(const [name,value] of Object.entries({ensemble,current,temporal})) multi[h][name].push((value-truth)**2);
      covered[h].push(Math.abs(ensemble-truth)<=model.radii[h]?1:0);
    }
  }
  return {
    oneStepRmse:Object.fromEntries(Object.entries(one).map(([k,v])=>[k,root(v)])),
    horizonRmse:Object.fromEntries(horizons.map(h=>[h,Object.fromEntries(Object.entries(multi[h]).map(([k,v])=>[k,root(v)]))])),
    intervalCoverage:Object.fromEntries(horizons.map(h=>[h,avg(covered[h])])),
    calibrationRadius:{...model.radii}
  };
}
function aggregate(perSeed){
  const result={oneStepRmse:{},horizonRmse:{},intervalCoverage:{}};
  for(const name of ["ensemble","current","temporal"]) result.oneStepRmse[name]=avg(perSeed.map(x=>x.oneStepRmse[name]));
  for(const h of horizons){
    result.horizonRmse[h]={};
    for(const name of ["ensemble","current","temporal"]) result.horizonRmse[h][name]=avg(perSeed.map(x=>x.horizonRmse[h][name]));
    result.intervalCoverage[h]=avg(perSeed.map(x=>x.intervalCoverage[h]));
  }
  return result;
}
const out={
  schemaVersion:2,
  benchmark:"C.7.2.1 paired temporal/piecewise competition with untouched-seed evaluation",
  sourceCommit:process.env.BRAIN_OS_SOURCE_COMMIT??null,
  protocol:{folds:FOLD_COUNT,trainSeedsPerFold:4,validationSeedsPerFold:2,calibrationSeedsPerFold:2,untouchedTestSeedsPerFold:4,independentSeedSetsAcrossFolds:true,pairedShiftUsesSameTestSeeds:true},
  families:{},
  limitations:[
    "Synthetic scalar transition systems only; not raw perception.",
    "Candidate set is finite and manually specified, including hinge thresholds and one-step temporal lags.",
    "Temporal state is supplied from recorded observations; autonomous sensor acquisition is not implemented.",
    "Distribution shifts are synthetic parameter and action-range shifts.",
    "Test seeds are disjoint from training, validation and calibration seeds; each fold is an independent seeded model fit.",
    "Representation confusion counts are based on fold-level model requests; the 4 test seeds within a fold are not counted as independent detector observations.",
    "Empirical interval coverage is descriptive; sequential errors are dependent and do not establish distribution-free guarantees."
  ]
};
const detector=[];
for(let familyIndex=0;familyIndex<FAMILIES.length;familyIndex++){
  const family=FAMILIES[familyIndex],folds=[];
  const temporalTruth=family!=="threshold-switch";
  for(let fold=0;fold<FOLD_COUNT;fold++){
    const partition=seedPartition(familyIndex,fold);
    const training=partition.train.flatMap(seed=>make(seed,family).slice(0,100));
    const validation=partition.validation.flatMap(seed=>make(seed,family).slice(100,140));
    const calibration=partition.calibration.flatMap(seed=>make(seed,family).slice(140,180));
    const model=new AdaptiveTemporalWorldModel().fit({train:training,validation,calibration});
    const regimes={};
    for(const [regime,shift] of [["inDomain",false],["shifted",true]]){
      const perSeed=partition.test.map(seed=>scoreSeed(model,make(seed,family,shift).slice(180)));
      regimes[regime]={testSeeds:[...partition.test],summary:aggregate(perSeed),perSeed};
    }
    const request=Boolean(model.representation.requestMoreObservations);
    detector.push({family,fold,truth:temporalTruth,predicted:request});
    folds.push({
      fold,
      seedPartition:partition,
      bestCurrent:model.bestCurrentCandidate,
      bestTemporal:model.bestTemporalCandidate,
      representationRequest:request,
      validationRmse:{...model.validationRmse},
      calibrationRadii:{...model.radii},
      regimes
    });
  }
  const inDomain=folds.flatMap(f=>f.regimes.inDomain.perSeed);
  const shifted=folds.flatMap(f=>f.regimes.shifted.perSeed);
  out.families[family]={
    temporalDependencyGroundTruth:temporalTruth,
    folds:FOLD_COUNT,
    untouchedTestSeeds:folds.reduce((n,f)=>n+f.seedPartition.test.length,0),
    summary:{inDomain:aggregate(inDomain),shifted:aggregate(shifted)},
    representationRequestRate:avg(folds.map(f=>f.representationRequest?1:0)),
    foldsDetail:folds
  };
}
const tp=detector.filter(x=>x.truth&&x.predicted).length;
const fn=detector.filter(x=>x.truth&&!x.predicted).length;
const tn=detector.filter(x=>!x.truth&&!x.predicted).length;
const fp=detector.filter(x=>!x.truth&&x.predicted).length;
out.representationDetection={
  unit:"independent fold-level fitted model",
  observations:detector.length,
  truePositive:tp,falseNegative:fn,trueNegative:tn,falsePositive:fp,
  recall:tp+fn?tp/(tp+fn):null,
  specificity:tn+fp?tn/(tn+fp):null,
  warning:"Ground truth labels describe the synthetic generator only; this is not a general real-world observability detector."
};
const destination=process.argv[2],json=JSON.stringify(out,null,2);
if(destination)fs.writeFileSync(destination,json);else console.log(json);
