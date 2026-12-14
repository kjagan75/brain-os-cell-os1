import fs from "node:fs";
import {AdaptiveTemporalWorldModel} from "../src/adaptive-temporal-world-model.mjs";
import {fitShiftAwareUncertainty,featureBounds,featureShiftScore} from "../src/shift-aware-uncertainty.mjs";

const FAMILIES=["delayed-memory","threshold-switch","mixed-dynamics"],FOLDS=24,H=[1,2,4,8],STRATEGIES=["adaptive","residual","conservative"];
function rng(seed){let x=seed>>>0;return()=>{x=(1664525*x+1013904223)>>>0;return x/4294967296;};}
function make(seed,family,shift=false){
 const random=rng(seed);let x=.18+random()*.08,prev=.12,prevAction=0;const out=[];
 for(let i=0;i<260;i++){const action=[(random()*2-1)*(shift?1.8:1)];let y;
  if(family==="delayed-memory")y=(shift?.48:.55)*x+(shift?.48:.32)*prev+.25*action[0];
  else if(family==="threshold-switch")y=.58*x+.24*action[0]+(x>(shift?.35:.5)?(shift?.17:.08):(shift?-.16:-.07));
  else y=(shift?.42:.55)*x+(shift?.38:.22)*prev+(shift?.16:.09)*prevAction+.22*action[0]+(x>(shift?.4:.52)?.09:0);
  y+=(random()-.5)*.018;out.push({state:[x],action,previousState:[prev],previousAction:[prevAction],nextState:[y]});prev=x;prevAction=action[0];x=y;
 }return out;
}
function partition(fi,fold){const start=3000000+fi*1000000+fold*12;return {train:[0,1,2,3].map(i=>start+i),validation:[4,5].map(i=>start+i),calibration:[6,7].map(i=>start+i),test:[8,9,10,11].map(i=>start+i)};}
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0,root=a=>Math.sqrt(avg(a));
function rollout(model,start,actions,bounds){
 let state=[...start.state],previousState=[...start.previousState],previousAction=[...start.previousAction],dis=[],ood=[];
 for(const action of actions){const row={state,action,previousState,previousAction};const p=model.predict(row);dis.push(Math.sqrt(avg(p.disagreement.map(x=>x*x))));ood.push(featureShiftScore(row,bounds));previousState=state;previousAction=action;state=p.mean;}
 return {state,proxy:avg(dis)+.1*avg(ood),oodScore:Math.max(...ood)};
}
function calibrationCases(model,data,bounds){
 const out=Object.fromEntries(H.map(h=>[h,[]]));
 for(let i=0;i<=data.length-8;i+=2){for(const h of H){const pred=rollout(model,data[i],data.slice(i,i+h).map(r=>r.action),bounds);out[h].push({residual:Math.abs(pred.state[0]-data[i+h-1].nextState[0]),proxy:pred.proxy,oodScore:pred.oodScore});}}
 return out;
}
function score(model,calibrator,data,bounds){
 const result=Object.fromEntries(STRATEGIES.map(s=>[s,Object.fromEntries(H.map(h=>[h,{errors:[],covered:[],width:[]}]))]));
 const baseline=Object.fromEntries(H.map(h=>[h,{ensemble:[],current:[],temporal:[]}]));
 for(let i=0;i<=data.length-8;i+=2){for(const h of H){
  const actions=data.slice(i,i+h).map(r=>r.action),truth=data[i+h-1].nextState[0],pred=rollout(model,data[i],actions,bounds);
  const residual=Math.abs(pred.state[0]-truth);
  const current=rollout({predict:r=>({mean:model.predictBestCurrent(r),disagreement:[0]})},data[i],actions,bounds).state[0];
  const temporal=rollout({predict:r=>({mean:model.predictBestTemporal(r),disagreement:[0]})},data[i],actions,bounds).state[0];
  baseline[h].ensemble.push((pred.state[0]-truth)**2);baseline[h].current.push((current-truth)**2);baseline[h].temporal.push((temporal-truth)**2);
  for(const s of STRATEGIES){const radius=calibrator.radius(s,h,pred);const m=result[s][h];m.errors.push(residual**2);m.covered.push(residual<=radius?1:0);m.width.push(2*radius);}
 }}
 const metrics={};for(const s of STRATEGIES){metrics[s]={};for(const h of H){const m=result[s][h];metrics[s][h]={coverage:avg(m.covered),meanIntervalWidth:avg(m.width),rmse:root(m.errors)};}}
 return {uncertainty:metrics,predictionRmse:Object.fromEntries(H.map(h=>[h,Object.fromEntries(Object.entries(baseline[h]).map(([k,v])=>[k,root(v)]))]))};
}
const report={schemaVersion:1,benchmark:"C.7.2.2 shift-aware uncertainty and multi-horizon robustness",sourceCommit:process.env.BRAIN_OS_SOURCE_COMMIT??null,protocol:{foldsPerFamily:FOLDS,trainSeedsPerFold:4,validationSeedsPerFold:2,calibrationSeedsPerFold:2,untouchedFinalTestSeedsPerFold:4,untouchedFinalTestSeedsPerFamily:96,seedNamespace:"3,000,000+; disjoint from C.7.2.1 seed namespaces",pairedInDomainAndShifted:true,finalTestUsedForSelection:false},families:{},limitations:["Synthetic scalar transition systems only; results do not establish real-world OOD calibration.","Calibration uses in-domain residuals; no distribution-free coverage guarantee is claimed.","The conservative fallback uses the maximum observed calibration residual times a fixed multiplier; this is a safety heuristic, not a formal bound.","The model family remains finite and manually specified; temporal observations are supplied.","Sequential rollout errors are dependent; coverage estimates are descriptive."]};
for(let fi=0;fi<FAMILIES.length;fi++){
 const family=FAMILIES[fi],folds=[];
 for(let f=0;f<FOLDS;f++){
  const p=partition(fi,f),train=p.train.flatMap(s=>make(s,family).slice(0,100)),validation=p.validation.flatMap(s=>make(s,family).slice(100,140)),calibrationRows=p.calibration.flatMap(s=>make(s,family).slice(140,180));
  const model=new AdaptiveTemporalWorldModel().fit({train,validation,calibration:calibrationRows}),bounds=featureBounds(train);
  const calibration=Object.fromEntries(H.map(h=>[h,p.calibration.flatMap(seed=>calibrationCases(model,make(seed,family).slice(140,180),bounds)[h])])),calibrator=fitShiftAwareUncertainty(calibration);
  const regimes={};
  for(const [name,shift] of [["inDomain",false],["shifted",true]]){
   const perSeed=p.test.map(seed=>score(model,calibrator,make(seed,family,shift).slice(180),bounds));
   const summary={uncertainty:{},predictionRmse:{}};
   for(const strategy of STRATEGIES){summary.uncertainty[strategy]={};for(const h of H)summary.uncertainty[strategy][h]=Object.fromEntries(["coverage","meanIntervalWidth","rmse"].map(k=>[k,avg(perSeed.map(x=>x.uncertainty[strategy][h][k]))]));}
   for(const h of H){summary.predictionRmse[h]={};for(const m of ["ensemble","current","temporal"])summary.predictionRmse[h][m]=avg(perSeed.map(x=>x.predictionRmse[h][m]));}
   regimes[name]={testSeeds:[...p.test],summary,perSeed};
  }
  folds.push({fold:f,seedPartition:p,bestCurrent:model.bestCurrentCandidate,bestTemporal:model.bestTemporalCandidate,validationRmse:model.validationRmse,calibration:calibrator.horizons,regimes});
 }
 const aggregate={};for(const regime of ["inDomain","shifted"]){aggregate[regime]={uncertainty:{},predictionRmse:{}};for(const strategy of STRATEGIES){aggregate[regime].uncertainty[strategy]={};for(const h of H)for(const metric of ["coverage","meanIntervalWidth","rmse"]){aggregate[regime].uncertainty[strategy][h]??={};aggregate[regime].uncertainty[strategy][h][metric]=avg(folds.flatMap(f=>f.regimes[regime].perSeed.map(x=>x.uncertainty[strategy][h][metric])));}}for(const h of H){aggregate[regime].predictionRmse[h]={};for(const m of ["ensemble","current","temporal"])aggregate[regime].predictionRmse[h][m]=avg(folds.flatMap(f=>f.regimes[regime].perSeed.map(x=>x.predictionRmse[h][m])));}}
 report.families[family]={folds:FOLDS,untouchedFinalTestSeeds:96,summary:aggregate,foldsDetail:folds};
}
const mixed=report.families["mixed-dynamics"];
report.mixedHorizon8Diagnosis={shiftedHorizon8Rmse:mixed.summary.shifted.predictionRmse[8],inDomainHorizon8Rmse:mixed.summary.inDomain.predictionRmse[8],interpretation:"Compare temporal versus ensemble/current at horizon 8 and compare horizon-8 error with horizon-1 to identify recursive error amplification; this is diagnostic, not causal proof."};
const path=process.argv[2];const json=JSON.stringify(report,null,2);if(path)fs.writeFileSync(path,json);else console.log(json);
